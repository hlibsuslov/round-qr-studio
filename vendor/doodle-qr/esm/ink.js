// Generated from upstream/engine/ink.js by scripts/sync-doodle-qr.mjs. Do not edit.
// Copyright (c) 2026 Arman Khan. MIT License, see ../LICENSE.
// The hand: a single-stroke print alphabet and a tiny path format. No DOM.
// Units are roughly QR modules, y grows downwards.
//
// A drawing is strokes separated by "/". A stroke is "x,y x,y ..." joined by a
// smooth curve; "!" after a point makes it a sharp corner; one point is a dot;
// a trailing "z" closes the loop; "o cx,cy,rx,ry" is an ellipse.

const STEP = 0.25; // distance between resampled points

/**
 * @returns {{pts:number[][], keys:number[], closed:boolean}[]} evenly sampled polylines.
 *   keys[i] says how much the drawing depends on point i, 0..1: dots (eyes), corners
 *   (ears, sails) and short strokes (mouths) carry the likeness, long outlines do not.
 */
function parse(src) {
  if (!cache.has(src))
    cache.set(
      src,
      read(src).map((s) => ({ ...s, keys: importance(s) })),
    );
  return cache.get(src);
}
function importance({ pts, corners }) {
  if (pts.length === 1) return [1];
  const base = pts.length * STEP < 2.4 ? 0.5 : 0;
  return pts.map((_, i) => corners.reduce((k, c) => Math.max(k, 0.7 * (1 - (Math.abs(i - c) * STEP) / 0.8)), base));
}
const cache = new Map();

function read(src) {
  return src
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const tokens = s.split(/\s+/);
      if (tokens[0] === 'o') {
        const [cx, cy, rx, ry] = tokens[1].split(',').map(Number);
        const n = Math.max(10, Math.ceil((2 * Math.PI * Math.max(rx, ry)) / STEP));
        return {
          closed: true,
          corners: [],
          pts: Array.from({ length: n + 1 }, (_, i) => {
            const a = (i / n) * 2 * Math.PI - 2;
            return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
          }),
        };
      }
      const closed = tokens[tokens.length - 1] === 'z';
      if (closed) tokens.pop();
      const knots = tokens.map((t) => {
        const sharp = t.endsWith('!');
        const [x, y] = t.replace('!', '').split(',').map(Number);
        return { x, y, sharp };
      });
      return { closed, ...spline(knots, closed) };
    });
}

