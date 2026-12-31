// Turns a picture of a bold one-line doodle into pen strokes in the path format of the engine.
//
//   node scripts/doodles/trace.mjs picture.png [--name mug] [--grid 2x2] [--size 7.5] [--tolerance .16]
//        [--corners auto|sharp|round] [--mark spot|none] [--plain] [--out set.json]
//
// Reads PNG, JPEG, GIF and WebP: black (or dark) lines of one width on white. --grid cuts a sheet of
// several drawings apart. --size is the longer side in modules (by default what the line width asks for,
// 6.6 to 7.4). --corners overrides the choice between sharp and round ones, which is made for each
// stroke. --mark names the mark for the zones suggested in large empty insides. --plain prints the
// `ink` strings only. The result is a set that lint.mjs and sheet.mjs read.
//
// Threshold, solid areas to outlines, thinning, a graph of ends and junctions, strokes joined through the
// junctions, corners, and then the fewest knots with which the engine's own curve follows the line.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { option, operands, parse } from './look.mjs';

const WORK = 340; // pixels along the longer side of one drawing while it is traced
const STEP = 0.12; // distance between the points of a traced line, in modules
const [SMALLEST, LARGEST] = [6.6, 7.4]; // modules along the longer side, unless asked otherwise

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Extremes of a list that may be too long to spread into a call. */
const least = (list) => list.reduce((a, v) => Math.min(a, v), Infinity);
const most = (list) => list.reduce((a, v) => Math.max(a, v), -Infinity);
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
const mean = (points) =>
  [0, 1].map((k) => points.reduce((a, p) => a + p[k], 0) / points.length);

// ---- Pixels ----------------------------------------------------------------

const TYPES = [
  [0x89, 'png'],
  [0xff, 'jpeg'],
  [0x47, 'gif'],
  [0x52, 'webp'],
];
/** The picture's `view` [x, y, side] (fractions of its square frame) as a bitmap of `size` pixels, 1 = ink. */
function bitmap(file, size, [x, y, side] = [0, 0, 1]) {
  const type = TYPES.find(([byte]) => file[0] === byte)?.[1];
  if (!type) throw new Error('The picture must be PNG, JPEG, GIF or WebP');
  const {
    pixels,
    width: W,
    height: H,
  } = new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${x} ${y} ${side} ${side}"><rect x="-1" y="-1" width="3" height="3" fill="#fff"/><image width="1" height="1" href="data:image/${type};base64,${Buffer.from(file).toString('base64')}"/></svg>`,
  ).render();
  const grey = Uint8Array.from(
    { length: W * H },
    (_, i) =>
      (pixels[i * 4] * 3 + pixels[i * 4 + 1] * 6 + pixels[i * 4 + 2]) / 10,
  );
  // Halfway between the paper and the ink, wherever these are.
  const sorted = [...grey].sort((a, b) => a - b);
  const level =
    (sorted[Math.floor(sorted.length * 0.01)] +
      sorted[Math.floor(sorted.length * 0.9)]) /
    2;
  return { W, H, on: Uint8Array.from(grey, (v) => (v < level ? 1 : 0)) };
}

/** Connected groups of pixels with the given value, as lists of indices. */
function groups({ W, H, on }, value = 1, diagonal = true) {
  const seen = new Uint8Array(W * H);
  const out = [];
  for (let s = 0; s < W * H; s++) {
    if (seen[s] || on[s] !== value) continue;
    const list = [s];
    seen[s] = 1;
    for (let q = 0; q < list.length; q++) {
      const [i, j] = [list[q] % W, Math.floor(list[q] / W)];
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          if ((!a && !b) || (!diagonal && a && b)) continue;
          const [u, v] = [i + a, j + b];
          const k = v * W + u;
          if (u < 0 || v < 0 || u >= W || v >= H || seen[k] || on[k] !== value)
            continue;
          seen[k] = 1;
          list.push(k);
        }
    }
    out.push(list);
  }
  return out;
}

/** Distance of every pixel to the nearest one that is not `value`, in pixels (exact, by rows and columns). */
function distances({ W, H, on }, value = 1) {
  const far = W + H;
  const column = new Float64Array(W * H);
  for (let i = 0; i < W; i++) {
    for (let j = 0, d = far; j < H; j++)
      column[j * W + i] = d = on[j * W + i] === value ? d + 1 : 0;
    for (let j = H - 1, d = far; j >= 0; j--) {
      d = on[j * W + i] === value ? d + 1 : 0;
      column[j * W + i] = Math.min(column[j * W + i], d);
    }
  }
  const out = new Float64Array(W * H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      let best = column[j * W + i] ** 2;
      for (let a = 1; a * a < best; a++) {
        if (i >= a) best = Math.min(best, column[j * W + i - a] ** 2 + a * a);
        if (i + a < W)
          best = Math.min(best, column[j * W + i + a] ** 2 + a * a);
      }
      out[j * W + i] = Math.sqrt(best);
    }
  return out;
}

/** Thins the ink to a line one pixel wide (Zhang and Suen). */
function thin({ W, H, on }) {
  const p = Uint8Array.from(on);
  for (let changed = true; changed;) {
    changed = false;
    for (const half of [0, 1]) {
      const gone = [];
      for (let j = 1; j < H - 1; j++)
        for (let i = 1; i < W - 1; i++) {
          const k = j * W + i;
          if (!p[k]) continue;
          const n = [
            p[k - W],
            p[k - W + 1],
            p[k + 1],
            p[k + W + 1],
            p[k + W],
            p[k + W - 1],
            p[k - 1],
            p[k - W - 1],
          ];
          const count = n.reduce((a, v) => a + v, 0);
          if (count < 2 || count > 6) continue;
          if (
            n.reduce((a, v, q) => a + (!v && n[(q + 1) % 8] ? 1 : 0), 0) !== 1
          )
            continue;
          const [up, right, down, left] = [n[0], n[2], n[4], n[6]];
          if (
            half
              ? (up && right && left) || (up && down && left)
              : (up && right && down) || (right && down && left)
          )
            continue;
          gone.push(k);
        }
      for (const k of gone) p[k] = 0;
      changed ||= gone.length > 0;
    }
  }
  return { W, H, on: p };
}

