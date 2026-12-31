import { Check } from 'lucide-react';
import type { ShapeType } from '@/lib/qr-shape';
import type { Studio } from './use-studio';

const SHAPES: { value: ShapeType; label: string }[] = [
  { value: 'circle', label: 'Circle' },
  { value: 'square', label: 'Square' },
  { value: 'hexagon', label: 'Hexagon' },
  { value: 'triangle', label: 'Triangle' },
];

export function ShapePanel({ studio: { design, change } }: { studio: Studio }) {
  return (
    <fieldset>
      <legend className="section-label">Shape</legend>
      <div className="grid grid-cols-4 gap-2">
        {SHAPES.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            onClick={() => change({ shape: value })}
            aria-pressed={design.shape === value}
            className="shape-choice group flex flex-col items-center gap-2 py-2 text-xs font-medium"
          >
            <span
              className={`shape-swatch shape-swatch-${value}`}
              aria-hidden="true"
            >
              {design.shape === value && (
                <Check className="size-5" strokeWidth={2.5} />
              )}
            </span>
            <span className="text-[11px] text-muted-foreground group-aria-pressed:text-foreground">
              {label}
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
