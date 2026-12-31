// Generated from upstream/engine/icon-page.js by scripts/sync-doodle-qr.mjs. Do not edit.
// Copyright (c) 2026 Arman Khan. MIT License, see ../LICENSE.
// The Icons style: a tidy grid of bold icons with flat colour, and the modules nothing covers left as
// plain dots. The alignment squares of versions 7-13 already form a 3 x 3 grid; cells go on and between
// them, five to a side, and the icons on a square are drawn around it. No DOM.

import { solve, encode, settled, alignments, VERSIONS } from './qr.js';
import { parse, GLYPHS } from './ink.js';
import { rng, bounds, moved, mapped, outline, breathe } from './common.js';
import { ICONS, WIDE, TALL, SMALL, HOSTS } from './icon-art.js';

const QUIET = 4; // blank margin around the code
const CELLS = 5; // to a side
// Width of a line and of a single dot, in modules.
const PEN = 0.84;
const POINT = 1.1;
const SPEND = 1; // codewords given up per block, of the 9 or more a scanner can repair
const WORTH = 7; // ... and only for a visible improvement
const FREE = 1800; // modules the icons would like a say in ...
const LEAST = 1300; // ... and cannot do without
const GAP_PRICE = 45; // how much worse a page is for every cell without a full-size icon

/** The smallest size that leaves the icons enough room beside the link, or null if there is none. */
function versionFor(text) {
  const free = (v) => VERSIONS[v].data * 8 - encode(text, v).length;
  return [10, 11, 12, 13].find((v) => free(v) >= FREE) ?? (free(13) >= LEAST ? 13 : null);
}

// ---- Drawings ------------------------------------------------------------

const drawn = new Map();
/** An icon's strokes; `mark` says how each is filled. */
function strokesOf(src) {
  if (!drawn.has(src))
    drawn.set(
      src,
      src.split('/').map((part) => {
        const s = part.trim();
        const mark = '#*~'.includes(s[0]) ? s[0] : '';
        const [stroke] = parse(mark ? s.slice(1) : s);
        return { pts: stroke.pts, closed: stroke.closed, mark, pen: stroke.pts.length === 1 ? POINT : PEN };
      }),
    );
  return drawn.get(src);
}

const within = (loop, x, y) => {
  let odd = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [a, b] = loop[i];
    const [c, d] = loop[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) odd = !odd;
  }
  return odd;
};
const away = (pts, x, y) => {
  let low = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = pts[i];
    const [c, d] = pts[i + 1] ?? pts[i];
    const u = c - a;
    const v = d - b;
    const t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1)));
    low = Math.min(low, (x - a - t * u) ** 2 + (y - b - t * v) ** 2);
  }
  return Math.sqrt(low);
};
/** How far (x, y) is from the middle of the nearest line; 0 on solid ink. A dot counts as a line that much wider. */
function reach(strokes, x, y) {
  let low = Infinity;
  for (const s of strokes)
    if (s.mark !== '~')
      low = Math.min(
        low,
        s.mark === '*' && within(s.pts, x, y)
          ? 0
          : away(outline(s), x, y) - (s.pts.length === 1 ? (s.pen - PEN) / 2 : 0),
      );
  return low;
}

const KIN = { cottage: 'house', bigsun: 'sun', alarm: 'clock', boat: 'sailboat', sundae: 'icecream' }; // too alike to share a page
const APART = 1.6; // closest the lines of two drawings may come
const NEAR = 2.2; // modules this close to a drawing belong to it
/** What a drawing at (0, 0) asks of the modules around it: whether each should be dark, and how much it matters. */
function askOf(strokes, care = 1) {
  const b = bounds(strokes);
  const list = [];
  const loops = strokes.filter((s) => s.closed);
  for (let y = Math.floor(b.y0 - NEAR); y <= b.y1 + NEAR; y++)
    for (let x = Math.floor(b.x0 - NEAR); x <= b.x1 + NEAR; x++) {
      // Off centre by a hair, so that a line halfway between two rows settles for one of them.
      const d = reach(strokes, x + 0.03, y + 0.02);
      const inside = loops.some((s) => within(s.pts, x, y));
      if (d > NEAR && !inside) continue;
      const dark = d < 0.5;
      const weight = dark
        ? d < 0.3
          ? 6
          : 6 - (d - 0.3) * 18
        : d < 0.72
          ? 2.4 + (d - 0.5) * 10
          : inside
            ? 5
            : d < 1.35
              ? 4.6
              : 2;
      list.push({ x, y, d, dark: dark ? 1 : 0, weight: weight * care, inside });
    }
  return list;
}
const asked = new Map();
const flipped = (strokes) => mapped(strokes, ([x, y]) => [-x, y]);
function shape(src, flip) {
  const key = src + flip;
  if (!asked.has(key)) {
    const strokes = flip ? flipped(strokesOf(src)) : strokesOf(src);
    asked.set(key, { strokes, ask: askOf(strokes) });
  }
  return asked.get(key);
}

