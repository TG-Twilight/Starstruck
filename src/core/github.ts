import { toHistory, type HistoryWeek, type StarHistory } from './history';
import type { Person, Profile } from './people';
import { repoPath, type RepoId } from './repo';

const API = 'https://api.github.com';

export interface RepoMeta {
  fullName: string;
  description: string | null;
  stars: number;
  createdAt: string;
  avatarUrl: string;
}

export type GitHubErrorKind =
  | 'not-found'
  | 'bad-token'
  | 'not-collaborator'
  | 'rate-limit'
  | 'network'
  | 'server';

export class GitHubError extends Error {
  constructor(
    readonly kind: GitHubErrorKind,
    message: string,
    /** Unix ms at which a rate limit lifts. */
    readonly resetAt?: number,
  ) {
    super(message);
    this.name = 'GitHubError';
  }
}

export interface ClientOptions {
  token?: string | undefined;
  signal?: AbortSignal | undefined;
  fetch?: typeof fetch;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** Called when a request is held back until `until` (Unix ms). */
  onWait?: (until: number) => void;
}

export function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal!.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', stop);
      resolve();
    }, ms);
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
  });
}

/** Runs jobs with bounded concurrency; the first rejection wins. */
export async function pool<T>(limit: number, items: T[], run: (item: T, index: number) => Promise<void>) {
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const i = next++;
      try {
        await run(items[i]!, i);
      } catch (e) {
        failed = true;
        throw e;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

const MAX_TRIES = 4;
/** A visitor without a token should be told to wait, not left hanging. */
const MAX_WAIT = 65 * 60_000;

export class GitHub {
  private readonly o: ClientOptions;
  private readonly fetch: typeof fetch;
  private readonly sleep: NonNullable<ClientOptions['sleep']>;

  constructor(options: ClientOptions = {}) {
    this.o = options;
    this.fetch = options.fetch ?? ((...a) => fetch(...a));
    this.sleep = options.sleep ?? abortableSleep;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    return {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(this.o.token ? { Authorization: `Bearer ${this.o.token}` } : {}),
      ...extra,
    };
  }

  /** When a limited request may be repeated, or null if it was not limited. */
  private limitedUntil(res: Response, message: string): number | null {
    const rawRetry = res.headers.get('retry-after');
    if (rawRetry) {
      const retryAfter = Number(rawRetry);
      if (retryAfter > 0) return Date.now() + retryAfter * 1000;
      const retryDate = Date.parse(rawRetry);
      if (Number.isFinite(retryDate) && retryDate > Date.now()) return retryDate;
    }
    if (res.headers.get('x-ratelimit-remaining') === '0' && res.status !== 200) {
      const reset = Number(res.headers.get('x-ratelimit-reset'));
      if (reset > 0) return reset * 1000 + 1000;
      return Date.now() + 60_000;
    }
    if (res.status === 429 || /rate limit/i.test(message)) return Date.now() + 60_000;
    return null;
  }

  private async hold(until: number) {
    const wait = Math.max(0, until - Date.now());
    if (!this.o.token || wait > MAX_WAIT) throw new GitHubError('rate-limit', 'Rate limited', until);
    this.o.onWait?.(until);
    await this.sleep(wait, this.o.signal);
  }

  private async rest(path: string, accept?: string): Promise<Response> {
    for (let attempt = 1; ; attempt++) {
      let res: Response;
      try {
        res = await this.fetch(path.startsWith('http') ? path : API + path, {
          headers: this.headers(accept ? { Accept: accept } : undefined),
          signal: this.o.signal ?? null,
        });
      } catch (e) {
        if (this.o.signal?.aborted) throw this.o.signal.reason;
        if (attempt >= MAX_TRIES) throw new GitHubError('network', String(e));
        await this.sleep(500 * 2 ** attempt, this.o.signal);
        continue;
      }
      if (res.ok) return res;

      const message = await res
        .json()
        .then((b: { message?: string }) => b.message ?? '')
        .catch(() => '');
      const until = this.limitedUntil(res, message);
      if (until !== null) {
        await this.hold(until);
        continue;
      }
      if (res.status >= 500 && attempt < MAX_TRIES) {
        await this.sleep(500 * 2 ** attempt, this.o.signal);
        continue;
      }
      if (res.status === 401) throw new GitHubError('bad-token', message);
      if (res.status === 403) throw new GitHubError('not-collaborator', message);
      if (res.status === 404 || res.status === 451) throw new GitHubError('not-found', message);
      throw new GitHubError('server', `${res.status} ${message}`);
    }
  }

  async meta(id: RepoId): Promise<RepoMeta> {
    const r = (await (await this.rest(`/repos/${repoPath(id)}`)).json()) as {
      full_name: string;
      description: string | null;
      stargazers_count: number;
      created_at: string;
      owner: { avatar_url: string };
    };
    return {
      fullName: r.full_name,
      description: r.description,
      stars: r.stargazers_count,
      createdAt: r.created_at,
      avatarUrl: r.owner.avatar_url,
    };
  }

  /** Public for every repository, no token needed, no identities included. */
  async history(id: RepoId, onProgress?: (done: number, pages: number) => void): Promise<StarHistory> {
    const base = `/repos/${repoPath(id)}/stargazers/history`;
    const first = await this.rest(base);
    const pages = lastPage(first.headers.get('link'));
    const weeks = (await first.json()) as HistoryWeek[];
    let done = 1;
    onProgress?.(done, pages);
    const rest = Array.from({ length: pages - 1 }, (_, i) => i + 2);
    await pool(6, rest, async (page) => {
      weeks.push(...((await (await this.rest(`${base}?page=${page}`)).json()) as HistoryWeek[]));
      onProgress?.(++done, pages);
    });
    return toHistory(weeks);
  }

  /**
   * Who starred the repository. Since mid-2026 GitHub answers this only for the
   * repository's admins and collaborators, and serves at most 400 pages.
   */
  async stargazers(
    id: RepoId,
    onProgress?: (found: number) => void,
  ): Promise<{ people: Person[]; truncated: boolean }> {
    const base = `/repos/${repoPath(id)}/stargazers?per_page=100`;
    const accept = 'application/vnd.github.star+json';
    let first: Response;
    try {
      first = await this.rest(base, accept);
    } catch (e) {
      // The caller already loaded this repository's public data, so a 404 here is about access.
      if (e instanceof GitHubError && e.kind === 'not-found') {
        throw new GitHubError('not-collaborator', e.message);
      }
      throw e;
    }
    const last = lastPage(first.headers.get('link'));
    const pages = Math.min(last, 400);
    const slots: Person[][] = [readStars((await first.json()) as RawStar[])];
    let found = slots[0]!.length;
    onProgress?.(found);
    const rest = Array.from({ length: pages - 1 }, (_, i) => i + 2);
    await pool(4, rest, async (page) => {
      const got = readStars((await (await this.rest(`${base}&page=${page}`, accept)).json()) as RawStar[]);
      slots[page - 1] = got;
      onProgress?.((found += got.length));
    });
    // Pages shift when someone stars mid-crawl; keep each person once.
    const seen = new Map<string, Person>();
    for (const p of slots.flat()) if (!seen.has(p.id)) seen.set(p.id, p);
    return {
      people: [...seen.values()].sort((a, b) => a.starredAt - b.starredAt),
      truncated: last > pages,
    };
  }

  private async graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      let res: Response;
      try {
        res = await this.fetch(`${API}/graphql`, {
          method: 'POST',
          headers: this.headers({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ query, variables }),
          signal: this.o.signal ?? null,
        });
      } catch (e) {
        if (this.o.signal?.aborted) throw this.o.signal.reason;
        if (attempt >= MAX_TRIES) throw new GitHubError('network', String(e));
        await this.sleep(500 * 2 ** attempt, this.o.signal);
        continue;
      }
      const body = (await res.json().catch(() => ({}))) as {
        data?: T | null;
        message?: string;
        errors?: { type?: string; message: string }[];
      };
      const message = body.errors?.map((e) => e.message).join('; ') ?? body.message ?? '';
      // An exhausted GraphQL budget arrives as 200 with an error in the body.
      const limited = body.errors?.some((e) => e.type === 'RATE_LIMITED');
      const reset = Number(res.headers.get('x-ratelimit-reset'));
      const until =
        limited && reset > 0
          ? reset * 1000 + 1000
          : res.ok && !limited
            ? null
            : this.limitedUntil(res, message);
      if (until !== null) {
        await this.hold(until);
        continue;
      }
      if (res.status === 401) throw new GitHubError('bad-token', message);
      // Partial data is normal: deleted accounts come back as null plus an error.
      if (res.ok && body.data) return body.data;
      throw new GitHubError('server', message || `HTTP ${res.status}`);
    }
  }

  /**
   * Looks up what each person has built. Anyone who cannot be fetched is reported
   * to `onFailed`; they are never silently counted as zero.
   */
  async profiles(
    ids: string[],
    onProfiles: (profiles: Map<string, Profile>) => void,
    onFailed: (ids: string[]) => void,
  ): Promise<void> {
    const load = async (batch: string[]): Promise<void> => {
      let data: { nodes: (RawUser | null)[] };
      try {
        data = await this.graphql(PROFILES_QUERY, { ids: batch });
      } catch (e) {
        if (!(e instanceof GitHubError) || (e.kind !== 'server' && e.kind !== 'network')) throw e;
        // GitHub gives up on queries over ~10 s, usually because of one heavy account.
        if (batch.length === 1) return onFailed(batch);
        const mid = batch.length >> 1;
        await load(batch.slice(0, mid));
        await load(batch.slice(mid));
        return;
      }
      const out = new Map<string, Profile>();
      const missing: string[] = [];
      for (const [i, id] of batch.entries()) {
        const u = data.nodes[i];
        if (!u?.login) {
          missing.push(id);
          continue;
        }
        try {
          out.set(id, await this.readUser(u));
        } catch (e) {
          if (!(e instanceof GitHubError) || (e.kind !== 'server' && e.kind !== 'network')) throw e;
          missing.push(id);
        }
      }
      onProfiles(out);
      if (missing.length) onFailed(missing);
    };
    await pool(3, chunk(ids, 50), load);
  }

  private async readUser(u: RawUser): Promise<Profile> {
    const { nodes, pageInfo } = u.repositories;
    let stars = sum(nodes);
    let page = pageInfo;
    let tail = nodes.at(-1)?.stargazerCount ?? 0;
    // Repositories come most-starred first, so stop at the first page ending in zero.
    while (page.hasNextPage && tail > 0) {
      const more = await this.graphql<{ node: Pick<RawUser, 'repositories'> | null }>(MORE_REPOS_QUERY, {
        id: u.id,
        after: page.endCursor,
      });
      if (!more.node) break;
      stars += sum(more.node.repositories.nodes);
      page = more.node.repositories.pageInfo;
      tail = more.node.repositories.nodes.at(-1)?.stargazerCount ?? 0;
    }
    const top = nodes[0];
    return {
      name: u.name,
      company: u.company,
      location: u.location,
      followers: u.followers.totalCount,
      stars,
      topRepo: top && top.stargazerCount > 0 ? { name: top.nameWithOwner, stars: top.stargazerCount } : null,
    };
  }
}

