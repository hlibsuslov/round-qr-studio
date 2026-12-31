// Generated from upstream/engine/qr.js by scripts/sync-doodle-qr.mjs. Do not edit.
// Copyright (c) 2026 Arman Khan. MIT License, see ../LICENSE.
// The QR solver: finds a valid code for a link that looks as much like a target picture as it can. No DOM.

// Level L. blocks = data codewords in each Reed-Solomon block, ec = repair codewords per block,
// t = codewords a scanner can repair per block, align = centres of the alignment squares.
const VERSIONS = {
  1: { blocks: [19], ec: 7, t: 2, align: [] },
  2: { blocks: [34], ec: 10, t: 4, align: [6, 18] },
  3: { blocks: [55], ec: 15, t: 7, align: [6, 22] },
  4: { blocks: [80], ec: 20, t: 10, align: [6, 26] },
  5: { blocks: [108], ec: 26, t: 13, align: [6, 30] },
  6: { blocks: [68, 68], ec: 18, t: 9, align: [6, 34] },
  7: { blocks: [78, 78], ec: 20, t: 10, align: [6, 22, 38] },
  8: { blocks: [97, 97], ec: 24, t: 12, align: [6, 24, 42] },
  9: { blocks: [116, 116], ec: 30, t: 15, align: [6, 26, 46] },
  10: { blocks: [68, 68, 69, 69], ec: 18, t: 9, align: [6, 28, 50] },
  11: { blocks: [81, 81, 81, 81], ec: 20, t: 10, align: [6, 30, 54] },
  12: { blocks: [92, 92, 93, 93], ec: 24, t: 12, align: [6, 32, 58] },
  13: { blocks: [107, 107, 107, 107], ec: 26, t: 13, align: [6, 34, 62] },
};
for (const v of Object.values(VERSIONS)) {
  v.data = v.blocks.reduce((a, b) => a + b);
  v.total = v.data + v.ec * v.blocks.length;
  // Codewords are sent one from each block in turn: sent[i] = [block, place in that block].
  v.sent = [];
  for (let i = 0; i < Math.max(...v.blocks); i++)
    v.blocks.forEach((size, b) => {
      if (i < size) v.sent.push([b, i]);
    });
  for (let i = 0; i < v.ec; i++)
    v.blocks.forEach((size, b) => {
      v.sent.push([b, size + i]);
    });
}
const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => ((y >> 1) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

const EXP = [];
const LOG = [];
for (let i = 0, v = 1; i < 255; i++) {
  EXP[i] = v;
  LOG[v] = i;
  v <<= 1;
  if (v & 256) v ^= 0x11d;
}
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function ecc(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) {
    const next = gen.concat(0);
    gen.forEach((g, j) => {
      next[j + 1] ^= mul(g, EXP[i]);
    });
    gen = next;
  }
  const rem = new Array(n).fill(0);
  for (const d of data) {
    const f = d ^ rem.shift();
    rem.push(0);
    for (let j = 0; j < n; j++) rem[j] ^= mul(gen[j + 1], f);
  }
  return rem;
}

const push = (bits, value, len) => {
  for (let i = len - 1; i >= 0; i--) bits.push((value >> i) & 1);
};

