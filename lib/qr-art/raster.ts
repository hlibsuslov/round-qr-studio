import type { Pixels } from './scan.ts';

const LOAD_MS = 15_000;

export function makeCanvas(side: number, matte?: string) {
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser cannot draw the picture.');
  if (matte) {
    context.fillStyle = matte;
    context.fillRect(0, 0, side, side);
  }
  return { canvas, context };
}

/** An SVG as a square canvas. `matte` is what shows through transparent parts; without it they stay transparent. */
export async function rasterize(svg: string, side: number, matte?: string) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const image = new Image();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error('Image loading timed out.')),
        LOAD_MS,
      );
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Unable to load the QR image.'));
      image.src = url;
    });
    const { canvas, context } = makeCanvas(side, matte);
    context.drawImage(image, 0, 0, side, side);
    return canvas;
  } finally {
    clearTimeout(timer);
    image.onload = null;
    image.onerror = null;
    URL.revokeObjectURL(url);
  }
}

/** The pixels of a canvas on a solid background, ready for the scan check. */
export function pixelsOf(source: HTMLCanvasElement, matte: string): Pixels {
  const { context } = makeCanvas(source.width, matte);
  context.drawImage(source, 0, 0);
  return context.getImageData(0, 0, source.width, source.height);
}
