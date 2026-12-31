// Reads a finished picture back with jsQR, sharp and as a bad camera would see it.

const canvas = (side) => Object.assign(document.createElement('canvas'), { width: side, height: side });

async function raster(svg, side) {
  const url = URL.createObjectURL(
    new Blob([svg.replace('<svg ', `<svg width="${side}" height="${side}" `)], { type: 'image/svg+xml' }),
  );
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = canvas(side);
    c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, side, side);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const read = (c) =>
  jsQR(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height, {
    inversionAttempts: 'dontInvert',
  })?.data ?? null;

const scaled = (source, side) => {
  const c = canvas(side);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, side, side);
  return c;
};

/** Out of focus: every pixel averaged with its neighbours a fifth of a module away. */
function blurred(source) {
  const side = source.width;
  const c = canvas(side);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const d = side / source.modules / 5;
  [
    [0, 0],
    [d, 0],
    [-d, 0],
    [0, d],
    [0, -d],
    [d, d],
    [-d, d],
    [d, -d],
    [-d, -d],
  ].forEach(([x, y], i) => {
    ctx.globalAlpha = 1 / (i + 1);
    ctx.drawImage(source, x, y);
  });
  return c;
}

/** Few pixels per module, tilted and washed out. */
function roughCopy(source) {
  const px = Math.round(source.modules * 3);
  const small = scaled(source, px);
  const side = Math.round(px * 2.4);
  const c = canvas(side);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, 0, side, side);
  ctx.translate(side / 2, side / 2);
  ctx.rotate(0.12);
  ctx.globalAlpha = 0.75;
  ctx.drawImage(small, -px, -px, px * 2, px * 2);
  return c;
}

// Scheme and host are case-insensitive and the solver upper-cases them.
const canonical = (t) => t.replace(/^https?:\/\/[^/?#]*/i, (m) => m.toLowerCase());

/** Whether a picture of a code reads as `text` in every view, from sharp to hopeless. Pauses between views so the page keeps moving. */
async function readable(picture, modules, text) {
  const c = Object.assign(scaled(picture, modules * 10), { modules });
  const views = [
    () => c,
    () => scaled(c, modules * 5),
    () => scaled(c, Math.round(modules * 3.5)),
    () => blurred(c),
    () => roughCopy(c),
  ];
  for (const view of views) {
    const got = read(view());
    if (got === null || canonical(got) !== canonical(text)) return false;
    await new Promise((go) => {
      setTimeout(go);
    });
  }
  return true;
}
/** Whether a frame came out as the code it shows. Its drawing already passed readable(), so this only catches a bad render. */
const reads = (picture, modules, text) =>
  [10, 5].some((px) => canonical(read(scaled(picture, modules * px)) ?? '') === canonical(text));

module.exports = { canvas, raster, canonical, readable, reads };
