# Third-party notices

Round QR Studio is released under the [MIT License](LICENSE). It contains and uses the work listed here. The full licence texts of everything shipped to the browser are in [`public/third-party-notices.txt`](public/third-party-notices.txt), which is part of the built site. `scripts/build-notices.mjs` writes that file.

## Doodle QR

- Repository: https://github.com/iarmankhan/doodle-qr
- Commit: `86665009d4947b10d3ec0890e574ac97457fb4f3`
- Licence: MIT, Copyright (c) 2026 Arman Khan. Full text in [`vendor/doodle-qr/LICENSE`](vendor/doodle-qr/LICENSE).

Copied byte for byte to `vendor/doodle-qr/upstream`, with hashes in `vendor/doodle-qr/UPSTREAM.json`:

- `src/engine/`: `common.js`, `doodle-art.js`, `doodle-page.js`, `doodle-svg.js`, `fit.js`, `icon-art.js`, `icon-page.js`, `icon-svg.js`, `ink.js`, `place.js`, `qr.js`, `search.js`, `shape.js`, `words.js`
- `src/page/`: `film.js`, `scan-check.js`

Adaptations:

- `vendor/doodle-qr/esm` is generated from the engine files. CommonJS becomes ES modules, and the patches listed in `UPSTREAM.json` apply: links are encoded exactly as typed instead of with an upper-case scheme and host; a seeded search can start from a clean cache; an Icons page may have no caption; a Doodle page may use another set of drawings.
- `lib/qr-art/search.ts` follows `search.js`, with a seeded random source and a budget in steps for tests.
- `lib/qr-art/scan.ts` follows `scan-check.js`, rewritten for plain pixels.
- `lib/qr-art/film.ts` follows `film.js`, extended with silhouettes and decoration.
- `lib/qr-art/decor.ts` places drawings from `doodle-art.js` and `icon-art.js` around the code.
- `lib/qr-art/cyrillic.ts` adds Cyrillic letters in the notation of `ink.js`. The letters were drawn for Studio.
- `lib/qr-art/themes` holds drawings made for Studio in the notation of `ink.js`. Each theme also uses some drawings of `doodle-art.js`, listed as `borrowed`.
- `public/styles/doodle.svg` and `public/styles/icons.svg` are results of the engine.

Not used: the page, name, logo, analytics, sharing and deployment files of Doodle QR, and the Andika typeface (SIL OFL 1.1) that its page embeds.

## Other code in the browser

| Package                                                                | Licence     | Used for                                      |
| ---------------------------------------------------------------------- | ----------- | --------------------------------------------- |
| [jsQR](https://github.com/cozmo/jsQR) 1.4.0                            | Apache-2.0  | Scan check. Unmodified; it has no NOTICE file |
| [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) 5.2.2               | MIT         | MP4 files                                     |
| [qr-code-styling](https://github.com/kozakdenys/qr-code-styling) 1.9.2 | MIT         | Classic codes                                 |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)  | MIT         | Classic matrix                                |
| [Iconify for React](https://github.com/iconify/iconify)                | MIT         | Center icon picker                            |
| [Lucide](https://lucide.dev)                                           | ISC         | Interface icons                               |
| React, Vinext, Base UI, Floating UI, clsx, tailwind-merge              | MIT         | Interface                                     |
| [shadcn/ui](https://github.com/shadcn-ui/ui)                           | MIT         | Components in `components/ui`, adapted        |
| class-variance-authority                                               | Apache-2.0  | Interface                                     |
| [Geist and Geist Mono](https://github.com/vercel/geist-font)           | SIL OFL 1.1 | Interface typefaces                           |

## Icon collections

The Icons style draws only the icons that come with Doodle QR (MIT). It does not use Iconify.

The optional center icon of Classic is loaded from Iconify when someone chooses one. No collection is part of this repository or of the built site. The suggested icons are from [Material Design Icons](https://github.com/Templarian/MaterialDesign) (Apache-2.0); other collections have licences of their own, which apply to codes that contain their icons.

## Development only

Not shipped: [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) (MIT, with ZXing-C++ under Apache-2.0) decodes exports in the tests, and [resvg-js](https://github.com/yisibl/resvg-js) (MPL-2.0) renders them.
