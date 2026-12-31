import { dayToDate, isoDay, type StarHistory } from '../core/history';
import { magnitudeOf, reach, type Person } from '../core/people';
import { drawGround, GAZER_HEIGHT, hillAt } from './ground';
import { layoutSky, spiralAt, STRIDE, type SkyLayout } from './layout';
import { SkyRenderer, type View } from './renderer';

export type Mode = 'galaxy' | 'skyline';

export interface Sky {
  history: StarHistory;
  /** Nights to show. */
  span: number;
  /** Oldest first, one per star, or empty when nobody has been identified. */
  people: Person[];
}

export interface Hover {
  /** CSS pixels inside the stage. */
  x: number;
  y: number;
  bin?: { from: Date; to: Date; count: number };
  person?: Person;
}

export interface StageEvents {
  hover(h: Hover | null): void;
  /** Time-lapse position: nights elapsed and stars lit so far. */
  tick(day: number, lit: number, playing: boolean): void;
  /** A column of the time-lapse just filled with this many stars. */
  note(count: number, max: number): void;
}

const ease = (from: number, to: number, dt: number, speed: number) =>
  from + (to - from) * (1 - Math.exp(-dt * speed));

export class Stage {
  private readonly renderer: SkyRenderer;
  private readonly ground: CanvasRenderingContext2D;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly labels: HTMLElement[] = [];
  private readonly grid: HTMLElement[] = [];
  private readonly marker: HTMLElement;
  private sky: Sky | null = null;
  private layout: SkyLayout | null = null;
  private cumulative: number[] = [];
  private notable: number[] = [];
  private mode: Mode = 'galaxy';
  private scene: 'title' | 'sky' = 'title';
  private css = { w: 1, h: 1, scale: 3 };
  private size = { w: 1, h: 1 };
  private frame = 0;
  private last = 0;
  private lastTick = -1;
  private lastBin = -1;
  private playing = false;
  private pointer: { x: number; y: number } | null = null;
  private drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
  private readonly touches = new Map<number, { x: number; y: number }>();
  private pinch: { gap: number; zoom: number } | null = null;
  private cursor = -1;
  private pinned: { from: number; to: number; text: string } | null = null;
  private hoverBin = -1;
  private inset = 0;
  private readonly stop = new AbortController();
  private readonly target = { morph: 0, zoom: 1, pitch: 0.86, yaw: 0 };
  private readonly view: View = {
    yaw: 0.5,
    pitch: 0.86,
    zoom: 0.82,
    morph: 0,
    now: 0,
    pace: 8,
    time: 0,
    focus: { from: 0, to: 0, amount: 0 },
    center: [0, 0.1],
    fit: [0.6, 0.5],
    plot: [-0.8, -0.4, 1.6, 1],
  };

