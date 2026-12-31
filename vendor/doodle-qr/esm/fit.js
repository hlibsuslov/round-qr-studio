// Generated from upstream/engine/fit.js by scripts/sync-doodle-qr.mjs. Do not edit.
// Copyright (c) 2026 Arman Khan. MIT License, see ../LICENSE.
// Makes a page of pen lines and a QR code agree without spoiling the drawings: says which
// modules the page would like dark or light, nudges lines by a fraction of a module, and
// lifts the pen for a moment where a light module sits right on a line. No DOM.

import { CLEAR } from './shape.js';

const HOLE = 0.28; // radius kept white around every light module centre
const APART = 0.86; // closest two lines may come to each other while being nudged
const BLANK = 4.5; // price of a dark module out in the open
const HOLD = { text: 1.6, art: 1, wave: 0.6, speck: 1 }; // whose wishes count most

/** Nearest line to every module centre: distance, stroke and point. */
function survey(strokes, n, reach = 1.6) {
  const near = Array.from({ length: n * n }, () => ({ d: 9, s: -1, i: -1 }));
  strokes.forEach(({ pts }, s) =>
    pts.forEach(([x, y], i) => {
      for (let my = Math.max(0, Math.floor(y - reach)); my <= Math.min(n - 1, y + reach); my++)
        for (let mx = Math.max(0, Math.floor(x - reach)); mx <= Math.min(n - 1, x + reach); mx++) {
          const d = Math.hypot(mx + 0.5 - x, my + 0.5 - y);
          const c = near[my * n + mx];
          if (d < c.d) {
            c.d = d;
            c.s = s;
            c.i = i;
          }
        }
    }),
  );
  return near;
}

/**
 * What the solver should aim for, how much each module matters, and which modules lie in
 * a soft zone, where a dark one becomes a detail of the drawing.
 */
function wishes(page) {
  const { n } = page;
  const dark = new Float32Array(n * n).fill(Infinity);
  const light = new Float32Array(n * n);
  const hold = new Float32Array(n * n).fill(1);
  const close = new Float32Array(n * n).fill(9);
  const owner = new Array(n * n).fill(null);
  const zones = new Array(n * n).fill(null);
  for (const drawing of page.drawings)
    page.each(drawing, (x, y, d, l, z, dist) => {
      const m = y * n + x;
      if (z >= 0 && dist > 0.55) {
        zones[m] = { drawing, zone: drawing.s.zones[z], d, l };
        return;
      }
      if (dist < close[m]) {
        close[m] = dist;
        owner[m] = drawing;
        hold[m] = HOLD[drawing.kind];
      }
      dark[m] = Math.min(dark[m], d);
      light[m] = Math.max(light[m], l);
    });
  const target = [];
  const weight = [];
  for (let y = 0; y < n; y++) {
    target.push([]);
    weight.push([]);
    for (let x = 0; x < n; x++) {
      const m = y * n + x;
      if (zones[m] && close[m] < 0.85 && owner[m] !== zones[m].drawing) zones[m] = null; // no room for a mark
      const d = zones[m] ? zones[m].d : dark[m] === Infinity ? BLANK : dark[m];
      const l = zones[m] ? zones[m].l : light[m];
      target[y].push(d < l ? 1 : 0);
      weight[y].push(Math.abs(d - l) * hold[m]);
    }
  }
  // Modules that would need a mark of their own.
  const alone = Uint8Array.from(close, (d, m) => (d > 0.85 && !zones[m] ? 1 : 0));
  return { target, weight, zones, alone };
}

// ---- Nudging -------------------------------------------------------------

const REACH = { text: 0.52, art: 0.42, wave: 0.6, speck: 0.2 }; // dark modules this close pull a line in
const LIMIT = { text: 0.3, art: 0.24, wave: 0.4, speck: 0.05 }; // furthest any point may move: a likeness survives this
const SPREAD = { text: 0.95, art: 1.1, wave: 0.8, speck: 0.8 }; // how far along a drawing one nudge is felt