// ---- The greeting --------------------------------------------------------

const TALLEST = 2.1;
const SMALLEST = 1.75;
const GAP = 2;
const SPACE = 4; // letter sizes; modules between letters and words
/** `even` stretches a letter to a whole even width, so that all its stems can stand on the dark modules of the timing row. */
function letter(ch, scale, even = false) {
  const natural = bounds(parse(GLYPHS[ch])).w * scale;
  const wide = even && natural > 0.5 ? Math.max(2, Math.round(natural / 2 + 0.2) * 2) / natural : 1;
  const raw = mapped(parse(GLYPHS[ch]), ([x, y]) => [x * scale * wide, (y - 2) * scale + 3]);
  const b = bounds(raw);
  const strokes = moved(raw, -b.x0, 0).map((s) =>
    s.pts.length > 1
      ? { pts: s.pts, closed: s.closed, mark: '', pen: 0.92 }
      : { pts: [s.pts[0].map(Math.round)], closed: false, mark: '', pen: 1.2 },
  );
  return { strokes, w: b.w };
}
const lengthOf = (line, scale, even) =>
  [...line].reduce(
    (x, ch, i, all) =>
      ch === ' ' ? x + SPACE - GAP : x + Math.round(letter(ch, scale, even).w) + (i < all.length - 1 ? GAP : 0),
    0,
  );
/** The largest size at which a line fits `room` modules, or null. */
const sizeFor = (line, room) => [TALLEST, 1.95, SMALLEST].find((k) => lengthOf(line, k) <= room) ?? null;

/**
 * Breaks the message into one or two lines that fit the page, dropping words from the end if they do not.
 * @returns {{lines: {text: string, scale: number}[], kept: string}} kept: the words that made it
 */
function fitMessage(message, version) {
  const n = 17 + 4 * version;
  const room = n - 4;
  const line = (text) => {
    const scale = sizeFor(text, room);
    return scale && { text, scale };
  };
  for (let words = message.split(' '); words.length; words = words.slice(0, -1)) {
    const whole = line(words.join(' '));
    if (whole) return { lines: [whole], kept: words.join(' ') };
    const pairs = words
      .slice(1)
      .map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
      .sort((a, b) => Math.abs(a[0].length - a[1].length) - Math.abs(b[0].length - b[1].length))
      .map((pair) => pair.map(line))
      .find((pair) => pair.every(Boolean));
    if (pairs) return { lines: pairs, kept: words.join(' ') };
  }
  let start = message.split(' ')[0];
  while (!line(start)) start = start.slice(0, -1);
  return { lines: [line(start)], kept: start };
}

/** A line of handwriting, its middle at (0, 0). Every letter starts on a column of modules. */
function write({ text, scale }, even) {
  const strokes = [];
  const w = lengthOf(text, scale, even);
  let x = -Math.round(w / 2);
  for (const ch of text) {
    if (ch === ' ') {
      x += SPACE - GAP;
      continue;
    }
    const { strokes: s, w: wide } = letter(ch, scale, even);
    strokes.push(...moved(s, x, 0));
    x += Math.round(wide) + GAP;
  }
  return { strokes, w };
}

// ---- Laying out a page ---------------------------------------------------

