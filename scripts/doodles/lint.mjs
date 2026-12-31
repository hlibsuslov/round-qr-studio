// Checks drawings before anyone looks at them: format, size, and what will go wrong in a code.
//
//   node scripts/doodles/lint.mjs <set|originals> [--only a,b] [--numbers] [--json]
//
// "error" means that the engine cannot use the drawing or that it is likely to fail; "warn" is worth
// a look. The limits are the edges of the engine's own 70 + 19 drawings: --numbers prints what they
// were read from.
import { fileURLToPath } from 'node:url';
import {
  bounds,
  loadSet,
  looksOf,
  MARKS,
  operands,
  option,
  parse,
  pose,
} from './look.mjs';

const NUMBER = String.raw`-?(?:\d+\.?\d*|\.\d+)`;
const POINT = new RegExp(`^${NUMBER},${NUMBER}!?$`);
const ELLIPSE = new RegExp(`^o\\s+${NUMBER},${NUMBER},${NUMBER},${NUMBER}$`);

/** Limits by kind; each was set so that nearly all of the originals stay inside. */
export const LIMITS = {
  big: {
    short: [4, 7.8],
    long: [4.6, 10],
    strokes: 9,
    mass: [11, 46],
    line: [12, 46],
    melt: 2,
    tight: 9,
    empty: 4.5,
    pinned: 34,
  },
  mini: {
    short: [1.8, 4],
    long: [2.3, 4.7],
    strokes: 5,
    mass: [2, 13],
    line: [3, 16.5],
    melt: 1.6,
    tight: 5,
    empty: 1,
    pinned: 13,
  },
};

function syntax({ ink, soft = [], size }) {
  const found = [];
  const stroke = (source, where) => {
    const s = source.trim();
    if (!s) return found.push(`${where}: empty stroke`);
    if (s.startsWith('o'))
      return ELLIPSE.test(s) || found.push(`${where}: bad ellipse "${s}"`);
    const points = s.split(/\s+/);
    const closed = points.at(-1) === 'z';
    if (closed) points.pop();
    const bad = points.filter((p) => !POINT.test(p));
    if (bad.length) found.push(`${where}: bad point "${bad[0]}"`);
    if (closed && points.length < 3)
      found.push(`${where}: a loop needs three points`);
    return null;
  };
  if (typeof ink !== 'string' || !ink.trim()) return ['ink is missing'];
  ink.split('/').forEach((s, i) => stroke(s, `stroke ${i + 1}`));
  if (
    !Array.isArray(size) ||
    size.length !== 2 ||
    !size.every(Number.isFinite) ||
    size[0] > size[1] ||
    size[0] < 0.5 ||
    size[1] > 1.6
  )
    found.push('size must be [low, high] between .5 and 1.6');
  if (!Array.isArray(soft)) return [...found, 'soft must be a list'];
  soft.forEach((zone, i) => {
    const where = `zone ${i + 1}`;
    if (!Array.isArray(zone))
      return found.push(`${where}: must be [mark, region, focus?, hole?]`);
    const [mark, region, focus, hole] = zone;
    if (!MARKS[mark]) found.push(`${where}: unknown mark "${mark}"`);
    if (typeof region !== 'string')
      return found.push(`${where}: region is missing`);
    if (region !== 'outline') {
      if (region.includes('/')) found.push(`${where}: one loop only`);
      stroke(region, where);
      if (!region.trim().startsWith('o') && !region.trim().endsWith('z'))
        found.push(`${where}: the loop must end in z`);
    }
    if (focus !== undefined && !POINT.test(focus))
      found.push(`${where}: bad focus`);
    if ((mark === 'tick' || mark === 'ray' || hole) && !focus)
      found.push(`${where}: ${mark} needs a focus`);
    return null;
  });
  return found;
}

// ---- Measuring ---------------------------------------------------------------

