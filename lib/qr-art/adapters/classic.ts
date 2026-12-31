import { composeQrSvg, QUIET_MODULES, SHAPE_LAYOUTS } from '../../qr-shape.ts';
import { toQrByteString } from '../../qr-content.ts';
import type { ClassicComposition, Look, StyleAdapter } from '../types.ts';

const RENDER_MS = 12_000;

/** Classic codes use the highest correction: a center icon may cover part of them. */
const LEVEL = 'H' as const;

export function qrOptions(data: string, look: Look, count: number) {
  const { ink: color, dotStyle, eyeStyle, iconData } = look;
  return {
    width: 640,
    height: 640,
    type: 'svg' as const,
    shape: 'square' as const,
    data,
    image: iconData || undefined,
    margin: (640 * QUIET_MODULES) / (count + QUIET_MODULES * 2),
    qrOptions: { errorCorrectionLevel: LEVEL, mode: 'Byte' as const } as const,
    dotsOptions: { color, type: dotStyle, roundSize: false },
    cornersSquareOptions: { color, type: eyeStyle },
    cornersDotOptions: {
      color,
      type: eyeStyle === 'square' ? ('square' as const) : ('dot' as const),
    },
    backgroundOptions: { color: 'rgba(255,255,255,0)' },
    imageOptions: { hideBackgroundDots: true, imageSize: 0.24, margin: 8 },
  };
}

async function coreSvg(payload: string, look: Look, count: number) {
  const { default: QRCodeStyling } = await import('qr-code-styling');
  const qr = new QRCodeStyling(qrOptions(toQrByteString(payload), look, count));
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const data = await Promise.race([
      qr.getRawData('svg'),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('QR rendering timed out')),
          RENDER_MS,
        );
      }),
    ]);
    if (!(data instanceof Blob)) throw new Error('QR rendering failed');
    // getRawData includes an XML declaration, which cannot be nested in SVG.
    return (await data.text())
      .replace(/<\?xml[^?]*\?>\s*/, '')
      .replace(/url\('#([^']+)'\)/g, 'url(#$1)')
      .replace(
        'shape-rendering="crispEdges"',
        'shape-rendering="geometricPrecision"',
      );
  } finally {
    clearTimeout(timer);
  }
}

/** The original Studio engine, unchanged in what it draws. */
export const classicAdapter: StyleAdapter = {
  style: 'classic',
  check() {
    // prepareContent() already enforces the limits of Classic.
  },
  async compose({ payload, seed }) {
    const { default: qrcode } = await import('qrcode-generator');
    const matrix = qrcode(0, LEVEL);
    matrix.addData(toQrByteString(payload), 'Byte');
    matrix.make();
    const composition: ClassicComposition = Object.freeze({
      id: 'classic',
      style: 'classic',
      payload,
      caption: '',
      theme: 'original',
      seed,
      modules: matrix.getModuleCount(),
      correction: { level: LEVEL },
      matrix: {
        isDark: (row: number, column: number) => matrix.isDark(row, column),
      },
    });
    return [composition];
  },
  async render(composition, look) {
    if (composition.style !== 'classic')
      throw new Error('Not a Classic composition');
    const { payload, modules, matrix } = composition;
    const svg = composeQrSvg(
      look.shape,
      look.transparent ? null : look.paper,
      look.ink,
      look.dotStyle,
      modules,
      await coreSvg(payload, look, modules),
      matrix,
      look.spacing,
    );
    return {
      composition,
      look,
      decor: 'full',
      svg,
      span:
        (760 / SHAPE_LAYOUTS[look.shape].size) * (modules + QUIET_MODULES * 2),
    };
  },
};