// ---- Lines and junctions ---------------------------------------------------

/** Edges between ends and junctions: { path: [x, y][], from, to } with node numbers, -1 for a free loop. */
function graph({ W, on }, merge) {
  const links = (k) => {
    const out = [k - W, k + 1, k + W, k - 1].filter((n) => on[n]);
    for (const [d, a, b] of [
      [-W - 1, -W, -1],
      [-W + 1, -W, 1],
      [W - 1, W, -1],
      [W + 1, W, 1],
    ])
      if (on[k + d] && !on[k + a] && !on[k + b]) out.push(k + d);
    return out;
  };
  const pixels = [];
  on.forEach((v, k) => v && pixels.push(k));
  const at = (k) => [(k % W) + 0.5, Math.floor(k / W) + 0.5];
  const nodeOf = new Map();
  const nodes = [];
  for (const k of pixels) {
    const degree = links(k).length;
    if (degree === 2 || nodeOf.has(k)) continue;
    const cluster = [k];
    nodeOf.set(k, nodes.length);
    if (degree > 2)
      for (let q = 0; q < cluster.length; q++)
        for (const n of links(cluster[q]))
          if (!nodeOf.has(n) && links(n).length > 2) {
            nodeOf.set(n, nodes.length);
            cluster.push(n);
          }
    nodes.push({ at: mean(cluster.map(at)), pixels: cluster });
  }
  const edges = [];
  const used = new Set();
  const walk = (first, second, from) => {
    const path = [first, second];
    if (!nodeOf.has(second)) used.add(second);
    while (!nodeOf.has(path.at(-1))) {
      const next = links(path.at(-1)).find(
        (n) =>
          n !== path.at(-2) &&
          !(
            path.length === 2 &&
            nodeOf.get(n) === from &&
            nodeOf.has(first) &&
            links(path.at(-1)).length > 2
          ),
      );
      if (next === undefined || (from < 0 && next === first)) break;
      path.push(next);
      if (!nodeOf.has(next)) used.add(next);
    }
    const to = nodeOf.get(path.at(-1)) ?? -1;
    edges.push({ from, to, path: path.map(at) });
  };
  nodes.forEach((node, id) => {
    for (const k of node.pixels)
      for (const n of links(k)) {
        if (nodeOf.get(n) === id || used.has(n)) continue;
        if (nodeOf.has(n) && nodeOf.get(n) < id) continue; // two nodes side by side: seen from the other one
        walk(k, n, id);
      }
  });
  for (const k of pixels)
    if (!nodeOf.has(k) && !used.has(k)) {
      used.add(k);
      walk(k, links(k)[0], -1);
    }
  const dots = nodes
    .filter((n) => n.pixels.length === 1 && !links(n.pixels[0]).length)
    .map((n) => n.at);
  return tidy(
    nodes.map((n) => n.at),
    edges,
    merge,
    dots,
  );
}
const lengthOf = (path) =>
  path.reduce((a, p, i) => a + (i ? dist(p, path[i - 1]) : 0), 0);

/** Drops the hairs that thinning leaves at corners and pulls junctions together that belong together. */
function tidy(nodes, list, { hair, near }, dots) {
  let edges = list.filter(
    (e) => e.from !== e.to || e.from < 0 || lengthOf(e.path) > near * 2,
  );
  const degree = (n) =>
    edges.reduce((a, e) => a + (e.from === n) + (e.to === n), 0);
  for (;;) {
    const hairs = edges
      .filter((e) => e.from >= 0 && e.to >= 0 && e.from !== e.to)
      .map((e) => ({
        e,
        ends: [degree(e.from), degree(e.to)],
        long: lengthOf(e.path),
      }))
      .filter(
        ({ ends, long, e }) =>
          Math.min(...ends) === 1 &&
          Math.max(...ends) > 2 &&
          hair(ends[0] > 1 ? nodes[e.to] : nodes[e.from], long),
      )
      .sort((a, b) => a.long - b.long);
    if (hairs.length) {
      edges = edges.filter((e) => e !== hairs[0].e);
      edges = passThrough(edges, degree);
      continue;
    }
    const bridge = edges.find(
      (e) =>
        e.from >= 0 &&
        e.from !== e.to &&
        degree(e.from) > 2 &&
        degree(e.to) > 2 &&
        dist(nodes[e.from], nodes[e.to]) < near &&
        lengthOf(e.path) < near * 1.5,
    );
    if (!bridge) break;
    const { from: a, to: b } = bridge;
    nodes[a] = mean([nodes[a], nodes[b]]);
    edges = edges.filter((e) => e !== bridge);
    for (const e of edges) {
      if (e.from === b) e.from = a;
      if (e.to === b) e.to = a;
    }
    edges = edges.filter(
      (e) => e.from !== e.to || e.from < 0 || lengthOf(e.path) > near * 2,
    );
  }
  return { nodes, edges, dots };
}
/** Joins two edges at a node that is no longer a junction. */
function passThrough(edges, degree) {
  for (const n of new Set(edges.flatMap((e) => [e.from, e.to]))) {
    if (n < 0) continue;
    const here = edges.filter((e) => e.from === n || e.to === n);
    if (degree(n) !== 2) continue;
    if (here.length === 1) {
      here[0].from = here[0].to = -1; // a loop that hung on the hair
      continue;
    }
    const [a, b] = here;
    const first =
      a.to === n ? a : { from: a.to, to: a.from, path: [...a.path].reverse() };
    const second =
      b.from === n
        ? b
        : { from: b.to, to: b.from, path: [...b.path].reverse() };
    const joined = {
      from: first.from,
      to: second.to,
      path: [...first.path, ...second.path],
    };
    return passThrough(
      [...edges.filter((e) => e !== a && e !== b), joined],
      (m) =>
        [...edges.filter((e) => e !== a && e !== b), joined].reduce(
          (s, e) => s + (e.from === m) + (e.to === m),
          0,
        ),
    );
  }
  return edges;
}

