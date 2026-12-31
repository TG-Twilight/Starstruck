import type { StarHistory } from '../core/history';
import { DAY } from '../core/history';
import { magnitudeOf, type Person } from '../core/people';

/** gx gy gz · sx sy · birth · seed size hot */
export const STRIDE = 9;
const TAU = Math.PI * 2;
const INNER = 0.14;

export interface Period {
  days: number;
  unit: 'year' | 'quarter' | 'month' | 'week';
}

export interface Bins {
  /** Days per column. */
  width: number;
  counts: number[];
  max: number;
}

export interface SkyLayout {
  data: Float32Array;
  /** Particles that are stars. They come first in `data`. */
  count: number;
  /** Everything to draw: the stars, then the thread of time they hang on. */
  points: number;
  /** Nights shown, i.e. birth 0..1 maps to day 0..span. */
  span: number;
  period: Period;
  bins: Bins;
}

/** One turn of the spiral. Young repositories get a shorter one so they still form a spiral. */
export function periodFor(span: number): Period {
  if (span >= 700) return { days: 365.2425, unit: 'year' };
  if (span >= 180) return { days: 91.31, unit: 'quarter' };
  if (span >= 50) return { days: 30.44, unit: 'month' };
  return { days: 7, unit: 'week' };
}

export function binsFor(days: number[], span: number): Bins {
  const width = span <= 120 ? 1 : span <= 2200 ? 7 : 28;
  const counts = new Array<number>(Math.ceil(span / width)).fill(0);
  for (let i = 0; i < span; i++) counts[Math.floor(i / width)]! += days[i] ?? 0;
  return { width, counts, max: Math.max(1, ...counts) };
}

/** Centre of the spiral arm at a (fractional) day. */
export function spiralAt(day: number, span: number, period: Period) {
  const r = INNER + (1 - INNER) * (day / span);
  const a = (day / period.days) * TAU - Math.PI / 2;
  return { x: r * Math.cos(a), z: r * Math.sin(a), r, a };
}

/** The spiral itself, faint, so nights without stars are visible as such. Unrolls into the baseline. */
function thread(span: number, period: Period, total: number): number[] {
  const out: number[] = [];
  // Among thousands of stars a hint is enough; the arms already show the way.
  const light = total < 150 ? 0.17 : total < 1500 ? 0.1 : 0.05;
  for (let day = 0; day < span; ) {
    const c = spiralAt(day, span, period);
    out.push(c.x, 0, c.z, day / span, 0, day / span, 0.5, 1, -light);
    day += (period.days / (TAU * c.r)) * (1 / 200);
  }
  return out;
}

function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sprite sizes thin out as the sky fills up, so 60 stars and 200,000 both read well. */
function anonymousSize(total: number, u: number): number {
  if (total < 150) return u < 0.12 ? 7 : u < 0.6 ? 5 : 3;
  if (total < 1500) return u < 0.04 ? 7 : u < 0.2 ? 5 : 3;
  if (total < 20_000) return u < 0.01 ? 5 : u < 0.08 ? 3 : 1;
  return u < 0.004 ? 3 : 1;
}

const NAMED = {
  1: { size: 13, hot: 1 },
  2: { size: 9, hot: 0.6 },
  3: { size: 5, hot: 0 },
  4: { size: 3, hot: 0 },
  5: { size: 1, hot: 0 },
} as const;

/**
 * Turns nights into light: exactly one particle per star. With `people` (oldest first)
 * each particle is that person, sized by magnitude.
 */
export function layoutSky(h: StarHistory, span: number, people: Person[] = []): SkyLayout {
  const period = periodFor(span);
  const bins = binsFor(h.days, span);
  const turns = span / period.days;
  const pitch = (1 - INNER) / Math.max(turns, 1);
  const rand = mulberry32(h.total * 7919 + h.days.length);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(TAU * rand());

  const total = h.days.slice(0, span).reduce((a, b) => a + b, 0);
  const line = thread(span, period, total);
  const data = new Float32Array(total * STRIDE + line.length);
  data.set(line, total * STRIDE);
  // With few stars there is room to pull a busy night apart until each one is visible.
  const loose = total < 150 ? 2.6 : total < 1500 ? 1.5 : 1;
  const stacked = new Array<number>(bins.counts.length).fill(0);
  let o = 0;
  let nth = 0;

  for (let day = 0; day < span; day++) {
    const n = h.days[day]!;
    // A busy night swells into a cluster instead of a brighter dot.
    const spread = pitch * loose * Math.min(0.3, 0.1 + 0.075 * Math.log10(n + 1));
    for (let k = 0; k < n; k++, nth++) {
      const who = people[nth];
      const at = who ? (who.starredAt - h.start) / DAY : day + (k + rand()) / n;
      const c = spiralAt(at, span, period);
      const dr = gauss() * spread;
      const da = gauss() * spread;
      const bin = Math.floor(day / bins.width);
      const level = stacked[bin]!++;
      const inBin = (at - bin * bins.width) / bins.width;

      data[o] = c.x + dr * Math.cos(c.a) - da * Math.sin(c.a);
      data[o + 1] = gauss() * spread * 0.55;
      data[o + 2] = c.z + dr * Math.sin(c.a) + da * Math.cos(c.a);
      data[o + 3] = (bin + 0.12 + 0.76 * Math.min(1, Math.max(0, inBin))) / bins.counts.length;
      data[o + 4] = (level + 0.5) / bins.max;
      data[o + 5] = at / span;
      const u = rand();
      const look = who?.profile ? NAMED[magnitudeOf(who.profile)] : null;
      data[o + 6] = u;
      data[o + 7] = look ? look.size : who ? 1 : anonymousSize(total, u);
      data[o + 8] = look ? look.hot : 0;
      o += STRIDE;
    }
  }
  return { data, count: total, points: data.length / STRIDE, span, period, bins };
}
