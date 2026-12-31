import { DAY, trim, type StarHistory } from './history';

export interface Profile {
  name: string | null;
  company: string | null;
  location: string | null;
  followers: number;
  /** Stars over all public, non-fork repositories the person owns. */
  stars: number;
  topRepo: { name: string; stars: number } | null;
}

export interface Person {
  id: string;
  login: string;
  avatarUrl: string;
  /** Unix seconds. */
  starredAt: number;
  profile: Profile | null;
  /** The lookup was tried and did not succeed. */
  failed: boolean;
}

/** Like stellar magnitude: 1 is brightest. 5 is everyone else. */
export type Magnitude = 1 | 2 | 3 | 4 | 5;

export const reach = (p: Profile) => Math.max(p.stars, p.followers);

/** Own stars or followers, whichever is higher: maintainers of org projects often have only the latter. */
export function magnitudeOf(p: Profile): Magnitude {
  const r = reach(p);
  if (r >= 10_000) return 1;
  if (r >= 1_000) return 2;
  if (r >= 100) return 3;
  if (r >= 10) return 4;
  return 5;
}

export const profileUrl = (p: Person) => `https://github.com/${encodeURIComponent(p.login)}`;

export type SortKey = 'stars' | 'followers' | 'recent';

export function rank(people: Person[], key: SortKey): Person[] {
  const value = (p: Person) =>
    key === 'recent' ? p.starredAt : p.profile ? p.profile[key] : -1;
  return [...people].sort((a, b) => value(b) - value(a) || a.starredAt - b.starredAt);
}

export function countMagnitudes(people: Person[]): Record<Magnitude, number> {
  const out = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const p of people) if (p.profile) out[magnitudeOf(p.profile)]++;
  return out;
}

/** Exact star times beat GitHub's daily buckets once we know who is who. */
export function historyOf(people: Person[], publicHistory: StarHistory): StarHistory {
  if (people.length === 0) return publicHistory;
  const day = (t: number) => Math.floor(t / DAY);
  let first = Infinity;
  let last = day(publicHistory.start) + publicHistory.days.length - 1;
  for (const p of people) {
    first = Math.min(first, day(p.starredAt));
    last = Math.max(last, day(p.starredAt));
  }
  const days = new Array<number>(last - first + 1).fill(0);
  for (const p of people) days[day(p.starredAt) - first]!++;
  return trim({ start: first * DAY, days, total: 0 });
}
