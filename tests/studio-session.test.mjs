import assert from 'node:assert/strict';
import test from 'node:test';
import { StudioProblem } from '../lib/qr-art/types.ts';
import { StudioSession } from '../lib/studio/session.ts';
import { LOOK } from './helpers/art.mjs';

/** A session whose searches end when the test says so. */
function setup({ passes = () => true, patience = 5000 } = {}) {
  const searches = [];
  let seed = 0;
  let renders = 0;
  const session = new StudioSession({
    timing: { typing: 5, composing: 5, looking: 1, patience },
    nextSeed: () => ++seed,
    verify: async (rendered) => ({ ok: passes(rendered) }),
    loadAdapter: async (style) => ({
      style,
      check({ caption }) {
        if (style !== 'classic' && caption.includes('漢'))
          throw new StudioProblem('caption', 'No such letter', ['caption']);
      },
      compose: (request, signal) =>
        new Promise((resolve, reject) => {
          const page = {
            ...request,
            id: `${style}${request.seed}`,
            modules: 33,
          };
          const search = {
            request,
            signal,
            finish: (pages = [page]) => resolve(pages),
            crash: reject,
          };
          searches.push(search);
          if (style === 'classic') search.finish();
        }),
      render: (composition, look, decor) => {
        renders++;
        return {
          composition,
          look,
          decor,
          span: 50,
          svg: `${composition.id} ${look.shape} ${look.ink} ${decor}`,
        };
      },
    }),
  });
  const input = {
    payload: 'A',
    style: 'doodle',
    caption: '',
    theme: 'original',
    look: LOOK,
    waiting: false,
  };
  const until = async (check) => {
    for (let i = 0; i < 400; i++) {
      if (check()) return;
      await new Promise((done) => setTimeout(done, 2));
    }
    assert.fail(`never happened; phase ${session.getSnapshot().phase}`);
  };
  return {
    session,
    input,
    searches,
    until,
    now: () => session.getSnapshot(),
    renders: () => renders,
    phase: (name) => until(() => session.getSnapshot().phase === name),
    /** One step back, until the picture is there. */
    async back() {
      const { result } = session.getSnapshot();
      session.back();
      await until(
        () =>
          session.getSnapshot().phase === 'ready' &&
          session.getSnapshot().result !== result,
      );
    },
    /** Waits for search number `n` and lets it find something. */
    async find(n, pages) {
      await until(() => searches.length === n);
      searches[n - 1].finish(pages);
      await until(() => session.getSnapshot().phase !== 'searching');
    },
  };
}

test('typing waits for a pause, and only the last text is searched', async () => {
  const { session, input, searches, now, find, phase } = setup();
  for (const payload of ['h', 'he', 'hel'])
    session.update({ ...input, payload });
  assert.equal(now().phase, 'waiting');
  await find(1);
  await phase('ready');
  assert.deepEqual(
    searches.map(({ request }) => request.payload),
    ['hel'],
  );
  assert.ok(now().exportable);
  assert.equal(now().scan, 'verified');
});

test('a late answer for old content is ignored', async () => {
  const { session, input, searches, now, until, phase } = setup();
  session.update(input);
  await until(() => searches.length === 1);
  session.update({ ...input, payload: 'B' });
  assert.ok(searches[0].signal.aborted, 'the old search was told to stop');
  await until(() => searches.length === 2);
  searches[1].finish();
  await phase('ready');
  searches[0].finish();
  await new Promise((done) => setTimeout(done, 10));
  assert.equal(now().result.composition.payload, 'B');
});

test('nothing old can be saved while something new is on its way', async () => {
  const { session, input, now, find, until, searches } = setup();
  session.update(input);
  await find(1);
  session.update({ ...input, payload: 'B' });
  assert.ok(now().stale && !now().exportable);
  await until(() => searches.length === 2);
  assert.ok(now().stale && !now().exportable);
  session.update({ ...input, payload: '' });
  assert.equal(now().result, null);
  assert.ok(!now().exportable);
});

test('Shuffle makes new compositions, Back returns the exact old one', async () => {
  const { session, input, now, find, back, searches } = setup();
  session.update(input);
  await find(1);
  const first = now().result;
  assert.ok(!now().canBack);
  session.shuffle();
  await find(2);
  const second = now().result;
  session.shuffle();
  await find(3);
  assert.notEqual(now().result.svg, second.svg);
  await back();
  assert.equal(now().result, second);
  await back();
  assert.equal(now().result, first);
  assert.ok(!now().canBack);
  assert.equal(searches.length, 3, 'Back never searches');
});

