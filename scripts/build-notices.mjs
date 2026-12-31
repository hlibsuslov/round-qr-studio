// Writes public/third-party-notices.txt, the licence texts that travel with the built site.
//
//   node scripts/build-notices.mjs           after changing a dependency listed here
//   node scripts/build-notices.mjs --check   fail if the file is out of date
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8').trim();

/** Packages whose code ends up in the browser. */
const SHIPPED = [
  '@base-ui/react',
  '@base-ui/utils',
  '@floating-ui/core',
  '@floating-ui/dom',
  '@floating-ui/react-dom',
  '@floating-ui/utils',
  '@iconify/react',
  '@vitejs/plugin-rsc',
  'class-variance-authority',
  'clsx',
  'jsqr',
  'lucide-react',
  'mp4-muxer',
  'qr-code-styling',
  'qrcode-generator',
  'react',
  'react-dom',
  'react-server-dom-webpack',
  'scheduler',
  'tailwind-merge',
  'use-sync-external-store',
  'vinext',
];
/** Packages without a licence file: the copyright line of their sources, as far as there is one. */
const LINES = {
  'qrcode-generator': 'Copyright (c) 2009 Kazuhiko Arase',
  '@vitejs/plugin-rsc':
    '(The published package carries no copyright line. https://github.com/vitejs/vite-plugin-react)',
};

const upstream = JSON.parse(read('vendor/doodle-qr/UPSTREAM.json'));
const mit = read('vendor/doodle-qr/LICENSE')
  .split('\n\n')
  .slice(2)
  .join('\n\n');

function licenseOf(name) {
  const folder = `node_modules/${name}/`;
  const { version, license } = JSON.parse(read(`${folder}package.json`));
  const file = readdirSync(new URL(folder, root)).find((entry) =>
    /^licen[cs]e(\.|$)/i.test(entry),
  );
  if (!file && license !== 'MIT') throw new Error(`No licence text: ${name}`);
  const text = file ? read(folder + file) : `${LINES[name]}\n\n${mit}`;
  return `${name} ${version} (${license})\n\n${text}`;
}

const text = `${[
  `Round QR Studio includes the following third-party work.`,
  `Doodle QR (MIT)\n${upstream.repository}\nCommit ${upstream.commit}, adapted for Round QR Studio\n\n${read('vendor/doodle-qr/LICENSE')}`,
  ...SHIPPED.map(licenseOf),
  `shadcn/ui (MIT)\nhttps://github.com/shadcn-ui/ui\nThe components in components/ui, adapted\n\n${read('vendor/licenses/shadcn-ui.txt')}`,
  `Geist and Geist Mono (SIL Open Font License 1.1)\nhttps://github.com/vercel/geist-font\n\n${read('vendor/licenses/geist.txt')}`,
].join(`\n\n${'-'.repeat(72)}\n\n`)}\n`;

const target = new URL('public/third-party-notices.txt', root);
if (!process.argv.includes('--check')) writeFileSync(target, text);
else if (!existsSync(target) || readFileSync(target, 'utf8') !== text) {
  console.error('Out of date: run node scripts/build-notices.mjs');
  process.exitCode = 1;
}
