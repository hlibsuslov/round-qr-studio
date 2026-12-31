import assert from 'node:assert/strict';
import test from 'node:test';
import { checkCaption, readCaption } from '../lib/qr-art/caption.ts';
import { decorate, insideSilhouette } from '../lib/qr-art/decor.ts';
import {
  ART_LAYOUTS,
  ART_QUIET,
  ART_SPACING,
  artFrame,
  clearance,
} from '../lib/qr-art/frame.ts';
import { accentFor, checkPalette } from '../lib/qr-art/palette.ts';
import { scan } from '../lib/qr-art/scan.ts';
import { contrastRatio } from '../lib/color-contrast.ts';
import { fileName } from '../lib/qr-download.ts';
import { INITIAL_DESIGN, PRESETS } from '../lib/studio/presets.ts';
import { GLYPHS, parse, penOf } from '../vendor/doodle-qr/render.js';
import { compose, LINK, LOOK, SHAPES, strictScan } from './helpers/art.mjs';
import { decodeAll, rasterize } from './helpers/decode.mjs';
import { renderArt } from '../lib/qr-art/svg.ts';

const problem = (code) => (error) => error.code === code && !!error.message;

test('the pen writes Cyrillic and names what it cannot write', () => {
  const alphabet =
    'абвгґдеёєжзиіїйклмнопрстуфхцчшщъыьэюяАБВГҐДЕЁЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
  assert.equal(checkCaption(alphabet.slice(0, 37)), alphabet.slice(0, 37));
  assert.deepEqual(readCaption(alphabet).unsupported, []);
  for (const letter of alphabet) {
    const strokes = parse(GLYPHS[letter]);
    assert.ok(strokes.length > 0, letter);
    for (const { pts } of strokes)
      for (const [x, y] of pts)
        // Neighbouring lines and drawings start where the Latin letters end.
        assert.ok(
          x > -0.6 && x < 3.4 && y > -2 && y < 3.4,
          `${letter} ${x} ${y}`,
        );
  }
  // Letters that differ must look different.
  const drawn = Array.from('ЁЕЄЭІЇИЙҐГ', (letter) => GLYPHS[letter]);
  assert.equal(new Set(drawn).size, drawn.length);

  // Typed with a combining accent, it is still one letter.
  assert.equal(checkCaption('и\u0306'), 'й');
  assert.equal(checkCaption(' “hello” — it’s  me… '), '"hello" - it\'s me...');
  assert.deepEqual(readCaption('hi 漢 🎉 ñ').unsupported, ['漢', '🎉', 'ñ']);
  assert.throws(
    () => checkCaption('hi 漢'),
    (error) => {
      assert.match(error.message, /漢/);
      return problem('caption')(error);
    },
  );
  assert.throws(() => checkCaption('a'.repeat(45)), problem('caption'));
});

test('the protected square lies inside every silhouette and its margin counts once', () => {
  for (const shape of SHAPES) {
    const { x, y, size } = ART_LAYOUTS[shape];
    if (shape !== 'square')
      for (const [px, py] of [
        [x, y],
        [x + size, y],
        [x, y + size],
        [x + size, y + size],
      ])
        assert.ok(insideSilhouette(shape, px, py, 0), `${shape} ${px},${py}`);
    const frame = artFrame(shape, { size: 33, strokes: [], style: 'doodle' });
    assert.equal(frame.quiet, ART_QUIET);
    assert.ok(Math.abs(frame.step * (33 + 8) - size) < 1e-9);
    assert.ok(Math.abs(frame.codeX - x - 4 * frame.step) < 1e-9);
  }
});

/** Centers of 1:1:3:1:1 patterns that a scanner could take for a corner of a code. */
function finders({ data, width }) {
  const dark = (x, y) =>
    x >= 0 &&
    y >= 0 &&
    x < width &&
    y < width &&
    data[(y * width + x) * 4] < 128;
  /** The five runs through a dark point along one axis, or null. */
  const crossing = (x, y, dx, dy) => {
    const run = (px, py, step, ink) => {
      let n = 0;
      while (
        dark(px + dx * step * n, py + dy * step * n) === ink &&
        n < width / 4
      )
        n++;
      return n;
    };
    const sides = [-1, 1].map((step) => {
      const core = run(x, y, step, true);
      const gap = run(x + dx * step * core, y + dy * step * core, step, false);
      const at = core + gap;
      return [
        core,
        gap,
        run(x + dx * step * at, y + dy * step * at, step, true),
      ];
    });
    const core = sides[0][0] + sides[1][0] - 1;
    const runs = [sides[0][2], sides[0][1], core, sides[1][1], sides[1][2]];
    const unit = runs.reduce((sum, n) => sum + n, 0) / 7;
    return unit > 2 &&
      runs.every((n, i) => {
        const want = i === 2 ? 3 : 1;
        return Math.abs(n - want * unit) < (want * unit) / 2;
      })
      ? { at: x * dx + y * dy + (sides[1][0] - sides[0][0]) / 2, unit }
      : null;
  };
  const centers = [];
  for (let y = 0; y < width; y += 2)
    for (let x = 0; x < width; x++) {
      if (!dark(x, y) || dark(x - 1, y)) continue;
      const across = crossing(x, y, 1, 0);
      if (!across) continue;
      const cx = Math.round(across.at);
      const down = crossing(cx, y, 0, 1);
      if (down && Math.abs(down.unit - across.unit) < across.unit * 0.4)
        centers.push([cx, Math.round(down.at)]);
    }
  return centers;
}