/** Middle, radii and worst error of the upright ellipse nearest to a loop of points. */
function ellipseOf(points) {
  const [x0, x1, y0, y1] = [0, 1].flatMap((k) => {
    const v = points.map((p) => p[k]);
    return [least(v), most(v)];
  });
  const [cx, cy, rx, ry] = [
    (x0 + x1) / 2,
    (y0 + y1) / 2,
    (x1 - x0) / 2,
    (y1 - y0) / 2,
  ];
  const off = Math.max(
    ...points.map(
      (p) =>
        Math.abs(Math.hypot((p[0] - cx) / rx, (p[1] - cy) / ry) - 1) *
        Math.min(rx, ry),
    ),
  );
  return { at: [cx, cy, rx, ry], off };
}

/** Small rings that other lines run into (a clasp, a knob, a key hole): lists of up to three edges. */
function rings(edges, pen) {
  const found = [];
  const grow = (list, points, from, to) => {
    if (from === to) {
      const { at, off } = ellipseOf(points);
      const small = Math.min(at[2], at[3]);
      if (
        small > pen * 0.45 &&
        Math.max(at[2], at[3]) < pen * 2.2 &&
        off < small * 0.24
      )
        found.push({ list, points, off: off / small });
      return;
    }
    if (list.length === 3 || lengthOf(points) > pen * 12) return;
    edges.forEach((e, i) => {
      if (i <= list[0] || list.includes(i) || e.from < 0) return;
      if (e.from === to) grow([...list, i], [...points, ...e.path], from, e.to);
      else if (e.to === to)
        grow([...list, i], [...points, ...[...e.path].reverse()], from, e.from);
    });
  };
  edges.forEach((e, i) => e.from >= 0 && grow([i], e.path, e.from, e.to));
  const used = new Set();
  return found
    .sort((a, b) => a.off - b.off)
    .filter(({ list }) => {
      if (list.some((i) => used.has(i))) return false;
      list.forEach((i) => used.add(i));
      return true;
    });
}

/** Strokes: edges joined where one line runs on through a junction, the outline first. */
function join({ nodes, edges }, pen, outside) {
  const paths = edges.map((e) => ({ ...e }));
  const outer = paths.map(
    (e) =>
      e.path.filter((p) => outside(p) < pen * 0.8).length > e.path.length * 0.6,
  );
  // Which way an edge leaves a node, measured where the junction no longer bends it.
  // Short edges soon turn a corner, so several stretches are tried.
  const leaving = (e, start) => {
    const path = start ? e.path : [...e.path].reverse();
    const long = lengthOf(path);
    return [
      [0, 0.35],
      [0.2, 0.7],
      [0.4, 1.1],
      [0.7, 1.7],
    ].map(([a, b]) => {
      const from = pointAt(path, Math.min(pen * a, long * 0.3));
      const to = pointAt(path, Math.min(pen * b, long * 0.8));
      const d = dist(from, to) || 1;
      return [(to[0] - from[0]) / d, (to[1] - from[1]) / d];
    });
  };
  const whole = rings(paths, pen);
  const inRing = new Set(whole.flatMap((ring) => ring.list));
  const partner = new Map(); // "edge:end" -> { mate, through }
  nodes.forEach((_, n) => {
    const ends = [];
    paths.forEach((e, i) => {
      if (inRing.has(i)) return;
      if (e.from === n) ends.push([i, 0]);
      if (e.to === n) ends.push([i, 1]);
    });
    if (ends.length < 2) return;
    const options = [];
    for (let a = 0; a < ends.length; a++)
      for (let b = a + 1; b < ends.length; b++) {
        const [p, q] = [ends[a], ends[b]].map(([i, end]) =>
          leaving(paths[i], !end),
        );
        const each = p.map((u, k) => -(u[0] * q[k][0] + u[1] * q[k][1]));
        const straight = Math.max(...each);
        const edge = outer[ends[a][0]] && outer[ends[b][0]];
        const through = straight > 0.9 && each[1] > 0.68;
        options.push({
          a,
          b,
          through,
          score: through
            ? 1.4 - each.findIndex((v) => v > 0.9) * 0.05 + (edge ? 0.02 : 0)
            : straight + (edge ? 0.35 : 0),
        });
      }
    options.sort((p, q) => q.score - p.score);
    const taken = new Set();
    for (const { a, b, through, score } of options) {
      if (taken.has(a) || taken.has(b) || score < 0.3) continue;
      taken.add(a).add(b);
      partner.set(ends[a].join(':'), { mate: ends[b], through });
      partner.set(ends[b].join(':'), { mate: ends[a], through });
    }
  });
  const done = new Set(inRing);
  const strokes = whole.map(({ points }) => ({
    points,
    closed: true,
    corners: [],
    ring: true,
    joints: [],
  }));
  const run = (i, end) => {
    // Leaves edge i by its far end and goes on until there is no partner.
    const parts = [];
    let at = [i, end];
    while (at && !done.has(at[0])) {
      const [e, start] = at;
      done.add(e);
      const path = start ? [...paths[e].path].reverse() : paths[e].path;
      const exit = partner.get(`${e}:${start ? 0 : 1}`);
      parts.push({
        path,
        entry: at,
        exit,
        node: start ? paths[e].from : paths[e].to,
      });
      at = exit?.mate;
    }
    return { parts, back: at && at[0] === i && at[1] === end };
  };
  const emit = ({ parts, back }) => {
    // Near a junction the thinned line is pulled aside: leave that part out and go straight.
    const points = [];
    const corners = [];
    parts.forEach(({ path, exit, node }, i) => {
      const before = i ? parts[i - 1].exit : back ? parts.at(-1).exit : null;
      const long = lengthOf(path);
      const cut = (joint) =>
        joint ? Math.min(pen * (joint.through ? 0.35 : 0.2), long * 0.35) : 0;
      const [lo, hi] = [cut(before), long - cut(exit)];
      let s = 0;
      path.forEach((p, k) => {
        s += k ? dist(p, path[k - 1]) : 0;
        if (s >= lo && s <= hi) points.push(p);
      });
      if (exit && !exit.through) {
        corners.push(nodes[node]);
        points.push(nodes[node]);
      }
    });
    const [first] = parts[0].entry;
    const start = parts[0].entry[1] ? paths[first].to : paths[first].from;
    const busy = (n) =>
      paths.reduce((a, e) => a + (e.from === n) + (e.to === n), 0) > 1;
    strokes.push({
      points,
      closed: !!back,
      corners,
      joints: back ? [] : [busy(start), busy(parts.at(-1).node)],
    });
  };
  paths.forEach((e, i) => {
    if (e.from < 0) {
      done.add(i);
      strokes.push({ points: e.path, closed: true, corners: [], joints: [] });
    }
  });
  paths.forEach((_, i) => {
    for (const end of [0, 1])
      if (!done.has(i) && !partner.has(`${i}:${end}`)) emit(run(i, end));
  });
  paths.forEach((_, i) => !done.has(i) && emit(run(i, 0)));
  return strokes;
}
function pointAt(path, s) {
  for (let i = 1; i < path.length; i++) {
    const d = dist(path[i], path[i - 1]);
    if (s <= d && d)
      return [0, 1].map(
        (k) => path[i - 1][k] + ((path[i][k] - path[i - 1][k]) * s) / d,
      );
    s -= d;
  }
  return path.at(-1);
}

