import { batch, computed, effect, signal } from '@preact/signals';
import { profileCache } from './core/cache';
import { GitHub, GitHubError, type RepoMeta } from './core/github';
import { factsOf, todayIndex, trim, type Facts, type StarHistory } from './core/history';
import { historyOf, type Person, type Profile } from './core/people';
import { parseRepo, repoPath, type RepoId } from './core/repo';
import snapshot from './data/awavenue.json';
import { clock, lang, t } from './i18n';
import type { Mode } from './sky/stage';
import { storyOf, storyOfPeople, type Line } from './story';

export interface SkyData {
  id: RepoId;
  fullName: string;
  description: string | null;
  history: StarHistory;
  span: number;
  facts: Facts;
  people: Person[];
  /** Set when this is the bundled snapshot rather than live data. */
  capturedAt?: Date;
}

export type Roll =
  | { step: 'idle' }
  | { step: 'listing'; found: number }
  | { step: 'naming'; done: number; total: number }
  | { step: 'waiting'; until: number }
  | { step: 'paused'; left: number }
  | { step: 'done'; failed: number };

export type Panel = 'records' | 'roster' | null;

function readSnapshot(): SkyData {
  const captured = new Date(`${snapshot.capturedAt}T00:00:00Z`);
  const history = trim({ start: snapshot.start, days: snapshot.days, total: 0 });
  const span = todayIndex(history, captured.getTime()) + 1;
  const [owner, name] = snapshot.fullName.split('/') as [string, string];
  return {
    id: { owner, name },
    fullName: snapshot.fullName,
    description: null,
    history,
    span,
    facts: factsOf(history, span - 1)!,
    people: [],
    capturedAt: captured,
  };
}

export const demo = readSnapshot();

export const scene = signal<'title' | 'sky'>('title');
export const sky = signal<SkyData>(demo);
export const loading = signal<RepoId | null>(null);
export const problem = signal<string | null>(null);
export const mode = signal<Mode>('galaxy');
export const panel = signal<Panel>(null);
export const tokenOpen = signal(false);
export const posterOpen = signal(false);
export const roll = signal<Roll>({ step: 'idle' });
export const truncated = signal(false);
export const line = signal(0);
/** The person the roster last pointed at. */
export const located = signal<Person | null>(null);
export const drawable = signal(true);

/** Bumped to ask the stage for another time-lapse. */
export const replays = signal(0);

export const named = computed(() => sky.value.people.some((p) => p.profile));

export const story = computed<Line[]>(() => {
  const s = sky.value;
  if (named.value && (roll.value.step === 'done' || roll.value.step === 'paused')) {
    return storyOfPeople(s.history, s.people, lang.value);
  }
  const lines = storyOf(s.history, s.facts, s.span, lang.value, s.capturedAt);
  return named.value ? lines.filter((l) => !l.invite) : lines;
});

// ── token: lives in memory and in this tab's session, nowhere else ───────────

const TOKEN = 'starstruck-token';
export const token = signal<string>(sessionStorage.getItem(TOKEN) ?? '');
effect(() => {
  if (token.value) sessionStorage.setItem(TOKEN, token.value);
  else sessionStorage.removeItem(TOKEN);
});
// The previous site on this domain kept a broadly scoped token in localStorage for good.
localStorage.removeItem('github-token');

export async function forget() {
  stopRoll();
  token.value = '';
  await profileCache.clear();
}

// ── loading a sky ────────────────────────────────────────────────────────────

let loadJob: AbortController | null = null;
let rollJob: AbortController | null = null;

function explain(e: unknown, repo: string): string {
  const c = t.value;
  if (!(e instanceof GitHubError)) return c.err.server;
  switch (e.kind) {
    case 'not-found':
      return c.err.notFound(repo);
    case 'rate-limit':
      return c.err.rate(clock(e.resetAt ?? Date.now() + 60_000));
    case 'bad-token':
      return c.token.badToken;
    case 'not-collaborator':
      return c.token.notCollaborator(repo);
    case 'network':
      return c.err.network;
    default:
      return c.err.server;
  }
}

function reset(data: SkyData) {
  stopRoll();
  batch(() => {
    sky.value = data;
    roll.value = { step: 'idle' };
    truncated.value = false;
    line.value = 0;
    located.value = null;
    panel.value = null;
    mode.value = 'galaxy';
    scene.value = 'sky';
    problem.value = null;
    replays.value++;
  });
}

/** Shown on the title screen, so go there: the sky has no room for bad news. */
function giveUp(message: string) {
  batch(() => {
    scene.value = 'title';
    panel.value = null;
    problem.value = message;
  });
}

// Without a token GitHub allows 60 requests an hour, and one old repository can take 20.
const SEEN = 'starstruck-seen:';
type Seen = { at: number; meta: RepoMeta; history: StarHistory };

function recall(path: string): Seen | null {
  try {
    const seen = JSON.parse(sessionStorage.getItem(SEEN + path.toLowerCase()) ?? 'null') as Seen | null;
    return seen && Date.now() - seen.at < 3_600_000 ? seen : null;
  } catch {
    return null;
  }
}

function remember(path: string, meta: RepoMeta, history: StarHistory) {
  try {
    sessionStorage.setItem(SEEN + path.toLowerCase(), JSON.stringify({ at: Date.now(), meta, history }));
  } catch {
    /* full or blocked: the next visit simply asks GitHub again */
  }
}

