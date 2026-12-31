// Generated from upstream/engine/place.js by scripts/sync-doodle-qr.mjs. Do not edit.
// Copyright (c) 2026 Arman Khan. MIT License, see ../LICENSE.
// Finds places for handwriting and doodles where they already agree with the modules
// a scanner will look at. Drawings keep their shape; only place, size and pose vary.
// No DOM. Units are QR modules; positions are quarter modules.

import { parse } from './ink.js';
import { Q, STRAY, ART, artOut, artLight, shapeOf, letterShapes, anyPose } from './shape.js';

// ---- The page ------------------------------------------------------------

/** @param known known[y][x] is 0, 1 or null; `corner(x, y)` marks modules that belong to the corner squares */
function makePage(n, known, corner) {
  const side = n * Q + 1;
  const wall = new Uint8Array(side * side);
  const room = new Float32Array(side * side);
  let drawings = [];
  // How sure we are that a module will be dark, or light. Undecided modules have neither.
  const dark = new Float32Array(n * n);
  const light = new Float32Array(n * n);
  const ours = (x, y) => x >= 0 && y >= 0 && x < n && y < n && !corner(x, y);
  const believe = (matrix, trust) => {
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const v = known[y][x] ?? matrix?.[y][x];
        const w = !ours(x, y) || v === undefined ? 0 : known[y][x] === null ? trust : 1;
        dark[y * n + x] = v === 1 ? w : 0;
        light[y * n + x] = v === 0 ? w : 0;
      }
  };
  believe();
  // Two-sweep distance transform over part of the page; distances only ever shrink in here.
  const sweep = (i0, j0, i1, j1) => {
    const D = 1 / Q;
    const G = Math.SQRT2 / Q;
    const W = side;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * W + i;
        let v = room[k];
        if (i) v = Math.min(v, room[k - 1] + D);
        if (j) {
          v = Math.min(v, room[k - W] + D);
          if (i) v = Math.min(v, room[k - W - 1] + G);
          if (i < W - 1) v = Math.min(v, room[k - W + 1] + G);
        }
        room[k] = v;
      }
    for (let j = j1; j >= j0; j--)
      for (let i = i1; i >= i0; i--) {
        const k = j * W + i;
        let v = room[k];
        if (i < W - 1) v = Math.min(v, room[k + 1] + D);
        if (j < side - 1) {
          v = Math.min(v, room[k + W] + D);
          if (i) v = Math.min(v, room[k + W - 1] + G);
          if (i < W - 1) v = Math.min(v, room[k + W + 1] + G);
        }
        room[k] = v;
      }
  };
  const block = (x0, y0, x1, y1) => {
    for (let j = y0 * Q; j <= y1 * Q; j++) for (let i = x0 * Q; i <= x1 * Q; i++) wall[j * side + i] = 1;
  };
  block(0, 0, 7, 7);
  block(n - 7, 0, n, 7);
  block(0, n - 7, 7, n);
  if (n > 21) block(n - 9, n - 9, n - 4, n - 4);

  /** Marks the ink and insides of drawings as taken and returns the box around them. */
  const take = (list) => {
    ways = null;
    let i0 = side;
    let j0 = side;
    let i1 = 0;
    let j1 = 0;
    for (const { s, X, Y } of list)
      for (let k = 0; k < s.body.length; k += 2) {
        const x = s.body[k] + X;
        const y = s.body[k + 1] + Y;
        if (x < 0 || y < 0 || x >= side || y >= side) continue;
        room[y * side + x] = 0;
        if (x < i0) i0 = x;
        if (x > i1) i1 = x;
        if (y < j0) j0 = y;
        if (y > j1) j1 = y;
      }
    return [i0, j0, i1, j1];
  };
  const layOut = () => {
    for (let k = 0; k < room.length; k++) room[k] = wall[k] ? 0 : 99;
    take(drawings);
    sweep(0, 0, side - 1, side - 1);
  };
  let ways = null; // built when first needed
  /** For every point, whether a line would be too close there, 2 further right, 4 ... 62: one bit each. */
  const waysFor = (gap) => {
    if (ways?.gap === gap) return ways.map;
    const map = new Int32Array(side * side).fill(-1);
    for (let j = 1; j < side - 1; j++)
      for (let i = side - 2; i > 0; i--) {
        const k = j * side + i;
        map[k] = (i + 2 < side - 1 ? map[k + 2] << 1 : -2) | (room[k] < gap ? 1 : 0);
      }
    ways = { gap, map };
    return map;
  };
  const FAR = 5 * Q; // blank spots are never wider than this
  layOut();

  return {
    n,
    side,
    room,
    believe,
    get drawings() {
      return drawings;
    },
    set drawings(list) {
      drawings = list;
      layOut();
    },
    add(put) {
      drawings = drawings.concat(put);
      const [i0, j0, i1, j1] = take(put);
      if (i1 >= i0)
        sweep(Math.max(0, i0 - FAR), Math.max(0, j0 - FAR), Math.min(side - 1, i1 + FAR), Math.min(side - 1, j1 + FAR));
    },
    drop(gone) {
      drawings = drawings.filter((o) => !gone.includes(o));
      layOut();
    },
    waysFor,
    /** Whether a module could still turn out dark, as far as is known. */
    mayBeDark: (x, y) => ours(x, y) && light[y * n + x] < 1,
    roomAt: (x, y) => room[Math.round(y * Q) * side + Math.round(x * Q)] ?? 0,
    /** What a pen line crossing column `c` at height `y` costs. */
    dab(c, y) {
      let sum = 0;
      for (let j = Math.max(0, Math.floor(y - 1)); j <= Math.min(n - 1, y + 1); j++) {
        const m = j * n + c;
        const d = Math.abs(j + 0.5 - y);
        sum += dark[m] * (artOut(d) - STRAY) + light[m] * artLight(d);
      }
      return sum;
    },
    free(s, X, Y, gap) {
      const { probe } = s;
      for (let k = 0; k < probe.length; k += 2) {
        const x = probe[k] + X;
        const y = probe[k + 1] + Y;
        if (x < 1 || y < 1 || x >= side - 1 || y >= side - 1 || room[y * side + x] < gap) return false;
      }
      return true;
    },
    /** How badly a drawing here would disagree with what is known; negative if it covers dark modules that need covering. */
    cost(s, X, Y) {
      const c = s.cells;
      const phase = (Y & 3) * Q + (X & 3);
      const X0 = X >> 2;
      const Y0 = Y >> 2;
      let sum = 0;
      for (let k = c.starts[phase]; k < c.starts[phase + 1]; k++) {
        const x = X0 + c.x[k];
        const y = Y0 + c.y[k];
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        const m = y * n + x;
        sum += dark[m] * (c.dark[k] - STRAY) + light[m] * c.light[k];
      }
      return sum;
    },
    /** Calls back for every module a placed drawing cares about. */
    each({ s, X, Y }, visit) {
      const c = s.cells;
      const phase = (Y & 3) * Q + (X & 3);
      const X0 = X >> 2;
      const Y0 = Y >> 2;
      for (let k = c.starts[phase]; k < c.starts[phase + 1]; k++) {
        const x = X0 + c.x[k];
        const y = Y0 + c.y[k];
        if (ours(x, y)) visit(x, y, c.dark[k], c.light[k], c.zone[k], c.d[k], c.gap[k]);
      }
    },
  };
}