test('decoration is repeatable, stays out of the code and hardly ever looks like a finder', () => {
  const geometry = { size: 33, strokes: [], style: 'doodle' };
  let strokes = 0;
  let pictures = 0;
  const lookalikes = [];
  for (const style of ['doodle', 'icons'])
    for (const shape of SHAPES.filter((one) => one !== 'square')) {
      const frame = artFrame(shape, geometry);
      const { step, codeX, codeY, modules } = frame;
      const clear = clearance(frame, ART_SPACING);
      for (const seed of [1, 2, 3, 4]) {
        const decor = decorate(style, shape, frame, seed, 'full');
        assert.deepEqual(decorate(style, shape, frame, seed, 'full'), decor);
        assert.ok(
          decorate(style, shape, frame, seed, 'light').length < decor.length,
        );
        strokes += decor.length;
        let paths = '';
        for (const stroke of decor) {
          const half = penOf(stroke) / 2;
          for (const [x, y] of stroke.pts) {
            const away = Math.max(-x, x - modules, -y, y - modules);
            assert.ok(away - half >= clear, `${style} ${shape} ${seed}`);
            assert.ok(
              insideSilhouette(
                shape,
                codeX + x * step,
                codeY + y * step,
                half * step,
              ),
            );
          }
          paths += `<path fill="none" stroke="#000" stroke-linecap="round" stroke-width="${half * 2}" d="M${stroke.pts.map(([x, y]) => `${x} ${y}`).join('L')}${stroke.pts.length === 1 ? 'h.01' : ''}"/>`;
        }
        const picture = rasterize(
          `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="760" viewBox="0 0 760 760"><g transform="translate(${codeX} ${codeY}) scale(${step})">${paths}</g></svg>`,
          1520,
          '#ffffff',
        );
        pictures++;
        if (finders(picture).length)
          lookalikes.push(`${style} ${shape} ${seed}`);
      }
      assert.deepEqual(decorate(style, shape, frame, 1, 'none'), []);
    }
  // Two neighbours can form one by chance. A scanner needs three, and the scan check has the last word.
  assert.ok(
    lookalikes.length <= pictures * 0.05,
    `${lookalikes.length} of ${pictures}: ${lookalikes.join(', ')}`,
  );
  assert.ok(strokes > 500, 'there is decoration to speak of');
});

test('palettes that cannot scan are refused before any search', () => {
  assert.throws(
    () => checkPalette({ ...LOOK, ink: '#ffffff', paper: '#11130f' }, 'doodle'),
    problem('palette'),
  );
  assert.throws(
    () => checkPalette({ ...LOOK, ink: '#777777' }, 'doodle'),
    problem('palette'),
  );
  assert.throws(
    () => checkPalette({ ...LOOK, accent: '#333333' }, 'icons'),
    problem('palette'),
  );
  // Doodle has no fill, so a color left over from Icons does not matter.
  checkPalette({ ...LOOK, accent: '#333333' }, 'doodle');
  for (const ink of ['#11130f', '#173c2b', '#153e75', '#5b21b6', '#9f1239']) {
    const look = { ...LOOK, ink };
    checkPalette(look, 'icons');
    assert.ok(contrastRatio(accentFor(look), ink) >= 4.5, ink);
  }
});

test('the scan check notices one wrong letter and damage', async () => {
  const [page] = await compose('icons', 5, { caption: 'hello' });
  const rendered = renderArt(page, LOOK, 'none');
  assert.ok(strictScan(rendered).ok);
  const pixels = rasterize(rendered.svg, 1024, '#ffffff');
  const ask = (payload) =>
    scan({ pixels, payload, span: rendered.span, mode: 'plain' }).ok;
  assert.ok(ask(LINK));
  assert.ok(!ask(LINK.replace('AbC', 'abc')), 'case matters');
  assert.ok(!ask(LINK.toUpperCase()));
  const damaged = rendered.svg.replace(
    '</svg>',
    '<rect x="300" y="300" width="160" height="160" fill="#11130f"/></svg>',
  );
  assert.ok(!strictScan({ ...rendered, svg: damaged }).ok);
  assert.deepEqual(await decodeAll(pixels.png), [LINK]);
  assert.ok(finders(pixels).length >= 3, 'the detector used above does detect');
});

test('presets change the design only, and file names reveal nothing', () => {
  for (const { design } of PRESETS)
    for (const key of Object.keys(design))
      assert.ok(key in INITIAL_DESIGN, key);
  assert.equal(INITIAL_DESIGN.style, 'classic');
  const rendered = (style, look) => ({
    look: { ...LOOK, ...look },
    composition: { style, payload: 'secret', caption: 'secret' },
  });
  assert.equal(
    fileName(rendered('classic', { shape: 'circle' }), 'wifi'),
    'circle-wifi-qr',
  );
  assert.equal(
    fileName(rendered('icons', { transparent: true }), 'contact'),
    'square-icons-contact-qr-transparent',
  );
});
