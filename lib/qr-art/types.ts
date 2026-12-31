import type { ArtGeometry } from '../../vendor/doodle-qr/art';
import type { DotStyle, ShapeType } from '../qr-shape.ts';
import type { ThemeId } from './themes/names.ts';

export type { ArtGeometry, Point, Stroke } from '../../vendor/doodle-qr/art';

export type QrStyle = 'classic' | 'doodle' | 'icons';
export type ArtStyle = Exclude<QrStyle, 'classic'>;
export type EyeStyle = 'square' | 'dot' | 'extra-rounded';

/** What a search is asked for. The payload is the exact text a scanner must return. */
export interface ComposeRequest {
  readonly style: QrStyle;
  readonly payload: string;
  /** Lettering a person sees in the drawing. Never part of the payload. */
  readonly caption: string;
  /** Doodle only: which set of drawings to use. */
  readonly theme: ThemeId;
  readonly seed: number;
}

/** How a finished composition is dressed. Changing it never needs a new search. */
export interface Look {
  readonly shape: ShapeType;
  readonly ink: string;
  readonly paper: string;
  readonly transparent: boolean;
  /** Light modules between the code and what surrounds it inside the shape, 0 to 4. */
  readonly spacing: number;
  /** Icons only: the flat colour inside the icons, or 'auto' to follow the ink. */
  readonly accent: string;
  readonly dotStyle: DotStyle;
  readonly eyeStyle: EyeStyle;
  /** Classic only: the center icon as a data URL. */
  readonly iconData: string;
}

export interface Correction {
  readonly level: 'L' | 'H';
  /** Art only: codewords per block a scanner can repair, and how many of them the drawing may use up. */
  readonly repairable?: number;
  readonly spent?: number;
}

interface CompositionBase extends ComposeRequest {
  readonly id: string;
  readonly modules: number;
  readonly correction: Correction;
}
export interface ArtComposition extends CompositionBase {
  readonly style: ArtStyle;
  readonly geometry: ArtGeometry;
}
export interface ClassicComposition extends CompositionBase {
  readonly style: 'classic';
  readonly matrix: { isDark(row: number, column: number): boolean };
}
/** An immutable description of one drawing. Preview, PNG, SVG and video all start from it. */
export type Composition = ArtComposition | ClassicComposition;

/** How much decoration surrounds the code inside a silhouette. */
export type DecorLevel = 'full' | 'light' | 'none';

/** One composition in one look: the picture every export is made of. */
export interface Rendered {
  readonly composition: Composition;
  readonly look: Look;
  readonly decor: DecorLevel;
  readonly svg: string;
  /** Width of the whole picture in modules; sets the resolution of the scan check. */
  readonly span: number;
}

export type ProblemCode =
  | 'capacity'
  | 'caption'
  | 'palette'
  | 'no-scan'
  | 'timeout'
  | 'cancelled'
  | 'failed';
export type Remedy = 'retry' | 'classic' | 'square' | 'colors' | 'caption';

/** Something the person can act on, in words that can be shown as they are. */
export class StudioProblem extends Error {
  readonly code: ProblemCode;
  readonly remedies: readonly Remedy[];
  constructor(
    code: ProblemCode,
    message: string,
    remedies: readonly Remedy[] = [],
  ) {
    super(message);
    this.name = 'StudioProblem';
    this.code = code;
    this.remedies = remedies;
  }
}

/** One style. Search, dressing, checking and export are separate steps with separate costs. */
export interface StyleAdapter {
  readonly style: QrStyle;
  /** Explains why this input cannot work, before any time is spent on it. */
  check(request: Omit<ComposeRequest, 'seed'>, look: Look): void;
  /** Candidates, best first. Stops early once the signal aborts. */
  compose(
    request: ComposeRequest,
    signal: AbortSignal,
  ): Promise<readonly Composition[]>;
  render(
    composition: Composition,
    look: Look,
    decor: DecorLevel,
  ): Promise<Rendered> | Rendered;
}