// ---- Handwriting ---------------------------------------------------------

/**
 * Writes one line of text, choosing every letter's place and proportions together
 * so that the whole line agrees with the known modules as well as it can.
 * `area` is [left, right, highest baseline, lowest baseline]. A `rough` line tries fewer proportions.
 */
function writeLine(page, text, scale, [x0, x1, y0, y1], r, { gap = 0.95, rough = false } = {}) {
  const X0 = Math.ceil(x0 * Q);
  const X1 = Math.floor(x1 * Q);
  const Y0 = Math.ceil(y0 * Q);
  const Y1 = Math.floor(y1 * Q);
  const NX = X1 - X0 + 1;
  const NY = Y1 - Y0 + 1;
  if (NX < 2 || NY < 1) return null;
  const near = scale < 0.95 ? 3 : 4; // letters keep a module apart, or two upright strokes fight over the same modules
  const wide = Math.round(1.8 * Q * scale);
  const steps = [];
  let before = null;
  let wasSpace = false;
  const anchor = r.next();
  const drift = r.between(-0.02, 0.02);
  for (const ch of text) {
    if (ch === ' ') {
      wasSpace = true;
      continue;
    }
    const start = new Float32Array(NX * NY).fill(Infinity);
    const from = new Int32Array(NX * NY).fill(-1);
    if (!before)
      for (let k = 0; k < start.length; k++) start[k] = Math.abs((k % NX) / NX - anchor * 0.3) * 1.5 + r.next() * 0.2;
    else {
      const lo = wasSpace ? wide + 1 : near;
      const hi = wasSpace ? wide * 2 : near + 3;
      for (let y = 0; y < NY; y++)
        for (let x = lo; x < NX; x++)
          for (let g = lo; g <= hi && g <= x; g++)
            for (let dy = -2; dy <= 2; dy++) {
              if (y + dy < 0 || y + dy >= NY) continue;
              const k = (y + dy) * NX + x - g;
              const c = before[k] + dy * dy * 0.16 + (wasSpace ? (g - lo) * 0.03 : (g - near) * 0.12) + dy * drift;
              if (c < start[y * NX + x]) {
                start[y * NX + x] = c;
                from[y * NX + x] = k;
              }
            }
    }
    const after = new Float32Array(NX * NY).fill(Infinity);
    const via = new Int32Array(NX * NY * 2).fill(-1);
    const shapes = rough ? letterShapes(ch, scale).slice(0, 4) : letterShapes(ch, scale);
    const odd = steps.length & 1;
    shapes.forEach((s, which) => {
      const taste = s.odd + r.next() * 0.35;
      for (let y = 0; y < NY; y++)
        for (let x = (y + odd) & 1; x + s.w < NX; x += 2) {
          const base = start[y * NX + x];
          if (base === Infinity || !page.free(s, X0 + x, Y0 + y, gap)) continue;
          const c = base + taste + page.cost(s, X0 + x, Y0 + y);
          const k = y * NX + x + s.w;
          if (c < after[k]) {
            after[k] = c;
            via[k * 2] = which;
            via[k * 2 + 1] = x;
          }
        }
    });
    steps.push({ ch, from, via, shapes });
    before = after;
    wasSpace = false;
  }
  let k = 0;
  for (let i = 1; i < before.length; i++) if (before[i] < before[k]) k = i;
  if (before[k] === Infinity) return null;
  const cost = before[k];
  const put = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const { from, via, shapes, ch } = steps[i];
    const y = Math.floor(k / NX);
    const x = via[k * 2 + 1];
    put.unshift({ kind: 'text', name: ch, s: shapes[via[k * 2]], X: X0 + x, Y: Y0 + y });
    k = from[y * NX + x];
  }
  return { cost, put, low: Math.max(...put.map((p) => p.Y)) / Q };
}

