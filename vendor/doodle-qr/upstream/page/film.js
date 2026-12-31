// A page drawing itself: the timeline, playing it on a canvas and saving it as a video.
// The finished picture is uncovered along the pen's path, so the last frame is that very picture.

const { outline } = require('../engine/common.js');
const { QUIET, penOf } = require('../engine/doodle-svg.js');
const { steps: iconSteps } = require('../engine/icon-svg.js');

const quietOf = (art) => art.quiet ?? QUIET;
const SIDE = 1200;
const FPS = 30;
const DRAWING = 7;
const HOLD = 2.5; // the video: pixels, frames a second, seconds, seconds

const square = (x, y, w) => {
  const p = [
    [x, y],
    [x + w, y],
    [x + w, y + w],
    [x, y + w],
    [x, y],
  ];
  return p
    .slice(1)
    .flatMap((b, i) =>
      Array.from({ length: 9 }, (_, k) => [p[i][0] + ((b[0] - p[i][0]) * k) / 8, p[i][1] + ((b[1] - p[i][1]) * k) / 8]),
    );
};

/** Everything the pen does, in order, each with its share of the time from 0 to 1. */
function storyboard(art) {
  return art.style === 'icons'
    ? timeline(iconSteps(art), art.loose.concat(art.bumps), 0.62)
    : timeline(doodleSteps(art), art.dots, 0.34);
}
function doodleSteps(art) {
  const n = art.size;
  const MARGIN = 0.4; // the brush is a little wider than the pen
  const finder = (x, y) => [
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
  const ring =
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
    ...art.strokes.map((s) => ({ pts: outline(s), brush: penOf(s) + MARGIN, haste: 1 })),
  ];
}
/** Gives every step its share of the time; dots come with the step that passes nearest to them. */
function timeline(steps, dots, spot) {
  const inked = steps.map((s) => s.pts);
  const spots = steps.map(() => []);
  for (const dot of dots) {
    let best = 0;
    let low = Infinity;
    inked.forEach((pts, i) =>
      pts.forEach(([x, y]) => {
        const d = Math.hypot(x - dot[0], y - dot[1]);
        if (d < low) {
          low = d;
          best = i;
        }
      }),
    );
    spots[best].push(dot);
  }
  let clock = 0;
  const timed = steps.map(({ pts, brush, haste, clip }, i) => {
    const along = [0];
    for (let k = 1; k < pts.length; k++)
      along.push(along[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    const from = clock + 0.45 / haste; // the pen moves over first
    clock = from + Math.max(0.5, along[along.length - 1]) / haste;
    return { pts, brush, clip, spot, along, from, to: clock, spots: spots[i] };
  });
  return timed.map((s) => ({ ...s, from: s.from / clock, to: s.to / clock }));
}

const canvas = (side) => Object.assign(document.createElement('canvas'), { width: side, height: side });

/** Draws the story on `target` up to any moment; moments must not go backwards. `finished` is the whole picture. */
function projector(art, finished, target) {
  const story = storyboard(art);
  const side = target.width;
  const quiet = quietOf(art);
  const unit = side / (art.size + quiet * 2);
  const shown = canvas(side);
  const brush = shown.getContext('2d');
  const layer = canvas(side);
  const mix = layer.getContext('2d');
  const out = target.getContext('2d');
  brush.setTransform(unit, 0, 0, unit, quiet * unit, quiet * unit);
  brush.lineCap = brush.lineJoin = 'round';
  let at = 0;
  let done = 0; // the step the pen is on and how far along it
  const point = ({ pts, along }, d) => {
    let k = 1;
    while (k < pts.length - 1 && along[k] < d) k++;
    const [a, b] = [pts[k - 1], pts[k] ?? pts[k - 1]];
    const t = Math.min(1, (d - along[k - 1]) / (along[k] - along[k - 1] || 1));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const advance = (step, d) => {
    brush.save();
    if (step.clip) {
      brush.beginPath();
      for (const loop of step.clip) {
        loop.forEach((p, k) => (k ? brush.lineTo(...p) : brush.moveTo(...p)));
        brush.closePath();
      }
      brush.clip('evenodd');
    }
    brush.lineWidth = step.brush;
    brush.beginPath();
    brush.moveTo(...point(step, done));
    step.pts.forEach((p, k) => {
      if (step.along[k] > done && step.along[k] < d) brush.lineTo(...p);
    });
    const [x, y] = point(step, d);
    brush.lineTo(x + 1e-3, y);
    brush.stroke();
    brush.restore();
  };
  return (moment) => {
    if (moment >= 1) {
      out.drawImage(finished, 0, 0, side, side);
      return;
    }
    for (; at < story.length && story[at].from <= moment; at++) {
      const step = story[at];
      const length = step.along[step.along.length - 1];
      const d = Math.min(1, (moment - step.from) / (step.to - step.from)) * length;
      advance(step, d);
      done = d;
      if (moment < step.to) break;
      for (const [x, y] of step.spots) {
        brush.beginPath();
        brush.arc(x, y, step.spot, 0, 7);
        brush.fill();
      }
      done = 0;
    }
    mix.globalCompositeOperation = 'copy';
    mix.drawImage(shown, 0, 0);
    mix.globalCompositeOperation = 'source-in';
    mix.drawImage(finished, 0, 0, side, side);
    out.fillStyle = '#fff';
    out.fillRect(0, 0, side, side);
    out.drawImage(layer, 0, 0);
  };
}

// Slow start and stop, steady in between.
const ease = (t) => (t < 0.05 ? t * t * 10 : t > 0.95 ? 1 - (1 - t) ** 2 * 10 : 0.025 + ((t - 0.05) * 0.95) / 0.9);

/** Plays the drawing on `target`. Resolves when it is over or `playing()` turns false. */
function play(art, finished, target, seconds, playing) {
  const show = projector(art, finished, target);
  show(0);
  return new Promise((over) => {
    let start;
    const tick = (now) => {
      start ??= now;
      const t = (now - start) / 1000 / seconds;
      if (!playing() || t >= 1) {
        over();
        return;
      }
      show(ease(t));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

// ---- Saving --------------------------------------------------------------

// High profile, level 4: what phones record and what X and iOS play. Baseline as a second choice.
const CONFIGS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'].map((codec) => ({
  codec,
  width: SIDE,
  height: SIDE,
  bitrate: 6e6,
  framerate: FPS,
  latencyMode: 'quality',
  avc: { format: 'avc' },
}));
const RECORDINGS = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];

/** How this browser can save a video: { ext, config } for an encoder, { ext, type } for a recorder, or null. */
async function method() {
  if (typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined')
    for (const config of CONFIGS) {
      try {
        if ((await VideoEncoder.isConfigSupported(config)).supported) return { ext: 'mp4', config };
      } catch {
        /* this browser does not know the codec */
      }
    }
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
  const type = RECORDINGS.find((t) => MediaRecorder.isTypeSupported(t));
  return type ? { ext: type.startsWith('video/mp4') ? 'mp4' : 'webm', type } : null;
}

/** Encodes frame by frame, as fast as the device allows. */
async function encode({ config }, show, frame, progress, wanted) {
  const { Muxer, ArrayBufferTarget } = Mp4Muxer;
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    fastStart: 'in-memory',
    video: { codec: 'avc', width: SIDE, height: SIDE, frameRate: FPS },
  });
  let failed = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      failed = e;
    },
  });
  encoder.configure(config);
  const moving = DRAWING * FPS;
  const total = moving + HOLD * FPS;
  for (let i = 0; i < total && wanted() && !failed; i++) {
    if (i <= moving) show(i === moving ? 1 : ease(i / moving));
    const picture = new VideoFrame(frame, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    encoder.encode(picture, { keyFrame: i % (FPS * 2) === 0 || i === moving });
    picture.close();
    progress(i / total);
    // Lets the encoder catch up and the page stay responsive.
    do
      await new Promise((go) => {
        setTimeout(go);
      });
    while (encoder.encodeQueueSize > 6 && !failed);
  }
  if (failed || !wanted()) {
    if (encoder.state !== 'closed') encoder.close();
    if (failed) throw failed;
    return null;
  }
  await encoder.flush();
  encoder.close();
  muxer.finalize();
  return new Blob([target.buffer], { type: 'video/mp4' });
}

/** Records the canvas in real time, for browsers without an encoder of their own. */
async function record({ type }, show, frame, progress, wanted) {
  const recorder = new MediaRecorder(frame.captureStream(FPS), { mimeType: type, videoBitsPerSecond: 8e6 });
  const parts = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size) parts.push(e.data);
  };
  const ended = new Promise((done, fail) => {
    recorder.onstop = done;
    recorder.onerror = (e) => fail(e.error);
  });
  show(0);
  recorder.start(500);
  const start = performance.now();
  await new Promise((over) => {
    const tick = () => {
      const t = (performance.now() - start) / 1000;
      if (!wanted() || t > DRAWING + HOLD) {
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
  return wanted() ? new Blob(parts, { type: type.split(';')[0] }) : null;
}

/** @returns {Promise<Blob|null>} the video, or null once it is no longer `wanted()` */
function film(how, art, finished, progress, wanted) {
  const frame = canvas(SIDE);
  const show = projector(art, finished, frame);
  return (how.config ? encode : record)(how, show, frame, progress, wanted);
}

module.exports = { SIDE, play, method, film };