test('a theme is a new composition for Doodle only, and Back returns to the old one', async () => {
  const { session, input, now, find, phase, back, searches } = setup();
  session.update(input);
  await find(1);
  const first = now().result;
  session.update({ ...input, theme: 'crypto' });
  await find(2);
  assert.equal(searches[1].request.theme, 'crypto');
  assert.equal(now().result.composition.theme, 'crypto');
  const composition = first.composition;
  await back();
  assert.equal(now().result, first);
  assert.equal(now().result.composition, composition);
  // What Back returned is passed in again by the page, which must not start anything.
  session.update({ ...input, theme: composition.theme });
  assert.equal(now().phase, 'ready');
  session.update({ ...input, style: 'icons' });
  await find(3);
  session.update({ ...input, style: 'icons', theme: 'school' });
  await phase('ready');
  assert.equal(searches.length, 3);
});

test('history is short, per style, and gone with the content', async () => {
  const { session, input, now, find, phase, back } = setup();
  session.update(input);
  for (let n = 1; n <= 12; n++) {
    await find(n);
    if (n < 12) session.shuffle();
  }
  let steps = 0;
  while (now().canBack) {
    await back();
    steps++;
  }
  assert.equal(steps, 7);
  session.update({ ...input, style: 'icons' });
  await find(13);
  assert.ok(!now().canBack);
  session.update(input);
  await phase('ready');
  assert.equal(now().result.composition.style, 'doodle', 'kept meanwhile');
  session.update({ ...input, payload: 'B' });
  await find(14);
  assert.ok(!now().canBack);
  session.update(input);
  await find(15);
  assert.equal(now().result.composition.seed, 15, 'A was searched again');
  assert.ok(!now().canBack);
});