/** The same letter in the proportions and place, within half a module, that suit the modules best. */
function reletter(page, old, r) {
  let best = null;
  for (const s of letterShapes(old.s.ch, old.s.scale))
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const X = old.X + dx + Math.round((old.s.w - s.w) / 2);
        const Y = old.Y + dy;
        if (!page.free(s, X, Y, 0.95)) continue;
        const cost = page.cost(s, X, Y) + s.odd + (Math.abs(dx) + Math.abs(dy)) * 0.1 + r.next() * 1.5;
        if (!best || cost < best.cost) best = { ...old, cost, s, X, Y };
      }
  return best;
}

// ---- Doodles -------------------------------------------------------------

/**
 * The best of `looks` random poses, each tried at every position that covers the spot.
 * Big drawings that agree with the modules win, unless `veto` turns them down.
 */
function fillSpot(page, pool, [hx, hy], r, { looks, veto, gap = 0.9, reward = 0.13, floor = 0 }) {
  let best = null;
  const ways = page.waysFor(gap);
  const HX = Math.round(hx * Q);
  const HY = Math.round(hy * Q);
  for (let t = 0; t < looks && pool.length; t++) {
    const { id, name, look, taste } = r.pick(pool);
    const s = anyPose(look, r);
    const w = Math.ceil(s.b.w * Q);
    const h = Math.ceil(s.b.h * Q);
    const worth = taste + r.next() * 1.2 + reward * s.mass;
    if (s.wide !== page.side) {
      s.wide = page.side;
      s.spots = new Int32Array(s.probe.length / 2);
      for (let k = 0; k < s.spots.length; k++) s.spots[k] = s.probe[k * 2 + 1] * page.side + s.probe[k * 2];
    }
    const { spots } = s;
    for (let Y = Math.max(1, HY - h); Y <= Math.min(page.side - 2 - h, HY); Y++)
      for (let from = Math.max(1, HX - w) + ((Y + t) & 1), end = Math.min(page.side - 2 - w, HX); from <= end; from += 64) {
        const here = Y * page.side + from;
        const count = Math.min(32, ((end - from) >> 1) + 1);
        const all = count === 32 ? -1 : (1 << count) - 1;
        let taken = ~all;
        for (let k = 0; k < spots.length && taken !== -1; k++) taken |= ways[here + spots[k]];
        for (let open = ~taken; open; open &= open - 1) {
          const X = from + 2 * (31 - Math.clz32(open & -open));
          const value = worth - page.cost(s, X, Y);
          if (value <= floor || (best && value <= best.value)) continue;
          const found = { kind: 'art', value, id, name, s, X, Y };
          if (!veto?.(found)) best = found;
        }
      }
  }
  return best;
}