/** Nudges lines onto dark centres and away from light ones, never further than LIMIT. */
function settle(strokes, matrix, solid) {
  const n = matrix.length;
  const N = strokes.reduce((a, s) => a + s.pts.length, 0);
  const rx = new Float64Array(N);
  const ry = new Float64Array(N);
  const ox = new Float64Array(N);
  const oy = new Float64Array(N);
  const sid = new Int32Array(N);
  const first = [];
  let k = 0;
  strokes.forEach((s, i) => {
    first.push(k);
    for (const [x, y] of s.pts) {
      rx[k] = x;
      ry[k] = y;
      sid[k++] = i;
    }
  });
  first.push(N);
  const kind = (i) => strokes[sid[i]].kind;
  const group = (i) => strokes[sid[i]].group;

  // Neighbours on the same drawing, so that bars stay on their stems, and lines
  // that must not run into each other. Flat lists: this is the slowest step.
  const hoodI = [];
  const hoodJ = [];
  const hoodW = [];
  const rivalI = [];
  const rivalJ = [];
  const rivalD = [];
  const byCell = new Map();
  for (let i = 0; i < N; i++) {
    const c = Math.floor(ry[i] / 2) * 64 + Math.floor(rx[i] / 2);
    if (!byCell.has(c)) byCell.set(c, []);
    byCell.get(c).push(i);
  }
  for (const [c, list] of byCell)
    for (const dc of [0, 1, 63, 64, 65]) {
      const other = byCell.get(c + dc);
      if (!other) continue;
      for (const i of list) {
        const spread = SPREAD[kind(i)];
        const gi = group(i);
        for (const j of other) {
          if (dc === 0 && j <= i) continue;
          const u = rx[i] - rx[j];
          const v = ry[i] - ry[j];
          const q = u * u + v * v;
          if (q > 4) continue;
          const d = Math.sqrt(q);
          if (d < Math.min(2, spread * 1.7) && gi === group(j)) {
            hoodI.push(i);
            hoodJ.push(j);
            hoodW.push(Math.exp((-1.6 * q) / (spread * spread)));
          }
          if (d < 1.4 && d > 0.55 && !(sid[i] === sid[j] && Math.abs(i - j) * 0.25 < d * 1.6)) {
            rivalI.push(i);
            rivalJ.push(j);
            rivalD.push(Math.min(APART, d));
          }
        }
      }
    }
  const HI = Int32Array.from(hoodI);
  const HJ = Int32Array.from(hoodJ);
  const HW = Float64Array.from(hoodW);
  const RI = Int32Array.from(rivalI);
  const RJ = Int32Array.from(rivalJ);
  const RD = Float64Array.from(rivalD);

  const near = survey(strokes, n);
  const pins = [];
  const blocked = new Uint8Array(n * n);
  for (let m = 0; m < n * n; m++) {
    const x = m % n;
    const y = (m - x) / n;
    const { d, s, i } = near[m];
    if (solid(x, y) || s < 0) continue;
    const { kind: what } = strokes[s];
    if (!matrix[y][x]) {
      blocked[m] = d < CLEAR - LIMIT[what] && strokes[s].pts.length > 1 ? 1 : 0;
      continue;
    } // too far to go round: a gap will do
    if (d > REACH[what]) continue;
    const at = first[s] + i;
    const list = [];
    for (let j = Math.max(first[s], at - 5); j <= Math.min(first[s + 1] - 1, at + 5); j++) list.push(j);
    pins.push([x + 0.5, y + 0.5, list]);
  }

  const dx = new Float64Array(N);
  const dy = new Float64Array(N);
  const hit = new Uint8Array(N);
  const [sx, sy, sw, ax, ay, aw] = Array.from({ length: 6 }, () => new Float64Array(N));
  const push = (i, x, y) => {
    dx[i] += x;
    dy[i] += y;
    hit[i] = 1;
  };
  const ROUNDS = 36;
  for (let round = 0; round < ROUNDS; round++) {
    const late = round > ROUNDS * 0.7;
    const last = round >= ROUNDS - 8; // settle, then touch up without smoothing
    dx.fill(0);
    dy.fill(0);
    hit.fill(0);
    for (const [cx, cy, list] of pins) {
      let best = list[0];
      let low = 9;
      for (const j of list) {
        const d = Math.hypot(rx[j] + ox[j] - cx, ry[j] + oy[j] - cy);
        if (d < low) {
          low = d;
          best = j;
        }
      }
      if (low > 0.05) push(best, cx - rx[best] - ox[best], cy - ry[best] - oy[best]);
    }
    for (let s = 0; s < strokes.length; s++)
      for (let i = first[s]; i < first[s + 1];) {
        const x = rx[i] + ox[i];
        const y = ry[i] + oy[i];
        const mx = Math.floor(x);
        const my = Math.floor(y);
        const wall = mx >= 0 && my >= 0 && mx < n && my < n && !matrix[my][mx] && !blocked[my * n + mx];
        const cx = mx + 0.5;
        const cy = my + 0.5;
        const clear = first[s + 1] - first[s] === 1 ? CLEAR + 0.08 : CLEAR;
        if (!wall || Math.hypot(x - cx, y - cy) >= clear) {
          i++;
          continue;
        }
        let e = i;
        let k0 = i;
        let low = 9;
        for (; e < first[s + 1]; e++) {
          const d = Math.hypot(rx[e] + ox[e] - cx, ry[e] + oy[e] - cy);
          if (d >= clear) break;
          if (d < low) {
            low = d;
            k0 = e;
          }
        }
        const a = Math.max(first[s], k0 - 1);
        const b = Math.min(first[s + 1] - 1, k0 + 1);
        let tx = rx[b] + ox[b] - rx[a] - ox[a];
        let ty = ry[b] + oy[b] - ry[a] - oy[a];
        const l = Math.hypot(tx, ty);
        const vx = rx[k0] + ox[k0] - cx;
        const vy = ry[k0] + oy[k0] - cy;
        if (l < 1e-6 || k0 === first[s] || k0 === first[s + 1] - 1) {
          // A loose end: back it away from the centre.
          const q = low || 1e-6;
          const f = (clear - low) / q;
          push(k0, (low ? vx : 1e-3) * f, (low ? vy : -1e-3) * f);
        } else {
          tx /= l;
          ty /= l;
          let nx = -ty;
          let ny = tx;
          if (vx * nx + vy * ny < 0) {
            nx = -nx;
            ny = -ny;
          }
          for (let j = i; j < e; j++) {
            const ux = rx[j] + ox[j] - cx;
            const uy = ry[j] + oy[j] - cy;
            const along = ux * tx + uy * ty;
            const need = Math.sqrt(Math.max(0, clear * clear - along * along)) - (ux * nx + uy * ny);
            if (need > 0) push(j, nx * need * 0.9, ny * need * 0.9);
          }
        }
        i = e;
      }
    for (let k = 0; k < RI.length; k++) {
      const i = RI[k];
      const j = RJ[k];
      const vx = rx[i] + ox[i] - rx[j] - ox[j];
      const vy = ry[i] + oy[i] - ry[j] - oy[j];
      const q = vx * vx + vy * vy;
      if (q < RD[k] * RD[k]) {
        const d = Math.sqrt(q) || 1e-6;
        const f = ((RD[k] - d) / d) * 0.35;
        push(i, vx * f, vy * f);
        push(j, -vx * f, -vy * f);
      }
    }
    for (let i = 0; i < N; i++) {
      sx[i] = dx[i];
      sy[i] = dy[i];
      sw[i] = hit[i];
      ax[i] = ox[i];
      ay[i] = oy[i];
      aw[i] = 1;
    }
    for (let k = 0; k < HI.length; k++) {
      const i = HI[k];
      const j = HJ[k];
      const w = HW[k];
      if (hit[j]) {
        sx[i] += dx[j] * w;
        sy[i] += dy[j] * w;
        sw[i] += w;
      }
      if (hit[i]) {
        sx[j] += dx[i] * w;
        sy[j] += dy[i] * w;
        sw[j] += w;
      }
      ax[i] += ox[j] * w;
      ay[i] += oy[j] * w;
      aw[i] += w;
      ax[j] += ox[i] * w;
      ay[j] += oy[i] * w;
      aw[j] += w;
    }
    const m = last ? 0.01 : late ? 0.12 : 0.3;
    for (let i = 0; i < N; i++) {
      const f = 1 / Math.max(1, sw[i]);
      const limit = LIMIT[kind(i)];
      const x = (ox[i] * (1 - m) + (ax[i] / aw[i]) * m) * 0.995 + sx[i] * f;
      const y = (oy[i] * (1 - m) + (ay[i] / aw[i]) * m) * 0.995 + sy[i] * f;
      const g = Math.min(1, limit / (Math.hypot(x, y) || 1));
      ox[i] = x * g;
      oy[i] = y * g;
    }
  }
  k = 0;
  return strokes.map((s) => ({
    ...s,
    pts: s.pts.map(() => {
      const p = [rx[k] + ox[k], ry[k] + oy[k]];
      k++;
      return p;
    }),
  }));
}