// ---- From a line to a few knots ----------------------------------------------

function resample(points, closed, step) {
  const path = closed ? [...points, points[0]] : points;
  const long = lengthOf(path);
  const n = Math.max(2, Math.round(long / step));
  const out = [];
  let [i, s] = [1, 0];
  for (let k = 0; k <= n; k++) {
    const want = (k / n) * long;
    while (i < path.length - 1 && s + dist(path[i], path[i - 1]) < want)
      s += dist(path[i], path[i++ - 1]);
    const d = dist(path[i], path[i - 1]) || 1;
    const t = Math.min(1, Math.max(0, (want - s) / d));
    out.push(
      [0, 1].map((c) => path[i - 1][c] + (path[i][c] - path[i - 1][c]) * t),
    );
  }
  return closed ? out.slice(0, -1) : out;
}
function smooth(points, closed, reach) {
  const n = points.length;
  return points.map((p, i) => {
    const r = closed ? reach : Math.min(reach, i, n - 1 - i);
    if (!r) return p;
    const near = Array.from(
      { length: 2 * r + 1 },
      (_, k) => points[(i + k - r + n) % n],
    );
    return mean(near);
  });
}

/** Points where the line turns at once: places in `points`, best first refined to the crossing of both sides. */
function findCorners(points, closed, known) {
  const n = points.length;
  const at = (i) =>
    points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  const reach = Math.round(0.95 / STEP);
  const chord = Math.round(0.3 / STEP);
  // How much the direction changes from `r` points before a place to `r` points after it.
  const bend = (i, r) => {
    const [a, b, c, d] = [
      at(i - r - chord),
      at(i - r),
      at(i + r),
      at(i + r + chord),
    ];
    const angle =
      Math.atan2(d[1] - c[1], d[0] - c[0]) -
      Math.atan2(b[1] - a[1], b[0] - a[0]);
    return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  };
  // Is the line straight a little way before (-1) or after (1) a place?
  const straight = (i, side) => {
    const part = Array.from({ length: Math.round(0.6 / STEP) + 1 }, (_, k) =>
      at(i + side * (k + Math.round(0.48 / STEP))),
    );
    return (
      Math.max(...part.map((p) => toSegment(p, part[0], part.at(-1)))) < 0.028
    );
  };
  const near = Math.round(0.36 / STEP);
  const far = Math.round(0.72 / STEP);
  const turn = points.map((_, i) =>
    !closed && (i < reach * 0.7 || i > n - 1 - reach * 0.7)
      ? 0
      : bend(i, near) + bend(i, far) * 0.01,
  );
  const found = [];
  const order = turn.map((_, i) => i).sort((a, b) => turn[b] - turn[a]);
  const gap = (a, b) =>
    closed ? Math.min(Math.abs(a - b), n - Math.abs(a - b)) : Math.abs(a - b);
  for (const p of known) {
    const i = order.reduce(
      (best, k) => (dist(points[k], p) < dist(points[best], p) ? k : best),
      0,
    );
    if (dist(points[i], p) < 0.6 && found.every((k) => gap(i, k) > reach * 0.6))
      found.push(i);
  }
  for (const i of order) {
    if (turn[i] < 0.6) break;
    // A round bend turns on over a longer way, a corner does not.
    const all = bend(i, far);
    if (
      all > 0.7 &&
      turn[i] > all * (straight(i, -1) && straight(i, 1) ? 0.58 : 0.7) &&
      found.every((k) => gap(i, k) > reach * 0.9)
    )
      found.push(i);
  }
  return found.sort((a, b) => a - b);
}
/** Where the straight parts on both sides of a corner meet: the pen rounds corners off, the drawing does not. */
function sharpen(points, closed, i, room) {
  const n = points.length;
  const at = (k) =>
    points[closed ? (k + n) % n : Math.max(0, Math.min(n - 1, k))];
  // Look as far as the next corner allows, for sides that are straight there.
  const reach = room.map((k) =>
    Math.max(4, Math.min(Math.round(1.8 / STEP), Math.round(k * 0.5))),
  );
  const [a, b, c, d] = [
    at(i - reach[0]),
    at(i - (reach[0] >> 1)),
    at(i + (reach[1] >> 1)),
    at(i + reach[1]),
  ];
  const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
  const cross = ux * vy - uy * vx;
  if (Math.abs(cross) < 0.05) return points[i];
  const t = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / cross;
  const p = [a[0] + ux * t, a[1] + uy * t];
  return dist(p, points[i]) < 0.75 ? p : points[i];
}

