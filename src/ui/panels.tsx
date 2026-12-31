import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { toCsv, toJson, toXlsx } from '../core/export';
import { byMonth, dayToDate } from '../core/history';
import { countMagnitudes, magnitudeOf, profileUrl, rank, type Magnitude, type SortKey } from '../core/people';
import { date, lang, num, t } from '../i18n';
import { callRoll, line, located, mode, panel, roll, sky, story, truncated } from '../store';
import { brags } from '../story';
import { save } from './save';

function Drawer({ title, children }: { title: string; children: ComponentChildren }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => before?.focus?.();
  }, []);
  return (
    <aside
      class="drawer frame"
      ref={ref}
      tabIndex={-1}
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key === 'Escape') panel.value = null;
      }}
    >
      <header>
        <h2 class="pixel">{title}</h2>
        <button class="btn small" onClick={() => (panel.value = null)}>
          {t.value.close}
        </button>
      </header>
      <div class="drawer-body">{children}</div>
    </aside>
  );
}

export function Records() {
  const c = t.value;
  const { history: h, facts: f, span } = sky.value;
  const day = (i: number) => date(dayToDate(h, i));
  const months = useMemo(() => byMonth(h, span - 1).reverse(), [h, span]);
  const rows: [string, string, string?][] = [
    [c.facts.total, num(f.total)],
    [c.facts.first, day(0)],
    [c.facts.peak, `+${num(f.peakCount)}`, day(f.peakDay)],
    [c.facts.streak, c.facts.days(num(f.streak.length)), `${day(f.streak.from)} – ${day(f.streak.to)}`],
    [
      c.facts.silence,
      c.facts.days(num(f.silence.length)),
      f.silence.length ? `${day(f.silence.from)} – ${day(f.silence.to)}` : undefined,
    ],
    [c.facts.half, c.facts.days(num(f.halfLife))],
    [c.facts.showers, c.facts.times(f.showers.length), f.showers.slice(0, 3).map(day).join(lang.value === 'zh' ? '、' : '; ')],
  ];
  return (
    <Drawer title={c.records}>
      <dl class="facts">
        {rows.map(([k, v, more]) => (
          <div>
            <dt>{k}</dt>
            <dd>
              <b>{v}</b>
              {more && <small>{more}</small>}
            </dd>
          </div>
        ))}
      </dl>
      <p class="fine">{c.facts.showersRule}</p>
      {f.milestones.length > 0 && (
        <>
          <h3>{c.facts.milestones}</h3>
          <ol class="milestones">
            {f.milestones.map((m) => (
              <li>
                <b>{num(m.count)}</b> <span>{day(m.day)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      <h3>{c.facts.monthly}</h3>
      <table class="months">
        <thead>
          <tr>
            <th scope="col">{c.facts.month}</th>
            <th scope="col">{c.facts.added}</th>
            <th scope="col">{c.facts.running}</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr>
              <th scope="row">{m.month}</th>
              <td>{num(m.stars)}</td>
              <td>{num(m.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="fine">{c.facts.source}</p>
    </Drawer>
  );
}

const MAGNITUDES: Magnitude[] = [1, 2, 3, 4, 5];
const PAGE = 60;

function Brag({ text }: { text: string }) {
  const c = t.value;
  const done = useSignal(false);
  return (
    <li>
      <q>{text}</q>
      <button
        class="btn small"
        onClick={() =>
          void navigator.clipboard.writeText(text).then(() => {
            done.value = true;
            setTimeout(() => (done.value = false), 1600);
          })
        }
      >
        {done.value ? c.list.copied : c.list.copy}
      </button>
    </li>
  );
}

export function Roster() {
  const c = t.value;
  const { people, fullName } = sky.value;
  const only = useSignal<Magnitude | 0>(0);
  const query = useSignal('');
  const sort = useSignal<SortKey>('stars');
  const limit = useSignal(PAGE);

  const counts = useMemo(() => countMagnitudes(people), [people]);
  const ranked = useMemo(() => rank(people, sort.value), [people, sort.value]);
  const q = query.value.trim().toLowerCase();
  const shown = ranked.filter(
    (p) =>
      (only.value === 0 || (p.profile && magnitudeOf(p.profile) === only.value)) &&
      (!q ||
        [p.login, p.profile?.name, p.profile?.company, p.profile?.location, p.profile?.topRepo?.name].some((v) =>
          v?.toLowerCase().includes(q),
        )),
  );
  const quotes = brags(fullName, people, lang.value);
  const file = fullName.replace('/', '_') + '_Starstruck';
  const failed = people.filter((p) => p.failed).length;

  return (
    <Drawer title={c.roster}>
      {quotes.length > 0 && (
        <section class="brag">
          <h3>{c.list.brag}</h3>
          <ul>
            {quotes.map((text) => (
              <Brag text={text} />
            ))}
          </ul>
        </section>
      )}
      <div class="filters">
        <div class="chips" role="group">
          <button aria-pressed={only.value === 0} onClick={() => (only.value = 0)}>
            {c.list.all} <b>{num(people.length)}</b>
          </button>
          {MAGNITUDES.map((m) => (
            <button
              class={`mag${m}`}
              aria-pressed={only.value === m}
              disabled={!counts[m]}
              onClick={() => (only.value = only.value === m ? 0 : m)}
            >
              {c.list.magnitude[m]} <b>{num(counts[m])}</b>
            </button>
          ))}
        </div>
        <div class="seek">
          <input
            type="search"
            aria-label={c.list.search}
            placeholder={c.list.search}
            value={query.value}
            onInput={(e) => (query.value = e.currentTarget.value)}
          />
          <select
            aria-label={c.list.sort}
            value={sort.value}
            onChange={(e) => (sort.value = e.currentTarget.value as SortKey)}
          >
            <option value="stars">{c.list.byStars}</option>
            <option value="followers">{c.list.byFollowers}</option>
            <option value="recent">{c.list.byRecent}</option>
          </select>
        </div>
      </div>
      <p class="fine">{c.list.rule}</p>
      {truncated.value && <p class="fine">{c.roll.truncated}</p>}
      {failed > 0 && roll.value.step === 'done' && (
        <p class="fine warn">
          {c.roll.failed(num(failed))}{' '}
          <button class="link" onClick={() => void callRoll()}>
            {c.roll.retry}
          </button>
        </p>
      )}
      <table class="people">
        <thead>
          <tr>
            <th scope="col">{c.list.person}</th>
            <th scope="col" class="n">
              {c.list.byStars}
            </th>
            <th scope="col" class="n">
              {c.list.byFollowers}
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.slice(0, limit.value).map((p) => {
            const f = p.profile;
            const m = f ? magnitudeOf(f) : 5;
            return (
              <tr key={p.id} class={`mag${m}`}>
                <th scope="row">
                  <button
                    class="find"
                    aria-label={c.list.locate(p.login)}
                    title={c.list.locate(p.login)}
                    onClick={() => {
                      located.value = p;
                      if (matchMedia('(max-width: 700px)').matches) panel.value = null;
                    }}
                  >
                    <img src={`${p.avatarUrl}${p.avatarUrl.includes('?') ? '&' : '?'}s=72`} alt="" width={36} height={36} loading="lazy" />
                  </button>
                  <span class="who">
                    <a href={profileUrl(p)} target="_blank" rel="noreferrer">
                      {f?.name || p.login}
                    </a>
                    <small>
                      {f?.topRepo ? (
                        <a href={`https://github.com/${f.topRepo.name}`} target="_blank" rel="noreferrer">
                          {f.topRepo.name.startsWith(`${p.login}/`) ? f.topRepo.name : `@${p.login} · ${f.topRepo.name}`}
                        </a>
                      ) : (
                        `@${p.login}`
                      )}
                    </small>
                  </span>
                </th>
                {f ? (
                  <>
                    <td class="n">{num(f.stars)}</td>
                    <td class="n">{num(f.followers)}</td>
                  </>
                ) : (
                  <td class="n" colSpan={2}>
                    {p.failed ? c.list.failed : c.list.pending}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {shown.length === 0 && <p class="fine">{c.list.none}</p>}
      {shown.length > limit.value && (
        <button class="btn wide" onClick={() => (limit.value += PAGE)}>
          {c.list.more(num(Math.min(PAGE, shown.length - limit.value)))}
        </button>
      )}
      <footer class="exports">
        <span>{c.list.export}</span>
        <button class="btn small" onClick={() => save(`${file}.xlsx`, toXlsx(shown), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}>
          Excel
        </button>
        <button class="btn small" onClick={() => save(`${file}.csv`, toCsv(shown), 'text/csv;charset=utf-8')}>
          CSV
        </button>
        <button class="btn small" onClick={() => save(`${file}.json`, toJson(fullName, shown), 'application/json')}>
          JSON
        </button>
      </footer>
    </Drawer>
  );
}

/** What the stage should single out right now. */
export function currentPin() {
  const { history, span } = sky.value;
  const who = located.value;
  if (who) {
    const at = (who.starredAt - history.start) / 86_400;
    return { from: at - 1e-4, to: at + 1e-4, text: `@${who.login}` };
  }
  const pin = story.value[Math.min(story.value.length - 1, line.value)]?.pin;
  if (!pin) return null;
  // The first-star line lights a sliver of the spiral; as a bar it needs a whole column.
  return mode.value === 'skyline' ? { ...pin, to: Math.min(span, Math.max(pin.to, pin.from + 1)) } : pin;
}
