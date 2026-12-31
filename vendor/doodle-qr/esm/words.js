// Generated from upstream/engine/words.js by scripts/sync-doodle-qr.mjs. Do not edit.
// Copyright (c) 2026 Arman Khan. MIT License, see ../LICENSE.
// The message: which characters can be written, which code sizes leave room for it, and which words go on which line. No DOM.

import { fits, encode, VERSIONS } from './qr.js';
import { parse, GLYPHS } from './ink.js';
import { bounds } from './common.js';
import { writeLine } from './place.js';

/** The message in characters the pen knows; the rest is left out. */
const writable = (message) =>
  [
    ...message
      .normalize('NFKD')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[❤♡]\ufe0f?/gu, '♥'),
  ]
    .filter((ch) => ch === ' ' || GLYPHS[ch])
    .join('')
    .replace(/ +/g, ' ')
    .trim();

// ---- Which words go on which line ----------------------------------------

/** Breaks a word that is too long for the page at its punctuation, else anywhere. */
function chop(word, limit) {
  const parts = [];
  for (const bit of word.split(/(?<=[./\-_@])/)) {
    const last = parts[parts.length - 1];
    if (last && (last + bit).length <= limit) parts[parts.length - 1] += bit;
    else for (let i = 0; i < bit.length; i += limit) parts.push(bit.slice(i, i + limit));
  }
  return parts;
}

const measures = new Map();
function measure(text) {
  if (!measures.has(text)) {
    let w = 0;
    let up = 2;
    let down = 0;
    for (const ch of text) {
      if (ch === ' ') {
        w += 1.1;
        continue;
      }
      const b = bounds(parse(GLYPHS[ch]));
      w += b.w * 0.93 + 0.9;
      up = Math.max(up, 2 - b.y0);
      down = Math.max(down, b.y1 - 2);
    }
    measures.set(text, { w: w - 0.9, up, down });
  }
  return measures.get(text);
}

/**
 * The two smallest codes where most of the paper is left for doodles and the link, which
 * nothing can change, leaves the drawing a say in enough of the modules. Version 1 is left
 * out: without an alignment square, half its pages stop scanning when the camera is tilted.
 */
function sizesFor(text, message) {
  const area = measure(message).w * 4.4;
  const bits = encode(text).length;
  const roomy = (v) => {
    const { data, ec } = VERSIONS[v];
    const paper = (17 + 4 * v) ** 2 - 192 - 25;
    return bits <= data * 8 && 1 - (bits + ec * 8) / ((data + ec) * 8) > 0.44 && area < paper * 0.4;
  };
  const sizes = [2, 3, 4, 5].filter(roomy).slice(0, 2);
  return sizes.length ? sizes : [5].filter((v) => fits(text, v));
}

/** Random ways to share the words between the strip up top, the full-width middle and the bottom. */
function planLines(words, n, r) {
  const zones = [
    { x: [7.95, n - 7.95], y: [0.35, 7.9], most: 2 },
    { x: [0.4, n - 0.4], y: [8.1, n - 8.1], most: Math.round((n - 16) / 3.6) },
    { x: [7.95, n > 21 ? n - 9.95 : n - 0.4], y: [n - 7.9, n - 0.4], most: 2 },
  ];
  let best = null;
  for (let t = 0; t < 80; t++) {
    const scale = (r.pick([1.3, 1.2, 1.1, 1, 0.92, 0.84, 0.76, 0.68]) * n) / 25;
    const lines = [];
    let k = 0;
    let ok = true;
    for (const [z, zone] of zones.entries()) {
      const s = z === 0 ? Math.min(1.5, scale * 1.12) : scale;
      const width = zone.x[1] - zone.x[0];
      const here = [];
      const want = z === 1 ? zone.most : Math.floor(r.next() * (zone.most + 1));
      while (here.length < want && k < words.length) {
        let text = words[k++];
        while (k < words.length && measure(`${text} ${words[k]}`).w * s < width && r.next() < 0.75)
          text += ` ${words[k++]}`;
        const m = measure(text);
        if (m.w * s > width) {
          ok = false;
          break;
        }
        here.push({ text, s, m });
      }
      const height = here.reduce((a, { m }) => a + (m.up + m.down) * s, 0) + Math.max(0, here.length - 1) * 0.35;
      const slack = zone.y[1] - zone.y[0] - height;
      if (slack < 0) ok = false;
      lines.push({ ...zone, here, slack });
      if (!ok) break;
    }
    if (!ok || k < words.length) continue;
    const value =
      (scale * 25) / n + r.next() * 0.35 - (lines[2].here.length ? 0.12 : 0) + (lines[0].here.length ? 0.15 : 0);
    if (!best || value > best.value) best = { value, scale, lines };
  }
  return best;
}

function placeWords(page, message, r) {
  const words = message
    .split(' ')
    .flatMap((w) => chop(w, page.n > 26 ? 15 : 13))
    .filter(Boolean);
  if (!words.length) return { scale: 1, cost: 0, lines: [] };
  const plan = planLines(words, page.n, r);
  if (!plan) return null;
  let cost = 0;
  let smallest = plan.scale;
  const lines = [];
  for (const { x, y, here, slack } of plan.lines) {
    let top = y[0];
    let left = slack;
    for (const { text, s: wish, m } of here) {
      const give = left * (here.length > 1 ? r.between(0.4, 1) : 1);
      let s = wish;
      let base = top + m.up * s;
      let done = writeLine(page, text, s, [x[0], x[1], base, base + Math.min(give, 3)], r, { rough: true });
      if (!done) {
        // A tight squeeze: once more, a little smaller.
        s = wish * 0.88;
        base = top + m.up * s;
        done = writeLine(
          page,
          text,
          s,
          [x[0], x[1], base, base + Math.min(give, 3) + (m.up + m.down) * (wish - s)],
          r,
          { rough: true },
        );
      }
      if (!done) return null;
      smallest = Math.min(smallest, s);
      cost += done.cost;
      const drop = Math.max(0, done.low - base);
      top = done.low + m.down * s + 0.35;
      left -= drop;
      page.add(done.put.map((o) => ({ ...o, line: lines.length })));
      lines.push({ text, s, x0: x[0], x1: x[1] });
    }
  }
  return { scale: smallest, cost, lines };
}

export { writable, measure, sizesFor, placeWords };
