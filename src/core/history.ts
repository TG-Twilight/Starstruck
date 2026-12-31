export const DAY = 86_400;
const WEEK = 7 * DAY;

/** One week as returned by GET /repos/{owner}/{repo}/stargazers/history. */
export interface HistoryWeek {
  week: number;
  total: number;
  days: number[];
}

/** A gap-free run of daily star counts, oldest first. */
export interface StarHistory {
  /** Unix seconds of day 0. */
  start: number;
  days: number[];
  total: number;
}

/** GitHub sends newest first; weeks missing from the response count as zero. */
export function toHistory(weeks: HistoryWeek[]): StarHistory {
  if (weeks.length === 0) return { start: 0, days: [], total: 0 };
  let first = Infinity;
  let last = -Infinity;
  for (const w of weeks) {
    first = Math.min(first, w.week);
    last = Math.max(last, w.week);
  }
  const days = new Array<number>((Math.round((last - first) / WEEK) + 1) * 7).fill(0);
  for (const w of weeks) {
    const at = Math.round((w.week - first) / WEEK) * 7;
    for (let i = 0; i < 7; i++) days[at + i] = w.days[i] ?? 0;
  }
  return trim({ start: first, days, total: 0 });
}

/** Drops the empty days before the first star and totals the rest. */
export function trim(h: StarHistory): StarHistory {
  const from = h.days.findIndex((n) => n > 0);
  if (from < 0) return { start: h.start, days: [], total: 0 };
  const days = h.days.slice(from);
  return { start: h.start + from * DAY, days, total: days.reduce((a, b) => a + b, 0) };
}

export interface Facts {
  total: number;
  firstDay: number;
  /** Index into `days`, inclusive. */
  peakDay: number;
  peakCount: number;
  /** Peak night against the mean night. */
  peakRatio: number;
  /** Longest run of consecutive nights with at least one star. */
  streak: { from: number; to: number; length: number };
  /** Longest run of nights without any. */
  silence: { from: number; to: number; length: number };
  /** Nights that outshine their surroundings, brightest first. */
  showers: number[];
  /** Nights since which half of all stars arrived. */
  halfLife: number;
  milestones: { count: number; day: number }[];
}

function longestRun(days: number[], end: number, match: (n: number) => boolean) {
  let best = { from: 0, to: -1, length: 0 };
  let from = 0;
  for (let i = 0; i <= end; i++) {
    if (i < end && match(days[i]!)) continue;
    if (i - from > best.length) best = { from, to: i - 1, length: i - from };
    from = i + 1;
  }
  return best;
}

/** `today` is a day index: the current week is padded with future zeros by GitHub. */
export function factsOf(h: StarHistory, today = h.days.length - 1): Facts | null {
  const { days, total } = h;
  if (total === 0) return null;
  const end = Math.min(days.length, Math.max(today + 1, 1));

  let peakDay = 0;
  for (let i = 1; i < end; i++) if (days[i]! > days[peakDay]!) peakDay = i;
  const mean = total / end;

  const showers: number[] = [];
  const floor = Math.max(5, mean * 4);
  const ranked = days
    .slice(0, end)
    .map((n, i) => ({ n, i }))
    .filter((d) => d.n >= floor);
  ranked.sort((a, b) => b.n - a.n);
  for (const d of ranked) if (showers.every((s) => Math.abs(s - d.i) > 10)) showers.push(d.i);

  const milestones: Facts['milestones'] = [];
  const marks = [100, 500, 1000, 5000, 10_000, 50_000, 100_000, 200_000, 300_000, 400_000, 500_000];
  let running = 0;
  let next = marks.findIndex((m) => m <= total);
  let halfDay = end - 1;
  for (let i = 0; i < end; i++) {
    const before = running;
    running += days[i]!;
    if (before < total / 2 && running >= total / 2) halfDay = i;
    while (next >= 0 && next < marks.length && running >= marks[next]!) {
      milestones.push({ count: marks[next]!, day: i });
      next++;
    }
  }

  return {
    total,
    firstDay: h.start,
    peakDay,
    peakCount: days[peakDay]!,
    peakRatio: days[peakDay]! / mean,
    streak: longestRun(days, end, (n) => n > 0),
    silence: longestRun(days, end, (n) => n === 0),
    showers,
    halfLife: end - halfDay,
    milestones,
  };
}

export const dayToDate = (h: StarHistory, day: number) => new Date((h.start + day * DAY) * 1000);
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const todayIndex = (h: StarHistory, now = Date.now()) =>
  h.days.length === 0 ? -1 : Math.max(0, Math.min(h.days.length - 1, Math.floor((now / 1000 - h.start) / DAY)));

export interface MonthRow {
  month: string;
  stars: number;
  total: number;
}

export function byMonth(h: StarHistory, today = h.days.length - 1): MonthRow[] {
  const rows: MonthRow[] = [];
  let total = 0;
  for (let i = 0; i <= Math.min(today, h.days.length - 1); i++) {
    const month = isoDay(dayToDate(h, i)).slice(0, 7);
    total += h.days[i]!;
    const row = rows.at(-1);
    if (row?.month === month) {
      row.stars += h.days[i]!;
      row.total = total;
    } else rows.push({ month, stars: h.days[i]!, total });
  }
  return rows;
}