// Scheme and host are case-insensitive, so they may be upper-cased into the
// denser alphanumeric mode. The text is then cut into digit, alphanumeric and
// byte runs at the cheapest places: every bit saved is a bit the drawing can use.
const MODES = [
  { id: 1, count: [10, 12], fits: (c) => c >= 48 && c < 58, cost: 20 }, // costs are in sixths of a bit
  { id: 2, count: [9, 11], fits: (c) => ALNUM.includes(String.fromCharCode(c)), cost: 33 },
  { id: 4, count: [8, 16], fits: () => true, cost: 48 },
];
function encode(text, version = 1) {
  const wide = version > 9 ? 1 : 0; // bigger codes write run lengths with more bits
  const bytes = [
    ...new TextEncoder().encode(text),
  ];
  let best = MODES.map((m) => ({ bits: (4 + m.count[wide]) * 6, runs: [[m, 0]] }));
  bytes.forEach((c, i) => {
    best = best.map((b, k) =>
      MODES[k].fits(c) ? { bits: b.bits + MODES[k].cost, runs: b.runs } : { bits: Infinity, runs: b.runs },
    );
    best = best.map((b, k) =>
      best.reduce((low, from, j) => {
        const bits = Math.ceil(from.bits / 6) * 6 + (4 + MODES[k].count[wide]) * 6;
        return j !== k && bits < low.bits ? { bits, runs: from.runs.concat([[MODES[k], i + 1]]) } : low;
      }, b),
    );
  });
  const { runs } = best.reduce((a, b) => (b.bits < a.bits ? b : a));
  const out = [];
  runs.forEach(([mode, from], i) => {
    const part = bytes.slice(from, runs[i + 1]?.[1]);
    const digits = String.fromCharCode(...part);
    push(out, mode.id, 4);
    push(out, part.length, mode.count[wide]);
    if (mode.id === 4) part.forEach((c) => push(out, c, 8));
    if (mode.id === 2)
      for (let j = 0; j < part.length; j += 2) {
        if (j + 1 < part.length) push(out, ALNUM.indexOf(digits[j]) * 45 + ALNUM.indexOf(digits[j + 1]), 11);
        else push(out, ALNUM.indexOf(digits[j]), 6);
      }
    if (mode.id === 1)
      for (let j = 0; j < part.length; j += 3) {
        const d = digits.slice(j, j + 3);
        push(out, +d, d.length * 3 + 1);
      }
  });
  return out;
}

/** Centres of the alignment squares: every crossing that is not under a finder. */
function alignments(version) {
  const { align } = VERSIONS[version];
  const last = 10 + 4 * version;
  return align
    .flatMap((y) => align.map((x) => [x, y]))
    .filter(([x, y]) => (x > 6 || y > 6) && !(x === 6 && y === last) && !(x === last && y === 6));
}

// Fixed patterns for a version and mask, plus the zigzag order of the other modules.
function layout(version, mask) {
  const size = 17 + 4 * version;
  const fixed = Array.from({ length: size }, () => new Array(size).fill(null));
  const set = (x, y, v) => {
    if (x >= 0 && y >= 0 && x < size && y < size) fixed[y][x] = v ? 1 : 0;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ])
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
  for (const [cx, cy] of alignments(version))
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  if (version > 6) {
    // the version number itself, twice
    let rest = version;
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >> 11) * 0x1f25);
    const info = (version << 12) | rest;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      const v = (info >> i) & 1;
      set(a, b, v);
      set(b, a, v);
    }
  }
  const fmtData = (1 << 3) | mask; // 01 = level L
  let rem = fmtData;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  const fmt = ((fmtData << 10) | rem) ^ 0x5412;
  const bit = (i) => (fmt >> i) & 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6));
  set(8, 8, bit(7));
  set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
  set(8, size - 8, 1);
  const order = [];
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i++) {
      const y = up ? size - 1 - i : i;
      for (const x of [right, right - 1]) if (fixed[y][x] === null) order.push([x, y]);
    }
  }
  return { size, fixed, order };
}

const toBytes = (bits, n) =>
  Array.from({ length: n }, (_, i) => {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i * 8 + j];
    return v;
  });
const toBits = (bytes) => {
  const b = [];
  bytes.forEach((v) => push(b, v, 8));
  return b;
};

// QArt: Reed-Solomon is linear over XOR, so each free padding bit flips a fixed
// set of codeword bits. Gaussian elimination then fixes modules in weight order.
// Rows are packed 32 bits to a word: XORing them is the hot loop.
function buildBasis(version, payload) {
  const { data, ec, blocks, sent, total: codewords } = VERSIONS[version];
  const words = Math.ceil(codewords / 4);
  const head = payload.concat([0, 0, 0, 0]).slice(0, data * 8);
  const freeStart = head.length;
  while (head.length < data * 8) head.push(0);
  /** The bits as they are sent: each block repaired on its own, then dealt out in turns. */
  const word = (bits) => {
    const bytes = toBytes(bits, data);
    let at = 0;
    const full = blocks.map((size) => {
      const part = bytes.slice(at, (at += size));
      return part.concat(part.some(Boolean) ? ecc(part, ec) : new Array(ec).fill(0));
    });
    return toBits(sent.map(([b, i]) => full[b][i]));
  };
  const count = data * 8 - freeStart;
  const rows = new Int32Array(count * words);
  for (let r = 0; r < count; r++) {
    const unit = new Array(data * 8).fill(0);
    unit[freeStart + r] = 1;
    word(unit).forEach((bit, j) => {
      if (bit) rows[r * words + (j >> 5)] |= 1 << (j & 31);
    });
  }
  return { start: word(head), rows, count, words };
}