function spline(k, closed) {
  if (k.length === 1) return { pts: [[k[0].x, k[0].y]], corners: [] };
  const out = [[k[0].x, k[0].y]];
  const corners = k[0].sharp ? [0] : [];
  const n = k.length;
  const at = (i) => (closed ? k[(i + n) % n] : k[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const b = at(i);
    const c = at(i + 1);
    const a = b.sharp ? b : at(i - 1);
    const d = c.sharp ? c : at(i + 2);
    const len = Math.hypot(c.x - b.x, c.y - b.y);
    const m = Math.max(1, Math.round(len / STEP));
    // Tangents are capped by the segment length so short segments do not loop.
    const tan = (p, q) => {
      const tx = (q.x - p.x) / 2;
      const ty = (q.y - p.y) / 2;
      const l = Math.hypot(tx, ty) || 1;
      const f = Math.min(1, (len * 1.1) / l);
      return [tx * f, ty * f];
    };
    const [mx, my] = tan(a, c);
    const [nx, ny] = tan(b, d);
    for (let j = 1; j <= m; j++) {
      const t = j / m;
      const t2 = t * t;
      const t3 = t2 * t;
      const h1 = 2 * t3 - 3 * t2 + 1;
      const h2 = t3 - 2 * t2 + t;
      const h3 = -2 * t3 + 3 * t2;
      const h4 = t3 - t2;
      out.push([h1 * b.x + h2 * mx + h3 * c.x + h4 * nx, h1 * b.y + h2 * my + h3 * c.y + h4 * ny]);
    }
    if (c.sharp) corners.push(out.length - 1);
  }
  return { pts: out, corners };
}

// ---- Letters: x-height line at 0, baseline at 2 --------------------------
// prettier-ignore
const GLYPHS = {
  a: '1.35,.4 .75,0 .05,.9 .5,2 1.15,1.4 1.35,.1! 1.35,1.3 1.7,2',
  b: '0,-1.5 .05,2! .1,1 .75,.1 1.4,.9 .9,2 .05,1.75',
  c: '1.35,.35 .8,0 .05,1 .6,2 1.4,1.65',
  d: '1.3,.5 .7,.1 .05,1.1 .6,2 1.3,1.2 / 1.4,-1.5 1.35,.6 1.5,2',
  e: '.1,1.05 .85,1.05 1.35,.6 .8,0 .1,.7 .25,1.7 .9,2 1.45,1.6',
  f: '1.3,-1.2 .8,-1.6 .45,-.8 .45,2 / 0,.2 1.1,.1',
  g: '1.35,.4 .7,0 .05,.9 .6,1.75 1.25,1.1 1.35,.1! 1.4,2.3 .8,3.2 .1,2.8',
  h: '0,-1.5 .05,2! .1,1 .75,.1 1.25,.7 1.25,2',
  i: '0,.2 .05,2 / .02,-.75',
  j: '.8,.2 .8,2.5 .4,3.1 0,2.7 / .8,-.75',
  k: '0,-1.5 .05,2 / 1.15,.1 .1,1.1! 1.25,2',
  l: '0,-1.6 .05,2',
  m: '0,.1 .05,2! .1,.8 .6,.05 1,.6 1,2! 1.05,.8 1.55,.05 1.95,.6 2,2',
  n: '0,.1 .05,2! .1,.9 .7,.05 1.2,.6 1.25,2',
  o: 'o .75,1,.75,1',
  p: '0,.1 .05,3.2! .05,.9 .7,0 1.4,.8 .8,1.9 .05,1.6',
  q: '1.35,.4 .7,0 .05,.9 .6,1.9 1.25,1.2 1.35,.1! 1.35,3.2 1.8,2.8',
  r: '0,.1 .05,2! .1,1 .5,.2 1.1,.15',
  s: '1.2,.3 .6,0 .1,.5 .7,1 1.2,1.5 .6,2 0,1.7',
  t: '.5,-1 .5,1.4 .85,2 1.3,1.75 / 0,.1 1.15,0',
  u: '0,.1 .05,1.4 .6,2 1.2,1.3 1.25,.1! 1.25,1.4 1.5,2',
  v: '0,.1 .65,2! 1.3,.1',
  w: '0,.1 .5,2! 1,.5! 1.5,2! 2,.1',
  x: '0,.1 1.25,2 / 1.25,.1 0,2',
  y: '0,.1 .7,1.5 / 1.4,.1 .3,3.2',
  z: '0,.1 1.2,.1! 0,2! 1.3,1.95',
  A: '0,2 .9,-1.5! 1.8,2 / .35,.8 1.5,.8',
  B: '0,-1.4 .05,2 / 0,-1.4 .9,-1.4 1.2,-.7 .8,.1 .1,.2! 1.1,.3 1.5,1.1 1,2 .05,2',
  C: '1.7,-.9 1,-1.5 .05,.2 .9,2 1.8,1.4',
  D: '0,-1.4 .05,2 / 0,-1.4 1.1,-1.1 1.7,.3 1,1.8 .05,2',
  E: '1.4,-1.4 0,-1.4! 0,2! 1.5,1.95 / 0,.2 1.2,.2',
  F: '1.5,-1.4 0,-1.4! .05,2 / 0,.2 1.2,.15',
  G: '1.6,-.9 .9,-1.5 .05,.2 .9,2 1.7,1.4 1.7,.4! .95,.45',
  H: '0,-1.5 .05,2 / 1.6,-1.5 1.6,2 / 0,.3 1.6,.2',
  I: '0,-1.5 .05,2',
  J: '1.2,-1.5 1.2,1.2 .6,2 0,1.4',
  K: '0,-1.5 .05,2 / 1.5,-1.5 .1,.4! 1.6,2',
  L: '0,-1.5 .05,2! 1.4,1.9',
  M: '0,2 .15,-1.5! 1.1,.8! 2.05,-1.5! 2.2,2',
  N: '0,2 .05,-1.5! 1.6,2! 1.65,-1.5',
  O: 'o 1,.25,1,1.75',
  P: '0,-1.4 .05,2 / 0,-1.4 1.1,-1.35 1.5,-.5 1,.3 .05,.4',
  Q: 'o 1,.25,1,1.75 / 1.2,1.1 2.1,2.4',
  R: '0,-1.4 .05,2 / 0,-1.4 1.1,-1.35 1.5,-.5 1,.3 .05,.4! .6,.5 1.6,2',
  S: '1.5,-1 .8,-1.5 .1,-.8 .8,.2 1.6,1.1 .8,2 0,1.4',
  T: '0,-1.4 2,-1.45 / 1,-1.4 1.05,2',
  U: '0,-1.5 .1,1.2 .85,2 1.6,1.2 1.7,-1.5',
  V: '0,-1.5 .9,2! 1.8,-1.5',
  W: '0,-1.5 .6,2! 1.25,-.3! 1.9,2! 2.5,-1.5',
  X: '0,-1.5 1.7,2 / 1.7,-1.5 0,2',
  Y: '0,-1.5 .85,.3 / 1.7,-1.5 .85,.3! .8,2',
  Z: '0,-1.4 1.6,-1.4! 0,2! 1.7,1.95',
  0: 'o .75,.5,.75,1.5',
  1: '0,-.3 .6,-1! .6,2',
  2: '0,-.3 .6,-1 1.25,-.3 .7,.9 0,2! 1.4,1.95',
  3: '.05,-.8 .7,-1 1.2,-.4 .45,.35! 1.3,1.1 .8,2 0,1.7',
  4: '.9,-1 0,1! 1.5,1 / 1.1,.2 1.1,2',
  5: '1.3,-1 .2,-1! .1,.2! .8,.1 1.35,1 .7,2 0,1.7',
  6: '1.1,-1 .3,0 .05,1.2 .7,2 1.35,1.3 .7,.6 .1,1.1',
  7: '0,-1 1.4,-1! .5,2',
  8: '1.2,-.7 .7,-1 .15,-.4 .7,.35 1.35,1.2 .7,2 .05,1.2 .7,.35 1.2,-.3 z',
  9: '1.25,-.4 .7,-1 .05,-.3 .6,.5 1.25,-.2! 1.1,2',
  '.': '.1,1.9', ',': '.3,1.8 0,2.5', '!': '0,-1.5 0,.8 / 0,1.95',
  '?': '0,-.9 .6,-1.5 1.2,-.8 .6,.1 .6,.8 / .6,1.95',
  '-': '0,1 .9,.95', '_': '0,2.2 1.4,2.2', '/': '1.1,-1.5 0,2.2', ':': '.05,.5 / .05,1.9',
  ';': '.2,.5 / .3,1.8 0,2.5', "'": '0,-1.5 -.05,-.7', '"': '0,-1.5 -.05,-.7 / .6,-1.5 .55,-.7',
  '+': '0,.8 1.3,.8 / .65,.1 .65,1.5', '=': '0,.4 1.2,.35 / 0,1.4 1.2,1.35', '*': '.6,-1.2 .6,.2 / 0,-.9 1.2,-.1 / 1.2,-.9 0,-.1',
  '&': '1.7,2 .35,-.6 .7,-1.4 1.1,-.7 .1,1 .6,2 1.6,.8', '#': '.5,-1 .3,2 / 1.3,-1 1.1,2 / 0,0 1.7,0 / -.1,1.1 1.6,1.1',
  '@': '1.5,.2 .9,0 .5,.7 .9,1.4 1.5,.9 1.6,.1! 1.7,1.2 2.3,1 2.3,-.3 1.3,-1.1 .1,-.2 0,1.2 .8,2.3 1.9,2.2',
  '(': '.6,-1.6 0,.2 .6,2.4', ')': '0,-1.6 .6,.2 0,2.4', '~': '0,1 .5,.6 1,1 1.5,.6',
  '%': 'o .4,-.7,.45,.5 / o 1.6,1.5,.45,.5 / 1.7,-1.2 .3,2', '$': '1.4,-.7 .7,-1.1 .1,-.5 .7,.4 1.4,1.2 .7,1.9 0,1.5 / .7,-1.7 .7,2.5',
  '♥': '1.1,.3! .6,-.4 0,.2 .3,1.1 1.1,2! 1.9,1.1 2.2,.2 1.6,-.4 1.1,.3!',
};

export { parse, GLYPHS };
