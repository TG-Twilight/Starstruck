import { validate } from '@octokit/graphql-schema';
import { describe, expect, it } from 'vitest';
import { GitHub, GitHubError, lastPage, MORE_REPOS_QUERY, PROFILES_QUERY } from '../src/core/github';
import type { Profile } from '../src/core/people';

type Handler = (url: URL, body: { query: string; variables: Record<string, any> } | null) => Response | Promise<Response>;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

function client(handler: Handler, token?: string) {
  const calls: string[] = [];
  const waits: number[] = [];
  const api = new GitHub({
    token,
    fetch: (async (input: string, init?: RequestInit) => {
      calls.push(input);
      return handler(new URL(input), init?.body ? JSON.parse(String(init.body)) : null);
    }) as typeof fetch,
    sleep: async (ms) => void waits.push(ms),
  });
  return { api, calls, waits };
}

const id = { owner: 'o', name: 'r' };
const user = (n: string, stars: number[], more = false) => ({
  id: n,
  login: `login-${n}`,
  name: null,
  company: null,
  location: null,
  followers: { totalCount: 7 },
  repositories: {
    pageInfo: { hasNextPage: more, endCursor: more ? 'c1' : null },
    nodes: stars.map((s, i) => ({ nameWithOwner: `login-${n}/${i}`, stargazerCount: s })),
  },
});

async function lookUp(api: GitHub, ids: string[]) {
  const found = new Map<string, Profile>();
  const failed: string[] = [];
  await api.profiles(
    ids,
    (m) => m.forEach((v, k) => found.set(k, v)),
    (f) => failed.push(...f),
  );
  return { found, failed };
}

describe('queries', () => {
  it.each([PROFILES_QUERY, MORE_REPOS_QUERY])('are valid against the GitHub schema', (query) => {
    expect(validate(query)).toEqual([]);
  });
});

describe('star history', () => {
  it('walks every page', async () => {
    const { api, calls } = client((url) => {
      const page = Number(url.searchParams.get('page') ?? 1);
      const link = '<https://api.github.com/x?page=2>; rel="next", <https://api.github.com/x?page=3>; rel="last"';
      return json([{ week: 604800 * (10 - page), total: 1, days: [1, 0, 0, 0, 0, 0, 0] }], 200, { link });
    });
    expect((await api.history(id)).total).toBe(3);
    expect(calls).toHaveLength(3);
  });

  it('tells visitors without a token when to come back instead of hanging', async () => {
    const reset = Math.floor(Date.now() / 1000) + 600;
    const { api, waits } = client(() =>
      json({ message: 'API rate limit exceeded' }, 403, {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String(reset),
      }),
    );
    await expect(api.history(id)).rejects.toMatchObject({ kind: 'rate-limit', resetAt: (reset + 1) * 1000 });
    expect(waits).toEqual([]);
  });

  it('waits out the limit and carries on when there is a token', async () => {
    let n = 0;
    const { api, waits } = client(
      () => (n++ === 0 ? json({ message: 'secondary rate limit' }, 403, { 'retry-after': '30' }) : json([])),
      't',
    );
    await api.history(id);
    expect(waits[0]).toBeGreaterThan(29_000);
  });

  it('falls back to a 60s wait instead of spinning when x-ratelimit-reset is missing', async () => {
    let n = 0;
    const { api, waits } = client(
      () => (n++ === 0 ? json({ message: 'limit' }, 403, { 'x-ratelimit-remaining': '0' }) : json([])),
      't',
    );
    await api.history(id);
    expect(waits[0]).toBeGreaterThan(55_000);
  });

  it('retries hiccups', async () => {
    let n = 0;
    const { api } = client(() => (n++ < 2 ? json({}, 502) : json([])));
    await expect(api.history(id)).resolves.toMatchObject({ total: 0 });
  });
});

