// Generated from upstream/engine/icon-svg.js by scripts/sync-doodle-qr.mjs. Do not edit.
// Copyright (c) 2026 Arman Khan. MIT License, see ../LICENSE.
// A finished icons page as SVG, and the order in which a pen would draw it. No DOM.

import { bounds, outline, round2, discs } from './common.js';

// Radius of a loose dark module, of one beside a line, and of a light one on a line.
const DOT = 0.42;
const BUMP = 0.32;
const HOLE = 0.33;

// The flat colour that goes with each ink. All are light enough to count as paper when scanned.
const FILLS = {
  '#000000': '#ffd65c',
  '#1c3aa9': '#ffd97a',
  '#a81c14': '#ffcf9e',
  '#0d5a36': '#f3e07a',
  '#5a2391': '#ffc9dc',
};

const trace = ({ pts: p, closed }) =>
  p.length === 1
    ? `M${round2(p[0][0])} ${round2(p[0][1])}h.01`
    : `M${p.map(([x, y]) => `${round2(x)} ${round2(y)}`).join('L')}${closed ? 'Z' : ''}`;
const SLIP = [0.3, 0.26]; // the colour is printed a little off its outline
const blend = (ink, share) =>
  `#${[1, 3, 5]
    .map((i) => {
      const v = parseInt(ink.slice(i, i + 2), 16);
      return Math.round(v + (255 - v) * share)
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;

function toSVG(art, ink = '#000000') {
  const side = art.size + art.quiet * 2;
  const fill = FILLS[ink] ?? FILLS['#000000'];
  const pens = new Map();
  const colour = new Map();
  for (const s of art.strokes) {
    if (s.mark !== '~') pens.set(s.pen, (pens.get(s.pen) ?? '') + trace(s));
    if (s.mark === '#' || s.mark === '~')
      colour.set(s.group, (colour.get(s.group) ?? '') + trace({ ...s, closed: true }));
  }
  const solids = art.strokes
    .filter((s) => s.mark === '*')
    .map(trace)
    .join('');
  const faint = blend(ink, 0.16);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-art.quiet} ${-art.quiet} ${side} ${side}"><path fill="#fff" d="M${-art.quiet} ${-art.quiet}h${side}v${side}h${-side}z"/>` +
    `<g fill="${fill}" fill-rule="evenodd" transform="translate(${SLIP.join(' ')})">${[...colour.values()].map((d) => `<path d="${d}"/>`).join('')}</g>` +
    `<path fill="${faint}" d="${discs(art.loose, DOT)}"/><path fill="none" stroke="${faint}" stroke-width=".4" stroke-linecap="round" stroke-linejoin="round" d="${art.links.map((pts) => trace({ pts })).join('')}"/>` +
    `<path fill="${ink}" d="${solids}"/><g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">${[...pens].map(([pen, d]) => `<path stroke-width="${pen}" d="${d}"/>`).join('')}</g>` +
    `<path fill="${ink}" d="${discs(art.bumps, BUMP)}"/><path fill="#fff" d="${discs(
      art.bites.filter((b) => !b[2]),
      HOLE,
    )}"/><path fill="${fill}" d="${discs(
      art.bites.filter((b) => b[2]),
      HOLE,
    )}"/></svg>`
  );
}

// ---- For the page drawing itself -----------------------------------------

/** What the pen does, in order: the lines of a drawing, then its colour or solid ink, scribbled in up to the outline. */
function steps(art) {
  const groups = new Map();
  for (const s of art.strokes) {
    if (!groups.has(s.group)) groups.set(s.group, []);
    groups.get(s.group).push(s);
  }
  const scribble = (loops, [dx, dy]) => {
    const b = bounds(loops);
    const pts = [];
    const GAP = 1.5;
    for (let y = b.y0, k = 0; y <= b.y1 + GAP; y += GAP, k++) {
      const row = [
        [b.x0 - 1, y],
        [b.x1 + 1, y - GAP / 2],
      ];
      pts.push(...(k % 2 ? row.reverse() : row));
    }
    return { pts, brush: 2.4, haste: 5, clip: loops.map((s) => s.pts.map(([x, y]) => [x + dx, y + dy])) };
  };
  return [...groups.values()].flatMap((all) => {
    const solid = all.filter((s) => s.mark === '*');
    const colour = all.filter((s) => s.mark === '#' || s.mark === '~');
    return [
      ...all.filter((s) => s.mark !== '~').map((s) => ({ pts: outline(s), brush: s.pen + 0.4, haste: 1.5 })),
      ...(solid.length ? [scribble(solid, [0, 0])] : []),
      ...(colour.length ? [scribble(colour, SLIP)] : []),
    ];
  });
}

export { FILLS, toSVG, steps };