  constructor(
    private readonly root: HTMLElement,
    skyCanvas: HTMLCanvasElement,
    private readonly groundCanvas: HTMLCanvasElement,
    private readonly overlay: HTMLElement,
    private readonly on: StageEvents,
  ) {
    this.renderer = new SkyRenderer(skyCanvas);
    this.ground = groundCanvas.getContext('2d')!;
    this.marker = document.createElement('div');
    this.marker.className = 'marker';
    overlay.append(this.marker);

    const { signal } = this.stop;
    const sizes = new ResizeObserver(() => this.resize());
    sizes.observe(root);
    signal.addEventListener('abort', () => sizes.disconnect());
    root.addEventListener('pointerdown', (e) => this.down(e), { signal });
    root.addEventListener('pointermove', (e) => this.move(e), { signal });
    for (const type of ['pointerup', 'pointercancel'] as const) {
      root.addEventListener(type, (e) => this.up(e), { signal });
    }
    root.addEventListener('pointerleave', () => this.leave(), { signal });
    root.addEventListener('wheel', (e) => this.wheel(e), { signal, passive: false });
    root.addEventListener('keydown', (e) => this.key(e), { signal });
    root.addEventListener('blur', () => this.setCursor(-1), { signal });
    skyCanvas.addEventListener('webglcontextrestored', () => location.reload(), { signal });
    skyCanvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal });
    this.resize();
    this.frame = requestAnimationFrame((t) => this.loop(t));
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.stop.abort();
    this.renderer.dispose();
  }

  show(sky: Sky, { replay }: { replay: boolean }) {
    this.sky = sky;
    this.layout = layoutSky(sky.history, sky.span, sky.people);
    this.renderer.load(this.layout);
    let sum = 0;
    this.cumulative = sky.history.days.slice(0, sky.span).map((n) => (sum += n));
    this.notable = sky.people
      .map((p, i) => ({ i, p }))
      .filter(({ p }) => p.profile && magnitudeOf(p.profile) <= 2)
      .sort((a, b) => reach(b.p.profile!) - reach(a.p.profile!))
      .map(({ i }) => i);
    this.buildAxis();
    if (replay) this.replay();
  }

  replay() {
    this.setCursor(-1);
    this.pinned = null;
    this.lastBin = -1;
    this.lastTick = -1;
    const nights = this.sky?.span ?? 1;
    this.view.pace = Math.min(11, 4 + Math.log10(nights + 1) * 1.8);
    this.view.now = this.calm.matches ? 2 : -0.03;
    this.playing = true;
  }

  skip() {
    if (this.playing) this.view.now = Math.max(this.view.now, 1);
  }

  setMode(mode: Mode) {
    this.mode = mode;
    this.target.morph = mode === 'skyline' ? 1 : 0;
    this.leave();
  }

  setScene(scene: 'title' | 'sky') {
    this.scene = scene;
    this.target.zoom = 1;
    this.target.pitch = scene === 'title' ? 0.6 : 0.74;
    if (scene === 'title') this.setMode('galaxy');
  }

  /** Singles out a range of nights and labels it. */
  pin(range: { from: number; to: number; text: string } | null) {
    this.pinned = range;
  }

  /** Space on the right covered by a drawer, in CSS pixels. */
  setInset(px: number) {
    this.inset = px;
    this.buildAxis();
  }

  private birth(day: number) {
    return day / (this.sky?.span ?? 1);
  }

  // ── layout ────────────────────────────────────────────────────────────────

  private resize() {
    const box = this.root.getBoundingClientRect();
    const scale = box.width < 700 ? 2 : 3;
    this.css = { w: box.width, h: box.height, scale };
    this.size = { w: Math.max(1, Math.ceil(box.width / scale)), h: Math.max(1, Math.ceil(box.height / scale)) };
    this.renderer.resize(this.size.w, this.size.h);
    Object.assign(this.groundCanvas, { width: this.size.w, height: this.size.h });
    for (const c of [this.renderer.canvas as HTMLCanvasElement, this.groundCanvas]) {
      c.style.width = `${this.size.w * scale}px`;
      c.style.height = `${this.size.h * scale}px`;
    }
    this.buildAxis();
  }

  private get narrow() {
    return this.css.w < 700;
  }

  private get gazerX() {
    return Math.round(this.size.w * (this.narrow ? 0.16 : 0.115));
  }

  private get base() {
    const css = this.scene === 'title' ? (this.narrow ? 236 : 54) : this.narrow ? 176 : 84;
    return Math.round(css / this.css.scale);
  }

  /** Free sky between the header and the hill, in clip space. */
  private aim(): { center: [number, number]; fit: [number, number]; plot: View['plot'] } {
    const { w, h } = this.css;
    const [top, bottom] =
      this.scene === 'title'
        ? this.narrow
          ? [h * 0.27, 350]
          : [h * 0.3, h * 0.3]
        : this.narrow
          ? [150, 250]
          : [96, 190];
    const clipY = (y: number) => 1 - (y / h) * 2;
    const mid = (clipY(top) + clipY(h - bottom)) / 2;
    const half = (clipY(top) - clipY(h - bottom)) / 2;
    const left = this.narrow ? 34 : 72;
    const right = (this.narrow ? 14 : 40) + this.inset;
    const plotTop = this.narrow ? 176 : 170;
    const plotBottom = this.narrow ? 262 : 206;
    return {
      center: [-this.inset / w, mid],
      fit: [(this.narrow ? 0.9 : 0.84) * (1 - this.inset / w), half * (this.scene === 'title' ? 1.12 : 1.05)],
      plot: [
        (left / w) * 2 - 1,
        clipY(h - plotBottom),
        ((w - left - right) / w) * 2,
        clipY(plotTop) - clipY(h - plotBottom),
      ],
    };
  }

  private toCss([x, y]: [number, number]): [number, number] {
    return [((x + 1) / 2) * this.css.w, ((1 - y) / 2) * this.css.h];
  }

  private plotPoint(sx: number, sy: number): [number, number] {
    const [x, y, w, h] = this.view.plot;
    return this.toCss([x + sx * w, y + sy * h]);
  }

  private particle(i: number): [number, number] {
    const d = this.layout!.data;
    const o = i * STRIDE;
    if (this.view.morph > 0.5) return this.plotPoint(d[o + 3]!, d[o + 4]!);
    return this.toCss(this.renderer.project(this.view, d[o]!, d[o + 1]!, d[o + 2]!));
  }

  private binPoint(bin: number): [number, number] {
    const { bins, span, period } = this.layout!;
    if (this.view.morph > 0.5) {
      return this.plotPoint((bin + 0.5) / bins.counts.length, bins.counts[bin]! / bins.max);
    }
    const c = spiralAt(Math.min(span, (bin + 0.5) * bins.width), span, period);
    return this.toCss(this.renderer.project(this.view, c.x, 0, c.z));
  }

  // ── axis: turn labels on the spiral, ticks and gridlines on the skyline ───

  private ticks: { day: number; text: string }[] = [];
  private gridValues: number[] = [];

  private buildAxis() {
    for (const el of [...this.labels, ...this.grid]) el.remove();
    this.labels.length = this.grid.length = 0;
    this.ticks = [];
    this.gridValues = [];
    if (!this.sky || !this.layout || this.scene === 'title') return;
    const { history, span } = this.sky;
    const { period, bins } = this.layout;

    if (period.unit === 'year') {
      for (let y = dayToDate(history, 0).getUTCFullYear() + 1; ; y++) {
        const day = (Date.UTC(y, 0, 1) / 1000 - history.start) / 86_400;
        if (day >= span) break;
        this.ticks.push({ day, text: String(y) });
      }
    } else {
      const step = Math.max(1, Math.round(span / 6));
      for (let day = 0; day < span; day += step) {
        this.ticks.push({ day, text: isoDay(dayToDate(history, day)).slice(period.unit === 'week' ? 5 : 2) });
      }
    }
    const room = Math.max(3, Math.floor(this.css.w / 72));
    const every = Math.ceil(this.ticks.length / room);
    this.ticks = this.ticks.filter((_, i) => i % every === 0);

    const raw = bins.max / 3;
    const mag = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
    const nice = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
    for (let v = 0; v <= bins.max; v += nice) this.gridValues.push(v);

    const add = (list: HTMLElement[], cls: string, text: string) => {
      const el = document.createElement('div');
      el.className = cls;
      const label = document.createElement('span');
      label.textContent = text;
      el.append(label);
      this.overlay.append(el);
      list.push(el);
    };
    for (const t of this.ticks) add(this.labels, 'tick', t.text);
    for (const v of this.gridValues) add(this.grid, v ? 'gridline' : 'gridline base', v ? v.toLocaleString('en-US') : '');
  }

  private placeAxis() {
    if (!this.layout) return;
    const flat = this.view.morph > 0.5;
    const settled = Math.abs(this.view.morph - this.target.morph) < 0.02;
    for (const [i, t] of this.ticks.entries()) {
      const el = this.labels[i]!;
      const { span, period } = this.layout;
      const c = spiralAt(t.day, span, period);
      const [x, y] = flat
        ? this.plotPoint(t.day / span, 0)
        : this.toCss(this.renderer.project(this.view, c.x, 0, c.z));
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y + (flat ? 6 : 0))}px)`;
      // On the spiral, the first date would sit right on top of the first stars.
      const crowded = !flat && t.day === 0;
      el.style.opacity = settled && !crowded && this.view.now >= this.birth(t.day) ? '1' : '0';
      el.classList.toggle('flat', flat);
    }
    for (const [i, v] of this.gridValues.entries()) {
      const el = this.grid[i]!;
      const [x, y] = this.plotPoint(0, v / this.layout.bins.max);
      const [right] = this.plotPoint(1, 0);
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      el.style.width = `${Math.round(right - x)}px`;
      el.style.opacity = settled && flat ? '1' : '0';
    }
  }

  private readonly names: HTMLAnchorElement[] = [];

  private placeNames() {
    const show = this.scene === 'sky' && this.sky ? this.notable.slice(0, this.narrow ? 4 : 9) : [];
    while (this.names.length < show.length) {
      const el = document.createElement('a');
      el.className = 'star-name';
      el.target = '_blank';
      el.rel = 'noreferrer';
      this.overlay.append(el);
      this.names.push(el);
    }
    const taken: [number, number][] = [];
    for (const [k, el] of this.names.entries()) {
      const i = show[k];
      const p = i === undefined ? undefined : this.sky!.people[i];
      const born = i !== undefined && this.view.now >= this.layout!.data[i * STRIDE + 5]!;
      if (!p || !born || this.pinned?.text === `@${p.login}`) {
        el.style.visibility = 'hidden';
        continue;
      }
      const [x, y] = this.particle(i!);
      const clash = taken.some(([a, b]) => Math.abs(a - x) < 110 && Math.abs(b - y) < 20);
      el.style.visibility = clash || y < 60 ? 'hidden' : 'visible';
      if (clash) continue;
      taken.push([x, y]);
      if (el.textContent !== p.login) {
        el.textContent = p.login;
        el.href = `https://github.com/${encodeURIComponent(p.login)}`;
      }
      const flip = x > this.css.w - 130;
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(${flip ? 'calc(-100% - 14px)' : '14px'}, -50%)`;
    }
  }

  // ── input ─────────────────────────────────────────────────────────────────

  private local(e: PointerEvent | WheelEvent) {
    const box = this.root.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  private down(e: PointerEvent) {
    if (this.scene === 'title' || (e.target as Element).closest('a,button')) return;
    const at = this.local(e);
    this.touches.set(e.pointerId, at);
    if (this.touches.size === 2) {
      const [a, b] = [...this.touches.values()] as [{ x: number; y: number }, { x: number; y: number }];
      this.pinch = { gap: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.target.zoom };
      this.drag = null;
      return;
    }
    this.root.setPointerCapture(e.pointerId);
    this.drag = { ...at, yaw: this.view.yaw, pitch: this.target.pitch };
  }

  private move(e: PointerEvent) {
    const at = this.local(e);
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, at);
    if (this.pinch && this.touches.size === 2) {
      const [a, b] = [...this.touches.values()] as [{ x: number; y: number }, { x: number; y: number }];
      this.zoomTo((this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.gap);
      return;
    }
    this.cursor = -1;
    this.pointer = at;
    if (this.drag && this.mode === 'galaxy') {
      this.view.yaw = this.drag.yaw + (at.x - this.drag.x) * 0.006;
      this.target.pitch = Math.min(1.5, Math.max(0.12, this.drag.pitch + (at.y - this.drag.y) * 0.005));
    }
  }

  private up(e: PointerEvent) {
    this.touches.delete(e.pointerId);
    if (this.touches.size < 2) this.pinch = null;
    this.drag = null;
  }

  private leave() {
    this.pointer = null;
    this.hoverBin = -1;
    this.on.hover(null);
  }

  private zoomTo(z: number) {
    this.target.zoom = Math.min(4, Math.max(0.6, z));
  }

  private wheel(e: WheelEvent) {
    if (this.scene === 'title' || this.mode !== 'galaxy') return;
    e.preventDefault();
    this.zoomTo(this.target.zoom * Math.exp(-e.deltaY * 0.0012));
  }

  private setCursor(bin: number) {
    this.cursor = bin;
    if (bin < 0) this.leave();
  }

  private key(e: KeyboardEvent) {
    if (e.target !== this.root || !this.layout || this.scene === 'title') return;
    const n = this.layout.bins.counts.length;
    const at = this.cursor < 0 ? n : this.cursor;
    const next = {
      ArrowLeft: Math.max(0, at - 1),
      ArrowRight: Math.min(n - 1, at + 1),
      Home: 0,
      End: n - 1,
      Escape: -1,
    }[e.key];
    if (next !== undefined) {
      e.preventDefault();
      // Whoever moved last wins, or a resting mouse would block the keyboard.
      this.pointer = null;
      this.setCursor(next);
    } else if (e.key === '+' || e.key === '=') this.zoomTo(this.target.zoom * 1.2);
    else if (e.key === '-') this.zoomTo(this.target.zoom / 1.2);
  }

  /** Nearest named star first, then the nearest stretch of nights. */
  private pick() {
    if (!this.layout || !this.sky || this.scene === 'title' || this.drag || this.playing) return;
    const { bins, span } = this.layout;
    if (this.cursor < 0 && !this.pointer) return;
    let bin = this.cursor;

    if (this.pointer) {
      const { x, y } = this.pointer;
      let who = -1;
      let near = 16 ** 2;
      for (const i of this.notable.slice(0, 400)) {
        const [px, py] = this.particle(i);
        const d = (px - x) ** 2 + (py - y) ** 2;
        if (d < near) [near, who] = [d, i];
      }
      if (who >= 0) {
        this.hoverBin = -1;
        const [px, py] = this.particle(who);
        this.on.hover({ x: px, y: py, person: this.sky.people[who]! });
        return;
      }
      bin = -1;
      if (this.view.morph > 0.5) {
        const [left, top] = this.plotPoint(0, 1);
        const [right, bottom] = this.plotPoint(1, 0);
        if (x >= left && x <= right && y >= top - 40 && y <= bottom + 40) {
          bin = Math.min(bins.counts.length - 1, Math.floor(((x - left) / (right - left)) * bins.counts.length));
        }
      } else {
        let best = 26 ** 2;
        for (let b = 0; b < bins.counts.length; b++) {
          if (!bins.counts[b]) continue;
          const [px, py] = this.binPoint(b);
          const d = (px - x) ** 2 + (py - y) ** 2;
          if (d < best) [best, bin] = [d, b];
        }
      }
    }

    this.hoverBin = bin;
    if (bin < 0) return this.on.hover(null);
    const [x, y] = this.binPoint(bin);
    this.on.hover({
      x,
      y,
      bin: {
        from: dayToDate(this.sky.history, bin * bins.width),
        to: dayToDate(this.sky.history, Math.min(span, (bin + 1) * bins.width) - 1),
        count: bins.counts[bin]!,
      },
    });
  }

  // ── frame ─────────────────────────────────────────────────────────────────

  private loop(t: number) {
    this.frame = requestAnimationFrame((next) => this.loop(next));
    // Pixel art does not need 144 Hz, and laptops do not need the heat.
    if (t - this.last < 1000 / 40) return;
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    const v = this.view;
    const calm = this.calm.matches;
    const speed = calm ? 1e3 : 3.2;

    if (!calm) v.time += dt;
    const aim = this.aim();
    v.center = [ease(v.center[0], aim.center[0], dt, speed), ease(v.center[1], aim.center[1], dt, speed)];
    v.fit = [ease(v.fit[0], aim.fit[0], dt, speed), ease(v.fit[1], aim.fit[1], dt, speed)];
    v.plot = v.plot.map((p, i) => ease(p, aim.plot[i]!, dt, speed * 2)) as View['plot'];
    v.zoom = ease(v.zoom, this.target.zoom, dt, calm ? 1e3 : 6);
    v.pitch = ease(v.pitch, this.target.pitch, dt, calm ? 1e3 : 6);
    const step = calm ? 1 : dt / 1.5;
    v.morph += Math.max(-step, Math.min(step, this.target.morph - v.morph));
    if (!calm && !this.drag && this.hoverBin < 0) v.yaw -= dt * 0.035;

    if (this.sky && this.layout) {
      if (v.now < 2) v.now += dt / v.pace;
      if (this.playing) this.advance();
      const { width } = this.layout.bins;
      const want =
        this.hoverBin >= 0
          ? { from: this.hoverBin * width, to: (this.hoverBin + 1) * width }
          : this.pinned;
      if (want) {
        v.focus.from = this.birth(want.from) - 1e-6;
        v.focus.to = this.birth(want.to) - 1e-6;
      }
      v.focus.amount = ease(v.focus.amount, want ? 1 : 0, dt, calm ? 1e3 : 9);
      this.renderer.draw(v);
      this.pick();
      this.placeAxis();
      this.placeNames();
      this.placeMarker();
    } else {
      this.renderer.draw(v);
    }
    drawGround(this.ground, this.size.w, this.size.h, { base: this.base, gazerX: this.gazerX, time: v.time });
  }

  private advance() {
    const { span, bins } = { span: this.sky!.span, bins: this.layout!.bins };
    const day = Math.max(0, Math.min(span - 1, Math.floor(this.view.now * span)));
    const done = this.view.now >= 1;
    if (day !== this.lastTick || done) {
      this.lastTick = day;
      if (done) this.playing = false;
      this.on.tick(day, this.view.now < 0 ? 0 : (this.cumulative[done ? span - 1 : day] ?? 0), !done);
    }
    const bin = Math.floor(day / bins.width);
    if (bin !== this.lastBin && this.view.now >= 0) {
      this.lastBin = bin;
      if (bins.counts[bin]) this.on.note(bins.counts[bin]!, bins.max);
    }
  }

  private placeMarker() {
    const { pinned, marker } = this;
    const visible = pinned && this.hoverBin < 0 && this.scene === 'sky';
    marker.style.opacity = visible ? '1' : '0';
    if (!pinned || !visible) return;
    const { bins, span, period } = this.layout!;
    const mid = (pinned.from + pinned.to) / 2;
    let at: [number, number];
    if (this.view.morph > 0.5) at = this.binPoint(Math.min(bins.counts.length - 1, Math.floor(mid / bins.width)));
    else {
      const c = spiralAt(mid, span, period);
      at = this.toCss(this.renderer.project(this.view, c.x, 0, c.z));
    }
    if (marker.textContent !== pinned.text) marker.textContent = pinned.text;
    // Clear the cluster itself, which grows with the number of stars in it.
    const { history } = this.sky!;
    let inside = 0;
    for (let d = Math.floor(pinned.from); d < pinned.to; d++) inside += history.days[d] ?? 0;
    const lift = this.view.morph > 0.5 || inside < 20 ? 14 : this.narrow ? 34 : 64;
    marker.style.setProperty('--stem', `${lift}px`);
    const x = Math.min(this.css.w - 90, Math.max(90, at[0]));
    marker.style.transform = `translate(${Math.round(x)}px, ${Math.round(at[1])}px) translate(-50%, calc(-100% - ${lift + 4}px))`;
  }

  /** Where the gazer's head is, so speech can point at it. CSS pixels from the bottom left. */
  gazer() {
    const { scale } = this.css;
    const x = this.gazerX;
    return { x: x * scale, y: (hillAt(x, this.size.w, this.base, x) + GAZER_HEIGHT) * scale };
  }
}
