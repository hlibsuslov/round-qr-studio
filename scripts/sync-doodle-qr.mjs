// Keeps vendor/doodle-qr in step with https://github.com/iarmankhan/doodle-qr.
//
//   node scripts/sync-doodle-qr.mjs                 rebuild esm/ from the vendored upstream/ files
//   node scripts/sync-doodle-qr.mjs --check         fail if esm/ or the recorded hashes are out of date
//   node scripts/sync-doodle-qr.mjs --from <clone>  copy the files from a clean clone first
//
// upstream/ holds the original CommonJS files, byte for byte. esm/ is generated from them:
// require() and module.exports become import and export, and the patches below are applied.
// Nothing else changes, so the solver and the drawings stay the original ones.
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
      'const forget = () => {\n  cached = {};\n};\n\nmodule.exports = { solve, fits, settled, encode, alignments, VERSIONS, forget };',
  },
  {
    file: 'icon-page.js',
    why: 'Allow an Icons page without a greeting: the caption is optional in Studio.',
    find: 'const page = arrange(text, fitMessage(message, version).lines, version, r);',
    replace:
      'const page = arrange(text, message ? fitMessage(message, version).lines : [], version, r);',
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