// Ties are broken in a scattered order, so modules nobody controls do not pile up in one corner.
const jumble = (i) => (i * 7919) % 10007;

const SLACK = 0.12; // a smaller gain in importance is not worth exchanging a pivot for

/**
 * Reduced row echelon form, most important modules first. Each pivot row flips its own
 * module and no other pivot. Drawings change a little at a time, so the last form for this
 * link is kept, and only pivots that lost their importance are exchanged.
 */
function reduce(version, basis, weight, order) {
  const total = VERSIONS[version].total * 8;
  const { count, words } = basis;
  const w = Float64Array.from({ length: total }, (_, i) => weight[order[i][1]][order[i][0]]);
  const byWeight = (list) => list.sort((a, b) => w[b] - w[a] || jumble(a) - jumble(b));
  const has = (row, pos) => (rows[row * words + (pos >> 5)] >> (pos & 31)) & 1;
  /** Makes `pos` the pivot of `row`: no other row flips it any more. */
  const claim = (row, pos) => {
    if (pivots[row] >= 0) holder[pivots[row]] = -1;
    pivots[row] = pos;
    holder[pos] = row;
    const from = row * words;
    for (let k = 0; k < count; k++)
      if (k !== row && has(k, pos)) for (let j = 0, o = k * words; j < words; j++) rows[o + j] ^= rows[from + j];
  };
  const fresh = !basis.form;
  const { rows, pivots, holder } = (basis.form ??= {
    rows: basis.rows.slice(),
    pivots: new Int32Array(count).fill(-1),
    holder: new Int32Array(total).fill(-1),
  });
  if (fresh)
    for (const pos of byWeight(Array.from({ length: total }, (_, i) => i))) {
      for (let k = 0; k < count; k++)
        if (pivots[k] < 0 && has(k, pos)) {
          claim(k, pos);
          break;
        }
    }
  const held = Float64Array.from(pivots, (pos) => w[pos]);
  for (let swapped = !fresh, sweep = 0; swapped && sweep < 4; sweep++) {
    swapped = false;
    const idle = [];
    for (let pos = 0; pos < total; pos++) if (holder[pos] < 0 && w[pos] > SLACK) idle.push(pos);
    for (const pos of byWeight(idle)) {
      let least = -1;
      for (let k = 0, most = w[pos] - SLACK; k < count; k++)
        if (held[k] < most && has(k, pos)) {
          least = k;
          most = held[k];
        }
      if (least >= 0) {
        claim(least, pos);
        held[least] = w[pos];
        swapped = true;
      }
    }
  }
  const flips = Array.from({ length: count }, (_, k) => {
    const list = [];
    for (let j = 0; j < words; j++)
      for (let bits = rows[k * words + j]; bits; bits &= bits - 1) list.push(j * 32 + 31 - Math.clz32(bits & -bits));
    return Uint16Array.from(list);
  });
  return { pivots: Array.from(pivots), flips, w, total };
}

