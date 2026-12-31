import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type SetStateAction,
} from 'react';
import { ensureContrast, isLighter } from '@/lib/color-contrast';
import type { Remedy } from '@/lib/qr-art/types';
import {
  INITIAL_FIELDS,
  prepareContent,
  type ContentType,
  type Fields,
} from '@/lib/qr-content';
import { INITIAL_DESIGN, spacingOf, type Design } from '@/lib/studio/presets';
import { StudioSession } from '@/lib/studio/session';
import { useCenterIcon } from './use-center-icon';

const makeSession = () =>
  new StudioSession({
    loadAdapter: async (style) =>
      (await import('@/lib/qr-art/adapters')).loadAdapter(style),
    verify: async (rendered) =>
      (await import('@/lib/qr-art/verify')).verify(rendered),
    nextSeed: () => crypto.getRandomValues(new Uint32Array(1))[0],
  });

/** All settings of the editor and the one session that turns them into a picture. */
export function useStudio() {
  const [contentType, setContentType] = useState<ContentType>('url');
  const [fields, setFields] = useState<Fields>(INITIAL_FIELDS);
  const [design, setDesign] = useState<Design>(INITIAL_DESIGN);
  const [caption, setCaption] = useState('');
  const [icon, setIcon] = useState('');

  const content = useMemo(
    () => prepareContent(contentType, fields),
    [contentType, fields],
  );
  const payload = content.error ? '' : content.payload;
  const { style, ink } = design;
  const centerIcon = useCenterIcon(icon, ink, style === 'classic');

  const [session] = useState(makeSession);
  const snapshot = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  useEffect(() => () => session.dispose(), [session]);
  const { data: iconData, pending, error: iconError } = centerIcon;
  useEffect(() => {
    const { style: current, theme, ...rest } = design;
    session.update({
      payload,
      style: current,
      caption,
      theme,
      look: { ...rest, spacing: spacingOf(design), iconData },
      waiting: pending || !!iconError,
    });
  }, [session, payload, caption, design, iconData, pending, iconError]);

  const change = (next: Partial<Design>) =>
    setDesign((current) => ({ ...current, ...next }));

  const remedies: Record<Remedy, () => void> = {
    retry: () => session.retry(),
    classic: () => change({ style: 'classic' }),
    square: () => change({ shape: 'square' }),
    caption: () => setCaption(''),
    colors: () =>
      setDesign((current) => {
        const inverted = isLighter(current.ink, current.paper);
        const paper = inverted ? current.ink : current.paper;
        return {
          ...current,
          paper,
          ink: ensureContrast(inverted ? current.paper : current.ink, paper),
          accent: 'auto',
        };
      }),
  };

  return {
    contentType,
    setContentType,
    fields,
    setFields: (next: SetStateAction<Fields>) => setFields(next),
    content,
    /** What is on show was made from what is typed now, and it may be saved. */
    exportable:
      snapshot.exportable && snapshot.result?.composition.payload === payload,
    design,
    change,
    caption,
    setCaption,
    icon,
    setIcon,
    centerIcon,
    snapshot,
    setInk: (ink: string) =>
      setDesign((current) => ({
        ...current,
        ink,
        paper: ensureContrast(current.paper, ink),
      })),
    setPaper: (paper: string) =>
      setDesign((current) => ({
        ...current,
        paper,
        ink: ensureContrast(current.ink, paper),
      })),
    swapColors: () =>
      setDesign((current) => ({
        ...current,
        ink: current.paper,
        paper: current.ink,
      })),
    shuffle: () => session.shuffle(),
    cancel: () => session.cancel(),
    back: () => {
      const composition = session.back();
      if (!composition) return;
      setCaption(composition.caption);
      if (composition.style === 'doodle') change({ theme: composition.theme });
    },
    remedy: (kind: Remedy) => remedies[kind](),
  };
}

export type Studio = ReturnType<typeof useStudio>;