describe('stargazers', () => {
  it('returns each person once, oldest first', async () => {
    const star = (n: number, at: string) => ({ starred_at: at, user: { node_id: `U${n}`, login: `u${n}`, avatar_url: '' } });
    const pages = [
      [star(1, '2025-01-01T00:00:00Z'), { starred_at: '2025-01-01T00:00:00Z', user: null }],
      [star(3, '2025-03-01T00:00:00Z'), star(2, '2025-02-01T00:00:00Z'), star(1, '2025-01-01T00:00:00Z')],
    ];
    const { api } = client(
      (url) => json(pages[Number(url.searchParams.get('page') ?? 1) - 1], 200, { link: '<https://a/?per_page=100&page=2>; rel="last"' }),
      't',
    );
    const { people, truncated } = await api.stargazers(id);
    expect(people.map((p) => p.login)).toEqual(['u1', 'u2', 'u3']);
    expect(truncated).toBe(false);
  });

  it.each([403, 404])('explains a %i as missing access', async (status) => {
    const { api } = client(() => json({ message: 'nope' }, status), 't');
    await expect(api.stargazers(id)).rejects.toMatchObject({ kind: 'not-collaborator' });
  });

  it('recognises a rejected token', async () => {
    const { api } = client(() => json({ message: 'Bad credentials' }, 401), 't');
    await expect(api.stargazers(id)).rejects.toMatchObject({ kind: 'bad-token' });
  });
});

describe('profiles', () => {
  it('adds up stars and picks the best known repository', async () => {
    const { api } = client((_, b) => json({ data: { nodes: b!.variables.ids.map((i: string) => user(i, [30, 5, 0])) } }), 't');
    const { found, failed } = await lookUp(api, ['a']);
    expect(found.get('a')).toMatchObject({ stars: 35, followers: 7, topRepo: { name: 'login-a/0', stars: 30 } });
    expect(failed).toEqual([]);
  });

  it('keeps paging for people with many starred repositories, and stops at the zeros', async () => {
    let extra = 0;
    const { api } = client((_, b) => {
      if (b!.query === PROFILES_QUERY) return json({ data: { nodes: [user('a', [9, 4], true)] } });
      extra++;
      return json({ data: { node: user('a', [3, 0], true) } });
    }, 't');
    expect((await lookUp(api, ['a'])).found.get('a')!.stars).toBe(16);
    expect(extra).toBe(1);
  });

  it('never reports a failed lookup as zero stars', async () => {
    const { api } = client((_, b) => {
      const ids = b!.variables.ids as string[];
      if (ids.includes('heavy')) return json({ message: 'timeout' }, 502);
      return json({ data: { nodes: ids.map((i) => (i === 'ghost' ? null : user(i, [1]))) }, errors: [{ message: 'NOT_FOUND' }] });
    }, 't');
    const { found, failed } = await lookUp(api, ['a', 'heavy', 'b', 'ghost', 'c']);
    expect([...found.keys()].sort()).toEqual(['a', 'b', 'c']);
    expect(failed.sort()).toEqual(['ghost', 'heavy']);
  });

  it('waits when the GraphQL budget runs out, even though GitHub answers 200', async () => {
    let n = 0;
    const reset = Math.floor(Date.now() / 1000) + 120;
    const { api, waits } = client((_, b) => {
      if (n++ === 0) {
        return json({ errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }] }, 200, {
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': String(reset),
        });
      }
      return json({ data: { nodes: b!.variables.ids.map((i: string) => user(i, [1])) } });
    }, 't');
    const { found } = await lookUp(api, ['a']);
    expect(found.size).toBe(1);
    expect(waits[0]).toBeGreaterThan(100_000);
  });

  it('asks for thousands of people in a few dozen requests', async () => {
    const { api, calls } = client((_, b) => json({ data: { nodes: b!.variables.ids.map((i: string) => user(i, [1])) } }), 't');
    const { found } = await lookUp(api, Array.from({ length: 7711 }, (_, i) => `u${i}`));
    expect(found.size).toBe(7711);
    expect(calls).toHaveLength(155);
  });

  it('stops for real problems', async () => {
    const { api } = client(() => json({ message: 'Bad credentials' }, 401), 't');
    await expect(lookUp(api, ['a'])).rejects.toBeInstanceOf(GitHubError);
  });
});

it('lastPage reads the last link, whatever the parameter order', () => {
  expect(lastPage(null)).toBe(1);
  expect(lastPage('<https://a/?page=2>; rel="next", <https://a/?page=7>; rel="last"')).toBe(7);
  expect(lastPage('<https://a/?page=9&per_page=100>; rel="last"')).toBe(9);
  expect(lastPage('<https://a/?page=1>; rel="prev"')).toBe(1);
});