const TOUCH = 0.35; // lines this close are meant to meet
const APART = 0.85; // lines, or a line and a dot, closer than this are drawn as one blot
const TIGHT = 1.25; // closer than this there is no light module between them, so they often touch
/** Length of line that runs beside another line, or a dot, at a distance between `from` and `to`. */
function beside(strokes, from, to) {
  const points = strokes.flatMap(({ pts, closed }, s) =>
    pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      return {
        p,
        s,
        i,
        n: pts.length,
        closed,
        dot: pts.length === 1,
        turn: Math.atan2(b[1] - a[1], b[0] - a[0]),
      };
    }),
  );
  const gap = (u, v) => Math.hypot(u.p[0] - v.p[0], u.p[1] - v.p[1]);
  /** Neighbours along the pen's own way do not count. */
  const apart = (u, v) => {
    if (u.s !== v.s) return true;
    const along = Math.abs(u.i - v.i);
    return (u.closed ? Math.min(along, u.n - along) : along) * 0.25 >= 2;
  };
  const meets = points.map((u) =>
    points.some((v) => apart(u, v) && gap(u, v) < TOUCH),
  );
  const spots = [];
  let length = 0;
  for (const u of points) {
    const hit = points.some((v) => {
      if (u === v || !apart(u, v)) return false;
      const d = gap(u, v);
      if (d >= to || d < from) return false;
      if (u.dot || v.dot) return u.dot;
      return Math.abs(Math.sin(u.turn - v.turn)) < 0.5;
    });
    // Where two lines join they are close by nature.
    if (!hit || (!u.dot && points.some((v, k) => meets[k] && gap(u, v) < 1)))
      continue;
    length += u.dot ? 1 : 0.25;
    spots.push(u.p);
  }
  return { length, spots };
}

/** 1:1:3:1:1 across and down at the same place, with lines as wide as a module: a false corner square. */
function finderLike(strokes) {
  const F = 8;
  const b = bounds(strokes);
  const W = Math.ceil((b.w + 3) * F);
  const H = Math.ceil((b.h + 3) * F);
  const dark = new Uint8Array(W * H);
  for (const { pts } of strokes)
    for (const [x, y] of pts) {
      const cx = (x - b.x0 + 1.5) * F;
      const cy = (y - b.y0 + 1.5) * F;
      for (let j = Math.floor(cy - F / 2); j <= cy + F / 2; j++)
        for (let i = Math.floor(cx - F / 2); i <= cx + F / 2; i++)
          if (Math.hypot(i - cx, j - cy) <= F / 2) dark[j * W + i] = 1;
    }
  const centres = (n, m, at) => {
    const out = new Set();
    for (let q = 0; q < m; q++) {
      const runs = [];
      for (let p = 0, from = 0; p <= n; p++)
        if (p === n || (p && at(p, q) !== at(p - 1, q))) {
          runs.push([from, p - from, at(from, q)]);
          from = p;
        }
      for (let k = 0; k + 4 < runs.length; k++) {
        if (!runs[k][2]) continue;
        const five = runs.slice(k, k + 5).map((run) => run[1]);
        const unit = five.reduce((a, v) => a + v, 0) / 7;
        if (unit < F * 0.6 || unit > F * 1.6) continue;
        if (
          five.every(
            (v, i) =>
              Math.abs(v - unit * (i === 2 ? 3 : 1)) <
              unit * (i === 2 ? 1.2 : 0.5),
          )
        )
          for (let p = 0; p < runs[k + 2][1]; p++)
            out.add(`${runs[k + 2][0] + p},${q}`);
      }
    }
    return out;
  };
  const across = centres(W, H, (x, y) => dark[y * W + x]);
  const down = centres(H, W, (y, x) => dark[y * W + x]);
  let both = 0;
  for (const spot of down) {
    const [y, x] = spot.split(',');
    if (across.has(`${x},${y}`)) both++;
  }
  return both / (F * F);
}

