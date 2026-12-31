// A contact sheet: every drawing as designed and, beside it, as a real code leaves it.
//
//   node scripts/doodles/sheet.mjs <set|originals> --out sheet.png [--only a,b] [--columns 6] [--plain] [--pages 3]
//
// The number beside a name says how many copies of the drawing a page takes: how easily it fits. --plain leaves the code versions out
// and takes no time.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  asDesigned,
  frameOf,
  inkOf,
  loadSet,
  looksOf,
  operands,
  option,
  toPng,
} from './look.mjs';
import { survive } from './survive.mjs';

const SCALE = 13; // pixels per module, the same for every drawing so that sizes compare
const escape = (text) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);

/** @param cells [{ label, note?, arts: (art|null)[] }] */
export function sheetSvg(cells, columns) {
  const wide = cells.some((c) => c.arts.length > 1) ? 2 : 1;
  const boxes = cells.flatMap((c) => c.arts.filter(Boolean).map(frameOf));
  const size = Math.max(...boxes.map((b) => Math.max(b.w, b.h))) + 1.6;
  const [w, h] = [size * SCALE * wide, size * SCALE + 22];
  const rows = Math.ceil(cells.length / columns);
  const body = cells.map(({ label, note = '', arts }, i) => {
    const x = (i % columns) * w;
    const y = Math.floor(i / columns) * h;
    const drawn = arts.map((art, k) => {
      if (!art) return '';
      const b = frameOf(art);
      const left = x + (k + 0.5) * size * SCALE - (b.x0 + b.w / 2) * SCALE;
      const top = y + 20 + (size * SCALE) / 2 - (b.y0 + b.h / 2) * SCALE;
      return `<g transform="translate(${left.toFixed(1)} ${top.toFixed(1)}) scale(${SCALE})">${inkOf(art)}</g>`;
    });
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#ddd"/><text x="${x + 6}" y="${y + 15}" font-family="sans-serif" font-size="12" fill="#06c">${escape(label)}  <tspan fill="#888">${escape(note)}</tspan></text>${drawn.join('')}`;
  });
  const [W, H] = [w * Math.min(columns, cells.length), h * rows];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#fff"/>${body.join('')}</svg>`;
}

async function main() {
  const [source] = operands();
  const out = option('out');
  if (!source || typeof out !== 'string')
    throw new Error(
      'Usage: sheet.mjs <set|originals> --out sheet.png [--only a,b] [--columns 6] [--plain] [--pages 3]',
    );
  const looks = looksOf(await loadSet(source), option('only'));
  const plain = option('plain');
  const after = plain
    ? []
    : await survive(looks, { pages: Number(option('pages', 3)) });
  const cells = looks.map(({ id, look }, i) => ({
    label: id,
    note: plain ? '' : `fits ${after[i].fits.toFixed(1)}`,
    arts: plain ? [asDesigned(look)] : [asDesigned(look), after[i].art],
  }));
  mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  writeFileSync(
    out,
    toPng(sheetSvg(cells, Number(option('columns', plain ? 8 : 5)))),
  );
  console.log(`${cells.length} drawings: ${out}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
