import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as studio from '../vendor/doodle-qr/index.js';
import { doodleToSvg, iconsToSvg } from '../vendor/doodle-qr/render.js';
import { capacity } from '../lib/qr-art/search.ts';
import { STYLE_BYTES } from '../lib/studio/presets.ts';
import { compose, LINK } from './helpers/art.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const original = createRequire(import.meta.url);
const engine = (file) =>
  original(`../vendor/doodle-qr/upstream/engine/${file}`);
const plain = (value) => JSON.parse(JSON.stringify(value));

test('generated modules and licence notices are up to date', () => {
  for (const script of ['sync-doodle-qr.mjs', 'build-notices.mjs'])
    execFileSync(process.execPath, [`scripts/${script}`, '--check'], {
      cwd: root,
      stdio: 'pipe',
    });
});

// Plain text is not touched by the patch for exact links, so the results must be identical.
test('Doodle pages equal those of the original engine', () => {
  const page = engine('doodle-page.js');
  const { toSVG } = engine('doodle-svg.js');
  for (const [text, message, version] of [
    ['Hello, world', 'hi', 2],
    ['Привіт', '', 3],
  ]) {
    const job = { text, message, version, seed: 11 };
    const [theirs, ours] = [page, studio].map((source) => {
      const draft = source.begin(job);
      for (let i = 0; i < 12; i++) source.improve(draft, i < 6 ? 4 : 0);
      return source.finish(draft);
    });
    assert.deepEqual(plain(ours), plain(theirs));
    assert.equal(doodleToSvg(ours, '#11130f'), toSVG(theirs, '#11130f'));
  }
});

test('Icons pages equal those of the original engine', () => {
  const page = engine('icon-page.js');
  const { toSVG } = engine('icon-svg.js');
  const [theirs, ours] = [page, studio].map((source) => {
    for (let seed = 1; ; seed++) {
      const draft = source.draft('Hello, world', 'hello', seed);
      if (draft) return source.complete(draft);
    }
  });
  assert.deepEqual(plain(ours), plain(theirs));
  assert.equal(iconsToSvg(ours, '#11130f'), toSVG(theirs, '#11130f'));
});

test('links are encoded letter by letter, in every step of the solver', () => {
  const bits = (text) => studio.encode(text).join('');
  const link = 'https://Example.com/AbC?x=Y#Top';
  assert.notEqual(bits(link), bits('https://example.com/AbC?x=Y#Top'));
  const bytes = new TextEncoder().encode(link);
  assert.ok(
    bits(link).includes(
      [...bytes].map((byte) => byte.toString(2).padStart(8, '0')).join(''),
    ),
  );
});

test('a seed and a number of steps always give the same page', async () => {
  const [first, , second] = [
    await compose('icons', 5, { caption: 'hello' }),
    // Another job in between must not leave traces.
    await compose('icons', 6, { payload: 'something else' }),
    await compose('icons', 5, { caption: 'hello' }),
  ];
  assert.deepEqual(first, second);
});

test('correction never exceeds what upstream allows itself', async () => {
  for (const [style, seed] of [
    ['doodle', 2],
    ['icons', 5],
  ])
    for (const { correction } of await compose(style, seed, {
      payload: LINK,
    })) {
      assert.equal(correction.level, 'L');
      assert.ok(correction.spent < correction.repairable);
    }
});

test('capacity follows the engine, to the byte', () => {
  const longest = (style) => {
    let length = 0;
    while (capacity(style, 'a'.repeat(length + 1), '').ok) length++;
    return length;
  };
  const [doodle, icons] = [longest('doodle'), longest('icons')];
  // Byte mode at level L: version 5 holds 106 bytes. Both ends are checked against fits().
  assert.ok(studio.fits('a'.repeat(doodle), 5));
  assert.ok(!studio.fits('a'.repeat(doodle + 1), 5));
  assert.equal(doodle, STYLE_BYTES.doodle);
  assert.equal(icons, STYLE_BYTES.icons);
  assert.notEqual(studio.versionFor('a'.repeat(icons)), null);
  assert.equal(studio.versionFor('a'.repeat(icons + 1)), null);
  // Two bytes per Cyrillic letter, four per emoji.
  assert.ok(capacity('doodle', 'ї'.repeat(53), '').ok);
  assert.ok(!capacity('doodle', 'ї'.repeat(54), '').ok);
  assert.ok(capacity('doodle', '🎉'.repeat(26), '').ok);
  assert.ok(!capacity('doodle', '🎉'.repeat(27), '').ok);
  assert.deepEqual(capacity('icons', LINK, 'word '.repeat(8).trim()), {
    ok: false,
    reason: 'caption',
  });
});
