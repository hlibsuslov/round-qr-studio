// Generated from upstream/engine/common.js by scripts/sync-doodle-qr.mjs. Do not edit.
// Copyright (c) 2026 Arman Khan. MIT License, see ../LICENSE.
// Small helpers shared by the whole engine: seeded randomness, stroke geometry and path output.

function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (lo, hi) => lo + next() * (hi - lo);
  const pick = (list) => list[Math.floor(next() * list.length)];
  const shuffle = (list) => {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return { next, between, pick, shuffle };
}

const bounds = (strokes) => {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const { pts } of strokes)
    for (const [x, y] of pts) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
};
const mapped = (strokes, f) => strokes.map((s) => ({ ...s, pts: s.pts.map(f) }));
const moved = (strokes, dx, dy) => mapped(strokes, ([x, y]) => [x + dx, y + dy]);

const breathe = () =>
  new Promise((done) => {
    setTimeout(done);
  });

/** A stroke's points, back to the start if it is a closed loop. */
const outline = ({ pts, closed }) => (closed ? pts.concat([pts[0]]) : pts);

/** Two decimals are plenty in a path. */
const round2 = (v) => +v.toFixed(2);
/** An SVG path of filled circles of one radius. */
const discs = (list, rad) =>
  list
    .map(
      ([x, y]) => `M${round2(x - rad)} ${round2(y)}a${rad} ${rad} 0 1 0 ${2 * rad} 0a${rad} ${rad} 0 1 0 ${-2 * rad} 0`,
    )
    .join('');

export { rng, bounds, mapped, moved, breathe, outline, round2, discs };
