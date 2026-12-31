// Keeps vendor/doodle-qr in step with https://github.com/iarmankhan/doodle-qr.
//
//   node scripts/sync-doodle-qr.mjs                 rebuild esm/ from the vendored upstream/ files
//   node scripts/sync-doodle-qr.mjs --check         fail if esm/ or the recorded hashes are out of date
//   node scripts/sync-doodle-qr.mjs --from <clone>  copy the files from a clean clone first
//
// upstream/ holds the original CommonJS files, byte for byte. esm/ is generated from them:
// require() and module.exports become import and export, and the patches below are applied.
// Nothing else changes, so the solver and the original drawings stay as they are.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../vendor/doodle-qr',
);
const MANIFEST = path.join(ROOT, 'UPSTREAM.json');

/** Converted to ESM and shipped to the browser. */
const ENGINE = [
  'common.js',
  'doodle-art.js',
  'doodle-page.js',
  'doodle-svg.js',
  'fit.js',
  'icon-art.js',
  'icon-page.js',
  'icon-svg.js',
  'ink.js',
  'place.js',
  'qr.js',
  'shape.js',
  'words.js',
];
/** Ported by hand to lib/qr-art; kept here so that an update shows what changed. */
const REFERENCE = ['engine/search.js', 'page/film.js', 'page/scan-check.js'];

const FILES = [...ENGINE.map((file) => `engine/${file}`), ...REFERENCE];