/**
 * A wavy pen line through a blank spot, like an underline. A swing of half a module every
 * four modules meets every other module and passes the ones between, which is just what the
 * code's own dotted row needs; elsewhere it bends its way as the modules ask.
 */
function waveAt(page, [hx, hy], r) {
  const { n } = page;
  const ys = [];
  const phase = Math.floor(r.next() * 4);
  const base = Math.round(hy * Q) / Q;
  for (let y = base - 1; y <= base + 1; y += 1 / Q) if (y > 0.4 && y < n - 0.4) ys.push(y);
  const best = [];
  let top = null;
  for (let c = 0; c < n; c++) {
    best.push(
      ys.map((y, i) => {
        if (page.roomAt(c + 0.5, y) < 0.9 || page.roomAt(c, y) < 0.8) return null;
        const swing = base + 0.5 * Math.sin(((c + phase) * Math.PI) / 2);
        let gain = 0.5 - page.dab(c, y) - 0.25 * Math.abs(y - swing);
        let from = -1;
        let before = 0;
        ys.forEach((y0, j) => {
          const b = c && best[c - 1][j];
          const step = Math.abs(y0 - y);
          if (b && step <= 0.75 && b.sum - 0.4 * step * step > before) {
            before = b.sum - 0.4 * step * step;
            from = j;
          }
        });
        const here = { sum: before + gain, from, length: from < 0 ? 1 : best[c - 1][from].length + 1, c, i };
        if (here.length >= 4 && c + 1 > hx && c + 1 - here.length <= hx && (!top || here.sum > top.sum)) top = here;
        return here;
      }),
    );
  }
  if (!top) return null;
  const knots = [];
  for (let o = top; o; o = o.from < 0 ? null : best[o.c - 1][o.from]) knots.unshift([o.c + 0.5, ys[o.i]]);
  const s = shapeOf(parse(knots.map(([x, y]) => `${x},${y}`).join(' ')), ART);
  return { kind: 'wave', value: top.sum, id: 'wave', name: 'wave', s, X: 0, Y: 0 };
}

export { makePage, writeLine, reletter, fillSpot, waveAt };
