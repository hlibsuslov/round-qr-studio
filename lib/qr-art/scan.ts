import jsQR from 'jsqr';

// Reads finished pictures back, sharp and as a bad camera would see them. Ported from
// src/page/scan-check.js of doodle-qr (MIT, Copyright (c) 2026 Arman Khan) and rewritten to work on
// plain pixels, so that the same code runs in a worker, in the page and in the tests.

export interface Pixels {
  readonly width: number;
  readonly height: number;
  /** RGBA. Transparent parts must already lie on a background. */
  readonly data: Uint8ClampedArray;
}

/** One brightness value per pixel, 0..255. */
interface Grey {
  readonly side: number;
  readonly at: Float32Array;
}

function toGrey({ data, width }: Pixels): Grey {
  const at = new Float32Array(width * width);
  for (let i = 0; i < at.length; i++)
    at[i] =
      0.2126 * data[i * 4] +
      0.7152 * data[i * 4 + 1] +
      0.0722 * data[i * 4 + 2];
  return { side: width, at };
}

function read({ side, at }: Grey, inverted: boolean) {
  const data = new Uint8ClampedArray(side * side * 4);
  for (let i = 0; i < at.length; i++) {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = at[i];
    data[i * 4 + 3] = 255;
  }
  return (
    jsQR(data, side, side, {
      inversionAttempts: inverted ? 'attemptBoth' : 'dontInvert',
    })?.data ?? null
  );
}

/** Averages the pixels under each new one, as a smaller picture of the same scene would. */
function scaled({ side: from, at }: Grey, side: number): Grey {
  if (side >= from) return { side: from, at };
  const step = from / side;
  // One direction at a time: rows first, then columns.
  const rows = new Float32Array(side * from);
  const out = new Float32Array(side * side);
  const spans = Array.from({ length: side }, (_, i) => {
    const low = i * step;
    const high = low + step;
    const first = Math.floor(low);
    const last = Math.min(from - 1, Math.ceil(high) - 1);
    return {
      first,
      shares: Array.from(
        { length: last - first + 1 },
        (__, k) =>
          (Math.min(high, first + k + 1) - Math.max(low, first + k)) / step,
      ),
    };
  });
  for (let y = 0; y < from; y++)
    spans.forEach(({ first, shares }, x) => {
      let sum = 0;
      for (let k = 0; k < shares.length; k++)
        sum += at[y * from + first + k] * shares[k];
      rows[y * side + x] = sum;
    });
  spans.forEach(({ first, shares }, y) => {
    for (let x = 0; x < side; x++) {
      let sum = 0;
      for (let k = 0; k < shares.length; k++)
        sum += rows[(first + k) * side + x] * shares[k];
      out[y * side + x] = sum;
    }
  });
  return { side, at: out };
}

/** Between four pixels; `beyond` outside the picture. */
function sample({ side, at }: Grey, x: number, y: number, beyond: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const u = x - x0;
  const v = y - y0;
  const get = (i: number, j: number) =>
    i < 0 || j < 0 || i >= side || j >= side ? beyond : at[j * side + i];
  return (
    (get(x0, y0) * (1 - u) + get(x0 + 1, y0) * u) * (1 - v) +
    (get(x0, y0 + 1) * (1 - u) + get(x0 + 1, y0 + 1) * u) * v
  );
}

/** Out of focus: every pixel averaged with its neighbours a fifth of a module away. */
function blurred(source: Grey, span: number): Grey {
  const { side } = source;
  const d = side / span / 5;
  const at = new Float32Array(side * side);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      let sum = 0;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++)
          sum += sample(
            source,
            Math.max(0, Math.min(side - 1, x + i * d)),
            Math.max(0, Math.min(side - 1, y + j * d)),
            255,
          );
      at[y * side + x] = sum / 9;
    }
  return { side, at };
}

const DESK = 216; // the grey behind the rough copy

/** Few pixels per module, tilted and washed out. */
function roughCopy(source: Grey, span: number): Grey {
  const small = scaled(source, Math.round(span * 3));
  const side = Math.round(small.side * 2.4);
  const at = new Float32Array(side * side);
  const cos = Math.cos(0.12) / 2;
  const sin = Math.sin(0.12) / 2;
  const middle = side / 2;
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const u = x + 0.5 - middle;
      const v = y + 0.5 - middle;
      const i = u * cos + v * sin + small.side / 2 - 0.5;
      const j = -u * sin + v * cos + small.side / 2 - 0.5;
      const ink =
        i < -0.5 || j < -0.5 || i > small.side - 0.5 || j > small.side - 0.5
          ? DESK
          : sample(small, i, j, DESK);
      at[y * side + x] = DESK * 0.25 + ink * 0.75;
    }
  return { side, at };
}

export const VIEWS = ['sharp', 'half', 'small', 'blurred', 'rough'] as const;
export type View = (typeof VIEWS)[number];

export interface ScanRequest {
  readonly pixels: Pixels;
  readonly payload: string;
  /** Width of the picture in modules. */
  readonly span: number;
  /** 'strict' needs every view to read, 'plain' only one of a few sizes. */
  readonly mode: 'strict' | 'plain';
}
export interface ScanResult {
  readonly ok: boolean;
  /** The first view that failed. */
  readonly failed?: View;
}

/** Pixels per module at which the strict check wants the picture. */
export const SCAN_DETAIL = 10;

/** Compares the decoded text with the payload itself, letter by letter. */
export function scan({ pixels, payload, span, mode }: ScanRequest): ScanResult {
  const picture = toGrey(pixels);
  if (mode === 'plain') {
    // jsQR loses its way when a module covers dozens of pixels, which no camera ever delivers.
    // So a large file is read at the size a camera would see it, and then as it is.
    const sizes = new Set([
      Math.min(picture.side, Math.round(span * SCAN_DETAIL)),
      Math.min(picture.side, Math.round(span * 5)),
      picture.side,
      Math.round(picture.side / 2),
    ]);
    const ok = [...sizes].some(
      (side) => read(scaled(picture, side), true) === payload,
    );
    return ok ? { ok } : { ok, failed: 'sharp' };
  }
  const views: Record<View, () => Grey> = {
    sharp: () => picture,
    half: () => scaled(picture, Math.round(span * 5)),
    small: () => scaled(picture, Math.round(span * 3.5)),
    blurred: () => blurred(picture, span),
    rough: () => roughCopy(picture, span),
  };
  const failed = VIEWS.find((view) => read(views[view](), false) !== payload);
  return failed ? { ok: false, failed } : { ok: true };
}