/** Places everything for one mask, keeping clear of the modules the link has already settled. */
function arrange(text, lines, version, r) {
  const mask = Math.floor(r.next() * 8);
  const { size: n, known } = settled(text, version, mask);
  const pitch = (n - 13) / (CELLS - 1);
  const middle = (i) => 6 + i * pitch; // module at the middle of a row or column of cells
  const taken = new Float32Array(n * n).fill(9);
  const drawings = [];
  const cost = (ask, X, Y, host) => {
    let sum = 0;
    for (const { x, y, d, dark, weight } of ask) {
      const u = X + x;
      const v = Y + y;
      if (u < 0 || v < 0 || u >= n || v >= n) {
        if (d < 0.7) return Infinity;
        continue;
      }
      if (host && Math.abs(x) < 3 && Math.abs(y) < 3) continue;
      if (d + taken[v * n + u] < APART) return Infinity;
      const k = known[v][u];
      if (k !== null && k !== dark) {
        if (d < 0.7 && (v < 9 ? u < 9 || u > n - 10 : u < 9 && v > n - 10)) return Infinity;
        sum += weight;
      }
    }
    return sum;
  };
  const put = (drawing) => {
    const { ask, X, Y } = drawing;
    for (const { x, y, d } of ask) {
      const u = X + x;
      const v = Y + y;
      if (u >= 0 && v >= 0 && u < n && v < n) taken[v * n + u] = Math.min(taken[v * n + u], d);
    }
    drawings.push(drawing);
  };
  /** Tries each option around a place and puts down the one that suits the link best. */
  const settle = (options, X, Y, { sway = 1, host = false } = {}) => {
    let best = null;
    for (const { name, src, kind = 'icon' } of options)
      for (const flip of [false, true]) {
        const { strokes, ask } = shape(src, flip);
        const taste = r.next() * 9;
        for (let dy = -sway; dy <= sway; dy++)
          for (let dx = -sway; dx <= sway; dx++) {
            const c = cost(ask, X + dx, Y + dy, host) + taste + (Math.abs(dx) + Math.abs(dy)) * 1.5;
            if (c < (best?.c ?? Infinity)) best = { c, name, kind, strokes, ask, X: X + dx, Y: Y + dy };
          }
      }
    if (best) put(best);
    return best;
  };

  // Alignment squares first: they cannot move.
  const free = new Set(Array.from({ length: CELLS * CELLS }, (_, i) => i));
  const cell = (c, l) => l * CELLS + c;
  for (const i of [cell(0, 0), cell(CELLS - 1, 0), cell(0, CELLS - 1)]) free.delete(i);
  const options = (set) => r.shuffle(Object.entries(set).map(([name, src]) => ({ name, src })));
  const hosts = options(HOSTS);
  for (const [x, y] of r.shuffle(alignments(version))) {
    const best = settle(hosts.slice(0, 5), x, y, { sway: 0, host: true });
    if (best)
      hosts.splice(
        hosts.findIndex((h) => h.name === best.name),
        1,
      );
    free.delete(cell(Math.round((x - 6) / pitch), Math.round((y - 6) / pitch)));
  }

  // The words: next to the first corner if they are short, else along a row without alignment squares.
  const rows = r.shuffle([1, 3]).slice(0, lines.length).sort();
  lines.forEach((line, i) => {
    const corner = lines.length === 1 && lengthOf(line.text, line.scale, true) < pitch + 1.5;
    const { strokes, w } = write(line, corner);
    const ask = askOf(strokes, 1.5);
    const span = corner ? 1 : Math.min(CELLS, Math.ceil((w + 2) / pitch));
    const from = corner ? 1 : Math.floor(r.next() * (CELLS - span + 1));
    const row = corner ? 0 : rows[i];
    const cx = Math.round(middle(from + (span - 1) / 2)) - (corner ? 1 : 0);
    const cy = middle(row) - (corner ? 1 : 0);
    let best = null;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const c = cost(ask, cx + dx, cy + dy) + Math.abs(dx) + Math.abs(dy);
        if (c < (best?.c ?? Infinity))
          best = { c, name: line.text, kind: 'text', strokes, ask, X: cx + dx, Y: cy + dy };
      }
    if (best) put(best);
    for (let c = 0; c < span; c++) free.delete(cell(from + c, row));
  });
  if (drawings.filter((d) => d.kind === 'text').length < lines.length) return null;

  // One or two big ones across a pair of cells, then one icon to a cell.
  const pairs = (dc, dl) =>
    r.shuffle([...free].filter((i) => (dc ? i % CELLS < CELLS - 1 : true) && free.has(i + dc + dl * CELLS)));
  for (const [set, dc, dl] of r
    .shuffle([
      [WIDE, 1, 0],
      [TALL, 0, 1],
    ])
    .slice(0, r.next() < 0.6 ? 2 : 1)) {
    const [i] = pairs(dc, dl);
    if (i === undefined) continue;
    const best = settle(
      options(set).slice(0, 3),
      Math.round(middle((i % CELLS) + dc / 2)),
      Math.round(middle(Math.floor(i / CELLS) + dl / 2)),
    );
    if (best) {
      free.delete(i);
      free.delete(i + dc + dl * CELLS);
    }
  }
  const pool = options(ICONS).filter(({ name }) => !drawings.some((d) => KIN[d.name] === name));
  const fillers = options(SMALL);
  let gaps = 0;
  for (const i of r.shuffle([...free])) {
    const at = [middle(i % CELLS), middle(Math.floor(i / CELLS))];
    const best = settle(pool.slice(0, 8), ...at) ?? settle(pool.slice(8, 24), ...at);
    if (best)
      pool.splice(
        pool.findIndex((p) => p.name === best.name),
        1,
      );
    else {
      const small = settle(fillers, ...at, { sway: 2 });
      if (small)
        fillers.splice(
          fillers.findIndex((p) => p.name === small.name),
          1,
        );
      gaps++;
    }
  }
  return { n, version, mask, drawings, gaps };
}

