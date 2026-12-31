import { SHAPE_SIZE, type ShapeType } from '../qr-shape.ts';
import {
  ICONS,
  parse,
  rng,
  SMALL,
  type DoodleLook,
} from '../../vendor/doodle-qr/render.js';
import { isOutline, insideOutline } from '../qr-silhouette.ts';
import { ART_SPACING, clearance, type ArtFrame } from './frame.ts';
import { doodleSet } from './themes/index.ts';
import type { ThemeId } from './themes/names.ts';
import type { ArtStyle, DecorLevel, Point, Stroke } from './types.ts';

// Fills a silhouette around the protected square with drawings from the same library, in the
// same pen as the code. They are decoration only: nothing here touches the code or its margin.
// Everything is in module coordinates, so that preview, exports and the animation treat these
// strokes exactly like those of the code.

/** Drawings with a ring around a solid middle, which a scanner could take for a corner square. */
export const RING_LIKE = new Set([
  'avocado',
  'bus',
  'car',
  'chick',
  'donut',
  'egg',
  'record',
  'target',
  'washer',
  'eye',
  'owl',
  'snowman',
]);

interface Item {
  readonly name: string;
  readonly strokes: readonly Omit<Stroke, 'group'>[];
  readonly low: number;
  readonly high: number;
  readonly tilt: number;
  readonly fixed?: boolean;
}

const fromLooks = (
  library: [string, DoodleLook[]][],
  rings: readonly string[],
): Item[] =>
  library.flatMap(([name, looks]) =>
    looks.flatMap((look) =>
      look.ink && !RING_LIKE.has(name) && !rings.includes(name)
        ? [
            {
              name,
              strokes: parse(look.ink),
              low: look.size[0],
              high: look.size[1] * 1.25,
              tilt: 0.18,
              fixed: look.fixed,
            },
          ]
        : [],
    ),
  );
const fromIcons = (library: Record<string, string>): Item[] =>
  Object.entries(library)
    .filter(([name]) => !RING_LIKE.has(name))
    .map(([name, source]) => ({
      name,
      strokes: source.split('/').map((part) => {
        const text = part.trim();
        const mark = '#*~'.includes(text[0]) ? text[0] : '';
        const [stroke] = parse(mark ? text.slice(1) : text);
        return {
          pts: stroke.pts,
          closed: stroke.closed,
          mark,
          pen: stroke.pts.length === 1 ? 1.1 : 0.84,
        };
      }),
      low: 1,
      high: 1.25,
      tilt: 0.12,
    }));

interface Library {
  readonly big: Item[];
  readonly small: Item[];
  readonly specks: Item[];
}
const libraries = new Map<string, Library>();
function decorLibrary(style: ArtStyle, theme: ThemeId): Library {
  const key = style === 'doodle' ? theme : style;
  let found = libraries.get(key);
  if (!found) {
    const dot = (pen: number): Item => ({
      name: 'dot',
      strokes: [{ pts: [[0, 0]], pen, mark: '' }],
      low: 1,
      high: 1,
      tilt: 0,
    });
    if (style === 'doodle') {
      const { doodles, minis, rings } = doodleSet(theme);
      const looks = Object.entries(doodles);
      found = {
        big: fromLooks(
          looks.map(([name, doodle]) => [name, doodle.looks]),
          rings,
        ),
        small: fromLooks(Object.entries(minis), rings),
        specks: [dot(0.7), dot(0.9)],
      };
    } else
      found = {
        big: fromIcons(ICONS),
        small: fromIcons(SMALL),
        specks: [dot(1.1)],
      };
    libraries.set(key, found);
  }
  return found;
}

/** Whether a point of the 760 x 760 picture is inside the silhouette, `inset` away from its edge. */
export function insideSilhouette(
  shape: ShapeType,
  x: number,
  y: number,
  inset: number,
) {
  if (isOutline(shape)) return insideOutline(shape, x, y, inset);
  const c = SHAPE_SIZE / 2;
  if (shape === 'circle') return Math.hypot(x - c, y - c) <= 360 - inset;
  // The slanted sides rise two units for each one across.
  const slant = inset * Math.sqrt(5);
  if (shape === 'hexagon')
    return (
      y >= 20 + inset &&
      y <= 740 - inset &&
      Math.abs(x - c) * 2 + Math.abs(y - c) <= 720 - slant
    );
  if (shape === 'triangle')
    return y <= 740 - inset && Math.abs(x - c) * 2 <= y - 20 - slant;
  return false;
}

const GRID = 0.5; // resolution of the map of free space, in modules
/** Attempts per kind of drawing, and the free space around each, in modules. */
const LEVELS = {
  full: { big: 500, small: 2600, specks: 220, gap: 0.9 },
  light: { big: 60, small: 90, specks: 0, gap: 2.4 },
} as const;

