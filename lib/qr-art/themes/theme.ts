import type { DoodleLook, Flourish } from '../../../vendor/doodle-qr/render.js';

/**
 * Drawings for one subject, in the engine's own path format: strokes of a pen, measured in
 * modules of the code. See docs/doodle-themes.md for how they are made and tested.
 */
export interface Theme {
  /** Big drawings, 5 to 8.5 modules across. `say` is a word that may appear next to one. */
  readonly doodles: Record<string, { say?: string; looks: DoodleLook[] }>;
  /** Little ones for the gaps, 2 to 4 modules across. */
  readonly minis: Record<string, DoodleLook[]>;
  /** Drawings of the original set that suit the subject. */
  readonly borrowed: {
    readonly doodles: readonly string[];
    readonly minis: readonly string[];
  };
  readonly flourishes?: readonly Flourish[];
  /** Drawings with a ring around a solid middle: never placed outside the code, where a scanner could take one for a corner. */
  readonly rings?: readonly string[];
}