/** Numbers about one look at size 1. Areas are in modules. */
export function measure(look) {
  const own = parse(look.ink);
  const b = bounds(own);
  const s = pose(look, 1, 1, 0, false);
  const { cells, zones } = s;
  const all = cells.d.length;
  const area = (test) => {
    let count = 0;
    for (let k = 0; k < all; k++) if (test(k)) count++;
    return count / 16;
  };
  // A dark module costs far more inside the drawing than at the same distance outside it.
  const inside = (k) =>
    cells.zone[k] < 0 && cells.d[k] >= 0.95 && cells.dark[k] > 4.4;
  const melt = beside(s.strokes, TOUCH, APART);
  const tight = beside(s.strokes, APART, TIGHT);
  const back = ([x, y]) => [x + b.x0, y + b.y0];
  const useless = [];
  const drawn = look.soft ?? [];
  zones.forEach((_, z) => {
    if (
      drawn[z][1] !== 'outline' &&
      area((k) => cells.zone[k] === z && cells.d[k] > 0.55) < 0.3
    )
      useless.push(z + 1);
  });
  return {
    short: Math.min(b.w, b.h),
    long: Math.max(b.w, b.h),
    strokes: own.length,
    mass: s.mass,
    line: own.reduce((a, o) => a + (o.pts.length - 1) * 0.25, 0),
    melt: melt.length,
    spots: melt.spots.map(back),
    tight: tight.length,
    tightSpots: tight.spots.map(back),
    empty: area(inside),
    pinned: area(
      (k) =>
        Math.abs(cells.dark[k] - cells.light[k]) > 2.2 && cells.zone[k] < 0,
    ),
    finder: finderLike(own),
    useless,
    crossed: zones.flatMap((_, z) => {
      if (drawn[z][1] === 'outline') return [];
      const crowd = area((k) => cells.zone[k] === z && cells.d[k] < 0.35);
      return crowd > 2.2 ? [z + 1] : [];
    }),
  };
}

// ---- Near-duplicates -----------------------------------------------------------

const GRID = 32;
/** Where the lines run, on a small grid over the drawing's own box, and slightly blurred. */
function print(look, flip) {
  const strokes = parse(look.ink);
  const b = bounds(strokes);
  const span = Math.max(b.w, b.h);
  const map = new Uint8Array(GRID * GRID);
  for (const { pts } of strokes)
    for (const [x, y] of pts) {
      const u = (x - b.x0 + (span - b.w) / 2) / span;
      const v = (y - b.y0 + (span - b.h) / 2) / span;
      const i = Math.round((flip ? 1 - u : u) * (GRID - 3)) + 1;
      const j = Math.round(v * (GRID - 3)) + 1;
      for (let q = -1; q <= 1; q++)
        for (let p = -1; p <= 1; p++) map[(j + q) * GRID + i + p] = 1;
    }
  return map;
}
export function alike(a, b) {
  const one = print(a, false);
  return Math.max(
    ...[false, true].map((flip) => {
      const two = print(b, flip);
      let both = 0;
      let any = 0;
      for (let k = 0; k < one.length; k++) {
        both += one[k] & two[k];
        any += one[k] | two[k];
      }
      return both / any;
    }),
  );
}
export const TWIN = 0.72;

// ---- Verdict ---------------------------------------------------------------------

