import NextImage from 'next/image';
import { Input } from '@/components/ui/input';
import type { QrStyle } from '@/lib/qr-art/types';
import { PRESETS } from '@/lib/studio/presets';
import type { Studio } from './use-studio';

// Real codes for https://example.com, made by scripts/build-style-previews.mjs.
const STYLES: { value: QrStyle; label: string; hint: string }[] = [
  { value: 'classic', label: 'Classic', hint: 'Clean modules' },
  { value: 'doodle', label: 'Doodle', hint: 'Drawn by hand' },
  { value: 'icons', label: 'Icons', hint: 'Made of icons' },
];

export function StylePanel({ studio }: { studio: Studio }) {
  const { design, change, caption, setCaption, snapshot } = studio;
  const captionProblem =
    snapshot.problem?.code === 'caption' ? snapshot.problem.message : '';
  return (
    <>
      <fieldset>
        <legend className="section-label">Style</legend>
        <div className="grid grid-cols-3 gap-2">
          {STYLES.map(({ value, label, hint }) => (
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
              <span className="text-xs font-semibold">{label}</span>
              <span className="text-[11px] text-muted-foreground">{hint}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {design.style !== 'classic' && (
        <label className="block">
          <span className="option-label">
            Caption in the drawing (optional)
          </span>
          <Input
            className="h-11 rounded-sm bg-background"
            value={caption}
            placeholder="hello"
            autoComplete="off"
            aria-invalid={!!captionProblem}
            aria-describedby="caption-hint"
            onChange={(event) => setCaption(event.target.value)}
          />
          <span
            id="caption-hint"
            className={`mt-2 block text-xs leading-5 ${captionProblem ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {captionProblem ||
              'People read these words in the picture. Scanning still opens your content, not the caption, so keep passwords out of it.'}
          </span>
        </label>
      )}
      <div>
        <span className="option-label">Presets</span>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(({ name, hint, design: preset }) => (
            <button
              key={name}
              type="button"
              className="visual-choice min-h-11 px-3 text-xs font-medium"
              title={hint}
              onClick={() => change(preset)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
