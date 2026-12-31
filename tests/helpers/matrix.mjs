// The compatibility matrix of one art style: every shape, three fixed seeds, real pictures.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ART_QUIET, artFrame, clearance } from '../../lib/qr-art/frame.ts';
import { scan } from '../../lib/qr-art/scan.ts';
import { renderArt } from '../../lib/qr-art/svg.ts';
import { PNG_SIZES } from '../../lib/qr-download.ts';
import { compose, LINK, LOOK, settle, SHAPES, strictScan } from './art.mjs';
import { decodeAll, rasterize } from './decode.mjs';

/** Pixels with ink between the outermost line of the code and where decoration may begin. */
export function inkInTheClear({ svg, composition, look }) {
  const frame = artFrame(look.shape, composition.geometry);
  const { step, codeX, codeY, modules, quiet } = frame;
  const clear = clearance(frame, look.shape === 'square' ? 4 : look.spacing);
  const side = 1520;
  const scale = side / 760;
  const { data } = rasterize(svg, side, '#888888');
  const blur = 1.5 / (scale * step); // the soft edge of a line, in modules
  const spill = quiet - ART_QUIET + blur; // a hand-drawn line may lean out of the code
  const near = (at, start) => {
    const column = (at / scale - start) / step;
    return column < 0 ? -column : column > modules ? column - modules : 0;
  };
  let ink = 0;
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const away = Math.max(near(x, codeX), near(y, codeY));
      if (away <= spill || away >= clear - blur) continue;
      if (data[(y * side + x) * 4] < 250) ink++;
    }
  return ink;
}

/**
 * A theme in every shape. A page that fails the strict check is replaced by the next one, as in the
 * app, and what passes has to read in another decoder too.
 */
export function testTheme(theme) {
  test(`doodle, ${theme}: every shape finds a page that scans`, async (t) => {
    const pages = [];
    for (const shape of SHAPES)
      await t.test(shape, async () => {
        const look = { ...LOOK, shape };
        let rendered = null;
        for (let i = 0; i < 5 && !rendered; i++) {
          pages[i] ??= (await compose('doodle', 1 + i, { theme }))[0];
          rendered = settle(pages[i], look);
        }
        assert.ok(rendered, 'one of five pages passes the strict check');
        for (const size of [PNG_SIZES[0], PNG_SIZES[PNG_SIZES.length - 1]])
          assert.deepEqual(
            await decodeAll(rasterize(rendered.svg, size, '#ffffff').png),
            [LINK],
            `${size} px`,
          );
        assert.equal(inkInTheClear(rendered), 0, 'light all around');
        const loose = renderArt(
          rendered.composition,
          { ...look, transparent: true },
          rendered.decor,
        );
        assert.deepEqual(
          await decodeAll(rasterize(loose.svg, 1520, '#11130f').png),
          [LINK],
          'transparent, on black',
        );
      });
  });
}

export function testMatrix(style, seeds) {
  for (const [seed, caption] of seeds)
    test(`${style}, seed ${seed}, caption "${caption}": all shapes scan`, async (t) => {
      const pages = await compose(style, seed, { caption });
      for (const shape of SHAPES)
        await t.test(shape, async () => {
          const look = { ...LOOK, shape };
          let rendered = null;
          for (const page of pages) rendered ??= settle(page, look);
          // As in the app: when nothing passes in this shape, it searches again.
          if (!rendered)
            for (const page of await compose(style, seed + 1000, { caption }))
              rendered ??= settle(page, look);
          assert.ok(rendered, 'passes the strict check');

          // The smallest and the largest PNG, drawn from the SVG by a renderer without a browser.
          for (const size of [PNG_SIZES[0], PNG_SIZES[PNG_SIZES.length - 1]]) {
            const picture = rasterize(rendered.svg, size, '#ffffff');
            assert.deepEqual(
              await decodeAll(picture.png),
              [LINK],
              `${size} px`,
            );
          }
          assert.ok(
            scan({
              pixels: rasterize(rendered.svg, 1520, '#ffffff'),
              payload: LINK,
              span: rendered.span,
              mode: 'plain',
            }).ok,
          );
          assert.equal(inkInTheClear(rendered), 0, 'light all around');

          // Transparent: the code brings its own light ground, so any wall will do.
          const loose = renderArt(
            rendered.composition,
            { ...look, transparent: true },
            rendered.decor,
          );
          const dark = rasterize(loose.svg, 1520, '#11130f');
          assert.deepEqual(await decodeAll(dark.png), [LINK], 'on black');
          assert.equal(inkInTheClear(loose), 0);

          // Other colors: the same drawing, still readable.
          const blue = renderArt(
            rendered.composition,
            { ...look, ink: '#153e75', paper: '#f4f1e8' },
            rendered.decor,
          );
          assert.ok(strictScan(blue).ok);

          for (const { svg } of [rendered, loose, blue]) {
            assert.doesNotMatch(
              svg,
              /<(?:script|style|image|text|use|foreignObject)|href|url\(|\son\w+=/,
            );
            assert.ok(!svg.includes('example.com'), 'no content in the file');
            assert.ok(!caption || !svg.includes(caption));
          }
        });
    });
}
