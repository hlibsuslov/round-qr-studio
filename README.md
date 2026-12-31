<div align="center">
  <img src="public/logo.png" width="72" height="72" alt="Round QR Studio logo">
  <h1>Round QR Studio</h1>
  <p>Create distinctive, scan-safe QR codes directly in your browser.</p>
  <p>
    <a href="https://round-qr-studio-hlib.vercel.app"><strong>Open the live app</strong></a>
    ·
    <a href="https://github.com/hlibsuslov/round-qr-studio/issues">Report a bug</a>
    ·
    <a href="CONTRIBUTING.md">Contribute</a>
  </p>
  <p>
    <a href="https://github.com/hlibsuslov/round-qr-studio/actions/workflows/ci.yml"><img src="https://github.com/hlibsuslov/round-qr-studio/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/hlibsuslov/round-qr-studio" alt="MIT license"></a>
  </p>
</div>

[![Round QR Studio — Open source QR code generator](public/og.png)](https://round-qr-studio-hlib.vercel.app)

## Why Round QR Studio?

Round QR Studio combines a standards-compliant QR core with a separate geometric silhouette. Decoration fills only the safe outer area, so the encoded matrix is never warped. The same content can be a clean code, a page of doodles or a grid of icons, inside any of the four shapes, without typing anything again.

Everything is generated locally in the browser. The app does not upload QR payloads or exported files to a server.

## Features

- Three styles: Classic modules, hand-drawn Doodle, and Icons
- Circle, square, hexagon, and triangle silhouettes for every style
- Shuffle, Back, and Replay for drawn styles, with an optional caption
- URL, text, email, phone, SMS, Wi-Fi, vCard, and calendar payloads
- Protected light margins, and a scan check of the finished picture
- Six module styles, three finder styles, and high error correction in Classic
- Contrast-aware foreground and background palettes
- Optional icons from the open-source Iconify ecosystem
- Self-contained PNG and SVG exports, and MP4 for drawn styles
- Responsive controls for desktop and mobile

## Styles and engines

| Style   | Engine                                                                                      | Holds up to                    | Correction                                   |
| ------- | ------------------------------------------------------------------------------------------- | ------------------------------ | -------------------------------------------- |
| Classic | [`qr-code-styling`](https://github.com/kozakdenys/qr-code-styling) and Studio's silhouettes | 1,273 bytes                    | Level H                                      |
| Doodle  | [Doodle QR](https://github.com/iarmankhan/doodle-qr) by Arman Khan, versions 2–5            | 106 bytes, less with a caption | Level L; the drawing uses at most half of it |
| Icons   | [Doodle QR](https://github.com/iarmankhan/doodle-qr) by Arman Khan, versions 10–13          | 263 bytes                      | Level L; the drawing uses one byte per block |

Doodle and Icons are not pictures laid over a code. The solver looks for a code whose own modules form the drawing, using the padding bits, the mask and a limited share of the error correction. That is why every Shuffle takes a few seconds and why long content only fits Classic. The app says so and keeps what you typed.

The code itself is never cut to the shape. It keeps its proportions and at least four light modules on every side; the drawings around it are decoration and carry no data. A transparent export keeps a light square under the code.

The caption is for people. It is drawn into the picture and is not part of what a scanner returns. The pen writes Latin and Cyrillic letters, digits and common punctuation, and the app names any character it cannot write.

### What "Scan verified" means

After every change the finished picture, with its shape, colors and decoration, is read back by [jsQR](https://github.com/cozmo/jsQR) and compared with your content letter by letter. Doodle and Icons must also survive five views: sharp, half size, small, blurred, and tilted with low contrast. A drawing that fails is not offered: the app thins out the decoration, searches again, and then suggests Square or Classic.

This is a digital check. It cannot know your printer, paper, lamination, light or phone, so scan a proof before you print. Drawn styles have thinner marks than plain modules: print them larger.

### Video

MP4 is recorded in the browser with WebCodecs. Browsers without it record WebM or MP4 with `MediaRecorder`, and the rest offer PNG and SVG. The code scans only once the drawing is finished; the last frame stays for 2.5 seconds.

### Privacy

Content, captions and pictures stay in the page: no server, no storage, no analytics, nothing in the address bar. The one feature that uses the network is the Classic center icon, which asks `api.iconify.design` for the icon's name and color, or for your search words. The app is not an offline app: its own files load from the host as you need them.

## Development

### Requirements

- Node.js 22.13 or newer within the Node.js 22 release line
- npm 10 or newer

```bash
git clone https://github.com/hlibsuslov/round-qr-studio.git
cd round-qr-studio
npm ci
npm run dev
```

Open the local URL printed by the development server.

### Quality checks

```bash
npm run check
```

The check command verifies formatting, lint rules, TypeScript, regression tests, and the production build. Run `npm test` for the regressions alone, which take under a minute. They search for drawings from fixed seeds with a fixed number of steps, render all shapes, and decode them with ZXing-C++, a decoder the app does not use. CI runs the same checks and a high-severity dependency audit for every pull request.

The browser scenarios drive the production build in Chromium and decode the files it downloads. They need Playwright and ffmpeg, which are not dependencies of the project:

```bash
npm i --no-save playwright && npx playwright install chromium
npm run build
npm start -- --port 4200
npm run test:browser -- http://localhost:4200          # in another terminal
npm run test:browser -- http://localhost:4200 control  # one scenario
```

### Updating the drawing engine

`vendor/doodle-qr/upstream` holds the original files byte for byte, and `UPSTREAM.json` their commit and hashes. The modules in `esm/` are generated: `require` becomes `import`, and three small documented patches are applied (exact link encoding, reproducible searches, optional caption in Icons). To move to a newer upstream version:

```bash
git clone https://github.com/iarmankhan/doodle-qr.git ../doodle-qr
node scripts/sync-doodle-qr.mjs --from ../doodle-qr
node scripts/build-notices.mjs
npm run check
```

The script stops if a patch no longer applies. `search.js`, `film.js` and `scan-check.js` are ported by hand to `lib/qr-art`, so read their diff.

## Project structure

```text
app/                 Application route, metadata, and global styles
components/studio/   The editor: settings, preview, and export
components/ui/       Shared interface primitives
lib/studio/          Session (search, history, races) and presets
lib/qr-art/          Style adapters, silhouettes, scan check, workers, and video
lib/                 Content, Classic silhouettes, contrast, and downloads
vendor/doodle-qr/    The Doodle QR engine and its update record
scripts/             Engine update, licence notices, and style previews
tests/               Regressions, decoding of real exports, and browser scenarios
public/              Icons, style previews, and licence notices
.github/             CI and contribution templates
vercel.json          Vercel build and static hosting configuration
```

The app is built with React, TypeScript, Vinext, Tailwind CSS, Base UI/shadcn, `qr-code-styling`, Doodle QR, and Iconify.

## Deployment

The production app is hosted on [Vercel](https://round-qr-studio-hlib.vercel.app).
`npm run build` exports static HTML and browser assets to `dist/client`.
QR generation stays in the browser and does not require a backend or database.
Run `npm start` to preview the built site locally.

The Vercel project uses Node.js 22, `npm ci`, and the settings in `vercel.json`.
The Vercel project is connected to this repository and automatically deploys
changes pushed to `main`. To publish manually from a linked checkout, run
`npx vercel deploy --prod`.

## Contributing and security

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Please report security issues privately according to [SECURITY.md](SECURITY.md).

Iconify aggregates icon sets with different licenses. Check the selected icon set's license before commercial redistribution.

## License

Released under the [MIT License](LICENSE). The drawing engine is [Doodle QR](https://github.com/iarmankhan/doodle-qr), Copyright (c) 2026 Arman Khan, also under the [MIT License](vendor/doodle-qr/LICENSE). [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) lists what was borrowed and adapted; the full licence texts are part of the built site as `third-party-notices.txt`.
