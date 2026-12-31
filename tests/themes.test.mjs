// Every drawing of every theme keeps to the rules that can be measured.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { decorate } from '../lib/qr-art/decor.ts';
import { doodleSet, OWN } from '../lib/qr-art/themes/index.ts';
import { THEMES } from '../lib/qr-art/themes/names.ts';
import { DOODLES, MINIS } from '../vendor/doodle-qr/render.js';
import { lint } from '../scripts/doodles/lint.mjs';
import { GLYPHS } from '../vendor/doodle-qr/esm/ink.js';
import { looksOf } from '../scripts/doodles/look.mjs';

/** Sparse brackets and dense nets of lines: outside the limits on purpose. */
const KEPT = new Set([
  'web3 code-1',
  'web3 code-2',
  'web3 atom',
  'web3 blocks',
]);

test('the original theme is the library of the engine itself', () => {
  const { doodles, minis } = doodleSet('original');
  assert.equal(doodles, DOODLES);
  assert.equal(minis, MINIS);
});

for (const { id } of THEMES.slice(1))
  test(`${id}: enough drawings, and none breaks a rule`, () => {
    const { doodles, minis, rings } = doodleSet(id);
    assert.ok(Object.keys(doodles).length >= 32, 'big drawings');
    assert.ok(Object.keys(minis).length >= 12, 'small drawings');
    for (const { id: name, look, kind } of looksOf(OWN[id])) {
      const { errors } = lint({ look, kind });
      if (!KEPT.has(`${id} ${name}`)) assert.deepEqual(errors, [], name);
    }
    for (const ring of rings)
      assert.ok(doodles[ring] ?? minis[ring], `no drawing "${ring}"`);
    for (const { say } of Object.values(doodles))
      for (const letter of (say ?? '').replaceAll(' ', ''))
        assert.ok(GLYPHS[letter], `the pen cannot write "${say}"`);
    assert.ok(
      existsSync(new URL(`../public/styles/theme-${id}.svg`, import.meta.url)),
    );
  });

test('decoration comes from the theme of the code', () => {
  const frame = { step: 10, codeX: 215, codeY: 215, quiet: 4, modules: 33 };
  const around = (theme) =>
    JSON.stringify(decorate('doodle', 'circle', frame, 5, 'full', theme));
  assert.equal(around('original'), around(undefined));
  assert.notEqual(around('crypto'), around('original'));
  assert.notEqual(around('crypto'), around('school'));
});