test('color and shape do not search again', async () => {
  const { session, input, now, find, phase, until, searches } = setup();
  session.update(input);
  await find(1);
  const { composition } = now().result;
  session.update({ ...input, look: { ...LOOK, ink: '#153e75' } });
  assert.ok(!now().exportable);
  await phase('ready');
  assert.equal(now().result.composition, composition);
  assert.match(now().result.svg, /#153e75/);
  // Settings that only Classic uses change nothing at all.
  const before = now();
  session.update({
    ...input,
    look: { ...LOOK, ink: '#153e75', dotStyle: 'square' },
  });
  await new Promise((done) => setTimeout(done, 10));
  assert.equal(now().result, before.result);
  assert.equal(searches.length, 1);
  // A change in the middle of a search is applied to what it finds.
  session.shuffle();
  await until(() => searches.length === 2);
  session.update({ ...input, look: { ...LOOK, shape: 'circle' } });
  searches[1].finish();
  await phase('ready');
  assert.match(now().result.svg, /^doodle2 circle #11130f/);
  assert.equal(searches.length, 2);
});

test('decoration thins out before a composition is given up, then the search repeats', async () => {
  const seen = [];
  const { session, input, now, searches, until, phase } = setup({
    passes: ({ svg }) => {
      seen.push(svg.split(' ').at(-1));
      return svg.startsWith('doodle2') && svg.endsWith('light');
    },
  });
  session.update({ ...input, look: { ...LOOK, shape: 'circle' } });
  for (const n of [1, 2]) {
    await until(() => searches.length === n);
    searches[n - 1].finish();
  }
  await phase('ready');
  assert.deepEqual(seen, ['full', 'light', 'none', 'full', 'light']);
  assert.equal(now().result.composition.seed, 2);
});

test('an unreadable result is never offered, and the mode never changes by itself', async () => {
  const { session, input, now, searches, until, phase } = setup({
    passes: () => false,
  });
  session.update({ ...input, look: { ...LOOK, shape: 'triangle' } });
  for (const n of [1, 2, 3, 4, 5]) {
    await until(() => searches.length === n);
    searches[n - 1].finish();
  }
  await phase('problem');
  assert.equal(searches.length, 5);
  assert.equal(now().problem.code, 'no-scan');
  assert.deepEqual(now().problem.remedies, ['retry', 'square', 'classic']);
  assert.ok(!now().exportable);
  assert.equal(now().result, null);
});

test('Stop ends a search; the last good composition comes back', async () => {
  const { session, input, now, find, phase, until, searches } = setup();
  session.update(input);
  await until(() => searches.length === 1);
  session.cancel();
  assert.ok(searches[0].signal.aborted);
  assert.equal(now().problem.code, 'cancelled');
  session.retry();
  await find(2);
  const good = now().result;
  session.shuffle();
  await until(() => searches.length === 3);
  session.cancel();
  assert.ok(searches[2].signal.aborted);
  await phase('ready');
  assert.equal(now().result, good);
});

test('a search that hangs times out and offers a way on', async () => {
  const { session, input, now, phase, searches } = setup({ patience: 20 });
  session.update(input);
  await phase('problem');
  assert.equal(now().problem.code, 'timeout');
  assert.deepEqual(now().problem.remedies, ['retry', 'square', 'classic']);
  assert.ok(searches[0].signal.aborted);
});

test('a crash becomes a message, and a caption problem names the caption', async () => {
  const { session, input, now, phase, until, searches } = setup();
  session.update(input);
  await until(() => searches.length === 1);
  searches[0].crash(new Error('secret A'));
  await phase('problem');
  assert.equal(now().problem.code, 'failed');
  assert.doesNotMatch(now().problem.message, /secret/);
  session.update({ ...input, caption: '漢' });
  await until(() => now().problem?.code === 'caption');
  assert.equal(searches.length, 1, 'no time was spent on it');
});

test('Classic can be saved at once and gets its verdict later', async () => {
  const { session, input, now, until } = setup({ passes: () => false });
  const seen = [];
  session.subscribe(() => seen.push(`${now().phase} ${now().scan}`));
  session.update({ ...input, style: 'classic', caption: '漢' });
  await until(() => now().scan === 'unverified');
  assert.ok(now().exportable);
  assert.ok(seen.includes('ready pending'));
  assert.ok(!now().canShuffle && !now().canBack);
});

test('a disposed session forgets everything', async () => {
  const { session, input, now, find } = setup();
  session.update(input);
  await find(1);
  session.dispose();
  assert.equal(now().result, null);
  assert.equal(session.back(), null);
});

test('Shuffle uses what the last search found and looks ahead when that runs out', async () => {
  const { session, input, searches, now, find, phase, until } = setup();
  const pages = (name) =>
    [1, 2, 3].map((n) => ({ ...input, id: `${name}${n}`, modules: 33 }));
  const next = async () => {
    const { result } = now();
    session.shuffle();
    await until(() => now().phase === 'ready' && now().result !== result);
    return now().result.composition.id;
  };
  session.update(input);
  await find(1, pages('a'));
  await phase('ready');
  assert.equal(await next(), 'a2');
  assert.equal(searches.length, 1, 'no search was needed');
  assert.equal(await next(), 'a3');
  assert.equal(searches.length, 2, 'the next one is prepared');
  assert.ok(now().exportable, 'while the picture on show stays usable');

  // Asked before it is ready: wait for the same search instead of starting over.
  session.shuffle();
  await phase('searching');
  searches[1].finish(pages('b'));
  await phase('ready');
  assert.equal(now().result.composition.id, 'b1');
  assert.equal(searches.length, 2);

  // Other content: nothing of the old may turn up again.
  await next();
  await next();
  assert.equal(searches.length, 3);
  session.update({ ...input, payload: 'B' });
  assert.ok(searches[2].signal.aborted);
  searches[2].finish(pages('c'));
  await find(4);
  await phase('ready');
  assert.equal(now().result.composition.payload, 'B');
});

test('spares are for the same input only, and Stop ends the search ahead', async () => {
  const { session, input, searches, now, find, phase, until } = setup();
  const pages = [1, 2].map((n) => ({ ...input, id: `a${n}`, modules: 33 }));
  session.update(input);
  await find(1, pages);
  await phase('ready');
  session.update({ ...input, theme: 'crypto' });
  await find(2);
  await phase('ready');
  assert.equal(now().result.composition.theme, 'crypto');

  session.update(input);
  await find(3, pages);
  await phase('ready');
  session.shuffle();
  await until(() => now().result.composition.id === 'a2');
  await phase('ready');
  assert.equal(searches.length, 4);
  session.shuffle();
  await phase('searching');
  session.cancel();
  assert.ok(searches[3].signal.aborted);
  await phase('ready');
  assert.equal(now().result.composition.id, 'a2', 'the last one is back');
});
