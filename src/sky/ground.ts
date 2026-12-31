/** The hill, the ruins from the logo, and whoever is standing there looking up. */

const INK: Record<string, string> = {
  h: '#141c30',
  H: '#2f4468',
  s: '#b06f48',
  S: '#e3a878',
  c: '#1d2e52',
  C: '#4470a8',
  d: '#121d38',
  r: '#922e03',
  R: '#df7c00',
  p: '#0c1426',
  P: '#1b2b4a',
  b: '#3b2213',
  B: '#6b4526',
  k: '#0a101e',
  q: '#1f2d4a',
  Q: '#5a8abf',
  y: '#ffc65c',
  t: '#241c16',
  T: '#3d3025',
  U: '#5a4632',
};

const GAZER = [
  '......hhhh......',
  '....hhHHHhh.....',
  '...hhHHhhhSS....',
  '...hHhhhhSSSs...',
  '...hhhhhSSkSS...',
  '...hhhhhsSSSs...',
  '....hhhhssSk....',
  '....rrRRRRr.....',
  '...rRRRRRRRr....',
  '...cccrRRrccC...',
  '..cCdcccccdcC...',
  '..cCdcccccdcC...',
  '..cCdcccccdcC...',
  '..ccdcccccdcC...',
  '..csdcccccdsC...',
  '...ccccccccdC...',
  '...ccccccccdC...',
  '...ccccccccdC...',
  '...dcccccccdC...',
  '....pp..pP......',
  '....pp..pP......',
  '....pp..pP......',
  '....bbb.bBB.....',
];

const CAT = [
  '.......q..q',
  '.......qqqQ',
  '.......qqyQ',
  '......qqqq.',
  '....qqqqQ..',
  '...qqqqqQ..',
  '...qqqqqQ..',
  '..qqqqqqQ..',
  '..qqqqqqqQ.',
];

export const GAZER_HEIGHT = GAZER.length;

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function sprite(ctx: Ctx, rows: string[], x: number, y: number) {
  for (const [dy, row] of rows.entries()) {
    for (let dx = 0; dx < row.length; dx++) {
      const ink = INK[row[dx]!];
      if (!ink) continue;
      ctx.fillStyle = ink;
      ctx.fillRect(x + dx, y + dy, 1, 1);
    }
  }
}

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** Height of the hill above the bottom edge, in canvas pixels. */
export function hillAt(x: number, w: number, base: number, gazerX: number): number {
  const knoll = 9 * Math.exp(-(((x - gazerX) / 46) ** 2));
  const roll = 4 * Math.sin((x / w) * 5.1 + 0.6) + 2 * Math.sin((x / w) * 13.7 + 2);
  return Math.round(base + knoll + roll);
}

function column(ctx: Ctx, x: number, ground: number, width: number, height: number, seed: number) {
  const top = ground - height;
  for (let y = 0; y < height; y++) {
    const jag = y < 5 ? Math.floor(hash(seed + y) * (5 - y) * 1.4) : 0;
    for (let i = jag; i < width - (y < 3 ? Math.floor(hash(seed * 3 + y) * 3) : 0); i++) {
      const seam = y % 9 === 8 || (Math.floor(y / 9) % 2 ? i === 3 : i === width - 4);
      const lit = i >= width - 2;
      ctx.fillStyle = seam ? '#0d0c0f' : lit ? INK.U! : hash(seed + i * 3.3 + y * 7.7) > 0.8 ? INK.T! : INK.t!;
      ctx.fillRect(x + i, top + y, 1, 1);
    }
  }
}

export interface GroundOptions {
  /** Height of the flat part of the hill. */
  base: number;
  gazerX: number;
  time: number;
}

export function drawGround(ctx: Ctx, w: number, h: number, { base, gazerX, time }: GroundOptions) {
  ctx.clearRect(0, 0, w, h);
  const top = (x: number) => h - hillAt(x, w, base, gazerX);

  if (w > 260) {
    const cx = Math.round(w * 0.9);
    column(ctx, cx, top(cx) + 4, 13, 46, 3);
    column(ctx, cx - 27, top(cx - 27) + 4, 11, 21, 11);
    column(ctx, cx + 24, top(cx + 24) + 4, 12, 30, 23);
  }

  for (let x = 0; x < w; x++) {
    const y = top(x);
    ctx.fillStyle = '#01050d';
    ctx.fillRect(x, y, 1, h - y);
    ctx.fillStyle = hash(x) > 0.45 ? '#12304c' : '#0a1c30';
    ctx.fillRect(x, y, 1, 1);
    // Grass leans with a slow wind.
    if (hash(x * 1.7) > 0.62) {
      const blade = 1 + Math.floor(hash(x * 2.3) * 3);
      const lean = Math.sin(time * 0.9 + x * 0.11) > 0.55 ? 1 : 0;
      ctx.fillStyle = '#0a1c30';
      for (let i = 1; i <= blade; i++) ctx.fillRect(x + (i === blade ? lean : 0), y - i, 1, 1);
    }
  }

  const gx = gazerX - 8;
  const gy = top(gazerX) - GAZER.length + 1;
  // Scarf tail, streaming away from the light.
  for (let i = 0; i < 9; i++) {
    const wave = Math.sin(time * 3.1 - i * 0.75) * i * 0.22;
    const y = Math.round(gy + 8 + i * 0.35 + wave);
    ctx.fillStyle = i % 4 === 3 ? INK.r! : INK.R!;
    ctx.fillRect(gx + 4 - i, y, 1, 2);
  }
  sprite(ctx, GAZER, gx, gy);

  const catX = gazerX + 13;
  const catY = top(catX + 4) - CAT.length + 1;
  sprite(ctx, CAT, catX, catY);
  const flick = Math.sin(time * 1.3) > 0.2 ? 1 : 0;
  ctx.fillStyle = INK.q!;
  ctx.fillRect(catX + 1, catY + 7, 1, 2);
  ctx.fillRect(catX, catY + 5 - flick, 1, 3);
}
