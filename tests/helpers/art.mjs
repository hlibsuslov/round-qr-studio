// Finds a page from a fixed seed and dresses it the way the app does.
import { search } from '../../lib/qr-art/search.ts';
import { scan, SCAN_DETAIL } from '../../lib/qr-art/scan.ts';
import { correctionOf } from '../../lib/qr-art/search.ts';
import { renderArt } from '../../lib/qr-art/svg.ts';
import { rasterize } from './decode.mjs';

export const LINK = 'https://example.com/AbC?x=Y#Top';
export const SHAPES = [
  'circle',
  'square',
  'hexagon',
  'triangle',
  'heart',
  'flower',
  'shield',
  'bubble',
];
export const LOOK = {
  shape: 'square',
  ink: '#11130f',
  paper: '#ffffff',
  transparent: false,
  spacing: 1,
  accent: 'auto',
  dotStyle: 'dots',
  eyeStyle: 'square',
  iconData: '',
};

/** A count of steps instead of a time limit: the same seed gives the same page on every machine. */
const STEPS = { doodle: 24, icons: 3 };

export async function compose(
  style,
  seed,
  {
    payload = LINK,
    caption = '',
    theme = 'original',
    steps = STEPS[style],
  } = {},
) {
  const pages = await search(
    { style, payload, caption, theme, seed, budget: { steps } },
    () => true,
  );
  return pages.map(({ geometry, seed: own }) => ({
    id: `${style}-${own}`,
    style,
    payload,
    caption,
    theme,
    seed: own,
    modules: geometry.size,
    correction: correctionOf(geometry),
    geometry,
  }));
}

export function strictScan(rendered, matte = '#ffffff') {
  const side = Math.min(2048, Math.round(rendered.span * SCAN_DETAIL));
  return scan({
    pixels: rasterize(rendered.svg, side, matte),
    payload: rendered.composition.payload,
    span: rendered.span,
    mode: 'strict',
  });
}

/** The richest decoration that passes the strict check, or null: the app's own rule. */
export function settle(composition, look) {
  const levels = look.shape === 'square' ? ['none'] : ['full', 'light', 'none'];
  for (const level of levels) {
    const rendered = renderArt(composition, look, level);
    if (strictScan(rendered).ok) return rendered;
  }
  return null;
}