const fixed = (v) =>
  String(+v.toFixed(1))
    .replace(/^(-?)0\./, '$1.')
    .replace(/^-0$/, '0');
const word = ([x, y], sharp) => `${fixed(x)},${fixed(y)}${sharp ? '!' : ''}`;
const round = ([x, y]) => [+x.toFixed(1), +y.toFixed(1)];

/** How far the engine's curve through `knots` strays from the line at most, and on average. */
function miss(line, knots, closed) {
  const source =
    knots
      .map((k, i) => word(k, !closed && (i === 0 || i === knots.length - 1)))
      .join(' ') + (closed ? ' z' : '');
  const curve = curveOf(source);
  let [worst, sum] = [0, 0];
  for (const p of line) {
    let best = Infinity;
    for (let i = 1; i < curve.length; i++)
      best = Math.min(best, toSegment(p, curve[i - 1], curve[i]));
    worst = Math.max(worst, best);
    sum += best * best;
  }
  for (const p of curve)
    worst = Math.max(
      worst,
      line.reduce((a, q) => Math.min(a, dist(p, q)), Infinity) - STEP / 2,
    );
  return worst + Math.sqrt(sum / line.length) * 0.5;
}
const curveOf = (source) => {
  const { pts, closed } = parse(source)[0];
  return closed ? [...pts, pts[0]] : pts;
};
function toSegment(p, a, b) {
  const [x, y] = onSegment(p, a, b);
  return Math.hypot(p[0] - x, p[1] - y);
}
/** The point of a stretch that is nearest to p. */
function onSegment(p, a, b) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const along = (p[0] - a[0]) * dx + (p[1] - a[1]) * dy;
  const t = Math.max(0, Math.min(1, along / (dx * dx + dy * dy || 1)));
  return [a[0] + dx * t, a[1] + dy * t];
}

/** The fewest knots with which the engine's curve stays within `tolerance` of the line. */
function fit(line, closed, tolerance) {
  const n = line.length;
  const [least, most] = closed ? [4, 12] : [0, 9];
  let best = null;
  for (let count = least; count <= most; count++) {
    let places = Array.from({ length: count }, (_, i) =>
      Math.round(closed ? (i * n) / count : ((i + 1) * (n - 1)) / (count + 1)),
    );
    const knotsOf = (list) =>
      [
        ...(closed ? [] : [line[0]]),
        ...list.map((i) => line[(i + n) % n]),
        ...(closed ? [] : [line[n - 1]]),
      ].map(round);
    let error = miss(line, knotsOf(places), closed);
    for (
      let step = Math.max(1, Math.round(n / (count + 1) / 3));
      step >= 1 && count;
      step = step > 1 ? Math.floor(step / 2) : 0
    )
      for (let better = true, turns = 0; better && turns < 6; turns++) {
        better = false;
        for (let i = 0; i < count; i++)
          for (const d of [-step, step]) {
            const next = places.map((p, k) => (k === i ? p + d : p));
            const low = i ? next[i - 1] : closed ? next[count - 1] - n : 0;
            const high =
              i < count - 1 ? next[i + 1] : closed ? next[0] + n : n - 1;
            if (next[i] - low < 3 || high - next[i] < 3) continue;
            const e = miss(line, knotsOf(next), closed);
            if (e < error - 1e-6) [error, places, better] = [e, next, true];
          }
      }
    if (!best || error < best.error * 0.92)
      best = { knots: knotsOf(places), error };
    if (error <= tolerance) break;
  }
  return best;
}

/** One stroke, in modules, as a dot, an ellipse or knots with corners. */
function describe({ points, closed, corners, ring }, tolerance, style) {
  const line = smooth(
    resample(points, closed, STEP),
    closed,
    Math.max(1, Math.round(0.22 / STEP)),
  );
  if (closed) {
    const { at, off } = ellipseOf(line);
    const [small, large] = [Math.min(at[2], at[3]), Math.max(at[2], at[3])];
    if (large < 0.5) return { dot: at.slice(0, 2) };
    if (ring || off < Math.max(0.09 * small, Math.min(tolerance, 0.14 * small)))
      return { ellipse: at };
  } else if (lengthOf(line) < 0.45) return { dot: mean(line) };
  // Whether a tight bend is a corner is hard to see on the spot: draw the stroke with all of its
  // corners, with none and with some, and keep what follows the line best for its number of knots.
  // A box with one round corner looks like a mistake, so a mixture has to be clearly better.
  const attempt = (marks, mixed) => {
    const knots = knotsAt(line, closed, marks, tolerance);
    return {
      marks,
      knots,
      price: priceOf(line, knots, closed) + (mixed ? 0.05 : 0),
    };
  };
  const all = findCorners(line, closed, corners);
  const tries = [attempt(all, false)];
  if (style === 'round') tries[0].price = Infinity;
  if (style === 'sharp') return { knots: tries[0].knots, closed };
  if (all.length) tries.push(attempt([], false));
  for (let now = tries[0]; style === 'auto' && now.marks.length > 1;) {
    const next = now.marks
      .map((m) =>
        attempt(
          now.marks.filter((k) => k !== m),
          true,
        ),
      )
      .reduce((a, b) => (b.price < a.price ? b : a));
    if (next.price > now.price + 0.03) break;
    tries.push(next);
    now = next;
  }
  const best = tries.reduce((a, b) => (b.price < a.price ? b : a)).knots;
  return { knots: best, closed };
}

/** How badly the curve through the knots follows the line, with a charge for every knot. */
function priceOf(line, knots, closed) {
  const curve = curveOf(sourceOf({ knots, closed }));
  const gaps = line.map((p) =>
    curve.reduce(
      (a, q, i) => (i ? Math.min(a, toSegment(p, curve[i - 1], q)) : a),
      Infinity,
    ),
  );
  const over = gaps.map((g) => Math.max(0, g - 0.06));
  const typical = Math.sqrt(over.reduce((a, g) => a + g * g, 0) / over.length);
  return (
    typical * 3 +
    Math.max(0, Math.max(...gaps) - 0.1) * 0.25 +
    knots.length * 0.015
  );
}

