import { describe, expect, it } from 'vitest';
import { DAY, factsOf, trim } from '../src/core/history';
import { historyOf, type Person } from '../src/core/people';
import chars from '../src/assets/fusion-pixel.chars.txt?raw';
import snapshot from '../src/data/awavenue.json';
import { copies } from '../src/i18n';
import { binsFor, layoutSky, periodFor, STRIDE } from '../src/sky/layout';
import { brags, storyOf, storyOfPeople } from '../src/story';

const h = trim({ start: snapshot.start, days: snapshot.days, total: 0 });
const span = 1400;

const crowd: Person[] = h.days.flatMap((n, day) =>
  Array.from({ length: n }, (_, k) => ({
    id: `${day}-${k}`,
    login: `u${day}-${k}`,
    avatarUrl: '',
    starredAt: h.start + day * DAY + k,
    failed: false,
    profile: { name: null, company: null, location: null, followers: 0, stars: day === 0 && k === 0 ? 50_000 : 1, topRepo: null },
  })),
);

describe('layoutSky', () => {
  const sky = layoutSky(h, span);

  it('draws exactly one light per star', () => {
    expect(sky.count).toBe(7711);
    expect(sky.points).toBeGreaterThan(sky.count);
    expect(sky.data).toHaveLength(sky.points * STRIDE);
    expect(sky.data.every(Number.isFinite)).toBe(true);
  });

  it('keeps every star inside the plot and in order of arrival', () => {
    let birth = 0;
    for (let i = 0; i < sky.count; i++) {
      const [sx, sy, b] = sky.data.slice(i * STRIDE + 3, i * STRIDE + 6) as unknown as [number, number, number];
      expect(sx >= 0 && sx <= 1 && sy > 0 && sy <= 1).toBe(true);
      expect(Math.floor(b * span + 1e-3)).toBeGreaterThanOrEqual(Math.floor(birth * span - 1e-3));
      birth = b;
    }
  });

  it('makes notable people the biggest lights', () => {
    const named = layoutSky(historyOf(crowd, h), span, crowd);
    expect(named.count).toBe(7711);
    expect(named.data[7]).toBe(13);
    expect(named.data[STRIDE + 7]).toBe(1);
  });

  it('copes with a day-old repository and with a quarter of a million stars', () => {
    expect(layoutSky({ start: 0, days: [1], total: 1 }, 1).data.every(Number.isFinite)).toBe(true);
    const days = Array.from({ length: 5600 }, (_, i) => 30 + (i % 31));
    const big = layoutSky({ start: 0, days, total: 0 }, days.length);
    expect(big.count).toBeGreaterThan(250_000);
    expect(big.bins.counts.length).toBeLessThan(260);
  });

  it('bins without losing stars', () => {
    for (const s of [90, 1400]) {
      const want = h.days.slice(0, s).reduce((a, b) => a + b, 0);
      expect(binsFor(h.days, s).counts.reduce((a, b) => a + b, 0)).toBe(want);
    }
    expect([10, 60, 300, 1400].map((d) => periodFor(d).unit)).toEqual(['week', 'month', 'quarter', 'year']);
  });
});

describe('story', () => {
  const facts = factsOf(h, span - 1)!;

  it.each(['zh', 'en'] as const)('has something to say in %s', (lang) => {
    const lines = storyOf(h, facts, span, lang);
    expect(lines.length).toBeGreaterThan(4);
    expect(lines.at(-1)!.invite).toBe(true);
    expect(lines.map((l) => l.text).join()).not.toMatch(/undefined|NaN|Infinity/);
  });

  it('spots the celebrity and brags about it', () => {
    expect(storyOfPeople(h, crowd, 'zh')[1]!.text).toContain('@u0-0');
    expect(brags('o/r', crowd, 'en')[0]).toContain('50,000');
  });
});

it('the pixel font covers every character in the interface', () => {
  const have = new Set(chars);
  const walk = (v: unknown): string =>
    typeof v === 'string' ? v : typeof v === 'function' ? String(v) : v && typeof v === 'object' ? Object.values(v).map(walk).join('') : '';
  const missing = [...new Set(walk(copies))].filter((c) => c > ' ' && !have.has(c));
  expect(missing, 'run `npm run font`').toEqual([]);
});
