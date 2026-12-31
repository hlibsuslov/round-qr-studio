import { iconSteps, outline, penOf } from '../../vendor/doodle-qr/render.js';
import type { ArtFrame } from './frame.ts';
import { makeCanvas, rasterize } from './raster.ts';
import { artLayers, paperSvg } from './svg.ts';
import type { ArtGeometry, Point, Rendered, Stroke } from './types.ts';
import { verifyExport } from './verify.ts';

// A page drawing itself. Ported from src/page/film.js of doodle-qr (MIT, Copyright (c) 2026 Arman
// Khan). The finished picture is uncovered along the path of the pen, so the last frame is that very
// picture. New here: the code sits anywhere in the frame, the decoration is drawn too, and a search
// is never involved.

export const FILM_SIDE = 1200; // pixels
const FPS = 30;
const DRAWING = 7; // seconds
const HOLD = 2.5; // seconds the finished code stays on screen

interface Step {
  readonly pts: readonly Point[];
  readonly brush: number;
  readonly haste: number;
  readonly clip?: readonly (readonly Point[])[];
}
interface TimedStep extends Step {
  readonly along: readonly number[];
  readonly from: number;
  readonly to: number;
  readonly spots: readonly Point[];
}

const square = (x: number, y: number, w: number): Point[] => {
  const p: Point[] = [
    [x, y],
    [x + w, y],
    [x + w, y + w],
    [x, y + w],
    [x, y],
  ];
  return p
    .slice(1)
    .flatMap((b, i) =>
      Array.from({ length: 9 }, (_, k): Point => [
        p[i][0] + ((b[0] - p[i][0]) * k) / 8,
        p[i][1] + ((b[1] - p[i][1]) * k) / 8,
      ]),
    );
};

const MARGIN = 0.4; // the brush is a little wider than the pen
const penSteps = (strokes: readonly Stroke[], haste: number): Step[] =>
  strokes.map((stroke) => ({
    pts: outline(stroke),
    brush: penOf(stroke) + MARGIN,
    haste,
  }));

function doodleSteps({ size: n, strokes }: ArtGeometry): Step[] {
  const finder = (x: number, y: number): Step[] => [
    { pts: square(x + 0.5, y + 0.5, 6), brush: 1.5, haste: 4 },
    {
      pts: [
        [x + 2.5, y + 2.5],
        [x + 4.5, y + 2.5],
        [x + 2.5, y + 3.5],
        [x + 4.5, y + 3.5],
        [x + 2.5, y + 4.5],
        [x + 4.5, y + 4.5],
      ],
      brush: 1.5,
      haste: 4,
    },
  ];
  const c = n - 6.5;
  const ring: Step[] =
    n > 21
      ? [
          { pts: square(c - 2, c - 2, 4), brush: 1.02, haste: 2 },
          { pts: [[c, c]], brush: 1.4, haste: 1 },
        ]
      : [];
  return [
    ...finder(0, 0),
    ...finder(n - 7, 0),
    ...finder(0, n - 7),
    ...ring,
    ...penSteps(strokes, 1),
  ];
}

/** Gives every step its share of the time; dots come with the step that passes nearest to them. */
function timeline(steps: Step[], dots: readonly Point[]): TimedStep[] {
  const spots: Point[][] = steps.map(() => []);
  for (const dot of dots) {
    let best = 0;
    let low = Infinity;
    steps.forEach(({ pts }, i) => {
      for (const [x, y] of pts) {
        const d = Math.hypot(x - dot[0], y - dot[1]);
        if (d < low) {
          low = d;
          best = i;
        }
      }
    });
    spots[best].push(dot);
  }
  let clock = 0;
  const timed = steps.map((step, i) => {
    const { pts, haste } = step;
    const along = [0];
    for (let k = 1; k < pts.length; k++)
      along.push(
        along[k - 1] +
          Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]),
      );
    const from = clock + 0.45 / haste; // the pen moves over first
    clock = from + Math.max(0.5, along[along.length - 1]) / haste;
    return { ...step, along, from, to: clock, spots: spots[i] };
  });
  return timed.map((s) => ({ ...s, from: s.from / clock, to: s.to / clock }));
}

export interface Story {
  readonly frame: ArtFrame;
  readonly steps: readonly TimedStep[];
  /** Radius of the dots that come with a step. */
  readonly spot: number;
}

/** Everything the pen does, in order: the code first, then the decoration around it. */
export function storyboard({
  composition,
  look,
  decor: level,
}: Rendered): Story {
  if (composition.style === 'classic')
    throw new Error('Classic codes are not drawn by hand');
  const { geometry } = composition;
  const { frame, decor } = artLayers(composition, look, level);
  if (composition.style === 'doodle')
    return {
      frame,
      spot: 0.34,
      steps: timeline(
        [...doodleSteps(geometry), ...penSteps(decor, 2)],
        geometry.dots ?? [],
      ),
    };
  return {
    frame,
    spot: 0.62,
    steps: timeline(
      [...iconSteps(geometry), ...iconSteps({ strokes: decor })],
      [...(geometry.loose ?? []), ...(geometry.bumps ?? [])],
    ),
  };
}

