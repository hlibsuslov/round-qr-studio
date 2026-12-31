import { shapeBackground } from '../qr-shape.ts';
import {
  doodleToSvg,
  FILLS,
  iconsToSvg,
  penOf,
} from '../../vendor/doodle-qr/render.js';
import { decorate } from './decor.ts';
import { artFrame, type ArtFrame } from './frame.ts';
import { accentFor } from './palette.ts';
import type {
  ArtComposition,
  ArtGeometry,
  DecorLevel,
  Look,
  Rendered,
  Stroke,
} from './types.ts';

// The engine writes a complete SVG: a sheet of white paper, then the drawing. Studio brings its
// own paper, so the sheet comes off here. Anything else at the start means that the engine changed.
const SHEET =
  /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[-\d. ]+"><path fill="#fff" d="M-\d+ -\d+h\d+v\d+h-\d+z"\/>([\s\S]*)<\/svg>$/;

/** The code itself in module coordinates, without paper. White touches take the color of the paper. */
export function codeFragment(
  geometry: ArtGeometry,
  { ink, paper, accent }: Pick<Look, 'ink' | 'paper' | 'accent'>,
) {
  const icons = geometry.style === 'icons';
  const drawing = SHEET.exec(
    icons ? iconsToSvg(geometry, ink) : doodleToSvg(geometry, ink),
  )?.[1];
  if (!drawing) throw new Error('Unexpected drawing format');
  // The engine fills icons with a color of its own for this ink; Studio's choice takes its place.
  const engineFill = FILLS[ink] ?? FILLS['#000000'];
  return (
    icons
      ? drawing.replaceAll(
          `fill="${engineFill}"`,
          `fill="${accentFor({ ink, paper, accent })}"`,
        )
      : drawing
  ).replaceAll('fill="#fff"', `fill="${paper}"`);
}

const round = (value: number) => +value.toFixed(2);
const path = ({ pts, closed }: Pick<Stroke, 'pts' | 'closed'>) =>
  pts.length === 1
    ? `M${round(pts[0][0])} ${round(pts[0][1])}h.01`
    : `M${pts.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}${closed ? 'Z' : ''}`;

export const COLOUR_SLIP = 'translate(.3 .26)'; // the engine prints colour a little off its outline

function decorFragment(
  strokes: readonly Stroke[],
  look: Pick<Look, 'ink' | 'paper' | 'accent'>,
) {
  if (!strokes.length) return '';
  const pens = new Map<number, string>();
  const colour = new Map<number, string>();
  let solid = '';
  for (const stroke of strokes) {
    const { mark = '', group } = stroke;
    if (mark !== '~')
      pens.set(penOf(stroke), (pens.get(penOf(stroke)) ?? '') + path(stroke));
    if (mark === '*') solid += path(stroke);
    if (mark === '#' || mark === '~')
      colour.set(
        group,
        (colour.get(group) ?? '') + path({ ...stroke, closed: true }),
      );
  }
  return [
    '<g data-decoration="art">',
    colour.size
      ? `<g fill="${accentFor(look)}" fill-rule="evenodd" transform="${COLOUR_SLIP}">${[...colour.values()].map((d) => `<path d="${d}"/>`).join('')}</g>`
      : '',
    solid ? `<path fill="${look.ink}" d="${solid}"/>` : '',
    `<g fill="none" stroke="${look.ink}" stroke-linecap="round" stroke-linejoin="round">`,
    [...pens]
      .map(([pen, d]) => `<path stroke-width="${pen}" d="${d}"/>`)
      .join(''),
    '</g></g>',
  ].join('');
}

/** Everything drawn for one look, for the picture and for the pen that replays it. */
export function artLayers(
  composition: ArtComposition,
  look: Look,
  level: DecorLevel,
): { frame: ArtFrame; decor: readonly Stroke[] } {
  const frame = artFrame(look.shape, composition.geometry);
  return {
    frame,
    decor: decorate(
      composition.style,
      look.shape,
      frame,
      composition.seed,
      level,
      composition.theme,
      look.spacing,
    ),
  };
}

const SVG_TAG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="760" height="760" viewBox="0 0 760 760">';

/** What lies under the drawing. Without a silhouette the code still needs its own light ground. */
function paperFragment({ x, y, size }: ArtFrame, look: Look) {
  return look.transparent
    ? `<rect data-protected="true" x="${x}" y="${y}" width="${size}" height="${size}" fill="${look.paper}"/>`
    : shapeBackground(look.shape, look.paper);
}
/** The empty sheet, before the pen touches it. */
export const paperSvg = (frame: ArtFrame, look: Look) =>
  `${SVG_TAG}${paperFragment(frame, look)}</svg>`;

/** The finished picture: silhouette, decoration outside the protected square, and the untouched code. */
export function renderArt(
  composition: ArtComposition,
  look: Look,
  level: DecorLevel,
): Rendered {
  const { frame, decor } = artLayers(composition, look, level);
  const { step, codeX, codeY } = frame;
  return {
    composition,
    look,
    decor: level,
    span: 760 / step,
    svg: `${SVG_TAG}${paperFragment(frame, look)}<g transform="translate(${codeX.toFixed(3)} ${codeY.toFixed(3)}) scale(${step.toFixed(5)})">${decorFragment(decor, look)}<g data-code="${composition.style}">${codeFragment(composition.geometry, look)}</g></g></svg>`,
  };
}
