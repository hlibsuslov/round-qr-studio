// Generated from upstream/engine/doodle-page.js by scripts/sync-doodle-qr.mjs. Do not edit.
// Copyright (c) 2026 Arman Khan. MIT License, see ../LICENSE.
// The Doodle style: draws one page of handwriting and doodles that agree with a QR code. No DOM.

import { solve, settled } from './qr.js';
import { parse } from './ink.js';
import { DOODLES, MINIS, SUN, MARKS, SPECKS } from './doodle-art.js';
import { rng, mapped, moved } from './common.js';
import { Q, STRAY, pose } from './shape.js';
import { makePage, writeLine, reletter, fillSpot, waveAt } from './place.js';
import { survey, wishes, settle, lift } from './fit.js';
import { measure, placeWords } from './words.js';
import { PEN } from './doodle-svg.js';

const SPEND = { 1: 1, 2: 2, 3: 3, 4: 5, 5: 6 }; // codewords given up for looks; a scanner can repair at least twice that
const AUDITIONS = 6; // masks and layouts tried for the words

const box = (x, y, bx, by, w) => x >= bx && y >= by && x < bx + w && y < by + w;
const inFinder = (x, y, n) => box(x, y, 0, 0, 8) || box(x, y, n - 8, 0, 8) || box(x, y, 0, n - 8, 8);
const inRing = (x, y, n) => n > 21 && box(x, y, n - 9, n - 9, 5);

// ---- Doodles -------------------------------------------------------------

const FAVOURITE = {
  cat: 1.6,
  boat: 1.6,
  ghost: 1.2,
  house: 0.6,
  sun: 0.6,
  flower: 0.6,
  heart: 0.4,
  fish: 0.6,
  smiley: 0.5,
  snail: 0.5,
  mushroom: 0.4,
};
const pool = (library, looks) =>
  Object.entries(library).flatMap(([name, entry]) =>
    looks(entry).map((look, i) => ({
      id: `${name}${i}${library === MINIS ? 'm' : ''}`,
      name,
      look,
      taste: FAVOURITE[name] ?? 0,
    })),
  );
const libraryOf = ({ doodles, minis, flourishes }) => ({
  doodles,
  flourishes,
  big: pool(doodles, (d) => d.looks),
  small: pool(minis, (looks) => looks),
});
const ORIGINAL = libraryOf({ doodles: DOODLES, minis: MINIS });

let rays; // built once
/** Turns the alignment square into a sun. Returns how well the modules around it suit that. */
function placeSun(page) {
  if (page.n === 21) return 0;
  const at = (page.n - 6.5) * Q;
  const s = (rays ??= pose(SUN, 1, 1, 0, false, true));
  page.add([{ kind: 'art', sun: true, name: 'sun', id: 'sun', s, X: at, Y: at }]);
  return page.cost(s, at, at);
}

/** The widest blank spot, slightly blurred so that no two pages fill up in the same order. */
function widest(page, skip, r) {
  let best = null;
  for (let j = 2; j < page.side - 2; j += 2)
    for (let i = 2; i < page.side - 2; i += 2) {
      const room = page.room[j * page.side + i];
      if (room < BLANK_SPOT || (best && room + 0.5 < best.room)) continue;
      const x = i / Q;
      const y = j / Q;
      const value = room + r.next() * 0.5;
      if (best && value < best.value) continue;
      if (skip.some(([u, v]) => Math.hypot(u - x, v - y) < 0.8)) continue;
      best = { x, y, room, value };
    }
  return best;
}
const BLANK_SPOT = 1.55; // a spot this far from any line looks empty

/** What is still on offer: big doodles appear once, small ones twice at most and rather not twice. */
function onOffer(page, list) {
  const seen = new Map();
  const most = list === page.library.small ? 2 : 1;
  for (const { kind, name } of page.drawings) if (kind === 'art') seen.set(name, (seen.get(name) ?? 0) + 1);
  return list
    .filter(({ name }) => (seen.get(name) ?? 0) < most)
    .map((o) => (seen.has(o.name) ? { ...o, taste: o.taste - 1.2 } : o));
}