/** The code closest to a page. */
function decide(text, { n, version, mask, drawings }, r) {
  const target = Array.from({ length: n }, () => new Array(n).fill(0));
  const weight = Array.from({ length: n }, () => new Array(n).fill(0.4));
  for (const { ask, X, Y } of drawings)
    for (const { x, y, dark, weight: w } of ask) {
      const u = X + x;
      const v = Y + y;
      if (u < 0 || v < 0 || u >= n || v >= n) continue;
      if (dark === target[v][u]) weight[v][u] = Math.max(weight[v][u], w);
      else if (dark || w > weight[v][u]) {
        target[v][u] = dark;
        weight[v][u] = w;
      }
    }
  return solve({
    text,
    version,
    target,
    weight,
    spend: SPEND,
    worth: WORTH,
    mask,
    passes: 14,
    heat: 0.25,
    rand: r.next,
  });
}

// ---- Making lines and modules agree --------------------------------------

// A line may pass a dark module's centre at COVER and a light one's at CLEAR; nearer or further, it bends.
const COVER = 0.26;
const CLEAR = PEN / 2 + 0.27;
const SWAY = 0.36;
const ROUNDS = 24;
const KERNEL = [0.14, 0.25, 0.41, 0.6, 0.8, 0.95, 1, 0.95, 0.8, 0.6, 0.41, 0.25, 0.14];
/** Bends lines onto dark modules and off light ones, never further than SWAY: the wobble of the hand is the code's. */
function bend(strokes, matrix) {
  const n = matrix.length;
  return strokes.map((s) => {
    const N = s.pts.length;
    const half = KERNEL.length >> 1;
    if (s.mark === '~' || N === 1) return s;
    const from = s.pts;
    const now = from.map((p) => p.slice());
    const at = (i) => (s.closed ? (i + N) % N : i);
    for (let round = 0; round < ROUNDS; round++) {
      const push = new Float64Array(N);
      const hit = new Uint8Array(N);
      const pull = new Map();
      // Lines only move across their own direction.
      const across = now.map((_, i) => {
        const a = now[at(i - 1)] ?? now[i];
        const b = now[at(i + 1)] ?? now[i];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(a[1] - b[1]) / l, (b[0] - a[0]) / l];
      });
      now.forEach(([u, v], i) => {
        for (let my = Math.floor(v - 0.72); my <= v + 0.22; my++)
          for (let mx = Math.floor(u - 0.72); mx <= u + 0.22; mx++) {
            if (mx < 0 || my < 0 || mx >= n || my >= n) continue;
            const dx = mx + 0.5 - u;
            const dy = my + 0.5 - v;
            const d = Math.hypot(dx, dy);
            const side = dx * across[i][0] + dy * across[i][1];
            const key = my * n + mx;
            if (matrix[my][mx]) {
              if (d < 0.72 && d < (pull.get(key)?.d ?? 9)) pull.set(key, { d, i, side });
            } else if (d < CLEAR && s.mark !== '*' && Math.abs(side) > 0.04) {
              push[i] -= Math.sign(side) * (CLEAR - d);
              hit[i] = 1;
            }
          }
      });
      for (const { i, side } of pull.values())
        if (Math.abs(side) > COVER) {
          push[i] += side - Math.sign(side) * COVER;
          hit[i] = 1;
        }
      const next = now.map((p, i) => {
        let move = 0;
        let sum = 0;
        let ox = 0;
        let oy = 0;
        let all = 0;
        for (let k = -half; k <= half; k++) {
          const j = at(i + k);
          if (j < 0 || j >= N) continue;
          const w = KERNEL[k + half];
          all += w;
          ox += (now[j][0] - from[j][0]) * w;
          oy += (now[j][1] - from[j][1]) * w;
          if (hit[j]) {
            move += push[j] * w * (across[i][0] * across[j][0] + across[i][1] * across[j][1]);
            sum += w;
          }
        }
        const calm = round < ROUNDS - 6 ? 0.3 : 0.1;
        const m = (move / Math.max(1, sum)) * 0.7;
        const x = ((p[0] - from[i][0]) * (1 - calm) + (ox / all) * calm) * 0.97 + across[i][0] * m;
        const y = ((p[1] - from[i][1]) * (1 - calm) + (oy / all) * calm) * 0.97 + across[i][1] * m;
        const g = Math.min(1, SWAY / (Math.hypot(x, y) || 1));
        return [from[i][0] + x * g, from[i][1] + y * g];
      });
      next.forEach((p, i) => {
        now[i] = p;
      });
    }
    return { ...s, pts: now };
  });
}

