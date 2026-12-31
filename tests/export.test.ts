import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { toCsv, toJson, toXlsx } from '../src/core/export';
import { magnitudeOf, rank, type Person } from '../src/core/people';

const person = (login: string, stars: number | null, name: string | null = null): Person => ({
  id: login,
  login,
  avatarUrl: '',
  starredAt: Date.UTC(2025, 0, 2) / 1000,
  failed: stars === null,
  profile:
    stars === null
      ? null
      : { name, company: null, location: null, followers: 3, stars, topRepo: { name: `${login}/x`, stars } },
});

describe('exports', () => {
  const people = [person('a', 12_000, '=HYPERLINK("http://evil")'), person('b', null)];

  it('defuses formulas in CSV', () => {
    const csv = toCsv([...people, person('c', 1, '  =1+1')]);
    expect(csv.startsWith('\uFEFFUsername,')).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv).toContain(`'  =1+1`);
  });

  it('marks failures and leaves their numbers blank', () => {
    expect(toCsv(people).split('\r\n')[2]).toBe('b,,,,,,,,,2025-01-02,https://github.com/b,failed');
    expect(JSON.parse(toJson('o/r', people)).stargazers[1]).toEqual({
      login: 'b',
      starredAt: '2025-01-02T00:00:00.000Z',
      failed: true,
    });
  });

  it('writes a workbook with escaped text and real numbers', () => {
    const files = unzipSync(toXlsx([person('a', 5, 'A & <B>\u0001\uD83D🧊')]));
    const sheet = strFromU8(files['xl/worksheets/sheet1.xml']!);
    expect(sheet).toContain('A &amp; &lt;B&gt;🧊</t>');
    expect(sheet).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
    expect(sheet).toContain('<c r="C2"><v>5</v></c>');
  });
});

describe('people', () => {
  it('ranks the unknown last, never as zero', () => {
    expect(rank([person('x', null), person('zero', 0), person('top', 9)], 'stars').map((p) => p.login)).toEqual(['top', 'zero', 'x']);
  });

  it('takes the higher of stars and followers for magnitude', () => {
    const p = person('a', 5).profile!;
    expect(magnitudeOf(p)).toBe(5);
    expect(magnitudeOf({ ...p, followers: 12_000 })).toBe(1);
    expect([10_000, 1000, 100, 10, 9].map((stars) => magnitudeOf({ ...p, stars }))).toEqual([1, 2, 3, 4, 5]);
  });
});
