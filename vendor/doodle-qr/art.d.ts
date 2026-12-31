/** Module coordinates: (0, 0) is the top left corner of the code, y grows down. */
export type Point = readonly [number, number];

export interface Stroke {
  readonly pts: readonly Point[];
  readonly closed?: boolean;
  /** Pen width in modules, where it differs from the usual one. */
  readonly pen?: number;
  /** Icons only: '#' has a colour fill, '*' is solid ink, '~' is colour alone. */
  readonly mark?: string;
  readonly group: number;
}

/** What finish() and complete() return: a drawing as plain data. */
export interface ArtGeometry {
  readonly style?: 'icons';
  readonly size: number;
  /** The margin the original SVG leaves; absent means the Doodle default. */
  readonly quiet?: number;
  readonly matrix: readonly (readonly number[])[];
  readonly strokes: readonly Stroke[];
  readonly bites: readonly (readonly number[])[];
  readonly dots?: readonly Point[];
  readonly bumps?: readonly Point[];
  readonly loose?: readonly Point[];
  readonly links?: readonly (readonly Point[])[];
  readonly doodles: readonly { readonly name: string }[];
  readonly score: number;
}
