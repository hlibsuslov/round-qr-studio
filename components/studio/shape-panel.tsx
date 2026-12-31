import type { ShapeType } from '@/lib/qr-shape';
import type { Studio } from './use-studio';

const SHAPES: { value: ShapeType; label: string; path: string }[] = [
  {
    value: 'circle',
    label: 'Circle',
    path: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18Z',
  },
  { value: 'square', label: 'Square', path: 'M4 4h16v16H4Z' },
  { value: 'hexagon', label: 'Hexagon', path: 'M7 3.5h10l5 8.5-5 8.5H7L2 12Z' },
  { value: 'triangle', label: 'Triangle', path: 'M12 3l10 18H2Z' },
];

export function ShapePanel({ studio: { design, change } }: { studio: Studio }) {
  return (
    <fieldset>
      <legend className="sr-only">Shape</legend>
      <div className="choices">
        {SHAPES.map(({ value, label, path }) => (
          <button
            key={value}
            type="button"
            onClick={() => change({ shape: value })}
            aria-pressed={design.shape === value}
            title={label}
            className="shape-choice choice"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={path} />
            </svg>
            <span className="sr-only">{label}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
