// Reads finished pictures back with ZXing-C++, a decoder that shares no code with the app.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Resvg } from '@resvg/resvg-js';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';

const wasmPath = createRequire(import.meta.url).resolve(
  'zxing-wasm/reader/zxing_reader.wasm',
);
prepareZXingModule({
  overrides: { wasmBinary: readFileSync(wasmPath).buffer },
});

/** Rasterises a standalone SVG file. No fonts and no files are available to it, as in a print shop. */
export function rasterize(svg, side = 1024, background) {
  const picture = new Resvg(svg, {
    fitTo: { mode: 'width', value: side },
    font: { loadSystemFonts: false },
    background,
  }).render();
  return {
    png: picture.asPng(),
    width: picture.width,
    height: picture.height,
    data: new Uint8ClampedArray(picture.pixels),
  };
}

/** The bytes of every QR code in a PNG file, or in pixels. */
export async function decodeAll(picture) {
  const codes = await readBarcodes(picture, {
    formats: ['QRCode'],
    tryHarder: true,
    maxNumberOfSymbols: 0,
    textMode: 'Plain',
  });
  return codes
    .filter(({ isValid }) => isValid)
    .map(({ bytes }) => Buffer.from(bytes).toString('utf8'));
}
