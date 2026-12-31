# Doodle themes

A theme is a set of drawings for the Doodle style: Crypto, Web3, School, Work, Business, Cafe and Travel, next to the original set of [Doodle QR](https://github.com/iarmankhan/doodle-qr). The engine builds a page from whichever set it is given, so a theme is held to the same scan check as everything else.

The app does not generate drawings. They are made beforehand, tested, and stored as text in `lib/qr-art/themes`.

## What a drawing is

Not a picture, but strokes of a pen measured in modules of the code:

```ts
padlock: {
  looks: [
    {
      ink: '0,3! 6,3! 6,7.6! 0,7.6! z / 1,3 1.2,.8 3,0 4.8,.8 5,3 / 3,4.8 3,6',
      soft: [['dash', '.8,3.8 2,3.8 2,6.8 .8,6.8 z']],
      size: [0.95, 1.2],
      fixed: true,
    },
  ],
},
```

- `ink`: strokes separated by `/`. Points are joined by a smooth curve, `!` makes a corner, `z` closes the line, a single point is a dot, and `o x,y,rx,ry` is an ellipse.
- `soft`: areas where the code may have dark modules. Each one becomes a small mark, such as a dash or a spot.
- `size`: how far the engine may scale the drawing.
- `fixed`: never mirrored. For letters, check marks and rising lines.

The engine matches these lines with the modules of possible codes. A drawing with long smooth lines and few details finds a place easily. A detailed one is damaged or never used.

## How one is made

The tools are in `scripts/doodles`. Each says at its top how to call it.

1. **Draw.** By hand; or `generate.mjs` asks a language model for strokes and sends complaints back to it; or `trace.mjs` turns a bold line drawing into strokes.
2. **Check the form.** `lint.mjs` finds lines that would melt together, large empty insides, and rings that a scanner could take for the corner of a code. Its limits were set on the original drawings.
3. **See the damage.** `sheet.mjs` shows each drawing as designed and as cut out of a real code.
4. **Name it blind.** `quiz.mjs` makes numbered pictures, cut from real codes, for someone who knows neither the theme nor the names. `blind.mjs` does the same with a vision model. What is not named is redrawn or dropped.
5. **Try whole pages.** `pages.mjs` composes codes from the theme, shows which drawings the engine uses, and decodes the results with a second decoder.

`generate.mjs` and `blind.mjs` call an outside service. They take its address, the models and the path of a file with the key from the command line and the environment (see `models.mjs`), and nothing else in the project uses them. Never commit a key.

## Rules

- A set needs about 35 big drawings and 14 small ones, or the engine leaves holes. `borrowed` adds original drawings that suit the subject.
- One idea per drawing, recognised by its outline. Straight edges become wavy in a code.
- No logos or trademarks. A coin may carry a sign; it may not carry a brand.
- Names are plain words, because the naming test compares against them.

## Adding a theme

1. Add `lib/qr-art/themes/<id>.ts` and list it in `index.ts` and `names.ts`.
2. Choose its picture in `EMBLEMS` in `scripts/build-style-previews.mjs` and run that script.
3. Add the theme to `tests/theme-matrix-*.test.mjs` and run `npm test`.
