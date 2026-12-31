# Development

## Requirements

- Node.js 22, version 22.13 or newer
- npm 10 or newer

The app is React and TypeScript, built by Vinext, which runs Next.js code on Vite, and styled with Tailwind CSS.

## Commands

| Command                | What it does                                             |
| ---------------------- | -------------------------------------------------------- |
| `npm ci`               | Installs the locked dependencies                         |
| `npm run dev`          | Starts the development server                            |
| `npm run check`        | Checks formatting, lint and types, then tests and builds |
| `npm run format`       | Formats every file                                       |
| `npm test`             | Runs the tests alone                                     |
| `npm run build`        | Writes the static site to `dist/client`                  |
| `npm start`            | Serves the built site locally                            |
| `npm run test:browser` | Runs the [browser scenarios](#browser-scenarios)         |

CI runs the steps of `npm run check` and `npm audit --audit-level=high` for every pull request and every push to `main`.

## Tests

`npm test` takes about two minutes on four cores. It searches for drawings from fixed seeds with a fixed number of steps, so every machine gets the same ones. Doodle and Icons are rendered in all eight shapes and decoded with ZXing-C++, which the app does not use.

Classic needs a browser to draw. Its finished pictures are tested only in the browser scenarios.

## Browser scenarios

They drive the production build in Chromium and decode the files it downloads. No other browser and no real phone is covered. Playwright and ffmpeg are needed, and neither is a dependency of the project; ffmpeg is used by the two `film` scenarios.

```bash
npm i --no-save playwright && npx playwright install chromium
npm run build
npm start -- --port 4200
```

In another terminal:

```bash
npm run test:browser -- http://localhost:4200          # all
npm run test:browser -- http://localhost:4200 control  # one or more by name
```

| Scenario                        | Covers                                                              |
| ------------------------------- | ------------------------------------------------------------------- |
| `control`, `control-no-video`   | One link through all styles, with and without video support         |
| `content`, `matrix`, `capacity` | Every content type, every style in every shape, content too long    |
| `themes`                        | A drawing and a file from every Doodle theme, and the way back      |
| `spacing`                       | The pattern moves, the code stays, and the files decode             |
| `races`                         | Typing, stopping and saving in the middle of a search               |
| `film`, `film-recorder`, `calm` | Replay, both ways to make a video, reduced motion                   |
| `resources`, `no-workers`       | Workers and object URLs are released; the app works without workers |
| `privacy`                       | Nothing typed reaches a request or browser storage                  |
| `layout`, `keyboard`            | Four window sizes; use without a mouse                              |

Files and screenshots go to a new temporary folder, or to `BROWSER_OUT`.

## Updating the drawing engine

`vendor/doodle-qr/upstream` holds the original files byte for byte, and `UPSTREAM.json` their commit and hashes. `esm/` is generated from them: CommonJS becomes ES modules, and the patches in `scripts/sync-doodle-qr.mjs` apply.

- Links are encoded exactly as typed. Upstream upper-cases the scheme and host.
- A seeded search can start from a clean cache, so that it is repeatable.
- An Icons page may have no caption.
- A Doodle page may use another set of drawings. Without one the result is identical to upstream, which `npm test` checks.
- The search is faster: it tests 32 places at once, and remembers its preparations for both sizes. These patches change no result.

To take a newer version:

```bash
git clone https://github.com/iarmankhan/doodle-qr.git ../doodle-qr
node scripts/sync-doodle-qr.mjs --from ../doodle-qr
node scripts/build-notices.mjs
npm run check
```

The script stops if a patch no longer applies. Two things stay manual:

- `search.js`, `film.js` and `scan-check.js` are ported by hand to `lib/qr-art`. Read their diff in `vendor/doodle-qr/upstream` and carry over what matters.
- Update the commit in `THIRD_PARTY_NOTICES.md`.

## Generated files

| File                                                                             | Made by                                                            |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `vendor/doodle-qr/esm`                                                           | `node scripts/sync-doodle-qr.mjs`                                  |
| `public/third-party-notices.txt`                                                 | `node scripts/build-notices.mjs`                                   |
| `public/styles/*.svg`                                                            | `node --experimental-strip-types scripts/build-style-previews.mjs` |
| `logo.png`, `favicon.png`, `favicon.ico` and `apple-touch-icon.png` in `public/` | `node scripts/build-brand.mjs`                                     |

The Classic style preview needs a square SVG saved from the app, passed as an argument; without one the old file stays.

The notices hold the licenses of the packages that reach the browser and travel with the built site. Run their script after you change such a package, and add new ones to its `SHIPPED` list. `npm test` fails while the notices or `esm/` are out of date.

## Deployment

The site is static: `npm run build` exports HTML and assets, and there is no backend or database. Vercel builds it on Node.js 22 with the settings in `vercel.json` and deploys every push to `main`. To publish by hand from a linked checkout, run `npx vercel deploy --prod`.