const salt = (text: string) =>
  Array.from(text).reduce(
    (hash, ch) => Math.imul(hash ^ ch.charCodeAt(0), 16777619),
    2166136261,
  );

/** The same seed, shape and level always give the same decoration. */
export function decorate(
  style: ArtStyle,
  shape: ShapeType,
  frame: ArtFrame,
  seed: number,
  level: DecorLevel,
  theme: ThemeId = 'original',
  spacing = ART_SPACING,
): readonly Stroke[] {
  if (level === 'none' || shape === 'square') return [];
  const { gap: least, ...tries } = LEVELS[level];
  // Close to the code the drawings also stand closer together, as those inside it do.
  // Icons are filled shapes and need more air between them than lines do.
  const gap = least + spacing * 0.08 + (style === 'icons' ? 0.3 : 0);
  const r = rng((seed ^ salt(shape + style)) >>> 0);
  const { step, codeX, codeY, modules } = frame;
  const x0 = -codeX / step;
  const y0 = -codeY / step;
  const across = Math.ceil(SHAPE_SIZE / step / GRID);
  const edge = 0.9 * step + 6;

  // 1 where a pen may go: inside the silhouette and clear of the protected square.
  const free = new Uint8Array(across * across);
  const spots: Point[] = [];
  // Half of the widest pen, and half a cell because points are rounded to the grid.
  const keep = clearance(frame, spacing) + 0.55 + GRID / 2;
  for (let j = 0; j < across; j++)
    for (let i = 0; i < across; i++) {
      const u = x0 + i * GRID;
      const v = y0 + j * GRID;
      const inCode =
        u > -keep && v > -keep && u < modules + keep && v < modules + keep;
      if (
        !inCode &&
        insideSilhouette(shape, codeX + u * step, codeY + v * step, edge)
      ) {
        free[j * across + i] = 1;
        spots.push([u, v]);
      }
    }
  if (!spots.length) return [];

  const isFree = (x: number, y: number) => {
    const i = Math.round((x - x0) / GRID);
    const j = Math.round((y - y0) / GRID);
    return (
      i >= 0 && j >= 0 && i < across && j < across && !!free[j * across + i]
    );
  };
  const block = (x: number, y: number, radius: number) => {
    const reach = Math.ceil(radius / GRID);
    const ci = Math.round((x - x0) / GRID);
    const cj = Math.round((y - y0) / GRID);
    for (let j = Math.max(0, cj - reach); j <= cj + reach && j < across; j++)
      for (let i = Math.max(0, ci - reach); i <= ci + reach && i < across; i++)
        if (Math.hypot(i - ci, j - cj) * GRID <= radius)
          free[j * across + i] = 0;
  };

  const placed: Stroke[] = [];
  let group = 0;
  const library = decorLibrary(style, theme);
  for (const kind of ['big', 'small', 'specks'] as const) {
    let deck: Item[] = [];
    for (let t = 0; t < tries[kind]; t++) {
      if (!deck.length) deck = r.shuffle(library[kind]);
      const item = deck[deck.length - 1];
      const [cx, cy] = r.pick(spots);
      if (!isFree(cx, cy)) continue;
      const scale = r.between(item.low, item.high);
      const angle = r.between(-item.tilt, item.tilt);
      const flip = r.next() < 0.5 && !item.fixed ? -1 : 1;
      const cos = Math.cos(angle) * scale;
      const sin = Math.sin(angle) * scale;
      const all = item.strokes.flatMap((stroke) => stroke.pts);
      const mx = all.reduce((sum, [x]) => sum + x, 0) / all.length;
      const my = all.reduce((sum, [, y]) => sum + y, 0) / all.length;
      const put = ([x, y]: Point): Point => {
        const u = (x - mx) * flip;
        const v = y - my;
        return [cx + u * cos - v * sin, cy + u * sin + v * cos];
      };
      const strokes = item.strokes.map((stroke) => ({
        ...stroke,
        pts: stroke.pts.map(put),
        group,
      }));
      // The way from the middle to every point has to be free too, so that nothing ends up inside a drawing.
      const body = strokes.flatMap(({ pts }) =>
        pts.flatMap(([x, y]) =>
          [0.25, 0.5, 0.75, 1].map((share): Point => [
            cx + (x - cx) * share,
            cy + (y - cy) * share,
          ]),
        ),
      );
      if (!body.every(([x, y]) => isFree(x, y))) continue;
      for (const [x, y] of body) block(x, y, gap);
      placed.push(...strokes);
      group++;
      deck.pop();
    }
  }
  return placed;
}