/** The knots of a stroke with corners at the given places of its line. */
function knotsAt(line, closed, marks, tolerance) {
  if (!marks.length) {
    const knots = fit(line, closed, tolerance).knots.map((at) => ({
      at,
      sharp: false,
    }));
    return knots;
  }
  const n = line.length;
  const sharp = marks.map((m, i) => {
    const before = m - (marks[i - 1] ?? (closed ? marks.at(-1) - n : 0));
    const after = (marks[i + 1] ?? (closed ? marks[0] + n : n - 1)) - m;
    return sharpen(line, closed, m, [before, after]);
  });
  const knots = [];
  const piece = (from, to, a, b) => {
    // The rounded bits beside a corner are the pen's, not the drawing's.
    const trim = Math.min(Math.round(0.8 / STEP), (to - from) >> 2);
    const [lo, hi] = [from + (a ? trim : 0), to - (b ? trim : 0)];
    const part = [];
    for (let i = lo; i <= hi; i++) part.push(line[((i % n) + n) % n]);
    return resample([a ?? line[from], ...part, b ?? line[to]], false, STEP);
  };
  const run = (line) => {
    // A side that is all but straight is straight.
    if (
      Math.max(...line.map((p) => toSegment(p, line[0], line.at(-1)))) <
      Math.min(0.22, lengthOf(line) * 0.07)
    )
      return [line[0], line.at(-1)].map(round);
    return fit(line, false, tolerance).knots;
  };
  const add = (list, sharpEnds) =>
    list.forEach((at, i) =>
      knots.push({
        at,
        sharp:
          i === 0 ? sharpEnds[0] : i === list.length - 1 ? sharpEnds[1] : false,
      }),
    );
  if (!closed) {
    const stops = [0, ...marks, n - 1];
    const spots = [null, ...sharp, null];
    for (let i = 1; i < stops.length; i++) {
      const k = run(piece(stops[i - 1], stops[i], spots[i - 1], spots[i]));
      add(
        i > 1 ? k.slice(1) : k,
        i > 1
          ? [k.length === 2 && i < stops.length - 1, i < stops.length - 1]
          : [false, i < stops.length - 1],
      );
    }
  } else
    marks.forEach((m, i) => {
      const next = i + 1 < marks.length ? marks[i + 1] : marks[0] + n;
      const k = run(piece(m, next, sharp[i], sharp[(i + 1) % marks.length]));
      k.slice(0, -1).forEach((at, q) => knots.push({ at, sharp: q === 0 }));
    });
  return knots;
}

/** Leaves out plain knots that all but coincide with a neighbour. */
const apart = (knots) =>
  knots.filter(
    (k, i) =>
      k.sharp ||
      i === 0 ||
      i === knots.length - 1 ||
      Math.min(dist(k.at, knots[i - 1].at), dist(k.at, knots[i + 1].at)) > 0.4,
  );

/** Straight sides that are upright or level but for the wobble become so: they fit rows of modules far better. */
function level(strokes, slack) {
  for (const axis of [0, 1]) {
    const all = strokes.flatMap((s) => s.knots ?? []);
    const root = new Map(all.map((k) => [k, k]));
    const top = (k) => (root.get(k) === k ? k : top(root.get(k)));
    for (const { knots, closed } of strokes) {
      if (!knots) continue;
      knots.forEach((k, i) => {
        const next = knots[i + 1] ?? (closed ? knots[0] : null);
        if (!next) return;
        const straight =
          (k.sharp || (!closed && i === 0)) &&
          (next.sharp || (!closed && i + 2 === knots.length));
        const along = Math.abs(k.at[1 - axis] - next.at[1 - axis]);
        if (
          straight &&
          Math.abs(k.at[axis] - next.at[axis]) <= Math.min(slack, along * 0.12)
        )
          root.set(top(k), top(next));
      });
    }
    const sets = new Map();
    for (const k of all) sets.set(top(k), [...(sets.get(top(k)) ?? []), k]);
    for (const set of sets.values()) {
      if (set.length < 2) continue;
      const v = set.reduce((a, k) => a + k.at[axis], 0) / set.length;
      for (const k of set) k.at[axis] = v;
    }
  }
}

/** Ends that lie on another line, or all but touch it, are put exactly there. */
function touch(strokes, joints, reach) {
  const curves = strokes.map((s) => (s.dot ? [] : curveOf(sourceOf(s))));
  strokes.forEach((s, i) => {
    if (!s.knots || s.closed) return;
    for (const end of [0, 1]) {
      const { at } = s.knots.at(-end);
      const inner = s.knots.at(end ? -2 : 1).at;
      let best = null;
      curves.forEach((curve, k) => {
        if (k === i) return;
        for (let q = 1; q < curve.length; q++) {
          const p = onSegment(at, curve[q - 1], curve[q]);
          if (!best || dist(p, at) < dist(best, at)) best = p;
        }
      });
      if (!best) continue;
      const gap = dist(best, at);
      const onward =
        (best[0] - at[0]) * (at[0] - inner[0]) +
          (best[1] - at[1]) * (at[1] - inner[1]) >
        0.5 * gap * dist(at, inner);
      if (
        joints[i]?.[end]
          ? gap < 0.7 && dist(best, inner) > 0.4
          : onward && gap < reach
      )
        s.knots.at(-end).at = round(best);
    }
  });
}

const sourceOf = (s) => {
  if (s.dot) return word(s.dot);
  if (s.ellipse) return `o ${s.ellipse.map(fixed).join(',')}`;
  return (
    s.knots.map((k) => word(k.at, k.sharp)).join(' ') + (s.closed ? ' z' : '')
  );
};

// ---- Zones ------------------------------------------------------------------

/**
 * Regions inside the drawing that are far enough from every line to hold loose modules, as
 * [region] or, with something in the middle, [region, focus, hole].
 */
