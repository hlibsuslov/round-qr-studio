import type { ShapeType } from '../qr-shape.ts';
import type { ArtGeometry } from './types.ts';
import { penOf } from '../../vendor/doodle-qr/render.js';

/** Paper kept on every side, in modules, measured from the outermost ink. */
export const ART_QUIET = 4;

/** Light modules between the code and the decoration, unless the person asks for more or less. */
export const ART_SPACING = 1;
export const MAX_SPACING = ART_QUIET;
/** Even a pattern set to touch the code leaves this much: its lines are freehand. */
const LEAST = 0.5;

/**
 * The scannable square of an art code, margin included, in the 760 x 760 picture.
 * Its corners lie inside the silhouette, so the light zone is never cut off.
 */
export const ART_LAYOUTS = {
  circle: { x: 130, y: 130, size: 500 },
  square: { x: 44, y: 44, size: 672 },
  hexagon: { x: 142, y: 142, size: 476 },
  triangle: { x: 210, y: 386, size: 340 },
  heart: { x: 172, y: 105, size: 416 },
  flower: { x: 130, y: 130, size: 500 },
  shield: { x: 140, y: 102, size: 480 },
  bubble: { x: 90, y: 41, size: 580 },
} satisfies Record<ShapeType, { x: number; y: number; size: number }>;

export interface ArtFrame {
  /** The protected square. */
  readonly x: number;
  readonly y: number;
  readonly size: number;
  /** Size of one module. */
  readonly step: number;
  /** Where module (0, 0) starts. */
  readonly codeX: number;
  readonly codeY: number;
  readonly modules: number;
  /** Margin in modules: at least ART_QUIET, plus however far lines lean out of the code. */
  readonly quiet: number;
}

/** How far ink reaches past the edge of the matrix. A hand-drawn line may lean out a little. */
export function overshoot({ size, strokes }: ArtGeometry) {
  let out = 0;
  for (const stroke of strokes) {
    const half = penOf(stroke) / 2;
    for (const [x, y] of stroke.pts)
      out = Math.max(out, half - x, half - y, x + half - size, y + half - size);
  }
  return out;
}

/** How far from the matrix decoration has to stay. */
export const clearance = ({ quiet }: ArtFrame, spacing: number) =>
  quiet - ART_QUIET + Math.max(LEAST, spacing);

export function artFrame(shape: ShapeType, geometry: ArtGeometry): ArtFrame {
  const { x, y, size } = ART_LAYOUTS[shape];
  const quiet = ART_QUIET + overshoot(geometry);
  const step = size / (geometry.size + quiet * 2);
  return {
    x,
    y,
    size,
    step,
    quiet,
    modules: geometry.size,
    codeX: x + quiet * step,
    codeY: y + quiet * step,
  };
}
