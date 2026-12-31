import { dayToDate, type Facts, type StarHistory } from './core/history';
import { countMagnitudes, rank, reach, type Person } from './core/people';
import { copies, date, num, type Lang } from './i18n';

export interface Line {
  text: string;
  /** Nights the line is about, and the label to hang on them. */
  pin?: { from: number; to: number; text: string };
  /** Offers to identify the stars. */
  invite?: boolean;
}

/** What the person on the hill has to say about this particular sky. */
export function storyOf(h: StarHistory, f: Facts, span: number, lang: Lang, capturedAt?: Date): Line[] {
  const s = copies[lang].say;
  const day = (i: number) => date(dayToDate(h, i), lang);
  const lines: Line[] = [
    { text: f.total < 100 ? s.few(num(f.total)) : s.total(num(f.total), num(span)) },
    { text: s.first(day(0)), pin: { from: 0, to: Math.max(1, span * 0.004), text: day(0) } },
  ];
  if (f.peakCount >= 5 && f.peakRatio >= 3) {
    lines.push({
      text: s.peak(day(f.peakDay), num(f.peakCount), num(f.peakRatio)),
      pin: { from: f.peakDay, to: f.peakDay + 1, text: `${day(f.peakDay)}  +${num(f.peakCount)}` },
    });
  }
  if (f.showers.length >= 2) lines.push({ text: s.showers(f.showers.length) });
  if (f.streak.length >= 7) {
    lines.push({
      text: s.streak(num(f.streak.length), day(f.streak.from)),
      pin: { from: f.streak.from, to: f.streak.to + 1, text: copies[lang].facts.days(num(f.streak.length)) },
    });
  }
  if (f.silence.length >= 14) lines.push({ text: s.silence(num(f.silence.length)) });
  if (f.halfLife < span * 0.35) lines.push({ text: s.recent(num(f.halfLife)) });
  else if (f.halfLife > span * 0.65) lines.push({ text: s.early(num(span - f.halfLife + 1)) });
  if (capturedAt) lines[0]!.text += s.snapshot(date(capturedAt, lang));
  lines.push({ text: s.who, invite: true });
  return lines;
}

/** The part everybody came for. */
export function storyOfPeople(h: StarHistory, people: Person[], lang: Lang): Line[] {
  const s = copies[lang].say;
  const count = countMagnitudes(people);
  const lines: Line[] = [
    { text: count[1] + count[2] > 0 ? s.crowd(num(count[1]), num(count[2])) : s.crowdNone },
  ];
  const top = people
    .filter((p) => p.profile && reach(p.profile) >= 100)
    .sort((a, b) => reach(b.profile!) - reach(a.profile!))
    .slice(0, 3);
  for (const p of top) {
    const f = p.profile!;
    const who = f.name ? `${f.name} (@${p.login})` : `@${p.login}`;
    const at = (p.starredAt - h.start) / 86_400;
    lines.push({
      text:
        (f.stars >= f.followers ? s.celeb(who, num(f.stars)) : s.celebFans(who, num(f.followers))) +
        (f.topRepo ? s.work(f.topRepo.name) : ''),
      pin: { from: at - 1e-4, to: at + 1e-4, text: `@${p.login}` },
    });
  }
  return lines;
}

/** Ready-made lines for papers, slides and group chats. */
export function brags(repo: string, people: Person[], lang: Lang): string[] {
  const c = copies[lang].list;
  const count = countMagnitudes(people);
  const out: string[] = [];
  const best = rank(people, 'stars')[0];
  if (best?.profile && best.profile.stars >= 100) {
    out.push(c.bragName(repo, best.profile.name || best.login, num(best.profile.stars)));
  }
  if (count[1] + count[2] > 0) out.push(c.bragCount(repo, num(count[1] + count[2])));
  const sum = people.reduce((n, p) => n + (p.profile?.stars ?? 0), 0);
  if (sum >= 1000) out.push(c.bragTotal(num(sum)));
  return out;
}
