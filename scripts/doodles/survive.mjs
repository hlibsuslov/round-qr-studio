// Puts drawings into real pages and cuts them out again, to see what a code leaves of them.
//
// Every drawing gets pages of its own: the engine is offered copies of this one drawing and the usual
// small ones (a small drawing competes with the usual big ones instead) and searches as it always does.
// How many copies a page ends up with says how easily the drawing fits a code; the lost lines and
// loose dots of a copy show what it will look like there. The originals are the yardstick for both.
//
// The same drawing gives the same pages, so results are kept in the cache folder until the engine changes.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isMainThread,
  parentPort,
  Worker,
  workerData,
} from 'node:worker_threads';
import {
  begin,
  finish,
  forget,
  improve,
  libraryOf,
} from '../../vendor/doodle-qr/index.js';
import { DOODLES, MINIS } from '../../vendor/doodle-qr/render.js';
import { CACHE } from './models.mjs';

const TEXT = 'https://example.com/abc';
const NAME = 'candidate';
const COPIES = 40; // the engine uses a big drawing once per page, but these pass as different ones
const DUST = 0.95; // a loose dot this close to a drawing's own line looks like part of it

const sha = (value) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 24);
const ENGINE = sha(
  ['doodle-page', 'fit', 'place', 'shape', 'qr', 'ink'].map((name) =>
    readFileSync(
      new URL(`../../vendor/doodle-qr/esm/${name}.js`, import.meta.url),
      'utf8',
    ),
  ),
);
const reach = (strokes, [x, y]) =>
  Math.min(
    ...strokes.flatMap(({ pts }) =>
      pts.map(([u, v]) => Math.hypot(u - x, v - y)),
    ),
  );

function trial(library, seed, steps) {
  forget();
  const version = 3 + (seed % 3);
  const draft = begin({ text: TEXT, message: '', version, seed, library });
  for (let i = 0; i < steps; i++) improve(draft, 6 * (1 - i / steps));
  const page = finish(draft);
  return draft.page.drawings.flatMap(({ name }, group) => {
    if (!name.startsWith(NAME)) return [];
    const strokes = page.strokes.filter((s) => s.group === group);
    const lines = strokes.filter((s) => s.kind === 'art');
    if (!lines.length) return [];
    const long = (list) => list.reduce((a, { pts }) => a + pts.length, 0);
    return [
      {
        strokes,
        dots: page.dots.filter((at) => reach(lines, at) < DUST),
        bites: page.bites.filter((cell) => reach(lines, cell) < DUST),
        lines: long(lines),
        score: page.score,
      },
    ];
  });
}

function examine({ look, kind }, { pages, steps }) {
  const alone = Object.fromEntries(
    Array.from({ length: COPIES }, (_, i) => [
      NAME + i,
      kind === 'mini' ? [look] : { looks: [look] },
    ]),
  );
  const library = libraryOf(
    kind === 'mini'
      ? { doodles: DOODLES, minis: alone }
      : { doodles: alone, minis: MINIS },
  );
  const found = [];
  for (let seed = 1; seed <= pages; seed++) {
    found.push(...trial(library, seed * 7919, steps));
  }
  return {
    fits: found.length / pages,
    found: found.toSorted((a, b) => b.lines - a.lines),
  };
}

/**
 * @returns {Promise<{fits: number, art: object|null, all: object[]}[]>} for each entry how many copies
 *   a page takes, a typical one (the middle, from the least to the most damaged) and all of them
 */
export async function survive(entries, { pages = 3, steps = 10 } = {}) {
  const files = entries.map(
    ({ look: { ink, soft, size, fixed, turns }, kind }) =>
      path.join(
        CACHE,
        `page-${sha([ENGINE, ink, soft, size, fixed, turns, kind, pages, steps])}.json`,
      ),
  );
  const results = files.map((file) =>
    existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null,
  );
  const todo = [...entries.keys()].filter((i) => !results[i]);
  if (!todo.length) return results;
  mkdirSync(CACHE, { recursive: true });
  let next = 0;
  await Promise.all(
    Array.from(
      { length: Math.min(todo.length, availableParallelism()) },
      () =>
        new Promise((done, fail) => {
          const worker = new Worker(fileURLToPath(import.meta.url), {
            workerData: { pages, steps },
          });
          const feed = () => {
            if (next >= todo.length) {
              worker.postMessage(null);
              return done();
            }
            const at = todo[next++];
            return worker.postMessage({
              at,
              look: entries[at].look,
              kind: entries[at].kind,
            });
          };
          worker.on('message', ({ at, fits, found }) => {
            results[at] = {
              fits,
              art: found[Math.floor(found.length / 2)] ?? null,
              all: found,
            };
            writeFileSync(files[at], JSON.stringify(results[at]));
            feed();
          });
          worker.on('error', fail);
          feed();
        }),
    ),
  );
  return results;
}

/** `count` copies out of all, evenly from the least to the most damaged. */
export const spread = (all, count) =>
  Array.from(
    { length: Math.min(count, all.length) },
    (_, k) =>
      all[Math.floor(((k + 0.5) / Math.min(count, all.length)) * all.length)],
  );

if (!isMainThread)
  parentPort.on('message', (job) => {
    if (!job) return parentPort.close();
    return parentPort.postMessage({ at: job.at, ...examine(job, workerData) });
  });