/** A square drawn by hand: corners a little off, the last side running past the first. */
function square(cx, cy, half, off, r) {
  const j = () => r.between(-off, off);
  const k = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([u, v]) => [cx + u * half + j(), cy + v * half + j()]);
  const [a, b, c, d] = k.map((p) => `${p.join(',')}!`);
  const mid = (p, q) => `${(p[0] + q[0]) / 2 + (p[1] === q[1] ? 0 : j() * 0.7)},${(p[1] + q[1]) / 2 + j() * 0.7}`;
  return parse(
    `${a} ${mid(k[0], k[1])} ${b} ${mid(k[1], k[2])} ${c} ${mid(k[2], k[3])} ${d} ${mid(k[3], k[0])} ${a}`,
  )[0].pts;
}

/** The finished page, as plain data: strokes in drawing order, then what the leftover modules need. */
function finish({ n, version, drawings }, { matrix }, r) {
  const guides = [];
  for (const [x, y] of [
    [3, 3],
    [n - 4, 3],
    [3, n - 4],
  ])
    guides.push(
      { pts: square(x + 0.5, y + 0.5, 3, 0.1, r), pen: 1.04, mark: '', group: guides.length },
      { pts: square(x + 0.5, y + 0.5, 1, 0.08, r), pen: 1.02, mark: '*', closed: true, group: guides.length + 1 },
    );
  let group = guides.length;
  const strokes = [...guides];
  for (const [x, y] of alignments(version))
    strokes.push(
      { pts: square(x + 0.5, y + 0.5, 2, 0.07, r), pen: 0.98, mark: '', group },
      { pts: [[x + 0.5, y + 0.5]], pen: 1.25, mark: '', group: group++ },
    );
  const order = drawings
    .slice()
    .sort(
      (a, b) => (b.kind === 'text') - (a.kind === 'text') || Math.floor(a.Y / 11) - Math.floor(b.Y / 11) || a.X - b.X,
    );
  for (const { strokes: s, X, Y } of order) {
    strokes.push(...bend(moved(s, X + 0.5, Y + 0.5), matrix).map((one) => ({ ...one, group })));
    group++;
  }

  const solid = (x, y) =>
    (y < 8 ? x < 8 || x > n - 9 : x < 8 && y > n - 9) ||
    alignments(version).some(([u, v]) => Math.max(Math.abs(u - x), Math.abs(v - y)) < 3);
  const bites = [];
  const bumps = [];
  const loose = [];
  const coloured = strokes.filter((s) => s.mark === '#' || s.mark === '~');
  // Only strokes nearby matter to a module.
  const boxes = strokes.map((s) => bounds([s]));
  const close = (x, y) =>
    strokes.filter(
      (_, i) => x > boxes[i].x0 - 1.5 && x < boxes[i].x1 + 1.5 && y > boxes[i].y0 - 1.5 && y < boxes[i].y1 + 1.5,
    );
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (solid(x, y)) continue;
      const u = x + 0.5;
      const v = y + 0.5;
      const d = reach(close(u, v), u, v) - PEN / 2;
      if (!matrix[y][x]) {
        if (d < 0.14) bites.push([u, v, coloured.filter((s) => within(s.pts, u, v)).length % 2]);
      } else if (d > -0.11) (d < 0.4 ? bumps : loose).push([u, v]);
    }
  return {
    style: 'icons',
    quiet: QUIET,
    size: n,
    matrix,
    strokes,
    bites,
    bumps,
    links: join(loose, r),
    loose,
    doodles: drawings.filter((d) => d.kind !== 'text').map(({ name }) => ({ name })),
  };
}

