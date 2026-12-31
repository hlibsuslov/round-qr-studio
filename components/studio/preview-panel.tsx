import {
  CircleCheck,
  CircleDashed,
  Play,
  Shuffle,
  Square,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import NextImage from 'next/image';
import { useMemo } from 'react';
import { composeQrSvg } from '@/lib/qr-shape';
import type { Remedy } from '@/lib/qr-art/types';
import { ExportBar } from './export-bar';
import { useReplay } from './use-replay';
import type { Studio } from './use-studio';

const REMEDIES: Record<Remedy, string> = {
  retry: 'Try again',
  classic: 'Use Classic',
  square: 'Use Square',
  colors: 'Fix colors',
  caption: 'Remove caption',
};
const STYLE_NAMES = { classic: 'QR', doodle: 'Doodle QR', icons: 'Icons QR' };

/** One sentence about the picture on show, true at every moment. */
function describe({ snapshot, content, centerIcon, design }: Studio) {
  const { phase, problem, scan } = snapshot;
  if (content.error) return { tone: 'bad', text: content.error };
  if (centerIcon.error) return { tone: 'bad', text: centerIcon.error };
  if (problem) return { tone: 'bad', text: problem.message };
  if (phase === 'empty')
    return {
      tone: 'idle',
      text: 'Enter your content to create the QR code.',
    };
  if (centerIcon.pending) return { tone: 'busy', text: 'Loading center icon…' };
  if (phase === 'searching')
    return design.style === 'classic'
      ? { tone: 'busy', text: 'Creating QR code…' }
      : { tone: 'busy', text: 'Drawing a composition that scans…' };
  if (phase === 'checking')
    return { tone: 'busy', text: 'Checking that it scans…' };
  if (phase === 'waiting') return { tone: 'busy', text: 'Updating…' };
  if (scan === 'verified')
    return {
      tone: 'good',
      text: 'Scan verified',
      detail: 'On screen only: try a phone before you print.',
    };
  if (scan === 'unverified')
    return {
      tone: 'warn',
      text: 'Not verified. Test it with a phone before you use it.',
    };
  return { tone: 'busy', text: 'Ready. Checking that it scans…' };
}

export function PreviewPanel({ studio }: { studio: Studio }) {
  const { snapshot, design, contentType, content, exportable } = studio;
  const { result, stale, problem, phase } = snapshot;
  const blank = composeQrSvg(
    design.shape,
    design.transparent ? null : design.paper,
    design.ink,
    design.dotStyle,
    21,
  );
  const svg = content.error || !result ? blank : result.svg;
  const src = useMemo(
    () => `data:image/svg+xml,${encodeURIComponent(svg)}`,
    [svg],
  );
  const art = design.style !== 'classic';
  const { canvasRef, playing, toggle } = useReplay(result, art && exportable);
  const status = describe(studio);
  const old = stale && svg !== blank;
  const transparent =
    svg === blank ? design.transparent : result?.look.transparent;
  const searching = phase === 'searching' && art;

  return (
    <div
      className="studio-preview"
      aria-busy={status.tone === 'busy' && phase !== 'ready'}
    >
      <div className="qr-preview-stage">
        <div className={`qr-shape${transparent ? ' qr-transparent' : ''}`}>
          <NextImage
            className="h-full w-full"
            data-stale={old}
            width={760}
            height={760}
            unoptimized
            src={src}
            alt={
              svg === blank
                ? 'QR preview waiting for data'
                : `${old ? 'Previous ' : ''}${contentType} ${STYLE_NAMES[result?.composition.style ?? 'classic']} code`
            }
          />
          {playing && (
            <canvas
              ref={canvasRef}
              className="replay-canvas"
              aria-hidden="true"
            />
          )}
          {old && <span className="stale-label">Previous result</span>}
        </div>
      </div>

      <div className="preview-status" data-tone={status.tone}>
        {status.tone === 'good' ? (
          <CircleCheck aria-hidden="true" />
        ) : status.tone === 'bad' || status.tone === 'warn' ? (
          <TriangleAlert aria-hidden="true" />
        ) : (
          <CircleDashed aria-hidden="true" />
        )}
        <output aria-live="polite" className="min-w-0 break-words">
          <span className="font-semibold">{status.text}</span>
          {status.detail && (
            <span className="text-muted-foreground"> {status.detail}</span>
          )}
        </output>
      </div>
      {problem && problem.remedies.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {problem.remedies.map((remedy) => (
            <button
              key={remedy}
              type="button"
              className="visual-choice min-h-11 px-4 text-sm font-medium"
              onClick={() => studio.remedy(remedy)}
            >
              {REMEDIES[remedy]}
            </button>
          ))}
        </div>
      )}

      {art && (
        <fieldset className="composition-actions" aria-label="Composition">
          <button
            type="button"
            className="visual-choice"
            onClick={studio.back}
            disabled={!snapshot.canBack}
          >
            <Undo2 aria-hidden="true" /> Back
          </button>
          {searching ? (
            <button
              type="button"
              className="visual-choice"
              onClick={studio.cancel}
            >
              <Square aria-hidden="true" /> Stop
            </button>
          ) : (
            <button
              type="button"
              className="visual-choice"
              onClick={studio.shuffle}
              disabled={!snapshot.canShuffle}
            >
              <Shuffle aria-hidden="true" /> Shuffle
            </button>
          )}
          <button
            type="button"
            className="visual-choice"
            onClick={toggle}
            disabled={!exportable}
          >
            {playing ? (
              <Square aria-hidden="true" />
            ) : (
              <Play aria-hidden="true" />
            )}
            {playing ? 'Skip' : 'Replay'}
          </button>
        </fieldset>
      )}
      <ExportBar
        rendered={exportable ? result : null}
        contentType={contentType}
        animated={art}
      />
    </div>
  );
}
