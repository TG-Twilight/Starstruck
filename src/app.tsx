import { effect, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import wordmark from './assets/wordmark.png';
import { Chime } from './chime';
import { dayToDate, isoDay } from './core/history';
import { magnitudeOf } from './core/people';
import { clock, date, lang, num, setLang, t } from './i18n';
import { Stage, type Hover } from './sky/stage';
import {
  callRoll,
  drawable,
  followUrl,
  goHome,
  line,
  located,
  mode,
  named,
  panel,
  posterOpen,
  replays,
  roll,
  scene,
  sky,
  stopRoll,
  token,
  tokenOpen,
} from './store';
import { currentPin, Records, Roster } from './ui/panels';
import { PosterDialog } from './ui/poster';
import { Speech } from './ui/speech';
import { Title } from './ui/title';
import { TokenDialog } from './ui/token';

const chime = new Chime();

function Tooltip({ at }: { at: Hover }) {
  const c = t.value;
  const flip = at.x > innerWidth - 280;
  const below = at.y < 150;
  const f = at.person?.profile;
  return (
    <div
      class="tip frame"
      role="status"
      style={{
        transform: `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(${flip ? 'calc(-100% - 16px)' : '16px'}, ${below ? '12px' : 'calc(-100% - 12px)'})`,
      }}
    >
      {at.bin && (
        <>
          <b>{at.bin.count ? c.stars(num(at.bin.count)) : c.nothing}</b>
          <span>
            {date(at.bin.from)}
            {at.bin.to > at.bin.from && ` – ${date(at.bin.to)}`}
          </span>
        </>
      )}
      {at.person && f && (
        <>
          <b>{f.name || at.person.login}</b>
          <span>
            {c.list.magnitude[magnitudeOf(f)]} · {num(f.stars)} Star · {num(f.followers)} {c.list.byFollowers}
          </span>
          {f.topRepo && <span>{f.topRepo.name}</span>}
          <span>{date(new Date(at.person.starredAt * 1000))}</span>
        </>
      )}
    </div>
  );
}

function RollStatus() {
  const c = t.value.roll;
  const r = roll.value;
  if (tokenOpen.value || r.step === 'idle' || r.step === 'done') return null;
  const text =
    r.step === 'listing'
      ? c.listing(num(r.found))
      : r.step === 'naming'
        ? c.naming(num(r.done), num(r.total))
        : r.step === 'waiting'
          ? c.waiting(clock(r.until))
          : c.paused(num(r.left));
  return (
    <div class="roll" role="status">
      <span>{text}</span>
      {r.step === 'naming' && <progress value={r.done} max={r.total} />}
      {r.step === 'paused' ? (
        <button class="btn small" onClick={() => (token.value ? void callRoll() : (tokenOpen.value = true))}>
          {c.resume}
        </button>
      ) : (
        <button class="btn small" onClick={stopRoll}>
          {c.stop}
        </button>
      )}
    </div>
  );
}

export function App() {
  const c = t.value;
  const root = useRef<HTMLDivElement>(null);
  const skyCanvas = useRef<HTMLCanvasElement>(null);
  const groundCanvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const hover = useSignal<Hover | null>(null);
  const clockwork = useSignal({ day: 0, lit: 0, playing: false });
  const sound = useSignal(false);

  useEffect(() => {
    let live: Stage;
    try {
      live = new Stage(root.current!, skyCanvas.current!, groundCanvas.current!, overlay.current!, {
        hover: (h) => (hover.value = h),
        tick: (day, lit, playing) => (clockwork.value = { day, lit, playing }),
        note: (n, max) => scene.value === 'sky' && chime.note(n, max),
      });
    } catch {
      drawable.value = false;
      followUrl();
      return;
    }
    stage.current = live;
    let seen = -1;
    const stops = [
      effect(() => live.setScene(scene.value)),
      effect(() => {
        const { history, span, people } = sky.value;
        const replay = replays.value !== seen;
        seen = replays.value;
        live.show({ history, span, people }, { replay });
      }),
      effect(() => live.setMode(mode.value)),
      effect(() => live.setInset(panel.value && innerWidth >= 1000 ? 484 : 0)),
      effect(() => live.pin(scene.value === 'sky' && !clockwork.value.playing ? currentPin() : null)),
    ];
    followUrl();
    addEventListener('popstate', followUrl);
    return () => {
      for (const stop of stops) stop();
      removeEventListener('popstate', followUrl);
      live.dispose();
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang.value === 'zh' ? 'zh-CN' : 'en';
    document.title = scene.value === 'sky' ? `${sky.value.fullName} · Starstruck` : 'Starstruck';
  }, [lang.value, scene.value, sky.value.fullName]);

  const s = sky.value;
  const inSky = scene.value === 'sky';
  const { playing, lit, day } = clockwork.value;
  const unit = s.span >= 700 ? 'year' : s.span >= 180 ? 'quarter' : s.span >= 50 ? 'month' : 'week';
  const column = s.span <= 120 ? 1 : s.span <= 2200 ? 7 : 28;

  return (
    <>
      <div
        class={`stage ${scene.value} ${mode.value}`}
        ref={root}
        tabIndex={inSky ? 0 : -1}
        role="img"
        aria-label={c.stageLabel(s.fullName, num(s.facts.total))}
      >
        <canvas ref={skyCanvas} />
        <canvas ref={groundCanvas} class="ground" />
        <div class="overlay" ref={overlay} />
        {inSky && hover.value && <Tooltip at={hover.value} />}
      </div>

      {!inSky && <Title />}

      {inSky && (
        <main class={panel.value ? 'hud with-drawer' : 'hud'}>
          <div class="hud-id">
            <a
              class="mark"
              href="/"
              aria-label={c.home}
              onClick={(e) => {
                e.preventDefault();
                goHome();
              }}
            >
              <img src={wordmark} alt="Starstruck" width={465} height={53} />
            </a>
            <h1>
              <a href={`https://github.com/${s.fullName}`} target="_blank" rel="noreferrer">
                {s.fullName}
              </a>
            </h1>
            <p class="count pixel">
              {num(playing ? lit : s.facts.total)}
              <small>{playing ? isoDay(dayToDate(s.history, day)) : 'Star'}</small>
            </p>
            {!drawable.value && <p class="bad">{c.err.webgl}</p>}
          </div>

          <nav class="tools">
            <div class="switch" role="group">
              <button aria-pressed={mode.value === 'galaxy'} onClick={() => (mode.value = 'galaxy')}>
                {c.galaxy}
              </button>
              <button aria-pressed={mode.value === 'skyline'} onClick={() => (mode.value = 'skyline')}>
                {c.skyline}
              </button>
            </div>
            <button
              onClick={() => {
                if (playing) return stage.current?.skip();
                line.value = 0;
                located.value = null;
                stage.current?.replay();
              }}
            >
              {playing ? c.skip : c.replay}
            </button>
            <button aria-pressed={sound.value} onClick={() => (sound.value = chime.toggle())}>
              {c.sound}
            </button>
            <button aria-pressed={panel.value === 'records'} onClick={() => (panel.value = panel.value === 'records' ? null : 'records')}>
              {c.records}
            </button>
            {named.value && (
              <button aria-pressed={panel.value === 'roster'} onClick={() => (panel.value = panel.value === 'roster' ? null : 'roster')}>
                {c.roster}
              </button>
            )}
            {drawable.value && <button onClick={() => (posterOpen.value = true)}>{c.poster}</button>}
            {!named.value && (
              <button class="hot" onClick={() => (tokenOpen.value = true)}>
                {c.light}
              </button>
            )}
          </nav>

          <p class="legend">
            {c.oneDot}
            <span aria-hidden="true"> · </span>
            {mode.value === 'galaxy' ? c.perTurn[unit] : c.perColumn(column)}
          </p>

          <RollStatus />
          {!playing && !(panel.value && innerWidth < 700) && <Speech />}
          {panel.value === 'records' && <Records />}
          {panel.value === 'roster' && <Roster />}
        </main>
      )}

      <button class="lang" onClick={() => setLang(lang.value === 'zh' ? 'en' : 'zh')}>
        {c.langSwitch}
      </button>

      {tokenOpen.value && <TokenDialog />}
      {posterOpen.value && <PosterDialog />}
    </>
  );
}