/** Short strokes between loose modules that touch, two or three at a time. */
function join(loose, r) {
  const left = new Map(loose.map(([x, y]) => [`${x},${y}`, [x, y]]));
  const links = [];
  for (const [x, y] of r.shuffle(loose)) {
    if (!left.has(`${x},${y}`)) continue;
    const chain = [[x, y]];
    left.delete(`${x},${y}`);
    while (chain.length < 3 && r.next() < 0.75) {
      const [u, v] = chain[chain.length - 1];
      const next = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ].filter(([a, b], i) => left.has(`${u + a},${v + b}`) && (i < 4 || r.next() < 0.35));
      if (!next.length) break;
      const [a, b] = r.pick(next);
      chain.push([u + a, v + b]);
      left.delete(`${u + a},${v + b}`);
    }
    if (chain.length > 1) links.push(chain);
  }
  return links;
}

// ---- One page after another ----------------------------------------------

/** One idea for a page: laid out and solved, not yet drawn. */
function draft(text, message, seed) {
  const version = versionFor(text);
  const r = rng(seed);
  const page = arrange(text, message ? fitMessage(message, version).lines : [], version, r);
  if (!page) return null;
  const code = decide(text, page, r);
  return { page, code, r, score: code.cost + page.gaps * GAP_PRICE };
}
/** The finished page. Its score counts what the eye trips over: marks on the lines first, then loose dots and gaps. */
function complete({ page, code, r }) {
  const art = finish(page, code, r);
  const words = page.drawings.filter((d) => d.kind === 'text').map((d) => ({ ...bounds(d.strokes), X: d.X, Y: d.Y }));
  const read = ([x, y]) =>
    words.some((b) => x > b.X + b.x0 - 0.5 && x < b.X + b.x1 + 1.5 && y > b.Y + b.y0 - 0.5 && y < b.Y + b.y1 + 1.5)
      ? 3
      : 1; // blemishes in the words show most
  const count = (list) => list.reduce((sum, at) => sum + read(at), 0);
  return { ...art, score: count(art.bites) * 2 + count(art.bumps) + art.loose.length * 0.15 + page.gaps * 6 };
}

const FINALISTS = 3;
/** Same bargain as the doodles' search: works for `ms`, or only `rush` if hurried, and returns the best page found. */
async function search({ text, message, ms, rush }, wanted, hurried, seed) {
  const start = performance.now();
  const drafts = [];
  for (
    let tries = 0;
    wanted() && (performance.now() - start < (hurried() ? rush : ms) || (!drafts.length && tries < 40));
    tries++
  ) {
    const found = draft(text, message, seed());
    if (found) drafts.push(found);
    drafts.sort((a, b) => a.score - b.score).splice(FINALISTS);
    await breathe();
  }
  const pages = [];
  for (const found of drafts) {
    if (!wanted()) return [];
    pages.push(complete(found));
    await breathe();
  }
  return pages.sort((a, b) => a.score - b.score).slice(0, 1);
}

export { versionFor, fitMessage, draft, complete, search };
