import NextImage from 'next/image';
import { Input } from '@/components/ui/input';
import { THEMES } from '@/lib/qr-art/themes/names';
import type { QrStyle } from '@/lib/qr-art/types';
import { PRESETS } from '@/lib/studio/presets';
import type { Studio } from './use-studio';

// Real codes for https://example.com, made by scripts/build-style-previews.mjs.
const STYLES: { value: QrStyle; label: string }[] = [
  { value: 'classic', label: 'Classic' },
  { value: 'doodle', label: 'Doodle' },
  { value: 'icons', label: 'Icons' },
];

export function StylePanel({ studio }: { studio: Studio }) {
  const { design, change, caption, setCaption, snapshot } = studio;
  const captionProblem =
    snapshot.problem?.code === 'caption' ? snapshot.problem.message : '';
  return (
    <>
      <fieldset>
        <legend className="sr-only">Style</legend>
        <div className="grid grid-cols-3 gap-2">
          {STYLES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              className="style-choice"
              aria-pressed={design.style === value}
              onClick={() => change({ style: value })}
            >
              <NextImage
                src={`/styles/${value}.svg`}
                alt=""
                width={120}
                height={120}
                unoptimized
              />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {design.style === 'doodle' && (
        <fieldset>
          <legend className="sr-only">Theme</legend>
          <div className="theme-choices">
            {THEMES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                className="style-choice"
                aria-pressed={design.theme === id}
                onClick={() => change({ theme: id })}
              >
                <NextImage
                  src={`/styles/theme-${id}.svg`}
                  alt=""
                  width={40}
                  height={40}
                  unoptimized
                />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {design.style !== 'classic' && (
        <label className="block">
          <span className="sr-only">Caption in the drawing, optional</span>
          <Input
            value={caption}
            placeholder="Caption"
            autoComplete="off"
            aria-invalid={!!captionProblem}
            aria-describedby="caption-hint"
            onChange={(event) => setCaption(event.target.value)}
          />
          <span
            id="caption-hint"
            className={captionProblem ? 'field-hint' : 'sr-only'}
            data-bad={!!captionProblem}
          >
            {captionProblem || 'For people. Scanners ignore it.'}
          </span>
        </label>
      )}
      <fieldset>
        <legend className="sr-only">Presets</legend>
        <div className="flex flex-wrap justify-between">
          {PRESETS.map(({ name, hint, design: preset }) => (
            <button
              key={name}
              type="button"
              className="text-button"
              title={hint}
              onClick={() => change(preset)}
            >
              <span
                className="preset-colors"
                style={{ background: preset.paper, color: preset.ink }}
                aria-hidden="true"
              />
              {name}
            </button>
          ))}
        </div>
      </fieldset>
    </>
  );
}