export async function open(id: RepoId, { push = true } = {}): Promise<void> {
  loadJob?.abort();
  const job = (loadJob = new AbortController());
  const path = repoPath(id);
  batch(() => {
    loading.value = id;
    problem.value = null;
  });
  try {
    const load = async (auth?: string) => {
      const api = new GitHub({ token: auth, signal: job.signal });
      const [meta, history] = await Promise.all([api.meta(id), api.history(id)]);
      remember(path, meta, history);
      return { meta, history };
    };
    // Public data must not depend on a stale or narrowly scoped token.
    const { meta, history } =
      recall(path) ??
      (await load(token.value || undefined).catch((e: unknown) => {
        if (token.value && e instanceof GitHubError && e.kind !== 'network' && e.kind !== 'rate-limit') return load();
        throw e;
      }));
    const [owner = id.owner, name = id.name] = meta.fullName.split('/');
    const span = todayIndex(history) + 1;
    const facts = factsOf(history, span - 1);
    if (!facts) {
      giveUp(t.value.err.empty(meta.fullName));
      return;
    }
    reset({ id: { owner, name }, fullName: meta.fullName, description: meta.description, history, span, facts, people: [] });
    if (push) window.history.pushState(null, '', `/${meta.fullName}`);
  } catch (e) {
    if (job.signal.aborted) return;
    // Better a slightly old sky than none, for the one repository we carry with us.
    if (path.toLowerCase() === demo.fullName.toLowerCase()) openDemo(push);
    else giveUp(explain(e, path));
  } finally {
    if (loadJob === job) loading.value = null;
  }
}

export function openDemo(push = true) {
  reset(demo);
  if (push) window.history.pushState(null, '', `/${demo.fullName}`);
}

export function goHome(push = true) {
  loadJob?.abort();
  stopRoll();
  batch(() => {
    scene.value = 'title';
    panel.value = null;
    problem.value = null;
    loading.value = null;
    mode.value = 'galaxy';
  });
  if (push) window.history.pushState(null, '', '/');
}

export function followUrl() {
  const id = parseRepo(decodeURIComponent(location.pathname));
  if (id) void open(id, { push: false });
  else goHome(false);
}

// ── roll call ────────────────────────────────────────────────────────────────

export function stopRoll() {
  rollJob?.abort();
  rollJob = null;
}

/** Fetches the guest list if needed, then looks up everyone who is still a stranger. */
export async function callRoll(): Promise<string | null> {
  stopRoll();
  const job = (rollJob = new AbortController());
  const target = sky.value;
  let people = target.people;
  let failed = 0;

  const api = new GitHub({
    token: token.value,
    signal: job.signal,
    onWait: (until) => {
      if (rollJob === job) roll.value = { step: 'waiting', until };
    },
  });

  const strangers = () => people.filter((p) => !p.profile).length;
  const publish = () => {
    if (rollJob !== job) return;
    const history = historyOf(people, target.history);
    const span = todayIndex(history) + 1;
    sky.value = { ...sky.value, people, history, span, facts: factsOf(history, span - 1) ?? target.facts };
  };

  try {
    if (people.length === 0) {
      roll.value = { step: 'listing', found: 0 };
      const got = await api.stargazers(target.id, (found) => {
        if (rollJob === job) roll.value = { step: 'listing', found };
      });
      people = got.people;
      truncated.value = got.truncated;
      publish();
    }

    // Closing here lets the visitor watch names light up instead of a progress bar.
    tokenOpen.value = false;

    const learn = (found: Map<string, Profile>) => {
      people = people.map((p) => {
        const profile = found.get(p.id);
        return profile ? { ...p, profile, failed: false } : p;
      });
    };
    learn(await profileCache.read(people.filter((p) => !p.profile).map((p) => p.id)));
    let drawn = performance.now();
    publish();

    const todo = people.filter((p) => !p.profile).map((p) => p.id);
    const total = people.length;
    const progress = () => {
      if (rollJob === job) roll.value = { step: 'naming', done: total - strangers(), total };
    };
    progress();
    await api.profiles(
      todo,
      (found) => {
        learn(found);
        void profileCache.write(found);
        progress();
        if (performance.now() - drawn > 1200) {
          drawn = performance.now();
          publish();
        }
      },
      (ids) => {
        const lost = new Set(ids);
        failed += lost.size;
        people = people.map((p) => (lost.has(p.id) ? { ...p, failed: true } : p));
      },
    );
    batch(() => {
      publish();
      line.value = 0;
      roll.value = { step: 'done', failed };
    });
    return null;
  } catch (e) {
    if (rollJob !== job && rollJob !== null) return null;
    const cancelled = job.signal.aborted;
    // Keep whoever was recognised before things stopped.
    if (sky.value.id === target.id || sky.value.fullName === target.fullName) {
      batch(() => {
        const history = historyOf(people, target.history);
        const span = todayIndex(history) + 1;
        sky.value = { ...sky.value, people, history, span, facts: factsOf(history, span - 1) ?? target.facts };
        roll.value = people.length ? { step: 'paused', left: strangers() } : { step: 'idle' };
      });
    }
    return cancelled ? null : explain(e, target.fullName);
  } finally {
    if (rollJob === job) rollJob = null;
  }
}