/** A doodle's own word ("meow") in a blank spot next to it. */
function speak(page, spot, r) {
  if (page.drawings.some((d) => d.says)) return false;
  const near = page.drawings.filter(
    (d) =>
      page.library.doodles[d.name]?.say &&
      Math.hypot(d.X / Q + d.s.b.w / 2 - spot.x, d.Y / Q + d.s.b.h / 2 - spot.y) < 4 + d.s.b.h / 2,
  );
  if (!near.length) return false;
  const says = r.pick(near).name;
  const word = page.library.doodles[says].say;
  const m = measure(word);
  const s = r.pick([0.75, 0.85, 0.95]);
  const half = (m.w * s) / 2 + 1.5;
  const line = writeLine(
    page,
    word,
    s,
    [
      Math.max(0.4, spot.x - half),
      Math.min(page.n - 0.4, spot.x + half),
      Math.max(m.up * s + 0.3, spot.y),
      Math.min(page.n - 0.4 - m.down * s, spot.y + s * 2),
    ],
    r,
    { gap: 0.85 },
  );
  if (!line || line.cost > 2.5) return false;
  page.add(line.put.map((o) => ({ ...o, says })));
  return true;
}

/** Takes drawings off the page, and with a doodle whatever it says. */
const remove = (page, gone) =>
  page.drop(gone.concat(page.drawings.filter((o) => o.says && gone.some((g) => g.name === o.says))));

const specks = new Map();
/** A tiny flourish on the free module nearest to a spot; it asks for just that one module to be dark. */
function sprinkle(page, spot, r) {
  let at = null;
  for (let y = Math.floor(spot.y) - 1; y <= spot.y + 1; y++)
    for (let x = Math.floor(spot.x) - 1; x <= spot.x + 1; x++) {
      const far = Math.hypot(x + 0.5 - spot.x, y + 0.5 - spot.y) + r.next() * 0.3;
      if (page.mayBeDark(x, y) && page.roomAt(x + 0.5, y + 0.5) > 1.3 && (!at || far < at.far)) at = { x, y, far };
    }
  if (!at) return null;
  const name = r.pick(page.library.flourishes ?? FLOURISHES);
  const [ink, pen] = SPECKS[name];
  if (!specks.has(name)) {
    const s = pose({ ink }, 1, 1, 0, false, true);
    specks.set(name, { ...s, strokes: s.strokes.map((o) => ({ ...o, pen })) });
  }
  return { kind: 'speck', name, id: name, s: specks.get(name), X: at.x * Q + 2, Y: at.y * Q + 2 };
}
const FLOURISHES = ['heart', 'heart', 'flower', 'star'];

/** Fills the blank spots, widest first, with whatever suits them and is not vetoed. */
function fillUp(page, r, looks, veto) {
  const skip = [];
  for (let k = 0; k < 80; k++) {
    const spot = widest(page, skip, r);
    if (!spot) break;
    if (!veto && spot.room < 3.2 && r.next() < 0.3 && speak(page, spot, r)) continue;
    const big = spot.room > 2.2 && fillSpot(page, onOffer(page, page.library.big), [spot.x, spot.y], r, { looks, veto });
    const small =
      (!big || spot.room < 2.8) &&
      fillSpot(page, onOffer(page, page.library.small), [spot.x, spot.y], r, { looks: looks / 2, veto, floor: veto ? 0 : -1 });
    const waves = page.drawings.filter((d) => d.kind === 'wave').length;
    const wave = waves < 4 && (veto || (spot.room < 2.6 && r.next() < 0.5)) && waveAt(page, [spot.x, spot.y], r);
    const best = [big, small, wave && !veto?.(wave) && wave].reduce(
      (a, b) => (b && (!a || b.value > a.value) ? b : a),
      null,
    );
    if (best) page.add([best]);
    else skip.push([spot.x, spot.y]);
  }
}

// A doodle that loses more than this share of its lines to gaps is no longer recognised: in a
// blind naming test this limit caught all the failures and one in ten of the good ones.
const GONE = 0.08;
const SPOILT = 5;
const BIG_ENOUGH = 20; // harm a doodle does not survive, twice that from this size (in modules) up
const LOOKS = 90; // poses tried per blank spot

/** How far a drawing is from its ideal, in the same currency as the search, and whether that spoils it. */
function harm(page, drawing, matrix) {
  let sum = 0;
  let gone = 0;
  page.each(drawing, (x, y, dark, light, _zone, d, gap) => {
    const price = !matrix[y][x] ? light : d < 0.95 || dark > STRAY + 1.6 ? dark : 0;
    if (price > 0.5) sum += (price - 0.5) * 1.15; // a nudge nobody sees is free
    if (!matrix[y][x]) gone += gap;
  });
  const { mass, length } = drawing.s;
  if (drawing.kind === 'text') return { sum: sum + Math.max(0, gone / length - GONE) * 50, spoilt: false }; // an "l" with a gap reads as an "i"
  if (drawing.sun) return { sum, spoilt: false };
  if (drawing.kind === 'speck') return { sum: 0, spoilt: sum > 1 }; // its one module is dark or it is not
  if (drawing.kind === 'wave') return { sum, spoilt: sum > SPOILT };
  // The smaller the drawing, the more each flaw shows.
  sum *= Math.min(1.8, Math.max(1, Math.sqrt(30 / mass)));
  return { sum, spoilt: gone / length > GONE || sum > (mass < BIG_ENOUGH ? SPOILT : SPOILT * 2) };
}

