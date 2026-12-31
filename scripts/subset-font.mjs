/**
 * Cuts Fusion Pixel down to the characters the interface actually uses.
 * Run `npm run font` after adding copy with new characters; a test tells you when.
 *
 *   npm run font [-- path/to/fusion-pixel-12px-proportional-zh_hans.ttf.woff2]
 */
import { readFile, writeFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import subset from 'subset-font';

const VERSION = '2026.11.10';
const FILE = 'fusion-pixel-12px-proportional-zh_hans.ttf.woff2';
const ZIP = `https://github.com/TakWolf/fusion-pixel-font/releases/download/${VERSION}/fusion-pixel-font-12px-proportional-ttf.woff2-v${VERSION}.zip`;

async function fullFont() {
  const local = process.argv[2];
  if (local) return readFile(local);
  const res = await fetch(ZIP);
  if (!res.ok) throw new Error(`${ZIP}: ${res.status}`);
  return Buffer.from(unzipSync(new Uint8Array(await res.arrayBuffer()))[FILE]);
}

const copy = await readFile(new URL('../src/i18n.ts', import.meta.url), 'utf8');
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const chars = [...new Set(ascii + copy + '年月日↺▸↗·–—…×')].filter((c) => c >= ' ').sort().join('');

const out = await subset(await fullFont(), chars, { targetFormat: 'woff2' });
await writeFile(new URL('../src/assets/fusion-pixel.woff2', import.meta.url), out);
await writeFile(new URL('../src/assets/fusion-pixel.chars.txt', import.meta.url), chars + '\n');
console.log(`${chars.length} characters, ${(out.length / 1024).toFixed(1)} KB`);
