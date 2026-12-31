// Writes public/styles: {classic,doodle,icons}.svg are real codes for https://example.com, and
// theme-*.svg is one drawing of each Doodle theme.
//
//   node --experimental-strip-types scripts/build-style-previews.mjs [classic-export.svg]
//
// Doodle and Icons are searched here from fixed seeds. The Classic engine needs a browser, so its
// picture is a square SVG saved from the app; without one the existing file is kept.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { search } from '../lib/qr-art/search.ts';
import { renderArt } from '../lib/qr-art/svg.ts';
import { doodleSet } from '../lib/qr-art/themes/index.ts';
import { bounds, parse, penOf } from '../vendor/doodle-qr/render.js';

const payload = 'https://example.com';
const look = {
  shape: 'square',
  ink: '#11130f',
  paper: '#ffffff',
  accent: 'auto',
};
const out = new URL('../public/styles/', import.meta.url);
mkdirSync(out, { recursive: true });

/** A small button needs no margin around the code, and no more than two decimals. */
const save = (style, svg, [from, size]) =>
  writeFileSync(
    new URL(`${style}.svg`, out),
    svg
      .replace(/viewBox="[^"]*"/, `viewBox="${from} ${from} ${size} ${size}"`)
      .replace(/\d+\.\d{3,}/g, (number) => String(+(+number).toFixed(2))),
  );

const [classic] = process.argv.slice(2);
if (classic) save('classic', readFileSync(classic, 'utf8'), [44, 672]);

/** The drawing that stands for each theme. */
const EMBLEMS = {
  original: 'cat',
  crypto: 'coin',
  web3: 'cube',
  school: 'graduationCap',
  work: 'laptop',
  business: 'briefcase',
  cafe: 'teacup',
  travel: 'palmTree',
};
for (const [theme, name] of Object.entries(EMBLEMS)) {
  const strokes = parse(doodleSet(theme).doodles[name].looks[0].ink);
  const { x0, y0, w, h } = bounds(strokes);
  const side = Math.max(w, h) + 1.2;
  const line = ({ pts, closed }) =>
    pts.length === 1
      ? `M${pts[0].map((v) => +v.toFixed(2)).join(' ')}h.01`
      : `M${pts.map((point) => point.map((v) => +v.toFixed(2)).join(' ')).join('L')}${closed ? 'z' : ''}`;
  writeFileSync(
    new URL(`theme-${theme}.svg`, out),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[x0 + w / 2 - side / 2, y0 + h / 2 - side / 2, side, side].map((v) => +v.toFixed(2)).join(' ')}"><g fill="none" stroke="${look.ink}" stroke-linecap="round" stroke-linejoin="round">${strokes.map((stroke) => `<path stroke-width="${penOf(stroke)}" d="${line(stroke)}"/>`).join('')}</g></svg>\n`,
  );
}

await Promise.all(
  [
    ['doodle', 7, 900],
    ['icons', 3, 24],
  ].map(async ([style, seed, steps]) => {
    const [{ geometry }] = await search(
      { style, payload, caption: '', seed, budget: { steps } },
      () => true,
    );
    const { svg } = renderArt(
      { style, payload, caption: '', seed, geometry },
      look,
      'none',
    );
    save(style, svg, [80, 600]);
  }),
);