const f = (v) => +v.toFixed(1);
/** @returns {{errors: string[], warnings: string[], numbers: object|null}} */
export function lint({ look, kind = 'big' }) {
  const errors = syntax(look);
  const warnings = [];
  if (errors.length) return { errors, warnings, numbers: null };
  const m = measure(look);
  const limit = LIMITS[kind];
  const range = (value, [low, high], what, slack) => {
    if (value >= low && value <= high) return;
    (value < low / slack || value > high * slack ? errors : warnings).push(
      `${what} is ${f(value)}, should be ${low} to ${high}`,
    );
  };
  range(m.short, limit.short, 'shorter side', 1.3);
  range(m.long, limit.long, 'longer side', 1.15);
  range(m.mass, limit.mass, 'area taken (modules)', 1.3);
  range(m.line, limit.line, 'total line length', 1.2);
  if (m.strokes > limit.strokes)
    warnings.push(`${m.strokes} strokes, at most ${limit.strokes}`);
  const around = (spots) =>
    [
      ...new Set(
        [0, 0.5, 0.99].map((q) =>
          spots[Math.floor(q * spots.length)].map(f).join(','),
        ),
      ),
    ].join(' and ');
  if (m.melt > limit.melt)
    (m.melt > limit.melt * 2 ? errors : warnings).push(
      `${f(m.melt)} modules of line run closer than ${APART} to another line or dot and will melt together, around ${around(m.spots)}`,
    );
  if (m.tight > limit.tight)
    (m.tight > limit.tight * 1.7 ? errors : warnings).push(
      `${f(m.tight)} modules of line run within ${TIGHT} of another line (limit ${limit.tight}), around ${around(m.tightSpots)}: move them apart or drop one`,
    );
  if (m.empty > limit.empty)
    warnings.push(
      `${f(m.empty)} modules of enclosed area are far from any line and have no soft zone (limit ${limit.empty}): add a zone or a detail`,
    );
  if (m.pinned > limit.pinned)
    warnings.push(
      `asks for ${f(m.pinned)} particular modules (limit ${limit.pinned}): hard to place`,
    );
  if (m.finder > 1.5)
    errors.push(
      'looks like a corner square of a code (1:1:3:1:1): a ring round a solid middle',
    );
  if (m.useless.length)
    warnings.push(
      `zone ${m.useless.join(', ')} has no usable room 0.6 modules away from the lines`,
    );
  if (m.crossed.length)
    warnings.push(
      `zone ${m.crossed.join(', ')} runs over lines: keep it 0.6 modules away`,
    );
  return { errors, warnings, numbers: m };
}

async function main() {
  const [source] = operands();
  if (!source)
    throw new Error(
      'Usage: lint.mjs <set|originals> [--only a,b] [--numbers] [--json]',
    );
  const looks = looksOf(await loadSet(source), option('only'));
  const results = looks.map((entry) => ({ ...entry, ...lint(entry) }));
  // Twins inside the set, and drawings that repeat one of the engine's own.
  const own = source === 'originals' ? [] : looksOf(await loadSet('originals'));
  results.forEach((a, i) => {
    if (!a.numbers) return;
    for (const b of [...results.slice(0, i).filter((o) => o.numbers), ...own])
      if (
        a.kind === b.kind &&
        a.name !== b.name &&
        alike(a.look, b.look) > TWIN
      )
        a.warnings.push(
          `nearly the same as ${own.includes(b) ? 'the original ' : ''}${b.id}`,
        );
  });
  if (option('json'))
    return console.log(
      JSON.stringify(
        results.map(({ id, errors, warnings, numbers }) => ({
          id,
          errors,
          warnings,
          numbers,
        })),
      ),
    );
  if (option('numbers'))
    for (const kind of ['big', 'mini']) {
      const rows = results.filter((o) => o.kind === kind && o.numbers);
      if (!rows.length) continue;
      console.log(
        `\n${kind} (${rows.length})      min    5%   50%   95%   max   highest`,
      );
      for (const key of [
        'short',
        'long',
        'strokes',
        'mass',
        'line',
        'melt',
        'tight',
        'empty',
        'pinned',
        'finder',
      ]) {
        const sorted = rows.toSorted((a, b) => a.numbers[key] - b.numbers[key]);
        const at = (q) =>
          sorted[Math.round(q * (sorted.length - 1))].numbers[key]
            .toFixed(1)
            .padStart(6);
        console.log(
          key.padEnd(12),
          at(0),
          at(0.05),
          at(0.5),
          at(0.95),
          at(1),
          ' ',
          sorted
            .slice(-4)
            .reverse()
            .map((o) => o.id)
            .join(' '),
        );
      }
    }
  for (const { id, errors, warnings } of results)
    for (const [level, list] of [
      ['error', errors],
      ['warn', warnings],
    ])
      for (const text of list) console.log(`${level.padEnd(5)} ${id}: ${text}`);
  const failed = results.filter((o) => o.errors.length).length;
  const warned = results.filter(
    (o) => !o.errors.length && o.warnings.length,
  ).length;
  console.log(
    `${results.length} looks: ${failed} with errors, ${warned} with warnings, ${results.length - failed - warned} clean`,
  );
  if (failed) process.exitCode = 1;
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
