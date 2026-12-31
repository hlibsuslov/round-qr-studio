# How it works

## Styles

|                  | Classic                                                                                              | Doodle                                               | Icons                                                  |
| ---------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------ |
| Drawn by         | [qr-code-styling](https://github.com/kozakdenys/qr-code-styling), with a pattern by Studio around it | [Doodle QR](https://github.com/iarmankhan/doodle-qr) | [Doodle QR](https://github.com/iarmankhan/doodle-qr)   |
| QR versions      | 1–40                                                                                                 | 2–5                                                  | 10–13                                                  |
| Longest content  | 1,273 bytes                                                                                          | 106 bytes                                            | 263 bytes                                              |
| Error correction | Level H                                                                                              | Level L                                              | Level L                                                |
| Colors           | Any two with a contrast of 4.5:1, also light on dark                                                 | Dark ink on lighter paper, 4.5:1                     | The same, and the fill must stand out from the ink too |
| Extras           | Six module styles, three finder styles, a center icon                                                | A caption                                            | A caption and a fill color                             |

If you pick a color too close to the other one, the app changes the other.

A Latin letter takes one byte, a Cyrillic letter two, most emoji four or more. Digits and capital letters pack tighter in Doodle and Icons, so more of them fit.

The center icon covers part of a Classic code, and level H repairs it. Icons come from many collections, each with its own license: check it before commercial use.

The caption is for people. It is drawn into the picture and a scanner does not return it, so it is also no place for a password. It holds up to 44 characters, and fewer in Icons, where it must fit on two lines. The pen writes Latin and Cyrillic (Ukrainian and Russian) letters, digits and common punctuation; the app names any character it cannot write.

## The drawing is the code

A scanner looks at the middle of each module. A pen line across the middle of a dark module reads like a full square, so between the middles a line can go where the drawing needs it. The engine then searches for a code whose modules suit the drawing. It can change three things:

- **Padding.** Content rarely fills its code. The unused bits are free, and the error correction that follows from them changes with them.
- **The mask.** The QR standard has eight, and any of them will do.
- **Damage.** A few bytes may be wrong on purpose. Doodle spends at most half of what a scanner can repair; Icons spends one byte per block, of nine or more.

Where line and code still disagree, the engine bends the line, leaves a small gap or adds a dot.

This is why a drawing takes a few seconds, and why long content does not fit: it leaves no padding. The app then says so, keeps what you typed and offers Classic.

## Themes

Doodle has eight sets of drawings. _Original_ is the one of the engine; the others were drawn for Studio and use some original drawings that suit their subject. A theme changes only which drawings the search may use: room, error correction and the scan check stay the same. A new theme is a new search, and Back returns the drawing with the theme it had. [How themes are made](doodle-themes.md).

## Shapes and the light margin

A code is never cut or bent to a shape. It stays a square inside the silhouette, and decoration that carries no data fills the rest.

The QR standard asks for four light modules on every side. A pattern that far away no longer looks like part of the code, so **Spacing** sets the distance, from zero to four modules. The code itself never changes size.

| Style                       | Light margin at first                                                                                      | At the widest |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------- |
| Every style, square         | Four modules. There is no pattern and no Spacing                                                           |               |
| Doodle and Icons, elsewhere | One module, measured from the outermost line. At zero, half a module stays, because the lines are freehand | Four modules  |
| Classic, elsewhere          | None, except one module around each corner finder: code and pattern look like one                          | Four modules  |

In our measurements the distance made no difference to reading: at each distance 70 Doodle and 35 Icons pictures in seven shapes passed or failed the scan check about as often with a gap of zero, one or 2.5 modules as with no pattern at all. That was two software decoders, not phones. If you want the margin of the standard, use Square or the widest Spacing.

A transparent background removes the paper. Doodle and Icons keep a light square under the code. Classic keeps nothing: put it on a plain background that contrasts with its ink.

## Scan check

After every change the finished picture, with its shape, colors and decoration, is read by [jsQR](https://github.com/cozmo/jsQR) and compared with your content character by character.

|              | Classic                           | Doodle and Icons                                                           |
| ------------ | --------------------------------- | -------------------------------------------------------------------------- |
| Must be read | At one of several sizes           | Five times: sharp, half size, small, blurred, and tilted with low contrast |
| If it fails  | Can be saved, marked not verified | Not offered                                                                |

When a new drawing fails, the app thins out the decoration, then removes it, then searches again. After five drawings that do not scan it suggests Square or Classic. In a triangle about a quarter of the drawings fail, in the other shapes fewer. When a drawing fails after a change of color or shape, the app does not replace it by itself; it asks you to Shuffle, change the colors or use Square.

The check is one decoder looking at pixels. Your printer, paper, lamination, light and phone are not part of it.

## Shuffle, Back and Replay

- **Shuffle** shows another drawing. Every searcher brings one home, so the next ones are there at once; when they run out, the app looks for more in advance.
- **Back** returns the drawing before. The last eight are kept for each style, in memory only, until the content changes.
- **Replay** draws the finished strokes again and never searches. With reduced motion it shows a few still stages.

A new color, shape or spacing keeps the drawing. It is only colored, decorated and checked again.

## Downloads

- **PNG**: 1024, 1520, 2048 or 3040 px. Doodle and Icons are read once more at the chosen size before saving.
- **SVG**: the picture on show, with nothing loaded from outside.
- **MP4**, Doodle and Icons only: 1200 × 1200 px, seven seconds of drawing, then the finished code for 2.5 seconds. Only the finished code scans, and it is checked before filming.

Video is H.264, encoded with WebCodecs. Where that is missing, `MediaRecorder` records in real time, as MP4 or WebM. Where both are missing, PNG and SVG remain.

File names state the shape, style and kind of content, never the content.

## Network and storage

Content, captions and pictures stay in the page. There is no backend, no analytics, no browser storage, and nothing in the address bar. The app loads its own files from its host as they are needed, so it is not an offline app.

The Classic center icon is the only feature that asks another server. Iconify receives the names of the icons on show in the picker, the words you search, and the name and color of the icon you choose. If `api.iconify.design` is slow or down, the picker also asks Iconify's backup hosts, `api.simplesvg.com` and `api.unisvg.com`, for the icons it shows.

## Code structure

From content to file:

1. `lib/qr-content.ts` turns the form into the exact text to encode.
2. `lib/studio/session.ts` decides which picture is on show and whether it may be saved. It knows nothing of React or the DOM.
3. The adapter of the style, in `lib/qr-art/adapters`, checks the input, finds compositions and renders one as SVG.
4. `lib/qr-art/verify.ts` reads that SVG back.
5. `lib/qr-download.ts` and `lib/qr-art/film.ts` save the same picture.

A composition never changes. Shape and colors are kept apart from it, which is why they need no new search.

Each engine loads when its style is first used. Searching and scanning run in workers: up to four searchers on computers and two on touch devices, with one core left free. If workers fail, the same code runs in the page.

```text
app/                 Page, metadata and global styles
components/studio/   The editor
components/ui/       Interface primitives (shadcn on Base UI)
hooks/               Shared React hooks
lib/                 Content, Classic silhouettes, contrast and downloads
lib/studio/          Session and presets
lib/qr-art/          Adapters, search, decoration, scan check, workers and video
vendor/doodle-qr/    The Doodle QR engine and its update record
scripts/             Generators for the engine, license notices and pictures
tests/               Unit tests, decoding of real pictures, browser scenarios
public/              Logo, style previews and license notices
```
