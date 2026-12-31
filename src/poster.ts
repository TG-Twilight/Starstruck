import type { SkyData } from './store';
import { dayToDate, isoDay } from './core/history';
import { countMagnitudes } from './core/people';
import { copies, num, type Lang } from './i18n';
import { drawGround } from './sky/ground';
import { layoutSky } from './sky/layout';
import { SkyRenderer } from './sky/renderer';

const W = 1080;
const H = 1440;
const PX = 3;
const FONT = '"Fusion Pixel", monospace';

/** A 3:4 print of the sky, drawn by the same renderer as the live one. */
export async function makePoster(s: SkyData, lang: Lang, view: { yaw: number; pitch: number }, wordmark: string): Promise<Blob> {
  const c = copies[lang].poster_;
  const w = W / PX;
  const h = H / PX;
  const skyCanvas = document.createElement('canvas');
  const renderer = new SkyRenderer(skyCanvas);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  try {
    renderer.load(layoutSky(s.history, s.span, s.people));
    renderer.resize(w, h);
    renderer.draw({
      ...view,
      zoom: 1,
      morph: 0,
      now: 9,
      pace: 8,
      time: 1.3,
      focus: { from: 0, to: 0, amount: 0 },
      center: [0, 0.16],
      fit: [0.94, 0.44],
      plot: [0, 0, 1, 1],
    });
    // Same task as the draw call, so the buffer is still there to copy.
    ctx.drawImage(skyCanvas, 0, 0, W, H);
  } finally {
    renderer.dispose();
  }

  const ground = document.createElement('canvas');
  ground.width = w;
  ground.height = h;
  drawGround(ground.getContext('2d')!, w, h, { base: 92, gazerX: 58, time: 1.3 });
  ctx.drawImage(ground, 0, 0, W, H);

  const mark = new Image();
  mark.src = wordmark;
  await Promise.all([mark.decode(), document.fonts.load(`48px ${FONT}`, 'Star 夜')]);

  const text = (value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left') => {
    ctx.font = `${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  /** Pixel type only looks right at whole multiples of 12. */
  const fit = (value: string, max: number, sizes: number[]) => {
    for (const size of sizes) {
      ctx.font = `${size}px ${FONT}`;
      if (ctx.measureText(value).width <= max) return size;
    }
    return sizes.at(-1)!;
  };

  const { facts: f, history } = s;
  const day = (i: number) => isoDay(dayToDate(history, i));
  text(s.fullName, 72, 126, fit(s.fullName, W - 144, [60, 48, 36, 24]), '#fff7dc');
  text(num(f.total), 72, 246, 108, '#ffad38');
  text(c.line(num(s.span)), 72, 306, 36, '#93c4e0');

  const count = countMagnitudes(s.people);
  const lines = [c.first(day(0)), c.peak(day(f.peakDay), num(f.peakCount))];
  if (count[1] + count[2] > 0) lines.push(c.mags(num(count[1]), num(count[2])));
  for (const [i, l] of lines.entries()) text(l, 72, H - 72 - (lines.length - 1 - i) * 48, 36, '#cde6ef');
  ctx.drawImage(mark, W - 72 - 279, H - 72 - 32, 279, 32);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'),
  );
}
