import { GLYPHS } from '../../vendor/doodle-qr/render.js';
import { learnCyrillic } from './cyrillic.ts';
import { StudioProblem } from './types.ts';

learnCyrillic();

export const MAX_CAPTION = 44;

const ALIKE: [RegExp, string][] = [
  [/[\u2018\u2019\u02bc]/g, "'"],
  [/[\u201c\u201d]/g, '"'],
  [/[\u2010-\u2015]/g, '-'],
  [/\u2026/g, '...'],
  [/[\u2764\u2661]\ufe0f?/g, '♥'],
  [/\s+/g, ' '],
];

const segments = (text: string) =>
  Array.from(
    new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text),
    ({ segment }) => segment,
  );

/**
 * The caption in characters the pen knows. Only look-alikes are swapped (curly quotes, dashes);
 * whatever cannot be drawn is reported and never dropped.
 */
export function readCaption(raw: string) {
  const text = ALIKE.reduce(
    (current, [from, to]) => current.replace(from, to),
    raw.normalize('NFC'),
  ).trim();
  const unsupported = [
    ...new Set(segments(text).filter((ch) => ch !== ' ' && !GLYPHS[ch])),
  ];
  return { text, unsupported, length: segments(text).length };
}

/** Returns the caption ready to draw, or explains what is wrong with it. */
export function checkCaption(raw: string) {
  const { text, unsupported, length } = readCaption(raw);
  if (unsupported.length)
    throw new StudioProblem(
      'caption',
      `The pen can’t write ${unsupported.slice(0, 6).join(' ')} yet. Change or remove ${unsupported.length > 1 ? 'these characters' : 'this character'} in the caption.`,
      ['caption', 'classic'],
    );
  if (length > MAX_CAPTION)
    throw new StudioProblem(
      'caption',
      `The caption is too long (${length} / ${MAX_CAPTION} characters). Shorten it.`,
      ['caption', 'classic'],
    );
  return text;
}
