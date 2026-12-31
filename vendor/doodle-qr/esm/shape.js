// Generated from upstream/engine/shape.js by scripts/sync-doodle-qr.mjs. Do not edit.
// Copyright (c) 2026 Arman Khan. MIT License, see ../LICENSE.
// Drawings as lookup tables: what a letter or doodle, in a given size and pose, asks of the QR
// modules around it. No DOM. Units are QR modules; positions are quarter modules.

import { parse, GLYPHS } from './ink.js';
import { bounds, mapped, moved } from './common.js';

const Q = 4;
const CLEAR = 0.52; // distance a pen line keeps from the centre of a light module
const STRAY = 2.4; // price of a dark module that no drawing covers
const REACH = 1; // how far from its lines a drawing cares about modules

// ---- What a drawing asks of the modules around it ------------------------

/** Straight-line interpolation through [x, y] knots, flat beyond the ends. */
const line = (d, ...knots) => {
  for (let i = 1; i < knots.length; i++)
    if (d <= knots[i][0]) {
      const [a, p] = knots[i - 1];
      const [b, q] = knots[i];
      return d <= a ? p : p + ((q - p) * (d - a)) / (b - a);
    }
  return knots[knots.length - 1][1];
};

// Each writes [price if the module is dark, price if it is light], given the distance to
// the nearest line, how much the likeness depends on that point, whether the module is
// enclosed by the drawing, and the soft zone it lies in, if any.
const ramp = (...knots) => {
  const steps = Float32Array.from({ length: 65 }, (_, i) => line((i / 64) * REACH, ...knots));
  return (d) => steps[d >= REACH ? 64 : Math.round((d / REACH) * 64)];
};
const [handDark, handLight] = [
  ramp([0.16, 0], [0.42, 1.4], [0.68, 6.5], [0.9, 6], [REACH, STRAY + 1]),
  ramp([0.12, 3], [0.3, 1.2], [CLEAR, 0]),
];
const HAND = (d, _key, inside, _zone, out) => {
  out[0] = inside && d > 0.5 ? 7 : handDark(d);
  out[1] = handLight(d);
};
const [artOut, artIn, artLight, softDark, softWanted] = [
  ramp([0.2, 0], [0.42, 1], [0.66, 4.5], [0.85, 4], [REACH, STRAY]),
  ramp([0.2, 0], [0.42, 1], [0.66, 4.5], [0.95, 5]),
  ramp([0.15, 1.2], [0.3, 0.6], [CLEAR, 0]),
  ramp([0.55, 1.2], [0.8, 0.35]),
  ramp([0.55, 1.2], [0.8, 0]),
];
const ART = (d, key, inside, zone, out) => {
  if (zone && d > 0.55) {
    out[0] = zone.wanted ? softWanted(d) : softDark(d);
    out[1] = zone.wanted ? 0.9 : 0;
  } else {
    out[0] = inside ? artIn(d) : artOut(d);
    out[1] = artLight(d) * (1 + 2.6 * key);
  }
};

/** Points in an order that jumps about, so that a clash with something else turns up early. */
function scattered(points) {
  const n = points.length / 2;
  const out = new Int16Array(n * 2);
  const step = [37, 31, 29, 23].find((k) => n % k) ?? 1;
  for (let i = 0; i < n; i++) {
    const k = (i * step) % n;
    out[i * 2] = points[k * 2];
    out[i * 2 + 1] = points[k * 2 + 1];
  }
  return out;
}

/** Marks the grid points inside a closed loop (and outside its hole) with `mark`. */
function fillLoop(map, W, H, gx, gy, { pts, hole, focus }, mark) {
  for (let j = 0; j < H; j++) {
    const y = (j + gy) / Q + 1e-4;
    const cuts = [];
    for (let i = 0, k = pts.length - 1; i < pts.length; k = i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[k];
      if (ay > y !== by > y) cuts.push(((bx - ax) * (y - ay)) / (by - ay) + ax);
    }
    cuts.sort((p, q) => p - q);
    for (let c = 0; c + 1 < cuts.length; c += 2)
      for (
        let i = Math.max(0, Math.ceil(cuts[c] * Q) - gx);
        i <= Math.min(W - 1, Math.floor(cuts[c + 1] * Q) - gx);
        i++
      )
        if (!hole || Math.hypot((i + gx) / Q - focus[0], y - focus[1]) >= hole) map[j * W + i] = mark;
  }
}