// ---- One page ------------------------------------------------------------

/** Finds the code that suits the drawings best. */
function decide({ text, version, mask, page, r }, passes) {
  const goal = wishes(page);
  return solve({
    text,
    version,
    mask,
    spend: SPEND[version],
    rand: r.next,
    target: goal.target,
    weight: goal.weight,
    passes,
  }).matrix;
}

/** How good the page is with this code. Lower is better. */
function judge(draft, matrix) {
  const { page, words, solid } = draft;
  const { n } = page;
  const goal = wishes(page);
  const found = page.drawings.map((d) => harm(page, d, matrix));
  const harms = found.map((h) => h.sum);
  const spoilt = page.drawings.filter((_, i) => found[i].spoilt);
  let score = Math.max(0, 1.1 - (words.scale * 25) / n) * 14 + spoilt.length * 10;
  let strays = 0;
  let empty = 0;
  // One drawing spoilt hurts more than all of them a little off.
  page.drawings.forEach((d, i) => {
    if (d.kind === 'speck') score += 0.8;
    else if (d.kind === 'text') score += (harms[i] / 2) ** 2 * (d.says ? 0.5 : 0.8) - (d.says ? 0.8 : 0);
    else if (d.kind === 'wave') score += (harms[i] / 2) ** 2 / 2 + 1.5;
    // A big doodle is worth more than the handful of small ones that would fill its place.
    else score += (harms[i] / 2) ** 2 / 2 - (d.sun ? 0 : (FAVOURITE[d.name] ?? 0) + d.s.mass * 0.2);
  });
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) if (matrix[y][x] && goal.alone[y * n + x] && !solid(x, y)) strays++;
  for (let k = 0; k < page.room.length; k++) if (page.room[k] > BLANK_SPOT) empty += page.room[k] - BLANK_SPOT;
  score = (score + strays * 1.8 + empty * 0.12) * (29 / n) ** 2; // so that sizes compare
  return { drawings: page.drawings, matrix, goal, harms, spoilt, score };
}

/**
 * A first complete page, or null if the words do not fit. The words matter most: a few masks
 * and layouts are tried and the one that suits the words best is kept.
 */
function begin({ text, message, seed, version, library = ORIGINAL }) {
  const r = rng(seed);
  const n = 17 + 4 * version;
  const solid = (x, y) => inFinder(x, y, n) || inRing(x, y, n);
  let start = null;
  for (let t = 0; t < AUDITIONS; t++) {
    const mask = Math.floor(r.next() * 8);
    const { known } = settled(text, version, mask);
    const page = makePage(n, known, solid);
    page.library = library;
    const sun = placeSun(page);
    const words = placeWords(page, message, r);
    if (!words) continue;
    const base = Math.max(0, 1.1 - (words.scale * 25) / n) * 14 + words.cost + sun * 0.4;
    if (!start || base < start.base) start = { mask, page, words, base };
  }
  if (!start) return null;
  const draft = { text, version, solid, r, ...start };
  fillUp(draft.page, r, 60);
  draft.best = judge(draft, decide(draft, 6));
  return draft;
}

/**
 * Redraws a small part of the page and keeps the change if the page got better. While there
 * is `heat`, slightly worse pages pass too, so that the search does not get stuck.
 */
