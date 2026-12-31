// Generated from upstream/engine/doodle-svg.js by scripts/sync-doodle-qr.mjs. Do not edit.
// Copyright (c) 2026 Arman Khan. MIT License, see ../LICENSE.
// A finished doodle page as SVG, and words lettered with the same pen. No DOM.

import { bounds, moved, round2, discs } from './common.js';
import { letterShapes } from './shape.js';
import { HOLE } from './fit.js';

const PEN = 0.5; // stroke width, in modules
const DOT = 0.26; // radius kept dark around every dark module centre
const QUIET = 3; // blank margin around the code

const trace = ({ pts: p, closed }) => {
  if (p.length === 1) return `M${round2(p[0][0])} ${round2(p[0][1])}h.01`;
  let d = `M${round2(p[0][0])} ${round2(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++)
    d += `Q${round2(p[i][0])} ${round2(p[i][1])} ${round2((p[i][0] + p[i + 1][0]) / 2)} ${round2((p[i][1] + p[i + 1][1]) / 2)}`;
  return `${d}L${round2(p[p.length - 1][0])} ${round2(p[p.length - 1][1])}${closed ? 'Z' : ''}`;
};
const penOf = (s) => s.pen ?? (s.pts.length === 1 ? 0.7 : PEN);

function toSVG(art, ink = '#000') {
  const n = art.size;
  const side = n + QUIET * 2;
  const rect = (x, y, w, rad, fill) =>
    `<rect x="${round2(x)}" y="${round2(y)}" width="${w}" height="${w}" rx="${rad}" fill="${fill}"/>`;
  const finder = ([x, y]) =>
    rect(x, y, 7, 0.85, ink) + rect(x + 1, y + 1, 5, 0.55, '#fff') + rect(x + 2, y + 2, 3, 0.4, ink);
  const c = n - 6.5;
  const ringDots = [];
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) if (Math.max(Math.abs(i), Math.abs(j)) === 2) ringDots.push([c + i, c + j]);
  // A round-cornered square by hand: |x|^12 + |y|^12 = 2^12, not quite steady.
  const ring = Array.from({ length: 80 }, (_, i) => {
    const a = (i / 40) * Math.PI;
    const u = Math.cos(a);
    const v = Math.sin(a);
    const q = (1.97 + 0.03 * Math.sin(3 * a + n)) / (Math.abs(u) ** 12 + Math.abs(v) ** 12) ** (1 / 12);
    return `${round2(c + u * q)} ${round2(c + v * q)}`;
  }).join('L');
  const pens = new Map();
  for (const s of art.strokes) pens.set(penOf(s), (pens.get(penOf(s)) ?? '') + trace(s));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-QUIET} ${-QUIET} ${side} ${side}">` +
    `<path fill="#fff" d="M${-QUIET} ${-QUIET}h${side}v${side}h${-side}z"/><g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">` +
    [...pens].map(([pen, d]) => `<path stroke-width="${pen}" d="${d}"/>`).join('') +
    '</g>' +
    `<path fill="#fff" d="${discs(art.bites, HOLE)}"/><path fill="${ink}" d="${discs(art.dots, DOT)}"/>` +
    [
      [0, 0],
      [n - 7, 0],
      [0, n - 7],
    ]
      .map(finder)
      .join('') +
    (n > 21
      ? `<path fill="none" stroke="${ink}" stroke-width=".78" stroke-linejoin="round" d="M${ring}Z"/><path fill="${ink}" d="${discs(ringDots, 0.3)}${discs([[c, c]], 0.55)}"/>`
      : '') +
    '</svg>'
  );
}

/** A word in the page's own handwriting, for the heading. */
function lettering(word) {
  const strokes = [];
  let x = 0;
  for (const ch of word) {
    if (ch === ' ') {
      x += 1.6;
      continue;
    }
    const s = letterShapes(ch, 1.3)[0];
    strokes.push(...moved(s.strokes, x, 0));
    x += s.b.w + 1.1;
  }
  const b = bounds(strokes);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${round2(b.x0 - 0.4)} ${round2(b.y0 - 0.4)} ${round2(b.w + 0.8)} ${round2(b.h + 0.8)}" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width=".55" stroke-linecap="round" stroke-linejoin="round" d="${strokes.map(trace).join('')}"/></svg>`;
}

export { PEN, QUIET, penOf, toSVG, lettering };