interface RawStar {
  starred_at: string;
  user: { node_id: string; login: string; avatar_url: string } | null;
}

interface RawRepos {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: { nameWithOwner: string; stargazerCount: number }[];
}

interface RawUser {
  id: string;
  login: string;
  name: string | null;
  company: string | null;
  location: string | null;
  followers: { totalCount: number };
  repositories: RawRepos;
}

const REPOS = (first: number, after = '') => `repositories(
      first: ${first}${after}
      ownerAffiliations: [OWNER]
      isFork: false
      privacy: PUBLIC
      orderBy: { field: STARGAZERS, direction: DESC }
    ) {
      pageInfo { hasNextPage endCursor }
      nodes { nameWithOwner stargazerCount }
    }`;

export const PROFILES_QUERY = `query Profiles($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on User {
      id login name company location
      followers { totalCount }
      ${REPOS(30)}
    }
  }
}`;

export const MORE_REPOS_QUERY = `query MoreRepos($id: ID!, $after: String) {
  node(id: $id) {
    ... on User {
      ${REPOS(100, ', after: $after')}
    }
  }
}`;

const sum = (repos: RawRepos['nodes']) => repos.reduce((n, r) => n + r.stargazerCount, 0);

const readStars = (raw: RawStar[]): Person[] =>
  raw.flatMap((s) =>
    s.user
      ? [
          {
            id: s.user.node_id,
            login: s.user.login,
            avatarUrl: s.user.avatar_url,
            starredAt: Date.parse(s.starred_at) / 1000,
            profile: null,
            failed: false,
          },
        ]
      : [],
  );

export function lastPage(link: string | null): number {
  const m = link?.match(/[?&]page=(\d+)[^>]*>;\s*rel="last"/);
  return m ? Number(m[1]) : 1;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
