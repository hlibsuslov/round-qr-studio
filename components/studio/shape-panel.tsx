import { Slider } from '@/components/ui/slider';
import { MAX_SPACING } from '@/lib/qr-art/frame';
import { shapePath, type ShapeType } from '@/lib/qr-shape';
import { spacingOf } from '@/lib/studio/presets';
import type { Studio } from './use-studio';

const SHAPES: { value: ShapeType; label: string }[] = [
  { value: 'circle', label: 'Circle' },
  { value: 'square', label: 'Square' },
  { value: 'hexagon', label: 'Hexagon' },
  { value: 'triangle', label: 'Triangle' },
  { value: 'heart', label: 'Heart' },
  { value: 'flower', label: 'Flower' },
  { value: 'shield', label: 'Shield' },
  { value: 'bubble', label: 'Bubble' },
];

export function ShapePanel({ studio: { design, change } }: { studio: Studio }) {
  return (
    <>
      <fieldset>
        <legend className="sr-only">Shape</legend>
        <div className="shape-choices">
          {SHAPES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => change({ shape: value })}
              aria-pressed={design.shape === value}
              className="shape-choice"
            >
              <svg viewBox="0 0 760 760" aria-hidden="true">
                <path d={shapePath(value)} />
              </svg>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {/* A square has nothing around the code. */}
      {design.shape !== 'square' && (
        <div className="setting-row">
          <span id="spacing">Spacing</span>
          <Slider
            aria-labelledby="spacing"
            className="spacing-slider"
            min={0}
            max={MAX_SPACING}
            step={0.5}
            // Needs no measuring, so it also works in a closed tab.
            thumbAlignment="center"
            value={[spacingOf(design)]}
            onValueChange={(value) =>
              change({ spacing: Array.isArray(value) ? value[0] : value })
            }
          />
        </div>
      )}
    </>
  );
}