export function emptyInsides(ink, { gap = 0.65, room = 1.6 } = {}) {
  const K = 10; // pixels per module
  const lines = parse(ink).flatMap(({ pts, closed }) => {
    const path = closed ? [...pts, pts[0]] : pts;
    return path.length > 1
      ? path.slice(1).map((p, i) => [path[i], p])
      : [[path[0], path[0]]];
  });
  const flat = lines.flat();
  const [x0, y0] = [0, 1].map((k) => least(flat.map((p) => p[k])) - 1);
  const [x1, y1] = [0, 1].map((k) => most(flat.map((p) => p[k])) + 1);
  const [W, H] = [Math.ceil((x1 - x0) * K), Math.ceil((y1 - y0) * K)];
  const away = Float32Array.from({ length: W * H }, (_, k) => {
    const p = [x0 + ((k % W) + 0.5) / K, y0 + (Math.floor(k / W) + 0.5) / K];
    return lines.reduce(
      (a, [u, v]) => Math.min(a, toSegment(p, u, v)),
      Infinity,
    );
  });
  const outer = new Set(
    groups(
      { W, H, on: Uint8Array.from(away, (d) => (d < 0.2 ? 1 : 0)) },
      0,
      false,
    ).find((g) => g.includes(0)),
  );
  const inside = {
    W,
    H,
    on: Uint8Array.from(away, (d, k) => (d >= gap && !outer.has(k) ? 1 : 0)),
  };
  return groups(inside, 1, false)
    .filter(
      (g) =>
        g.length >= room * K * K * 0.6 &&
        most(g.map((k) => away[k])) >= gap + 0.25,
    )
    .map((g) => {
      const mask = new Set(g);
      const ring = border(mask, W).map(([i, j]) => [x0 + i / K, y0 + j / K]);
      const region =
        simplify(ring, 0.28)
          .map((p) => word(p, true))
          .join(' ') + ' z';
      // Something in the middle of the region, such as a key hole: a round hole keeps it free.
      const rest = {
        W,
        H,
        on: Uint8Array.from(away, (_, k) => (mask.has(k) ? 0 : 1)),
      };
      const island = groups(rest)
        .filter((part) => !part.includes(0))
        .flat()
        .map((k) => [
          x0 + ((k % W) + 0.5) / K,
          y0 + (Math.floor(k / W) + 0.5) / K,
        ]);
      if (!island.length) return [region];
      const sides = [0, 1].flatMap((k) => {
        const v = island.map((p) => p[k]);
        return [least(v), most(v)];
      });
      const focus = [(sides[0] + sides[1]) / 2, (sides[2] + sides[3]) / 2];
      const hole = most(island.map((p) => dist(p, focus)));
      const free = g.filter(
        (k) =>
          dist([x0 + (k % W) / K, y0 + Math.floor(k / W) / K], focus) > hole,
      );
      return free.length < room * K * K * 0.6
        ? null
        : [region, word(focus), +hole.toFixed(1)];
    })
    .filter(Boolean);
}
/** The outer border of a set of pixels, as corner points in order. */
function border(mask, W) {
  const first = least([...mask]);
  const has = (i, j) => i >= 0 && i < W && mask.has(j * W + i);
  let [i, j, d] = [first % W, Math.floor(first / W), 0];
  const start = [i, j];
  const steps = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  const out = [];
  do {
    out.push([i, j]);
    [i, j] = [i + steps[d][0], j + steps[d][1]];
    // Keep the ink on the right-hand side: cells ahead-left and ahead-right of the corner (i, j).
    const cell = (q) =>
      [
        [i, j - 1],
        [i, j],
        [i - 1, j],
        [i - 1, j - 1],
      ][q];
    const [left, right] = [has(...cell(d)), has(...cell((d + 1) % 4))];
    if (left) d = (d + 3) % 4;
    else if (!right) d = (d + 1) % 4;
  } while (i !== start[0] || j !== start[1]);
  return out;
}
/** Fewer points on a ring (Douglas and Peucker). */
function simplify(ring, tolerance) {
  const cut = (list) => {
    if (list.length < 3) return list;
    const [a, b] = [list[0], list.at(-1)];
    let [far, worst] = [0, 0];
    list.forEach((p, i) => {
      const d = toSegment(p, a, b);
      if (d > worst) [far, worst] = [i, d];
    });
    return worst < tolerance
      ? [a, b]
      : [...cut(list.slice(0, far + 1)), ...cut(list.slice(far)).slice(1)];
  };
  // Start at the point farthest from the middle: it is a corner for sure.
  const middle = mean(ring);
  const s = ring.reduce(
    (best, p, i) => (dist(p, middle) > dist(ring[best], middle) ? i : best),
    0,
  );
  const turned = [...ring.slice(s), ...ring.slice(0, s)];
  const half = turned.reduce(
    (best, p, i) =>
      dist(p, turned[0]) > dist(turned[best], turned[0]) ? i : best,
    0,
  );
  return [
    ...cut(turned.slice(0, half + 1)),
    ...cut([...turned.slice(half), turned[0]]).slice(1, -1),
  ];
}

// ---- A drawing ---------------------------------------------------------------

/** Solid areas wider than the pen become outlines; round ones about twice as wide stay for a dot. */
function hollow(map, pen) {
  const deep = distances(map);
  const core = {
    ...map,
    on: Uint8Array.from(deep, (d) => (d > pen * 1.28 ? 1 : 0)),
  };
  const on = Uint8Array.from(map.on);
  for (const g of groups(core)) {
    const deepest = most(g.map((k) => deep[k]));
    if (deepest < pen * 1.45) continue;
    // Everything deeper than one pen width goes, which leaves a line of that width round the area.
    const seen = new Set(g);
    for (const k of seen)
      for (const q of [k - 1, k + 1, k - map.W, k + map.W])
        if (deep[q] > pen * 0.98) seen.add(q);
    for (const k of seen) on[k] = 0;
  }
  return { ...map, on };
}

