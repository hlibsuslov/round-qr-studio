import { Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { FilmMethod } from '@/lib/qr-art/film';
import type { Rendered } from '@/lib/qr-art/types';
import type { ContentType } from '@/lib/qr-content';
import {
  DEFAULT_PNG_SIZE,
  downloadFilm,
  downloadPicture,
  fileName,
  PNG_SIZES,
  type PngSize,
} from '@/lib/qr-download';

type Format = 'png' | 'svg' | 'video';

/** Every export starts from the one picture passed in, whatever happens to the settings meanwhile. */
export function ExportBar({
  rendered,
  contentType,
  animated,
}: {
  /** The current picture, or null while there is nothing that may be saved. */
  rendered: Rendered | null;
  contentType: ContentType;
  animated: boolean;
}) {
  const [chosen, setChosen] = useState<Format>('png');
  const [size, setSize] = useState<PngSize>(DEFAULT_PNG_SIZE);
  const [busy, setBusy] = useState(false);
  const [filmed, setFilmed] = useState(0);
  const [failure, setFailure] = useState<{
    for: Rendered;
    text: string;
  } | null>(null);
  /** undefined until asked, null if this browser cannot make a video. */
  const [method, setMethod] = useState<FilmMethod | null | undefined>();
  const lock = useRef(false);
  const filming = useRef<AbortController | null>(null);
  const format = chosen === 'video' && !animated ? 'png' : chosen;

  useEffect(() => {
    if (!animated || method !== undefined) return;
    let wanted = true;
    void import('@/lib/qr-art/film')
      .then(({ filmMethod }) => filmMethod())
      .catch(() => null)
      .then((found) => {
        if (wanted) setMethod(found);
      });
    return () => {
      wanted = false;
    };
  }, [animated, method]);

  // A video of a picture that is no longer on show is of no use to anyone.
  useEffect(() => () => filming.current?.abort(), [rendered]);

  const videoName = method?.extension === 'webm' ? 'WebM' : 'MP4';
  const noVideo = format === 'video' && method === null;

  async function save() {
    if (!rendered || lock.current) return;
    lock.current = true;
    setBusy(true);
    setFailure(null);
    const name = fileName(rendered, contentType);
    try {
      if (format !== 'video')
        await downloadPicture(rendered, name, format, size);
      else if (method) {
        const controller = new AbortController();
        filming.current = controller;
        setFilmed(0);
        await downloadFilm(
          method,
          rendered,
          name,
          (share) => setFilmed(Math.floor(share * 100)),
          controller.signal,
        );
      }
    } catch (error) {
      if (!filming.current?.signal.aborted)
        setFailure({
          for: rendered,
          text:
            format === 'video'
              ? 'This browser could not make the video. PNG and SVG still work.'
              : error instanceof Error && error.message.startsWith('This size')
                ? error.message
                : 'Download failed. Please try again or choose another format.',
        });
    } finally {
      filming.current = null;
      lock.current = false;
      setBusy(false);
    }
  }

  const formats: { value: Format; label: string }[] = [
    { value: 'png', label: 'PNG' },
    { value: 'svg', label: 'SVG' },
    ...(animated ? [{ value: 'video' as const, label: videoName }] : []),
  ];
  const label = formats.find(({ value }) => value === format)?.label;
  const note = noVideo
    ? 'This browser cannot save video. Choose PNG or SVG.'
    : failure && failure.for === rendered
      ? failure.text
      : format === 'video' && method?.extension === 'webm'
        ? 'This browser records WebM instead of MP4. Some apps and iPhones do not play it.'
        : format === 'video'
          ? 'About 10 seconds. Only the finished code at the end scans.'
          : '';

  return (
    <div className="export-bar">
      <div className="export-controls">
        <fieldset className="format-choice" aria-label="Download format">
          {formats.map(({ value, label: text }) => (
            <button
              key={value}
              type="button"
              className="visual-choice"
              aria-pressed={format === value}
              disabled={busy}
              onClick={() => setChosen(value)}
            >
              {text}
            </button>
          ))}
        </fieldset>
        {format === 'png' && (
          <select
            className="size-choice"
            aria-label="PNG size"
            value={size}
            disabled={busy}
            onChange={(event) =>
              setSize(
                PNG_SIZES.find((one) => one === Number(event.target.value)) ??
                  DEFAULT_PNG_SIZE,
              )
            }
          >
            {PNG_SIZES.map((one) => (
              <option key={one} value={one}>
                {one} px
              </option>
            ))}
          </select>
        )}
        <Button
          className="download-button"
          aria-label={`Download ${label}`}
          onClick={save}
          disabled={!rendered || busy || noVideo}
        >
          <Download data-icon="inline-start" />
          {busy && format === 'video' ? `Filming ${filmed}%` : 'Download'}
        </Button>
      </div>
      <output
        className={`export-note ${failure || noVideo ? 'text-destructive' : 'text-muted-foreground'}`}
      >
        {note}
      </output>
    </div>
  );
}