function improve(draft, heat = 0) {
  const { page, r, words } = draft;
  const { drawings, matrix, harms } = (draft.now ??= draft.best);
  /** Fills what the change left blank and keeps the page if it is better for it. */
  const settleFor = () => {
    fillUp(page, r, LOOKS);
    const now = judge(draft, decide(draft, 5));
    if (now.score < draft.now.score - heat * Math.log(r.next())) draft.now = now;
    if (now.score < draft.best.score) draft.best = now;
  };
  page.drawings = drawings;
  page.believe(matrix, 0.5);
  const any = (list) => {
    let t = r.next() * list.reduce((a, o) => a + o.pull, 0);
    return list.find((o) => (t -= o.pull) <= 0) ?? list[list.length - 1];
  };
  const choices = (wanted) => drawings.map((d, i) => ({ d, pull: harms[i] ** 2 + 2 })).filter(({ d }) => wanted(d));
  const letters = choices((d) => d.line !== undefined);
  const art = choices((d) => d.kind !== 'text' && !d.sun);
  const dice = r.next();
  if (dice < 0.3 && letters.length) {
    const { d } = any(letters);
    page.drop([d]);
    const better = reletter(page, d, r);
    if (!better) return;
    page.add([better]);
    settleFor();
    return;
  }
  if (dice < 0.35 && letters.length) {
    // Write one line again, now that the code around it is known.
    const k = any(letters).d.line;
    const { text, s, x0, x1 } = words.lines[k];
    const old = page.drawings.filter((d) => d.line === k);
    const base = old.reduce((a, d) => a + d.Y, 0) / old.length / Q;
    const close = page.drawings.filter(
      (d) =>
        d.kind !== 'text' &&
        !d.sun &&
        r.next() < 0.5 &&
        Math.abs(d.Y / Q + d.s.b.y0 + d.s.b.h / 2 - base + s) < 2.5 * s + d.s.b.h / 2,
    );
    remove(page, old.concat(close));
    const done = writeLine(page, text, s, [x0, x1, base - 1, base + 1], r, { rough: true });
    if (!done) return;
    page.add(done.put.map((o) => ({ ...o, line: k })));
    settleFor();
    return;
  }
  const middle = ({ s, X, Y }) => [X / Q + s.b.x0 + s.b.w / 2, Y / Q + s.b.y0 + s.b.h / 2];
  const gone = [];
  if (art.length) {
    const { d } = any(art);
    const [cx, cy] = middle(d);
    const away = (o) => {
      const [x, y] = middle(o);
      return Math.hypot(x - cx, y - cy);
    };
    const others = art.map((o) => o.d).sort((a, b) => away(a) - away(b));
    gone.push(...others.slice(0, r.pick([1, 1, 2, 2, 3])));
  }
  remove(page, gone);
  settleFor();
}

/** A mark or speck as pen strokes around a point, turned by `turn`. */
function stamp([src, pen], [cx, cy], turn, group) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return mapped(parse(src), ([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]).map((o) => ({
    ...o,
    pen,
    kind: 'mark',
    group,
  }));
}
const FACING = { tick: true, ray: true }; // marks that point at the middle of their drawing

/**
 * Rather nothing than a blob: spoilt doodles make way for others until none is left.
 * @returns {{last: object, ink: object}} the final verdict on the page, and its lines as they come out
 */
function repair(draft) {
  const { page, r, solid } = draft;
  let last = draft.best;
  const consider = (now) => {
    if (now.spoilt.length < last.spoilt.length || (now.spoilt.length === last.spoilt.length && now.score < last.score))
      last = now;
  };
  page.drawings = last.drawings;
  // A hole that nothing fits gets a flourish, but only a few: they are seasoning.
  for (let t = 0, skip = []; t < 4; t++) {
    const spot = widest(page, skip, r);
    if (!spot || spot.room <= 2.2) break;
    const speck = sprinkle(page, spot, r);
    if (speck) page.add([speck]);
    else skip.push([spot.x, spot.y]);
  }
  consider(judge(draft, decide(draft, 12)));
  for (let t = 0; t < 40 && last.spoilt.length; t++) {
    page.drawings = last.drawings;
    page.believe(last.matrix, 0.5);
    remove(page, [r.pick(last.spoilt)]);
    fillUp(page, r, LOOKS);
    consider(judge(draft, decide(draft, 8)));
  }
  page.drawings = last.drawings;
  const draw = () => {
    const lines = page.drawings.flatMap((g, group) =>
      moved(g.s.strokes, g.X / Q, g.Y / Q).map((s) => ({ ...s, kind: g.kind, group })),
    );
    return lift(settle(lines, last.matrix, solid), last.matrix, solid);
  };
  // The same test once more on the lines as they really come out. The code is settled now, so a
  // replacement has to fit it as it is; failing that, the modules under it become flourishes.
  let ink = draw();
  for (let t = 0; t < 4; t++) {
    const bad = page.drawings.filter(
      (d, i) =>
        last.spoilt.includes(d) ||
        (d.kind === 'art' && !d.sun && (ink.lost.get(i) ?? 0) > GONE) ||
        (d.kind === 'speck' && ink.lost.has(i)),
    );
    if (!bad.length) break;
    remove(page, bad);
    page.believe(last.matrix, 1);
    if (t < 3) fillUp(page, r, LOOKS, (found) => harm(page, found, last.matrix).spoilt);
    last = judge(draft, last.matrix);
    ink = draw();
  }
  return { last, ink };
}

