import type { ArtGeometry, Point, Stroke } from './art';
import type { Random } from './index';

export function doodleToSvg(art: ArtGeometry, ink?: string): string;
export function iconsToSvg(art: ArtGeometry, ink?: string): string;
export function penOf(stroke: Pick<Stroke, 'pts' | 'pen'>): number;
export const DOODLE_QUIET: number;
/** What the pen does for a set of Icons strokes, in order. */
export function iconSteps(art: { strokes: readonly Stroke[] }): {
  pts: Point[];
  brush: number;
  haste: number;
  clip?: Point[][];
}[];
export const FILLS: Record<string, string>;

export interface Look {
  ink?: string;
  size: [number, number];
}
export const DOODLES: Record<string, { looks: Look[] }>;
export const MINIS: Record<string, Look[]>;
export const ICONS: Record<string, string>;
export const SMALL: Record<string, string>;

export function parse(
  source: string,
): { pts: Point[]; keys: number[]; closed: boolean }[];
export const GLYPHS: Record<string, string>;
export function bounds(strokes: readonly { pts: readonly Point[] }[]): {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  w: number;
  h: number;
};
export function outline(stroke: Pick<Stroke, 'pts' | 'closed'>): Point[];
export function rng(seed: number): Random;
