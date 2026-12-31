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

/** What a dark module inside a soft zone turns into. */
export type Mark =
  | 'spot'
  | 'apple'
  | 'bauble'
  | 'chip'
  | 'bubble'
  | 'seed'
  | 'drop'
  | 'dash'
  | 'sprinkle'
  | 'scale'
  | 'curl'
  | 'cross'
  | 'spine'
  | 'wave'
  | 'steam'
  | 'puff'
  | 'beam'
  | 'flame'
  | 'tick'
  | 'ray';
export type Flourish = 'heart' | 'flower' | 'star';
/** One way to draw a doodle. The path format is described in upstream/engine/ink.js. */
export interface DoodleLook {
  ink?: string;
  /** Mark, region, and for marks that point somewhere: their focus and a hole around it. */
  soft?: [mark: Mark, region: string, focus?: string, hole?: number][];
  size: [number, number];
  /** Never mirrored, because it would mean something else: a letter, a check mark, a rising line. */
  fixed?: boolean;
  /** Works in any direction, like an arrow. */
  turns?: boolean;
}
export const DOODLES: Record<string, { say?: string; looks: DoodleLook[] }>;
export const MINIS: Record<string, DoodleLook[]>;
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
