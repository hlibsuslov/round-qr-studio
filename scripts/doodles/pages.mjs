// Real pages of a theme: how good they are, which drawings the search uses, and whether they scan.
//
//   node --experimental-strip-types scripts/doodles/pages.mjs <theme> [pages=8] [out.png] [steps=40]
import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { doodleSet } from '../../lib/qr-art/themes/index.ts';
import { compose, LOOK, settle, SHAPES } from '../../tests/helpers/art.mjs';
import { decodeAll, rasterize } from '../../tests/helpers/decode.mjs';

const [theme, count = '8', out, steps = '40'] = process.argv.slice(2);
const JOBS = [
  ['https://example.com', ''],
  ['https://example.com/AbC?x=Y#Top', ''],
  ['Hello', 'hello'],
  ['WIFI:T:WPA;S:Guest;P:12345678;;', ''],
];

const { doodles, minis } = doodleSet(theme);
const tally = (library) =>
  new Map(Object.keys(library).map((name) => [name, 0]));
const used = { big: tally(doodles), small: tally(minis) };
const pictures = [];
const failed = [];
let total = 0;
for (let i = 0; i < +count; i++) {
  const [payload, caption] = JOBS[i % JOBS.length];
  const shape = SHAPES[(i + Math.floor(i / 4)) % SHAPES.length];
  const [page] = await compose('doodle', 500 + i, {
    payload,
    caption,
    theme,
    steps: +steps,
  });
  if (!page) {
    failed.push(`page ${i} has no layout`);
    continue;
  }
  total += page.geometry.score;
  for (const { name } of page.geometry.doodles)
    for (const list of Object.values(used))
      if (list.has(name)) list.set(name, list.get(name) + 1);
  const rendered = settle(page, { ...LOOK, shape });
  const read =
    rendered && (await decodeAll(rasterize(rendered.svg, 760, '#ffffff').png));
  if (read?.[0] !== payload) failed.push(`page ${i} in ${shape} does not scan`);
  if (rendered)
    pictures.push(rendered.svg.replace(/^<svg[^>]*>|<\/svg>$/g, ''));
}

console.log(
  `${theme}: mean score ${(total / +count).toFixed(0)} (lower is better); ${failed.length ? `FAILED: ${failed.join(', ')}` : 'every page scans'}`,
);
for (const [size, list] of Object.entries(used))
  console.log(
    `${size}: ${[...list]
      .sort((a, b) => b[1] - a[1])
      .map(([name, times]) => `${name} ${times}`)
      .join(', ')}`,
  );

if (out) {
  const across = Math.min(4, pictures.length);
  const width = across * 780 + 20;
  const height = Math.ceil(pictures.length / across) * 780 + 20;
  const body = pictures
    .map(
      (svg, i) =>
        `<g transform="translate(${(i % across) * 780 + 20} ${Math.floor(i / across) * 780 + 20})">${svg}</g>`,
    )
    .join('');
  const sheet = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><path fill="#e4e4e0" d="M0 0h${width}v${height}H0z"/>${body}</svg>`;
  writeFileSync(
    out,
    new Resvg(sheet, { fitTo: { mode: 'width', value: 2000 } })
      .render()
      .asPng(),
  );
}
if (failed.length) process.exitCode = 1;
