import {
  begin,
  complete,
  draft,
  finish,
  fitMessage,
  forget,
  improve,
  libraryOf,
  rng,
  sizesFor,
  versionFor,
  VERSIONS,
} from '../../vendor/doodle-qr/index.js';
import type {
  DoodleDraft,
  IconDraft,
  Library,
} from '../../vendor/doodle-qr/index';
import { learnCyrillic } from './cyrillic.ts';
import { doodleSet } from './themes/index.ts';
import type { ThemeId } from './themes/names.ts';
import type { ArtGeometry, ArtStyle } from './types.ts';

// Looks for good pages. Follows search.js of doodle-qr (MIT, Copyright (c) 2026 Arman Khan):
// first drafts, then small changes to the best one while its "heat" runs out. New here are a seeded
// random source and a budget that can be counted in steps instead of time, so that a test always
// gets the same page.

learnCyrillic();

const DRAFTING = 0.3; // share of the budget spent on first drafts
const HEAT = 9; // how much worse a page may get for a while, in points
const DUDS = 40; // layouts that may fail before the words count as impossible
const FINALISTS = 3;

/** Work for so long, or for exactly so many steps. */
export type Budget = { readonly ms: number } | { readonly steps: number };

export interface SearchJob {
  readonly style: ArtStyle;
  readonly payload: string;
  readonly caption: string;
  readonly theme?: ThemeId;
  readonly seed: number;
  readonly budget: Budget;
}

export interface Found {
  readonly geometry: ArtGeometry;
  readonly seed: number;
}

// Prepared once per theme: the engine keeps the poses it has worked out with the drawings.
const libraries = new Map<ThemeId, Library>();
function libraryFor(theme: ThemeId) {
  if (theme === 'original') return undefined;
  let library = libraries.get(theme);
  if (!library) libraries.set(theme, (library = libraryOf(doodleSet(theme))));
  return library;
}

const pause = () => new Promise<void>((done) => setTimeout(done));

/** Pages for one job, best first. Gives way every few steps and stops as soon as nobody wants the answer. */
export async function search(
  { style, payload, caption, theme = 'original', seed, budget }: SearchJob,
  wanted: () => boolean,
): Promise<Found[]> {
  // The solver reuses its last matrix for the same text, which would make results depend on history.
  if ('steps' in budget) forget();
  const r = rng(seed);
  const nextSeed = () => Math.floor(r.next() * 2 ** 32);
  const start = performance.now();
  let steps = 0;
  const spent = () =>
    'steps' in budget
      ? steps / budget.steps
      : (performance.now() - start) / budget.ms;
  let rested = start;
  const rest = async () => {
    steps++;
    if (performance.now() - rested < 40) return;
    await pause();
    rested = performance.now();
  };

  if (style === 'icons') {
    const drafts: { found: IconDraft; seed: number }[] = [];
    for (
      let tries = 0;
      wanted() && (spent() < 1 || (!drafts.length && tries < DUDS));
      tries++
    ) {
      const own = nextSeed();
      const found = draft(payload, caption, own);
      if (found) drafts.push({ found, seed: own });
      drafts.sort((a, b) => a.found.score - b.found.score).splice(FINALISTS);
      await rest();
    }
    const pages: Found[] = [];
    for (const { found, seed: own } of drafts) {
      if (!wanted()) return [];
      pages.push({ geometry: complete(found), seed: own });
      await rest();
    }
    return pages.sort((a, b) => a.geometry.score - b.geometry.score);
  }

  const sizes = sizesFor(payload, caption);
  if (!sizes.length) return [];
  const library = libraryFor(theme);
  let best: { page: DoodleDraft; seed: number } | null = null;
  let duds = 0;
  for (
    let turn = Math.floor(r.next() * sizes.length);
    wanted() && (spent() < DRAFTING || !best) && duds < DUDS;
    turn++
  ) {
    const own = nextSeed();
    const page = begin({
      text: payload,
      message: caption,
      version: sizes[turn % sizes.length],
      seed: own,
      library,
    });
    if (!page) duds++;
    else if (!best || page.best.score < best.page.best.score)
      best = { page, seed: own };
    await rest();
  }
  while (best && wanted() && spent() < 1) {
    improve(best.page, spent() < 0.85 ? HEAT * (0.85 - spent()) : 0);
    await rest();
  }
  return best && wanted()
    ? [{ geometry: finish(best.page), seed: best.seed }]
    : [];
}

/** Whether a style has room for this payload and caption, by the engine's own limits. */
export function capacity(
  style: ArtStyle,
  payload: string,
  caption: string,
): { ok: true } | { ok: false; reason: 'payload' | 'caption' } {
  if (style === 'doodle') {
    if (sizesFor(payload, caption).length) return { ok: true };
    const wordless = caption !== '' && sizesFor(payload, '').length > 0;
    return { ok: false, reason: wordless ? 'caption' : 'payload' };
  }
  const version = versionFor(payload);
  if (version === null) return { ok: false, reason: 'payload' };
  return !caption || fitMessage(caption, version).kept === caption
    ? { ok: true }
    : { ok: false, reason: 'caption' };
}

/** What a scanner can repair in this drawing and how much of it the engine may have used up. */
export function correctionOf({ size, style }: ArtGeometry) {
  const version = (size - 17) / 4;
  const spends: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 5, 5: 6 }; // SPEND in doodle-page.js
  return {
    level: 'L' as const,
    repairable: VERSIONS[version].t,
    spent: style === 'icons' ? 1 : spends[version],
  };
}