/**
 * One drawing. `view` is the square of the picture it lies in.
 * @returns {{ ink: string, soft: Array, size: number[], pen: number, side: number }}
 */
export function traceView(
  file,
  view,
  { size, tolerance = 0.16, mark = 'spot', corners = 'auto' } = {},
) {
  const map = bitmap(file, WORK + 40, view);
  const { W } = map;
  for (const g of groups(map))
    if (g.length < (WORK / 60) ** 2) for (const k of g) map.on[k] = 0;
  for (const g of groups(map, 0))
    if (g.length < (WORK / 90) ** 2) for (const k of g) map.on[k] = 1;
  const widths = (m) => {
    const deep = distances(m);
    const bone = thin(m);
    return {
      bone,
      deep,
      pen: 2 * median([...deep].filter((_, k) => bone.on[k])),
    };
  };
  const { pen } = widths(map);
  const { bone, deep } = widths(hollow(map, pen));
  const outer = new Uint8Array(W * W);
  for (const g of groups(map, 0, false))
    if (g.some((k) => k < W)) for (const k of g) outer[k] = 1;
  const toOutside = distances({ W, H: W, on: outer }, 0);
  const pixel = ([x, y]) => Math.floor(y) * W + Math.floor(x);
  const net = graph(bone, {
    hair: (tip, long) =>
      long < pen * (deep[pixel(tip)] < pen * 0.36 ? 0.7 : 0.3),
    near: pen * 0.75,
  });
  const strokes = join(net, pen, (p) => toOutside[pixel(p)]);

  // Scale: the pen should be about one module, within what a page has room for.
  const all = strokes.flatMap((s) => s.points).concat(net.dots);
  const [x0, y0] = [0, 1].map((k) => least(all.map((p) => p[k])));
  const extent = Math.max(
    ...[0, 1].map((k) => most(all.map((p) => p[k])) - [x0, y0][k]),
  );
  const side = size ?? Math.max(SMALLEST, Math.min(LARGEST, extent / pen));
  const scale = side / extent;
  const put = ([x, y]) => [(x - x0) * scale, (y - y0) * scale];
  const thick = (s) => most(s.points.map((p) => deep[pixel(p)])) > pen * 0.72;
  const lines = strokes.map((s) => ({
    ...s,
    points: s.points.map(put),
    corners: s.corners.map(put),
    fat: !s.closed && lengthOf(s.points) < pen * 0.9 && thick(s),
  }));
  const parts = lines.map((s) =>
    s.fat ? { dot: mean(s.points) } : describe(s, tolerance, corners),
  );
  for (const p of parts) if (p.knots) p.knots = apart(p.knots);
  level(parts, 0.4);
  touch(
    parts,
    lines.map((s) => s.joints),
    0.95,
  );
  for (const at of net.dots) parts.push({ dot: put(at) });
  const weight = (p) =>
    p.dot
      ? 0
      : p.ellipse
        ? p.ellipse[2] + p.ellipse[3]
        : lengthOf(p.knots.map((k) => k.at));
  parts.sort((a, b) => weight(b) - weight(a));
  const ink = [...new Set(parts.map(sourceOf))].join(' / ');
  const soft =
    mark === 'none' ? [] : emptyInsides(ink).map((zone) => [mark, ...zone]);
  return {
    ink,
    soft,
    size: [
      side > 7.5 ? 0.9 : 0.95,
      +Math.max(1, Math.min(1.25, 9 / side)).toFixed(2),
    ],
    pen: +(pen * scale).toFixed(2),
    side: +side.toFixed(1),
  };
}

/** All drawings of a picture, row by row. */
export function tracePicture(file, { grid = '1x1', ...options } = {}) {
  const [columns, rows] = grid.split('x').map(Number);
  const N = 600;
  const map = bitmap(file, N);
  const cells = new Map();
  for (const g of groups(map)) {
    if (g.length < 40) continue;
    const [xs, ys] = [g.map((k) => k % N), g.map((k) => Math.floor(k / N))];
    const box = [least(xs), least(ys), most(xs) + 1, most(ys) + 1];
    const cell =
      Math.floor(((box[1] + box[3]) / 2 / N) * rows) * columns +
      Math.floor(((box[0] + box[2]) / 2 / N) * columns);
    const old = cells.get(cell) ?? box;
    cells.set(
      cell,
      box.map((v, i) => (i < 2 ? Math.min(v, old[i]) : Math.max(v, old[i]))),
    );
  }
  return [...cells]
    .sort(([a], [b]) => a - b)
    .map(([cell, [x0, y0, x1, y1]]) => {
      const long = (Math.max(x1 - x0, y1 - y0) / WORK) * (WORK + 40);
      const view = [
        (x0 + x1 - long) / 2 / N,
        (y0 + y1 - long) / 2 / N,
        long / N,
      ];
      return { cell, view, ...traceView(file, view, options) };
    });
}

function main() {
  const [picture] = operands();
  if (!picture)
    throw new Error(
      'Usage: trace.mjs picture.png [--name mug] [--grid 2x2] [--size 7.5] [--tolerance .16] [--corners auto|sharp|round] [--mark spot|none] [--plain] [--out set.json]',
    );
  const name = option('name', path.basename(picture).replace(/\.\w+$/, ''));
  const size = option('size');
  const found = tracePicture(readFileSync(picture), {
    grid: option('grid', '1x1'),
    size: size && Number(size),
    tolerance: Number(option('tolerance', 0.16)),
    mark: option('mark', 'spot'),
    corners: option('corners', 'auto'),
  });
  if (option('plain')) return found.forEach(({ ink }) => console.log(ink));
  const doodles = Object.fromEntries(
    found.map(({ ink, soft, size: range }, i) => [
      found.length > 1 ? `${name}-${i + 1}` : name,
      { looks: [{ ink, ...(soft.length ? { soft } : {}), size: range }] },
    ]),
  );
  const text = JSON.stringify({ doodles, minis: {} }, null, 2);
  if (typeof option('out') === 'string') writeFileSync(option('out'), text);
  else console.log(text);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
