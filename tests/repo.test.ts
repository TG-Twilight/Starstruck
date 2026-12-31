import { describe, expect, it } from 'vitest';
import { parseRepo } from '../src/core/repo';

describe('parseRepo', () => {
  const ok = { owner: 'TG-Twilight', name: 'Starstruck' };
  it.each([
    'TG-Twilight/Starstruck',
    '  TG-Twilight/Starstruck/ ',
    '/TG-Twilight/Starstruck',
    'github.com/TG-Twilight/Starstruck',
    'https://github.com/TG-Twilight/Starstruck',
    'https://www.github.com/TG-Twilight/Starstruck/tree/main/src?x=1#readme',
    'https://github.com/TG-Twilight/Starstruck.git',
    'git@github.com:TG-Twilight/Starstruck.git',
  ])('reads %s', (input) => expect(parseRepo(input)).toEqual(ok));

  it('keeps dots inside repository names', () => {
    expect(parseRepo('vuejs/vue.js')).toEqual({ owner: 'vuejs', name: 'vue.js' });
  });

  it.each(['', 'Starstruck', 'a b/c', '-bad/x', 'a--b/x', 'owner/..', 'owner/na me', 'https://gitlab.com/a/b'])(
    'rejects %j',
    (input) => expect(parseRepo(input)).toBeNull(),
  );
});