/**
 * A drawing as lookup tables. Modules sit on a whole grid and drawings on a quarter one, so
 * there are 16 ways to lie on the modules; `cells` lists the modules that matter for each.
 */
function shapeOf(strokes, prices, zones = []) {
  const b = bounds(strokes.length ? strokes : zones);
  const z = bounds(strokes.concat(zones));
  const margin = Math.ceil(REACH * Q);
  const gx = Math.floor(z.x0 * Q) - margin - 1;
  const gy = Math.floor(z.y0 * Q) - margin - 1;
  const W = Math.ceil(z.x1 * Q) + margin + 2 - gx;
  const H = Math.ceil(z.y1 * Q) + margin + 2 - gy;
  const size = W * H;
  const d = new Float32Array(size).fill(99);
  const key = new Float32Array(size);
  const inked = new Uint8Array(size);
  const probe = [];
  for (const { pts, keys } of strokes)
    for (let p = 0; p < pts.length; p++) {
      const x = pts[p][0] * Q - gx;
      const y = pts[p][1] * Q - gy;
      const ci = Math.round(x);
      const cj = Math.round(y);
      if (!inked[cj * W + ci]) {
        inked[cj * W + ci] = 1;
        probe.push(ci + gx, cj + gy);
      }
      for (let j = Math.max(0, cj - margin); j <= Math.min(H - 1, cj + margin); j++)
        for (let i = Math.max(0, ci - margin); i <= Math.min(W - 1, ci + margin); i++) {
          const q = (i - x) * (i - x) + (j - y) * (j - y);
          const k = j * W + i;
          if (q < d[k]) {
            d[k] = q;
            key[k] = keys[p];
          }
        }
    }
  for (let k = 0; k < size; k++) d[k] = Math.sqrt(d[k]) / Q;
  const outside = new Uint8Array(size);
  const stack = [0];
  outside[0] = 1;
  const spread = (m) => {
    if (m >= 0 && m < size && !outside[m] && d[m] > 0.2) {
      outside[m] = 1;
      stack.push(m);
    }
  };
  while (stack.length) {
    const k = stack.pop();
    const i = k % W;
    if (i > 0) spread(k - 1);
    if (i < W - 1) spread(k + 1);
    spread(k - W);
    spread(k + W);
  }
  const soft = new Int8Array(size).fill(-1);
  for (let i = zones.length - 1; i >= 0; i--) fillLoop(soft, W, H, gx, gy, zones[i], i);
  const counts = new Int32Array(Q * Q);
  const phaseOf = new Int8Array(size).fill(-1);
  const body = [];
  for (let k = 0; k < size; k++) {
    const i = k % W;
    const a = i + gx;
    const c = (k - i) / W + gy;
    const inside = !outside[k] && d[k] > 0.2;
    if (inside || d[k] <= 0.2 || zones[soft[k]]?.wanted) body.push(a, c);
    if (d[k] >= REACH && !inside && soft[k] < 0) continue;
    phaseOf[k] = ((2 - c) & 3) * Q + ((2 - a) & 3);
    counts[phaseOf[k]]++;
  }
  const starts = new Int32Array(Q * Q + 1);
  for (let p = 0; p < Q * Q; p++) starts[p + 1] = starts[p] + counts[p];
  const total = starts[Q * Q];
  const cells = {
    starts,
    x: new Int8Array(total),
    y: new Int8Array(total),
    zone: new Int8Array(total),
    dark: new Float32Array(total),
    light: new Float32Array(total),
    d: new Float32Array(total),
    gap: new Float32Array(total),
  };
  const next = starts.slice();
  const price = [0, 0];
  for (let k = 0; k < size; k++) {
    const phase = phaseOf[k];
    if (phase < 0) continue;
    const i = k % W;
    const a = i + gx;
    const c = (k - i) / W + gy;
    const at = next[phase]++;
    prices(d[k], key[k], !outside[k] && d[k] > 0.2, zones[soft[k]], price);
    cells.x[at] = (a + (phase & 3) - 2) / Q;
    cells.y[at] = (c + (phase >> 2) - 2) / Q;
    cells.dark[at] = price[0];
    cells.light[at] = price[1];
    cells.zone[at] = soft[k];
    cells.d[at] = d[k];
    cells.gap[at] = d[k] < 0.27 ? 1 + 2 * key[k] : 0;
  }
  // The length of all lines, with corners and small features counted threefold.
  const length = strokes.reduce((a, o) => a + o.keys.reduce((c, v) => c + (1 + 2 * v) / Q, 0), 0);
  return {
    strokes,
    zones,
    length,
    b,
    mass: body.length / 2 / (Q * Q),
    cells,
    probe: scattered(probe),
    body: Int16Array.from(body),
  };
}