/** Draws the story on `target` up to any moment; moments must not go backwards. */
async function projector(
  rendered: Rendered,
  finished: HTMLCanvasElement,
  target: HTMLCanvasElement,
  matte?: string,
) {
  const { frame, steps, spot } = storyboard(rendered);
  const side = target.width;
  const paper = await rasterize(paperSvg(frame, rendered.look), side);
  const { canvas: shown, context: brush } = makeCanvas(side);
  const { canvas: layer, context: mix } = makeCanvas(side);
  const out = target.getContext('2d');
  if (!out) throw new Error('This browser cannot draw the picture.');
  const scale = side / 760;
  const unit = frame.step * scale;
  brush.setTransform(
    unit,
    0,
    0,
    unit,
    frame.codeX * scale,
    frame.codeY * scale,
  );
  brush.lineCap = 'round';
  brush.lineJoin = 'round';
  let at = 0;
  let done = 0; // how far along the current step the pen is

  const point = ({ pts, along }: TimedStep, d: number): Point => {
    let k = 1;
    while (k < pts.length - 1 && along[k] < d) k++;
    const a = pts[k - 1];
    const b = pts[k] ?? a;
    const t = Math.min(1, (d - along[k - 1]) / (along[k] - along[k - 1] || 1));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const advance = (step: TimedStep, d: number) => {
    brush.save();
    if (step.clip) {
      brush.beginPath();
      for (const loop of step.clip) {
        loop.forEach(([x, y], k) =>
          k ? brush.lineTo(x, y) : brush.moveTo(x, y),
        );
        brush.closePath();
      }
      brush.clip('evenodd');
    }
    brush.lineWidth = step.brush;
    brush.beginPath();
    brush.moveTo(...point(step, done));
    step.pts.forEach(([x, y], k) => {
      if (step.along[k] > done && step.along[k] < d) brush.lineTo(x, y);
    });
    const [x, y] = point(step, d);
    brush.lineTo(x + 1e-3, y);
    brush.stroke();
    brush.restore();
  };
  const ground = (picture: HTMLCanvasElement) => {
    out.clearRect(0, 0, side, side);
    if (matte) {
      out.fillStyle = matte;
      out.fillRect(0, 0, side, side);
    }
    out.drawImage(picture, 0, 0, side, side);
  };

  return (moment: number) => {
    if (moment >= 1) {
      ground(finished);
      return;
    }
    for (; at < steps.length && steps[at].from <= moment; at++) {
      const step = steps[at];
      const length = step.along[step.along.length - 1];
      const d =
        Math.min(1, (moment - step.from) / (step.to - step.from)) * length;
      advance(step, d);
      done = d;
      if (moment < step.to) break;
      for (const [x, y] of step.spots) {
        brush.beginPath();
        brush.arc(x, y, spot, 0, 7);
        brush.fill();
      }
      done = 0;
    }
    mix.globalCompositeOperation = 'copy';
    mix.drawImage(shown, 0, 0);
    mix.globalCompositeOperation = 'source-in';
    mix.drawImage(finished, 0, 0, side, side);
    ground(paper);
    out.drawImage(layer, 0, 0);
  };
}

/** Slow start and stop, steady in between. */
const ease = (t: number) =>
  t < 0.05
    ? t * t * 10
    : t > 0.95
      ? 1 - (1 - t) ** 2 * 10
      : 0.025 + ((t - 0.05) * 0.95) / 0.9;

/**
 * Plays the finished strokes on `target`. Nothing is generated again. With `calm` the drawing
 * appears in a few still stages instead of moving.
 */
export async function replay(
  rendered: Rendered,
  target: HTMLCanvasElement,
  signal: AbortSignal,
  { seconds = 6, calm = false } = {},
) {
  const finished = await rasterize(rendered.svg, target.width);
  const show = await projector(rendered, finished, target);
  if (signal.aborted) return;
  show(0);
  await new Promise<void>((over) => {
    let start: number | undefined;
    let stage = -1;
    const tick = (now: number) => {
      start ??= now;
      const t = (now - start) / 1000 / seconds;
      if (signal.aborted || t >= 1) {
        over();
        return;
      }
      if (!calm) show(ease(t));
      else if (Math.floor(t * 5) !== stage) {
        stage = Math.floor(t * 5);
        show((stage + 1) / 5);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

// ---- Saving --------------------------------------------------------------

// High profile first, then Main and Baseline: what phones and social networks play.
const CONFIGS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'].map(
  (codec): VideoEncoderConfig => ({
    codec,
    width: FILM_SIDE,
    height: FILM_SIDE,
    bitrate: 6e6,
    framerate: FPS,
    latencyMode: 'quality',
    avc: { format: 'avc' },
  }),
);
const RECORDINGS = [
  'video/mp4;codecs=avc1.640028',
  'video/mp4;codecs=avc1.42e028',
  'video/webm;codecs=vp9',
  'video/webm',
];

export type FilmMethod =
  | { readonly extension: 'mp4'; readonly config: VideoEncoderConfig }
  | { readonly extension: 'mp4' | 'webm'; readonly type: string };

/** How this browser can save a video, or null if it cannot. */
export async function filmMethod(): Promise<FilmMethod | null> {
  if (typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined')
    for (const config of CONFIGS)
      try {
        if ((await VideoEncoder.isConfigSupported(config)).supported)
          return { extension: 'mp4', config };
      } catch {
        // This browser does not know the codec.
      }
  if (
    typeof MediaRecorder === 'undefined' ||
    !('captureStream' in HTMLCanvasElement.prototype)
  )
    return null;
  const type = RECORDINGS.find((name) => MediaRecorder.isTypeSupported(name));
  return type
    ? { type, extension: type.startsWith('video/mp4') ? 'mp4' : 'webm' }
    : null;
}

type Show = (moment: number) => void;

/** Encodes frame by frame, as fast as the device allows. */
async function encode(
  config: VideoEncoderConfig,
  show: Show,
  frame: HTMLCanvasElement,
  progress: (share: number) => void,
  signal: AbortSignal,
) {
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    fastStart: 'in-memory',
    video: {
      codec: 'avc',
      width: FILM_SIDE,
      height: FILM_SIDE,
      frameRate: FPS,
    },
  });
  const failures: DOMException[] = [];
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (error) => failures.push(error),
  });
  try {
    encoder.configure(config);
    const moving = DRAWING * FPS;
    const total = moving + HOLD * FPS;
    for (let i = 0; i < total; i++) {
      signal.throwIfAborted();
      if (failures.length) throw failures[0];
      if (i <= moving) show(i === moving ? 1 : ease(i / moving));
      const picture = new VideoFrame(frame, {
        timestamp: Math.round((i * 1e6) / FPS),
        duration: Math.round(1e6 / FPS),
      });
      encoder.encode(picture, {
        keyFrame: i % (FPS * 2) === 0 || i === moving,
      });
      picture.close();
      progress(i / total);
      // Lets the encoder catch up and the page stay responsive.
      do await new Promise((go) => setTimeout(go));
      while (encoder.encodeQueueSize > 6 && !failures.length);
    }
    await encoder.flush();
    if (failures.length) throw failures[0];
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  muxer.finalize();
  return new Blob([target.buffer], { type: 'video/mp4' });
}

/** Records the canvas in real time, for browsers without an encoder of their own. */
async function record(
  type: string,
  show: Show,
  frame: HTMLCanvasElement,
  progress: (share: number) => void,
  signal: AbortSignal,
) {
  const stream = frame.captureStream(FPS);
  const recorder = new MediaRecorder(stream, {
    mimeType: type,
    videoBitsPerSecond: 8e6,
  });
  const parts: Blob[] = [];
  recorder.ondataavailable = ({ data }) => {
    if (data.size) parts.push(data);
  };
  const ended = new Promise<void>((done, fail) => {
    recorder.onstop = () => done();
    recorder.onerror = () => fail(new Error('Recording failed'));
  });
  try {
    show(0);
    recorder.start(500);
    const start = performance.now();
    await new Promise<void>((over) => {
      const tick = () => {
        const t = (performance.now() - start) / 1000;
        if (signal.aborted || t > DRAWING + HOLD) {
          over();
          return;
        }
        show(t >= DRAWING ? 1 : ease(t / DRAWING));
        progress(t / (DRAWING + HOLD));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    recorder.stop();
    await ended;
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
  signal.throwIfAborted();
  return new Blob(parts, { type: type.split(';')[0] });
}

/** The drawing as a video that ends on the finished, scannable picture. */
export async function film(
  method: FilmMethod,
  rendered: Rendered,
  progress: (share: number) => void,
  signal: AbortSignal,
) {
  const finished = await rasterize(rendered.svg, FILM_SIDE, '#ffffff');
  if (!(await verifyExport(finished, rendered)))
    throw new Error('The last frame does not scan.');
  const { canvas } = makeCanvas(FILM_SIDE, '#ffffff');
  const show = await projector(rendered, finished, canvas, '#ffffff');
  signal.throwIfAborted();
  return 'config' in method
    ? encode(method.config, show, canvas, progress, signal)
    : record(method.type, show, canvas, progress, signal);
}
