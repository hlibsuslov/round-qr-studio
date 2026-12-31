// Writes logo.png, favicon.png, apple-touch-icon.png and favicon.ico from the two SVG drawings.
//
//   node scripts/build-brand.mjs
//
// logo.svg is drawn on 24 units and favicon.svg on 16, so that every edge of the squares falls on a
// whole pixel at the sizes below. og.png is not made here: its text needs a browser and a web font.
import { readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const out = new URL('../public/', import.meta.url);
const ink = '#11130f';
const lime = '#dff86a';
const white = '#ffffff';

/** Each drawing is two paths, the disc and its module. */
const read = (name, units) => ({
  paths: readFileSync(new URL(name, out), 'utf8').match(/<path[^>]*>/g),
  units,
});
const mark = read('logo.svg', 24);
const small = read('favicon.svg', 16);

/** The drawing centred on a tile; `scale` is the number of pixels in one of its units. */
function tile({ paths, units }, look) {
  const { size, scale, radius, paper = white, disc = ink, module = ink } = look;
  const from = (size - units * scale) / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <rect width="${size}" height="${size}" rx="${radius}" fill="${paper}"/>
    <g transform="translate(${from} ${from}) scale(${scale})">
      <g fill="${disc}">${paths[0]}</g><g fill="${module}">${paths[1]}</g>
    </g>
  </svg>`;
  return new Resvg(svg).render().asPng();
}

/** An ICO file is a directory of 16-byte entries followed by the pictures, here PNG. */
function ico(sizes, render) {
  const pictures = sizes.map(render);
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  pictures.forEach((picture, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(sizes[i], at);
    head.writeUInt8(sizes[i], at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(picture.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += picture.length;
  });
  return Buffer.concat([head, ...pictures]);
}

const save = (name, data) => writeFileSync(new URL(name, out), data);

save('logo.png', tile(mark, { size: 512, scale: 16, radius: 96 }));
save('favicon.png', tile(mark, { size: 192, scale: 7, radius: 36 }));
save(
  'apple-touch-icon.png',
  tile(mark, {
    size: 180,
    scale: 5,
    radius: 0,
    paper: ink,
    disc: white,
    module: lime,
  }),
);
save(
  'favicon.ico',
  ico([16, 32, 48], (size) =>
    tile(small, { size, scale: size / 16, radius: (size / 16) * 3 }),
  ),
);