/** Every deviation from upstream. Each `find` must occur exactly once. */
export const PATCHES = [
  {
    file: 'qr.js',
    why: 'Encode the payload exactly. Upstream upper-cases the scheme and host of links; fits(), settled() and solve() all go through encode(), so they stay consistent.',
    find: '...new TextEncoder().encode(text.replace(/^https?:\\/\\/[A-Za-z0-9.-]+(:\\d+)?/i, (m) => m.toUpperCase())),',
    replace: '...new TextEncoder().encode(text),',
  },
  {
    file: 'qr.js',
    why: 'Let a seeded search start from a clean solver cache, so that it is reproducible.',
    find: 'module.exports = { solve, fits, settled, encode, alignments, VERSIONS };',
    replace:
      'const forget = () => cached.clear();\n\nmodule.exports = { solve, fits, settled, encode, alignments, VERSIONS, forget };',
  },
  {
    file: 'icon-page.js',
    why: 'Allow an Icons page without a greeting: the caption is optional in Studio.',
    find: 'const page = arrange(text, fitMessage(message, version).lines, version, r);',
    replace:
      'const page = arrange(text, message ? fitMessage(message, version).lines : [], version, r);',
  },
  // A page can be drawn from another set of doodles. Without one, everything stays as it was.
  {
    file: 'doodle-page.js',
    why: 'Themes: prepare a library of doodles once, the original one included.',
    find: 'const BIG = pool(DOODLES, (d) => d.looks);\nconst SMALL = pool(MINIS, (looks) => looks);',
    replace:
      'const libraryOf = ({ doodles, minis, flourishes }) => ({\n  doodles,\n  flourishes,\n  big: pool(doodles, (d) => d.looks),\n  small: pool(minis, (looks) => looks),\n});\nconst ORIGINAL = libraryOf({ doodles: DOODLES, minis: MINIS });',
  },
  {
    file: 'doodle-page.js',
    why: 'Themes: small doodles may appear twice, whatever the library.',
    find: 'const most = list === SMALL ? 2 : 1;',
    replace: 'const most = list === page.library.small ? 2 : 1;',
  },
  {
    file: 'doodle-page.js',
    why: 'Themes: look for doodles with something to say in the library of the page.',
    find: 'DOODLES[d.name]?.say &&',
    replace: 'page.library.doodles[d.name]?.say &&',
  },
  {
    file: 'doodle-page.js',
    why: 'Themes: take what a doodle says from the library of the page.',
    find: 'const word = DOODLES[says].say;',
    replace: 'const word = page.library.doodles[says].say;',
  },
  {
    file: 'doodle-page.js',
    why: 'Themes: fill wide gaps from the library of the page.',
    find: 'onOffer(page, BIG)',
    replace: 'onOffer(page, page.library.big)',
  },
  {
    file: 'doodle-page.js',
    why: 'Themes: fill narrow gaps from the library of the page.',
    find: 'onOffer(page, SMALL)',
    replace: 'onOffer(page, page.library.small)',
  },
  {
    file: 'doodle-page.js',
    why: 'Themes: a library may choose the flourishes for holes that nothing fits.',
    find: 'const name = r.pick(FLOURISHES);',
    replace: 'const name = r.pick(page.library.flourishes ?? FLOURISHES);',
  },
  {
    file: 'doodle-page.js',
    why: 'Themes: a library may choose the flourishes for modules on their own.',
    find: 'SPECKS[r.pick(FLOURISHES)]',
    replace: 'SPECKS[r.pick(page.library.flourishes ?? FLOURISHES)]',
  },
  {
    file: 'doodle-page.js',
    why: 'Themes: accept a library for the page.',
    find: 'function begin({ text, message, seed, version }) {',
    replace:
      'function begin({ text, message, seed, version, library = ORIGINAL }) {',
  },
  {
    file: 'doodle-page.js',
    why: 'Themes: keep the library with the page.',
    find: 'const page = makePage(n, known, solid);',
    replace:
      'const page = makePage(n, known, solid);\n    page.library = library;',
  },
  {
    file: 'place.js',
    why: 'Themes: a small library can run out of drawings that are still allowed.',
    find: '  for (let t = 0; t < looks; t++) {\n    const { id, name, look, taste } = r.pick(pool);',
    replace:
      '  for (let t = 0; t < looks && pool.length; t++) {\n    const { id, name, look, taste } = r.pick(pool);',
  },
  {
    file: 'shape.js',
    why: 'Themes: never mirror a drawing that means something else in a mirror, such as a letter or a rising line.',
    find: 'const flip = k % 2;',
    replace: 'const flip = look.fixed ? 0 : k % 2;',
  },
  {
    file: 'doodle-page.js',
    why: 'Themes: let Studio prepare a library.',
    find: 'module.exports = { begin, improve, finish };',
    replace: 'module.exports = { begin, improve, finish, libraryOf };',
  },
  // The same search in less time: every result stays exactly the same.
  {
    file: 'place.js',
    why: 'Speed: forget the map of free places whenever a line is drawn or erased.',
    find: '    let i0 = side;\n    let j0 = side;\n    let i1 = 0;',
    replace:
      '    ways = null;\n    let i0 = side;\n    let j0 = side;\n    let i1 = 0;',
  },
  {
    file: 'place.js',
    why: 'Speed: a map that tells for 32 places at once which of them are too close to a line.',
    find: '  const FAR = 5 * Q; // blank spots are never wider than this',
    replace: `  let ways = null; // built when first needed
  /** For every point, whether a line would be too close there, 2 further right, 4 ... 62: one bit each. */
  const waysFor = (gap) => {
    if (ways?.gap === gap) return ways.map;
    const map = new Int32Array(side * side).fill(-1);
    for (let j = 1; j < side - 1; j++)
      for (let i = side - 2; i > 0; i--) {
        const k = j * side + i;
        map[k] = (i + 2 < side - 1 ? map[k + 2] << 1 : -2) | (room[k] < gap ? 1 : 0);
      }
    ways = { gap, map };
    return map;
  };
  const FAR = 5 * Q; // blank spots are never wider than this`,
  },
  {
    file: 'place.js',
    why: 'Speed: offer that map to fillSpot().',
    find: '    /** Whether a module could still turn out dark, as far as is known. */',
    replace:
      '    waysFor,\n    /** Whether a module could still turn out dark, as far as is known. */',
  },
  {
    file: 'place.js',
    why: 'Speed: look up all points of a drawing in one table instead of two coordinates at a time.',
    find: '    const worth = taste + r.next() * 1.2 + reward * s.mass;',
    replace: `    const worth = taste + r.next() * 1.2 + reward * s.mass;
    if (s.wide !== page.side) {
      s.wide = page.side;
      s.spots = new Int32Array(s.probe.length / 2);
      for (let k = 0; k < s.spots.length; k++) s.spots[k] = s.probe[k * 2 + 1] * page.side + s.probe[k * 2];
    }
    const { spots } = s;`,
  },
  {
    file: 'place.js',
    why: 'Speed: look only at the places in a row where every point of the drawing has room.',
    find: `      for (let X = Math.max(1, HX - w) + ((Y + t) & 1); X <= Math.min(page.side - 2 - w, HX); X += 2) {
        if (!page.free(s, X, Y, gap)) continue;
        const value = worth - page.cost(s, X, Y);
        if (value <= floor || (best && value <= best.value)) continue;
        const found = { kind: 'art', value, id, name, s, X, Y };
        if (!veto?.(found)) best = found;
      }`,
    replace: `      for (let from = Math.max(1, HX - w) + ((Y + t) & 1), end = Math.min(page.side - 2 - w, HX); from <= end; from += 64) {
        const here = Y * page.side + from;
        const count = Math.min(32, ((end - from) >> 1) + 1);
        const all = count === 32 ? -1 : (1 << count) - 1;
        let taken = ~all;
        for (let k = 0; k < spots.length && taken !== -1; k++) taken |= ways[here + spots[k]];
        for (let open = ~taken; open; open &= open - 1) {
          const X = from + 2 * (31 - Math.clz32(open & -open));
          const value = worth - page.cost(s, X, Y);
          if (value <= floor || (best && value <= best.value)) continue;
          const found = { kind: 'art', value, id, name, s, X, Y };
          if (!veto?.(found)) best = found;
        }
      }`,
  },
  {
    file: 'qr.js',
    why: 'Speed: compare weights first and look at bits only for a pivot that could be exchanged.',
    find: `      let least = -1;
      for (let k = 0; k < count; k++) if (has(k, pos) && (least < 0 || w[pivots[k]] < w[pivots[least]])) least = k;
      if (least >= 0 && w[pivots[least]] < w[pos] - SLACK) {
        claim(least, pos);`,
    replace: `      let least = -1;
      for (let k = 0, most = w[pos] - SLACK; k < count; k++)
        if (held[k] < most && has(k, pos)) {
          least = k;
          most = held[k];
        }
      if (least >= 0) {
        claim(least, pos);
        held[least] = w[pos];`,
  },
  {
    file: 'qr.js',
    why: 'Speed: keep the weights of the pivots at hand.',
    find: '  for (let swapped = !fresh, sweep = 0; swapped && sweep < 4; sweep++) {',
    replace:
      '  const held = Float64Array.from(pivots, (pos) => w[pos]);\n  for (let swapped = !fresh, sweep = 0; swapped && sweep < 4; sweep++) {',
  },
  {
    file: 'qr.js',
    why: 'Speed: a search tries two sizes in turn, so remember the preparations for both.',
    find: `let cached = {};
function basisFor(text, version) {
  const key = version + text;
  if (cached.key !== key) cached = { key, basis: buildBasis(version, encode(text, version)) };
  return cached.basis;
}`,
    replace: `const cached = new Map();
let cachedText;
function basisFor(text, version) {
  if (cachedText !== text) {
    cached.clear();
    cachedText = text;
  }
  if (!cached.has(version)) cached.set(version, buildBasis(version, encode(text, version)));
  return cached.get(version);
}`,
  },
  {
    file: 'place.js',
    why: 'Speed: one map serves all drawings tried in a spot.',
    find: '  let best = null;\n  const HX = Math.round(hx * Q);',
    replace:
      '  let best = null;\n  const ways = page.waysFor(gap);\n  const HX = Math.round(hx * Q);',
  },
];

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const upstream = (file) => path.join(ROOT, 'upstream', file);

