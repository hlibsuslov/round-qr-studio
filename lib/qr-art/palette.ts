import {
  contrastRatio,
  isLighter,
  MIN_CONTRAST,
  mixColors,
} from '../color-contrast.ts';
import { FILLS } from '../../vendor/doodle-qr/render.js';
import { StudioProblem, type Look } from './types.ts';

const YELLOW = '#ffd65c';

/** The colour inside the icons. It has to read as paper, so 'auto' gives way to a paler tint on a weak ink. */
export function accentFor({
  ink,
  paper,
  accent,
}: Pick<Look, 'ink' | 'paper' | 'accent'>) {
  if (accent !== 'auto') return accent;
  const wanted = FILLS[ink] ?? YELLOW;
  return (
    [wanted, mixColors(wanted, paper, 0.6)].find(
      (color) => contrastRatio(color, ink) >= MIN_CONTRAST,
    ) ?? paper
  );
}

/** Art styles have thin lines, so they need dark ink on light paper; Classic also works inverted. */
export function checkPalette(look: Look, style: 'doodle' | 'icons') {
  if (!isLighter(look.paper, look.ink))
    throw new StudioProblem(
      'palette',
      'Drawn styles need dark ink on a lighter background. Swap the two colors or use Classic.',
      ['colors', 'classic'],
    );
  if (contrastRatio(look.ink, look.paper) < MIN_CONTRAST)
    throw new StudioProblem(
      'palette',
      'Ink and background are too close to scan. Raise the contrast.',
      ['colors'],
    );
  if (
    style === 'icons' &&
    contrastRatio(accentFor(look), look.ink) < MIN_CONTRAST
  )
    throw new StudioProblem(
      'palette',
      'The icon fill is too close to the ink to scan. Choose a lighter fill.',
      ['colors'],
    );
}