function solveMask(version, mask, basis, reduced, order, target, weight, { spend, worth, passes, heat, rand }) {
  const { sent, blocks } = VERSIONS[version];
  const { size, fixed } = layout(version, mask);
  const { pivots, flips, w, total } = reduced;
  const flat = (x, y) => (MASKS[mask](x, y) ? 1 : 0);
  const want = order.map(([x, y]) => target[y][x] ^ flat(x, y));
  const cur = basis.start.slice();
  const live = Float64Array.from(w);
  // gain[j]: how much the picture improves if module j flips.
  const gain = new Float64Array(total);
  const flip = (row) => {
    for (const j of row) {
      cur[j] ^= 1;
      gain[j] = -gain[j];
    }
  };
  pivots.forEach((pos, k) => {
    if (cur[pos] !== want[pos]) for (const j of flips[k]) cur[j] ^= 1;
  });
  const refresh = () => {
    for (let j = 0; j < total; j++) gain[j] = cur[j] !== want[j] ? live[j] : -live[j];
  };

  // Giving up one cheap controlled module reshuffles about half of the
  // uncontrolled ones, so annealing over those swaps removes many strays.
  const anneal = (n, hot) => {
    refresh();
    for (let pass = 0; pass < n; pass++) {
      const t = pass > n * 0.8 ? 0 : hot * 0.05 ** (pass / n);
      for (const row of flips) {
        let g = 0;
        for (let i = 0; i < row.length; i++) g += gain[row[i]];
        if (g > 1e-9 || (t > 0 && rand() < Math.exp(g / t))) flip(row);
      }
    }
  };
  // Deliberately break the worst codewords; the scanner's error correction repairs them.
  const worst = () => {
    const list = [];
    const left = blocks.map(() => spend);
    for (let c = 0; c < sent.length; c++) {
      let g = 0;
      for (let j = c * 8; j < c * 8 + 8; j++) if (cur[j] !== want[j]) g += w[j];
      if (g > worth) list.push([g, c]);
    }
    return list
      .sort((a, b) => b[0] - a[0])
      .filter(([, c]) => left[sent[c][0]]-- > 0)
      .map(([, c]) => c);
  };
  if (passes) {
    anneal(passes, heat);
    for (let round = 0; round < 3 && spend; round++) {
      live.set(w);
      for (const c of worst()) live.fill(0, c * 8, c * 8 + 8);
      anneal(Math.ceil(passes / 3), heat * 0.2);
    }
  }
  for (const c of worst()) for (let j = c * 8; j < c * 8 + 8; j++) cur[j] = want[j];

  const matrix = fixed.map((row) => row.slice());
  order.forEach(([x, y], i) => {
    // Remainder modules past the last codeword are ignored by scanners.
    matrix[y][x] = i < total ? cur[i] ^ flat(x, y) : target[y][x];
  });
  let cost = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (matrix[y][x] !== target[y][x]) cost += weight[y][x];
  return { matrix, mask, cost, freeBits: pivots.length };
}

const cached = new Map();
let cachedText;
function basisFor(text, version) {
  if (cachedText !== text) {
    cached.clear();
    cachedText = text;
  }
  if (!cached.has(version)) cached.set(version, buildBasis(version, encode(text, version)));
  return cached.get(version);
}

/**
 * @param {{text:string, version:number, target:number[][], weight:number[][], spend?:number, worth?:number,
 *   mask?:number, passes?:number, heat?:number, rand?:() => number}} o
 *   target[y][x] is 1 for dark; weight[y][x] says how much that module matters.
 *   spend = codewords to sacrifice per block (0..t); what is left is the margin for real cameras.
 *   worth = a codeword is only sacrificed if that improves the picture by more than this.
 *   mask = use only this mask (default: try all). passes = annealing effort (default 0), heat = how freely it starts out.
 */
function solve({ text, version, target, weight, spend, worth = 0, mask, passes = 0, heat = 1, rand = Math.random }) {
  const v = VERSIONS[version];
  if (!v) throw new Error('version must be 1-13');
  if (!fits(text, version)) throw new Error('Link too long for this size');
  const s = Math.max(0, Math.min(v.t, spend ?? Math.floor(v.t / 2)));
  const basis = basisFor(text, version);
  const { order } = layout(version, 0);
  const reduced = reduce(version, basis, weight, order);
  let best;
  for (const m of mask === undefined ? MASKS.keys() : [mask]) {
    const r = solveMask(version, m, basis, reduced, order, target, weight, { spend: s, worth, passes, heat, rand });
    if (!best || r.cost < best.cost) best = r;
  }
  return best;
}

const fits = (text, version) => encode(text, version).length <= VERSIONS[version].data * 8;

/** Modules no drawing can change for this link and mask: 0, 1, or null where the solver has a say. */
function settled(text, version, mask) {
  const { size, fixed, order } = layout(version, mask);
  const bits = encode(text, version).concat([0, 0, 0, 0]);
  const known = fixed.map((row) => row.slice());
  const { sent, blocks } = VERSIONS[version];
  const from = blocks.map((_, b) => blocks.slice(0, b).reduce((a, n) => a + n, 0));
  sent.forEach(([b, i], c) => {
    if (i < blocks[b])
      for (let j = 0; j < 8; j++) {
        const bit = bits[(from[b] + i) * 8 + j];
        const [x, y] = order[c * 8 + j];
        if (bit !== undefined) known[y][x] = bit ^ (MASKS[mask](x, y) ? 1 : 0);
      }
  });
  return { size, known };
}

const forget = () => cached.clear();

export { solve, fits, settled, encode, alignments, VERSIONS, forget };