/** Finds a use for every dark module no line covers: a detail of a doodle, a bump on a line, or a flourish. */
function details({ page, r, solid }, { matrix, goal }, strokes) {
  const { n } = page;
  const near = survey(strokes, n);
  const dots = [];
  const marks = [];
  const flourishes = [];
  const loose = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (solid(x, y) || !matrix[y][x]) continue;
      const { d } = near[y * n + x];
      const at = [x + 0.5, y + 0.5];
      const soft = goal.zones[y * n + x];
      if (d < 0.06) continue;
      if (soft && d > 0.5) {
        const { drawing, zone } = soft;
        const group = page.drawings.indexOf(drawing);
        const turn = FACING[zone.mark]
          ? Math.atan2(at[1] - zone.focus[1] - drawing.Y / Q, at[0] - zone.focus[0] - drawing.X / Q) + Math.PI / 2
          : zone.mark === 'sprinkle'
            ? r.pick([0, 0.9, 1.8, 2.5])
            : r.between(-0.15, 0.15);
        marks.push(...stamp(MARKS[zone.mark], at, turn, group));
      } else if (d > 0.85) loose.push(at);
      else dots.push(at);
    }
  // Loose modules in a row or column join up into a squiggle; one on its own becomes a heart, flower or star.
  const at = (x, y) => loose.findIndex(([u, v]) => u === x && v === y);
  const run = (dx, dy) => {
    let k = 0;
    while (at(loose[0][0] + dx * k, loose[0][1] + dy * k) >= 0) k++;
    return k;
  };
  while (loose.length) {
    const [x, y] = loose[0];
    const across = run(1, 0);
    const down = run(0, 1);
    const long = Math.max(across, down);
    const [dx, dy] = across >= down ? [1, 0] : [0, 1];
    const group = LONERS + flourishes.length;
    for (let k = 0; k < long; k++) loose.splice(at(x + dx * k, y + dy * k), 1);
    if (long === 1) {
      flourishes.push(...stamp(SPECKS[r.pick(page.library.flourishes ?? FLOURISHES)], [x, y], r.between(-0.2, 0.2), group));
      continue;
    }
    const knots = [[-0.35, 0.12]];
    for (let k = 0; k < long; k++) knots.push([k, 0], [k + (k < long - 1 ? 0.5 : 0.35), k % 2 ? 0.16 : -0.16]);
    flourishes.push({
      ...parse(knots.map(([u, v]) => `${x + u * dx + v * dy},${y + u * dy + v * dx}`).join(' '))[0],
      pen: PEN,
      kind: 'mark',
      group,
    });
  }
  return { dots, marks: marks.concat(flourishes) };
}
const LONERS = 1000; // groups from here on are flourishes, not drawings of the page

/** Sorts strokes the way a hand would draw them: the words, the doodles, the flourishes, each time whatever is nearest. */
function handOrder({ drawings }, strokes) {
  const starts = new Map();
  const rank = new Map();
  const line = (g) => drawings[g]?.line;
  for (const { group, pts } of strokes) if (!starts.has(group)) starts.set(group, pts[0]);
  const groups = [...starts.keys()];
  const letters = groups.filter((g) => line(g) !== undefined);
  letters.sort((a, b) => line(a) - line(b) || drawings[a].X - drawings[b].X).forEach((g) => rank.set(g, rank.size));
  let pen = starts.get(letters[letters.length - 1]) ?? [0, 0];
  for (const left of [groups.filter((g) => g < LONERS && !rank.has(g)), groups.filter((g) => g >= LONERS)])
    while (left.length) {
      const far = (g) => Math.hypot(starts.get(g)[0] - pen[0], starts.get(g)[1] - pen[1]);
      const [next] = left.splice(
        left.reduce((best, g, i) => (far(g) < far(left[best]) ? i : best), 0),
        1,
      );
      rank.set(next, rank.size);
      pen = starts.get(next);
    }
  return strokes.slice().sort((a, b) => rank.get(a.group) - rank.get(b.group));
}

/** The finished page: strokes in drawing order, plus the dots and bites that make every module read right. */
function finish(draft) {
  const { page } = draft;
  const { last, ink } = repair(draft);
  const { dots, marks } = details(draft, last, ink.strokes);
  const doodles = page.drawings.filter((d) => d.kind === 'art').map(({ name }) => ({ name }));
  return {
    size: page.n,
    matrix: last.matrix,
    strokes: handOrder(page, ink.strokes.concat(marks)),
    bites: ink.bites,
    dots,
    doodles,
    score: last.score,
  };
}

export { begin, improve, finish, libraryOf };
