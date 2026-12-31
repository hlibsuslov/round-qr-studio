import { useEffect, useRef, useState } from 'react';
import type { Rendered } from '@/lib/qr-art/types';

/** Plays the strokes of the picture on show over it. A new picture ends the show. */
export function useReplay(rendered: Rendered | null, enabled: boolean) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [showing, setShowing] = useState<Rendered | null>(null);
  const playing = enabled && !!rendered && showing === rendered;

  useEffect(() => {
    const target = canvasRef.current;
    if (!playing || !rendered || !target) return;
    const controller = new AbortController();
    const side = Math.round(
      target.clientWidth * Math.min(2, window.devicePixelRatio || 1),
    );
    target.width = side;
    target.height = side;
    import('@/lib/qr-art/film')
      .then(({ replay }) =>
        replay(rendered, target, controller.signal, {
          calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
        }),
      )
      .catch(() => {
        // The still picture stays underneath, so there is nothing to repair.
      })
      .finally(() => {
        if (!controller.signal.aborted) setShowing(null);
      });
    return () => controller.abort();
  }, [playing, rendered]);

  return {
    canvasRef,
    playing,
    toggle: () => setShowing(playing ? null : rendered),
  };
}
