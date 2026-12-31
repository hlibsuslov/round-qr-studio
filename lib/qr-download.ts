import { rasterize } from './qr-art/raster.ts';
import type { FilmMethod } from './qr-art/film.ts';
import type { Rendered } from './qr-art/types.ts';
import type { ContentType } from './qr-content.ts';

export const PNG_SIZES = [1024, 1520, 2048, 3040] as const;
export type PngSize = (typeof PNG_SIZES)[number];
export const DEFAULT_PNG_SIZE: PngSize = 1520;

/** Says what the picture looks like, never what it contains. */
export function fileName({ look, composition }: Rendered, type: ContentType) {
  const style = composition.style === 'classic' ? '' : `${composition.style}-`;
  return `${look.shape}-${style}${type}-qr${look.transparent ? '-transparent' : ''}`;
}

async function pngBlob(rendered: Rendered, size: PngSize) {
  const canvas = await rasterize(rendered.svg, size);
  if (rendered.composition.style !== 'classic') {
    const { verifyExport } = await import('./qr-art/verify.ts');
    if (!(await verifyExport(canvas, rendered)))
      throw new Error('This size does not scan. Choose a larger PNG or SVG.');
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Unable to create the PNG file.'));
    }, 'image/png');
  });
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  try {
    anchor.href = url;
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    // Give the browser time to consume the URL before releasing it.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Saves exactly the picture that was on show when the button was pressed. */
export async function downloadPicture(
  rendered: Rendered,
  name: string,
  format: 'png' | 'svg',
  size: PngSize = DEFAULT_PNG_SIZE,
) {
  saveBlob(
    format === 'png'
      ? await pngBlob(rendered, size)
      : new Blob([rendered.svg], { type: 'image/svg+xml' }),
    `${name}.${format}`,
  );
}

export async function downloadFilm(
  method: FilmMethod,
  rendered: Rendered,
  name: string,
  progress: (share: number) => void,
  signal: AbortSignal,
) {
  const { film } = await import('./qr-art/film.ts');
  const blob = await film(method, rendered, progress, signal);
  signal.throwIfAborted();
  saveBlob(blob, `${name}.${method.extension}`);
}
