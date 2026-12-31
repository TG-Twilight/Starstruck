import { describe, expect, it } from 'vitest';
import { byMonth, DAY, dayToDate, factsOf, isoDay, toHistory, todayIndex, trim } from '../src/core/history';
import snapshot from '../src/data/awavenue.json';

const WEEK = 7 * DAY;
const sunday = Date.UTC(2025, 5, 1) / 1000;

describe('toHistory', () => {
  it('orders weeks, fills gaps with zeros and drops the lead-in', () => {
    const h = toHistory([
      { week: sunday + 2 * WEEK, total: 3, days: [0, 0, 3, 0, 0, 0, 0] },
      { week: sunday, total: 2, days: [0, 0, 0, 0, 1, 1, 0] },
    ]);
    expect(h.start).toBe(sunday + 4 * DAY);
    expect(h.total).toBe(5);
    expect(h.days).toHaveLength(21 - 4);
    expect(h.days[0]).toBe(1);
    expect(h.days[12]).toBe(3);
  });

  it('survives a repository without stars', () => {
    expect(toHistory([]).total).toBe(0);
    const empty = toHistory([{ week: sunday, total: 0, days: [0, 0, 0, 0, 0, 0, 0] }]);
    expect(factsOf(empty)).toBeNull();
  });
});

describe('factsOf', () => {
  it('matches the real AWAvenue-Ads-Rule history', () => {
    const h = trim({ start: snapshot.start, days: snapshot.days, total: 0 });
    const today = todayIndex(h, Date.parse('2026-12-31T00:00:00Z'));
    const f = factsOf(h, today)!;
    expect(f.total).toBe(snapshot.stars);
    expect(isoDay(dayToDate(h, 0))).toBe('2023-03-03');
    expect(isoDay(dayToDate(h, f.peakDay))).toBe('2026-12-27');
    expect(f.peakCount).toBe(364);
    expect(f.milestones.map((m) => m.count)).toEqual([100, 500, 1000, 5000]);
    expect(byMonth(h, today).at(-1)).toMatchObject({ month: '2026-12', total: 7711 });
  });

  it('finds streaks, silences and the half-way night', () => {
    const f = factsOf({ start: sunday, days: [1, 1, 1, 0, 0, 0, 0, 1, 2, 4], total: 10 })!;
    expect(f.streak).toEqual({ from: 0, to: 2, length: 3 });
    expect(f.silence).toEqual({ from: 3, to: 6, length: 4 });
    expect(f.halfLife).toBe(2);
  });

  it('does not count the unfinished week as silence', () => {
    const f = factsOf({ start: sunday, days: [1, 0, 1, 0, 0, 0, 0], total: 2 }, 2)!;
    expect(f.silence.length).toBe(1);
  });

  it('counts one shower per burst, not one per day', () => {
    const days = new Array<number>(100).fill(1);
    days[40] = 50;
    days[41] = 40;
    days[80] = 60;
    expect(factsOf({ start: sunday, days, total: 0 + days.reduce((a, b) => a + b) })!.showers).toEqual([80, 40]);
    expect(factsOf({ start: sunday, days, total: 0 + days.reduce((a, b) => a + b) }, 50)!.showers).toEqual([40]);
  });

  it('clamps todayIndex to 0 when the local clock is behind the first star', () => {
    const h = { start: sunday, days: [1, 2, 3], total: 6 };
    expect(todayIndex(h, (sunday - DAY) * 1000)).toBe(0);
    expect(byMonth(h, todayIndex(h, (sunday - DAY) * 1000))).toHaveLength(1);
  });
});