// ---- Lifting the pen -----------------------------------------------------

const FINE = 4; // steps between two points of a stroke

/**
 * Interrupts lines where a light module sits on them. Where a line only grazes the
 * module, a small bite out of its edge is enough and the line goes on.
 * @returns {{strokes: object[], bites: number[][], lost: Map<number, number>}} lost: how much of each
 *   drawing the gaps took away, 0 to 1; corners and small features count threefold
 */
function lift(strokes, matrix, solid) {
  const n = matrix.length;
  const out = [];
  const bites = new Set();
  const whole = new Map();
  const gone = new Map();
  const count = (map, s, i) => map.set(s.group, (map.get(s.group) ?? 0) + 1 + 2 * s.keys[Math.floor(i / FINE)]);
  for (const s of strokes) {
    const { pts } = s;
    const m = pts.length;
    const fine = [];
    for (let i = 0; i < m; i++)
      for (let j = 0; j < (i < m - 1 ? FINE : 1); j++) {
        const t = j / FINE;
        const a = pts[i];
        const b = pts[i + 1] ?? a;
        fine.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    const at = fine.map(([x, y]) => {
      const mx = Math.floor(x);
      const my = Math.floor(y);
      return mx < 0 || my < 0 || mx >= n || my >= n || solid(mx, my) || matrix[my][mx]
        ? [9, -1]
        : [Math.hypot(x - mx - 0.5, y - my - 0.5), my * n + mx];
    });
    const lost = new Uint8Array(fine.length);
    for (let i = 0; i < fine.length;) {
      const cell = at[i][1];
      let e = i;
      let low = 9;
      while (e < fine.length && at[e][1] === cell) {
        low = Math.min(low, at[e][0]);
        e++;
      }
      if (cell >= 0 && low < CLEAR - 0.02) {
        const [cx, cy] = [(cell % n) + 0.5, Math.floor(cell / n) + 0.5];
        if (m === 1 || low > 0.3) bites.add(cell);
        else {
          for (let j = i; j < e; j++) if (at[j][0] < CLEAR) lost[j] = 1;
          // Other parts of the same bend may still brush the module.
          if (Math.hypot(fine[i][0] - cx, fine[i][1] - cy) < HOLE + 0.2) bites.add(cell);
        }
      }
      i = Math.max(e, i + 1);
    }
    for (let i = 0; i < fine.length; i++) {
      count(whole, s, i);
      if (lost[i]) count(gone, s, i);
    }
    if (!lost.includes(1)) {
      out.push(s);
      continue;
    }
    // A closed loop starts at a gap, so that it does not fall apart at its seam.
    const from = s.closed ? lost.indexOf(1) : 0;
    const L = fine.length;
    const walk = Array.from({ length: L }, (_, i) => (from + i) % L);
    let piece = [];
    const end = () => {
      const p = piece;
      piece = [];
      if (!p.length) return;
      const spots = p.filter((i, k) => i % FINE === 0 || k === 0 || k === p.length - 1).map((i) => fine[i]);
      const size = spots.reduce(
        (a, q, i) => a + (i ? Math.hypot(q[0] - spots[i - 1][0], q[1] - spots[i - 1][1]) : 0),
        0,
      );
      if (size > 0.25) out.push({ ...s, closed: false, pts: spots, keys: spots.map(() => 0), cut: true });
    };
    for (const i of walk)
      if (lost[i]) end();
      else piece.push(i);
    end();
  }
  return {
    strokes: out,
    bites: [...bites].map((m) => [(m % n) + 0.5, Math.floor(m / n) + 0.5]),
    lost: new Map([...gone].map(([g, v]) => [g, v / whole.get(g)])),
  };
}

export { HOLE, survey, wishes, settle, lift };