export function toEsm(file, source) {
  let code = source;
  for (const patch of PATCHES.filter((entry) => entry.file === file)) {
    if (code.split(patch.find).length !== 2)
      throw new Error(`Patch no longer applies to ${file}: ${patch.why}`);
    code = code.replace(patch.find, () => patch.replace);
  }
  code = code
    .replace(
      /^const \{([^}]+)\} = require\('(\.\/[\w-]+\.js)'\);$/gm,
      (_, names, from) =>
        `import {${names.replace(/(\w+): (\w+)/g, '$1 as $2')}} from '${from}';`,
    )
    .replace(/^module\.exports = \{([^}]+)\};$/m, 'export {$1};');
  if (/\brequire\(|\bmodule\.exports\b/.test(code))
    throw new Error(`${file} uses CommonJS in a way this script does not know`);
  return `// Generated from upstream/engine/${file} by scripts/sync-doodle-qr.mjs. Do not edit.\n// Copyright (c) 2026 Arman Khan. MIT License, see ../LICENSE.\n${code}`;
}

function copyFrom(clone) {
  const git = (...args) =>
    execFileSync('git', ['-C', clone, ...args], { encoding: 'utf8' }).trim();
  if (git('status', '--porcelain')) throw new Error('The clone is not clean');
  for (const file of FILES)
    copyFileSync(path.join(clone, 'src', file), upstream(file));
  copyFileSync(path.join(clone, 'LICENSE'), path.join(ROOT, 'LICENSE'));
  return git('rev-parse', 'HEAD');
}

function manifest(commit) {
  return `${JSON.stringify(
    {
      repository: 'https://github.com/iarmankhan/doodle-qr',
      commit,
      license: 'MIT',
      patches: PATCHES.map(({ file, why }) => ({ file, why })),
      sha256: Object.fromEntries(
        FILES.map((file) => [file, sha256(readFileSync(upstream(file)))]),
      ),
    },
    null,
    2,
  )}\n`;
}

function main(args) {
  const check = args.includes('--check');
  const from = args.includes('--from') ? args[args.indexOf('--from') + 1] : '';
  const commit = from
    ? copyFrom(from)
    : JSON.parse(readFileSync(MANIFEST, 'utf8')).commit;
  const wanted = new Map([[MANIFEST, manifest(commit)]]);
  for (const file of ENGINE)
    wanted.set(
      path.join(ROOT, 'esm', file),
      toEsm(file, readFileSync(upstream(`engine/${file}`), 'utf8')),
    );
  let stale = 0;
  for (const [file, text] of wanted) {
    if (existsSync(file) && readFileSync(file, 'utf8') === text) continue;
    stale++;
    if (check) console.error(`Out of date: ${path.relative(ROOT, file)}`);
    else {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
  }
  console.log(check ? `${stale} out of date` : `${stale} written`);
  if (check && stale) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  main(process.argv.slice(2));