// ---- Letters and poses ---------------------------------------------------

// Width, height, slant, how odd it looks.
const SIZES = [
  [1, 1, 0, 0],
  [0.86, 1, 0, 0.25],
  [1.18, 1, 0, 0.3],
  [1, 1.12, 0, 0.3],
  [1, 0.9, 0, 0.3],
  [1, 1, 0.13, 0.35],
  [1, 1, -0.1, 0.4],
  [0.86, 1.12, 0, 0.6],
  [1.18, 0.9, 0, 0.6],
  [0.86, 1, 0.13, 0.6],
  [1.18, 1, 0.13, 0.6],
];
const letters = new Map();
/** One letter in its various proportions, left edge at x = 0 and baseline at y = 0. */
function letterShapes(ch, scale) {
  const key = ch + scale;
  if (!letters.has(key))
    letters.set(
      key,
      SIZES.map(([sx, sy, slant, odd]) => {
        const raw = mapped(parse(GLYPHS[ch]), ([x, y]) => [(x * sx - (y - 2) * slant) * scale, (y - 2) * sy * scale]);
        const b = bounds(raw);
        const s = shapeOf(moved(raw, -b.x0, 0), HAND);
        return { ...s, odd, ch, scale, w: Math.round(s.b.w * Q) };
      }),
    );
  return letters.get(key);
}

const WANTED = { ray: true }; // marks a drawing needs, rather than merely allows
const STRETCH = [0.95, 1.05];
const TILT = [0.05];
const TURNS = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);
/** One look of a doodle at a given size and pose, its top left corner at the origin unless `still`. */
function pose(look, size, stretch, turn, flip, still = false) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const m = flip ? -1 : 1;
  const put = ([x, y]) => {
    const px = x * m * size * stretch;
    const py = (y * size) / stretch;
    return [px * c - py * s, px * s + py * c];
  };
  const raw = mapped(parse(look.ink ?? ''), put);
  const zones = (look.soft ?? []).map(([mark, region, focus, hole = 0]) => ({
    mark,
    wanted: WANTED[mark],
    hole: hole * size,
    focus: focus && put(focus.split(',').map(Number)),
    pts: (region === 'outline' ? raw[0] : mapped(parse(region), put)[0]).pts,
  }));
  const b = bounds(raw.length ? raw : zones);
  const [dx, dy] = still ? [0, 0] : [-b.x0, -b.y0];
  return shapeOf(
    moved(raw, dx, dy),
    ART,
    zones.map((z) => ({
      ...z,
      focus: z.focus && [z.focus[0] + dx, z.focus[1] + dy],
      pts: z.pts.map(([x, y]) => [x + dx, y + dy]),
    })),
  );
}

/** A random pose of a look. Each look has a few dozen at most; they are kept once built. */
function anyPose(look, r) {
  const turns = look.turns ? TURNS : TILT;
  const [lo, hi] = look.size;
  const poses = (look.poses ??= new Array(3 * STRETCH.length * 2 * turns.length));
  const k = Math.floor(r.next() * poses.length);
  const flip = look.fixed ? 0 : k % 2;
  const step = (k >> 1) % 3;
  const rest = Math.floor(k / 6);
  return (poses[k] ??= pose(
    look,
    lo + ((hi - lo) * step) / 2,
    STRETCH[rest % STRETCH.length],
    turns[Math.floor(rest / STRETCH.length)],
    flip,
  ));
}

export { Q, CLEAR, STRAY, ART, artOut, artLight, shapeOf, letterShapes, pose, anyPose };
