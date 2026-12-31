// Writes public/styles/{classic,doodle,icons}.svg: real codes for https://example.com.
//
//   node --experimental-strip-types scripts/build-style-previews.mjs [classic-export.svg]
//
// Doodle and Icons are searched here from fixed seeds. The Classic engine needs a browser, so its
// picture is a square SVG saved from the app; without one the existing file is kept.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { search } from '../lib/qr-art/search.ts';
import { renderArt } from '../lib/qr-art/svg.ts';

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
