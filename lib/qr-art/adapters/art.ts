import { capacity, correctionOf } from '../search.ts';
import { checkCaption } from '../caption.ts';
import { searchPages } from '../crew.ts';
import { checkPalette } from '../palette.ts';
import { renderArt } from '../svg.ts';
import {
  StudioProblem,
  type ArtComposition,
  type ArtStyle,
  type StyleAdapter,
} from '../types.ts';

/** How long to look for a page. Icons are laid out in one go and need less. */
const SEARCH_MS = { doodle: 4000, icons: 2200 } satisfies Record<
  ArtStyle,
  number
>;

function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}

export function artAdapter(style: ArtStyle): StyleAdapter {
  const name = style === 'doodle' ? 'Doodle' : 'Icons';
  return {
    style,
    check({ payload, caption }, look) {
      const words = checkCaption(caption);
      const room = capacity(style, payload, words);
      if (!room.ok && room.reason === 'payload') {
        const bytes = new TextEncoder().encode(payload).length;
        const icons = style === 'doodle' && capacity('icons', payload, '').ok;
        throw new StudioProblem(
          'capacity',
          `This content (${bytes} bytes) leaves ${name} no room to draw. Shorten it${icons ? ', try Icons,' : ''} or use Classic, which holds more. Nothing you typed is lost.`,
          ['classic'],
        );
      }
      if (!room.ok)
        throw new StudioProblem(
          'caption',
          `This caption does not fit an ${name} code. Shorten it or remove it.`,
          ['caption', 'classic'],
        );
      checkPalette(look, style);
    },
    async compose(request, signal) {
      const caption = checkCaption(request.caption);
      const { payload, theme, seed } = request;
      const pages = await searchPages(
        { style, payload, caption, theme, seed },
        SEARCH_MS[style],
        signal,
      );
      return pages.map(({ geometry, seed: own }): ArtComposition =>
        freeze({
          id: `${style}-${theme}-${own}-${geometry.size}-${geometry.score}`,
          style,
          payload,
          caption: request.caption,
          theme,
          seed: own,
          modules: geometry.size,
          correction: correctionOf(geometry),
          geometry,
        }),
      );
    },
    render(composition, look, decor) {
      if (composition.style === 'classic')
        throw new Error('Not an art composition');
      return renderArt(composition, look, decor);
    },
  };
}
