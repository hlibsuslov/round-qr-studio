# Contributing

1. Look for an existing [issue](https://github.com/hlibsuslov/round-qr-studio/issues) or pull request. Open an issue before a large feature or redesign.
2. Fork the repository and branch from `main`. [Development](docs/development.md) covers setup and tests.
3. Make one coherent change, with the words people will see in it.
4. Run `npm run check`.
5. Open a small pull request. Say what changed, why, and how you checked it. Link related issues, add screenshots of visual changes, and point out new dependencies or effects on deployment.

## QR guardrails

- Never warp, crop or cover the code. The Classic center icon is the one exception, and level H is there to repair it.
- Classic stays at level H. Doodle and Icons stay at level L with the engine's own limits: no extra damage for a prettier drawing.
- Silhouette decoration stays outside the code and carries no data.
- Keep four light modules around Doodle and Icons, and around Classic in Square. In the other Classic shapes the pattern [already reaches the code](docs/how-it-works.md#shapes-and-the-light-margin); keep at least the light module around each finder.
- "Scan verified" may only follow a successful check of the picture on show.
- PNG and SVG match the preview.
- Content, captions and file names made of them never go into requests, logs or storage.
- Layout changes are checked at phone and desktop widths.
- Do not edit `vendor/doodle-qr/esm`. Change `scripts/sync-doodle-qr.mjs` and run it.

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md). Report vulnerabilities [privately](SECURITY.md).
