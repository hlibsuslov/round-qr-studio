// What the doodle tools share: reading a set of drawings, measuring one, and drawing it.
//
// A set is JSON or a module with { doodles: { name: { say?, looks: [look] } }, minis: { name: [look] } }
// (or the default export of it). The word "originals" stands for the engine's own drawings.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import {
  bounds,
  DOODLES,
  MINIS,
  parse,
  penOf,
  rng,
} from '../../vendor/doodle-qr/render.js';
import { MARKS } from '../../vendor/doodle-qr/esm/doodle-art.js';
import { pose } from '../../vendor/doodle-qr/esm/shape.js';

export { bounds, MARKS, parse, pose, rng };

/** The value after `--name`, or `fallback`. A bare flag is `true`. */
export function option(name, fallback) {
  const at = process.argv.indexOf(`--${name}`);
  if (at < 0) return fallback;
  const value = process.argv[at + 1];
  return value === undefined || value.startsWith('--') ? true : value;
}
/** Arguments that are not options or their values. */
export const operands = () =>
  process.argv
    .slice(2)
    .filter(
      (arg, i, all) => !arg.startsWith('--') && !all[i - 1]?.startsWith('--'),
    );

const isSet = (value) =>
  value && typeof value === 'object' && (value.doodles || value.minis);

/** @returns {Promise<{doodles: object, minis: object}>} */
export async function loadSet(source) {
  if (source === 'originals') return { doodles: DOODLES, minis: MINIS };
  const file = path.resolve(source);
  if (!existsSync(file)) throw new Error(`No such file: ${file}`);
  const loaded = file.endsWith('.json')
    ? await import(pathToFileURL(file).href, { with: { type: 'json' } })
    : await import(pathToFileURL(file).href);
  const set = Object.values(loaded).find(isSet);
  if (!set) throw new Error(`${source} holds no doodles or minis`);
  return { doodles: set.doodles ?? {}, minis: set.minis ?? {} };
}

/** Every look of a set as { id, name, kind: 'big' | 'mini', look }. `only` keeps the names it lists. */
export function looksOf({ doodles = {}, minis = {} }, only) {
  const wanted = typeof only === 'string' ? only.split(',') : null;
  const list = (kind, entries) =>
    entries.flatMap(([name, looks]) =>
      looks.map((look, i) => ({
        id: `${kind === 'mini' ? 'mini-' : ''}${name}${looks.length > 1 ? `-${i + 1}` : ''}`,
        name,
        kind,
        look,
      })),
    );
  return [
    ...list(
      'big',
      Object.entries(doodles).map(([k, v]) => [k, v.looks]),
    ),
    ...list('mini', Object.entries(minis)),
  ].filter(
    ({ id, name }) => !wanted || wanted.includes(id) || wanted.includes(name),
  );
}

// ---- Pictures --------------------------------------------------------------

const near = (v) => +v.toFixed(2);
/** A stroke as an SVG path, smoothed the way the engine does it. */
function trace({ pts: p, closed }) {
  if (p.length === 1) return `M${near(p[0][0])} ${near(p[0][1])}h.01`;
  let d = `M${near(p[0][0])} ${near(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++)
    d += `Q${near(p[i][0])} ${near(p[i][1])} ${near((p[i][0] + p[i + 1][0]) / 2)} ${near((p[i][1] + p[i + 1][1]) / 2)}`;
  return `${d}L${near(p.at(-1)[0])} ${near(p.at(-1)[1])}${closed ? 'Z' : ''}`;
}
const discs = (list, radius) =>
  list
    .map(([x, y]) => `<circle cx="${near(x)}" cy="${near(y)}" r="${radius}"/>`)
    .join('');

/** Strokes, white bites and dark dots as SVG content in module coordinates. */
export const inkOf = ({ strokes, bites = [], dots = [] }) =>
  `<g fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round">${strokes
    .map((s) => `<path stroke-width="${penOf(s)}" d="${trace(s)}"/>`)
    .join('')}</g><g fill="#fff">${discs(bites, 0.28)}</g>${discs(dots, 0.26)}`;

const FACING = { tick: true, ray: true };
/** What one dark module at `at` turns into inside a soft zone. */
function markAt({ mark, focus }, at, r) {
  const [source, pen] = MARKS[mark];
  const turn = FACING[mark]
    ? Math.atan2(at[1] - focus[1], at[0] - focus[0]) + Math.PI / 2
    : mark === 'sprinkle'
      ? r.pick([0, 0.9, 1.8, 2.5])
      : r.between(-0.15, 0.15);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return parse(source).map((stroke) => ({
    ...stroke,
    pen,
    pts: stroke.pts.map(([x, y]) => [
      at[0] + x * c - y * s,
      at[1] + x * s + y * c,
    ]),
  }));
}

/** A look as its author means it: clean lines, soft zones filled by chance like in a code. */
export function asDesigned(look, seed = 1) {
  const r = rng(seed);
  const shape = pose(look, 1, 1, 0, false);
  const { cells, zones } = shape;
  const marks = [];
  // Of the sixteen ways to lie on the modules take the one with most room in the zones.
  let best = { count: -1 };
  for (let phase = 0; phase < 16; phase++) {
    const at = [];
    for (let k = cells.starts[phase]; k < cells.starts[phase + 1]; k++)
      if (cells.zone[k] >= 0 && cells.d[k] > 0.8) at.push(k);
    if (at.length > best.count) best = { count: at.length, at, phase };
  }
  for (const k of best.at) {
    const zone = zones[cells.zone[k]];
    if (r.next() > (zone.wanted ? 0.85 : 0.5)) continue;
    const x = cells.x[k] + 0.5 - (best.phase & 3) / 4;
    const y = cells.y[k] + 0.5 - (best.phase >> 2) / 4;
    marks.push(...markAt(zone, [x, y], r));
  }
  return { strokes: shape.strokes.concat(marks) };
}

/** Where a picture's strokes lie; an empty one (rays only) counts as a point. */
export const frameOf = ({ strokes, dots = [] }) =>
  bounds(strokes.concat(dots.length ? [{ pts: dots }] : []));

/** One drawing, centred on white. */
export function pngOf(art, side = 320) {
  const b = frameOf(art);
  const span = Math.max(b.w, b.h) + 2.4;
  const x = b.x0 + b.w / 2 - span / 2;
  const y = b.y0 + b.h / 2 - span / 2;
  return toPng(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="${near(x)} ${near(y)} ${near(span)} ${near(span)}"><rect x="${near(x)}" y="${near(y)}" width="100%" height="100%" fill="#fff"/>${inkOf(art)}</svg>`,
  );
}
export const toPng = (svg) =>
  new Resvg(svg, { font: { loadSystemFonts: true } }).render().asPng();
