import {
  DOODLES,
  MINIS,
  type DoodleLook,
  type Flourish,
} from '../../../vendor/doodle-qr/render.js';
import { business } from './business.ts';
import { cafe } from './cafe.ts';
import { crypto } from './crypto.ts';
import type { ThemeId } from './names.ts';
import { school } from './school.ts';
import type { Theme } from './theme.ts';
import { travel } from './travel.ts';
import { web3 } from './web3.ts';
import { work } from './work.ts';

export const OWN: Record<Exclude<ThemeId, 'original'>, Theme> = {
  crypto,
  web3,
  school,
  work,
  business,
  cafe,
  travel,
};

export interface DoodleSet {
  readonly doodles: Record<string, { say?: string; looks: DoodleLook[] }>;
  readonly minis: Record<string, DoodleLook[]>;
  readonly flourishes?: readonly Flourish[];
  readonly rings: readonly string[];
}

const pick = <T>(library: Record<string, T>, names: readonly string[]) =>
  Object.fromEntries(
    names.map((name) => {
      if (!library[name]) throw new Error(`No original doodle "${name}"`);
      return [name, library[name]];
    }),
  );

/** Everything a page of this theme may contain. */
export function doodleSet(id: ThemeId): DoodleSet {
  if (id === 'original') return { doodles: DOODLES, minis: MINIS, rings: [] };
  const { doodles, minis, borrowed, flourishes, rings = [] } = OWN[id];
  return {
    doodles: { ...pick(DOODLES, borrowed.doodles), ...doodles },
    minis: { ...pick(MINIS, borrowed.minis), ...minis },
    flourishes,
    rings,
  };
}
