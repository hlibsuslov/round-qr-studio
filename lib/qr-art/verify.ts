import { isLighter } from '../color-contrast.ts';
import { scanPixels } from './crew.ts';
import { pixelsOf, rasterize } from './raster.ts';
import { SCAN_DETAIL, type ScanResult } from './scan.ts';
import type { Rendered } from './types.ts';

const LARGEST = 2048; // pixels; enough for every art code and gentle on phones

/** Backgrounds a transparent picture is tried on. Art codes bring their own paper, so any will do. */
function mattes({ look, composition }: Rendered) {
  if (!look.transparent) return ['#ffffff'];
  if (composition.style !== 'classic') return ['#ffffff', '#11130f'];
  return [isLighter('#808080', look.ink) ? '#ffffff' : '#11130f'];
}

/** Reads the finished picture back: silhouette, decoration, colors and all. */
export async function verify(rendered: Rendered): Promise<ScanResult> {
  const { composition, span, svg } = rendered;
  const strict = composition.style !== 'classic';
  const side = strict
    ? Math.min(LARGEST, Math.round(span * SCAN_DETAIL))
    : 1520;
  const picture = await rasterize(svg, side);
  for (const matte of mattes(rendered)) {
    const result = await scanPixels({
      pixels: pixelsOf(picture, matte),
      payload: composition.payload,
      span,
      mode: strict ? 'strict' : 'plain',
    });
    if (!result.ok) return result;
  }
  return { ok: true };
}

/** Whether one exported picture still reads. Its design has already passed verify(). */
export async function verifyExport(
  picture: HTMLCanvasElement,
  rendered: Rendered,
) {
  return (
    await scanPixels({
      pixels: pixelsOf(picture, mattes(rendered)[0]),
      payload: rendered.composition.payload,
      span: rendered.span,
      mode: 'plain',
    })
  ).ok;
}
