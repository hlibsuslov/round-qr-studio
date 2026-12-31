import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { EyeStyle } from '@/lib/qr-art/types';
import type { DotStyle } from '@/lib/qr-shape';
import { IconPicker } from './icon-picker';

const DOT_STYLES: { value: DotStyle; label: string }[] = [
  { value: 'square', label: 'Pixels' },
  { value: 'dots', label: 'Dots' },
  { value: 'rounded', label: 'Soft' },
  { value: 'classy', label: 'Cut' },
  { value: 'classy-rounded', label: 'Flow' },
  { value: 'extra-rounded', label: 'Pills' },
];
const EYE_STYLES: { value: EyeStyle; label: string; radius: number }[] = [
  { value: 'square', label: 'Square', radius: 0 },
  { value: 'extra-rounded', label: 'Rounded', radius: 7 },
  { value: 'dot', label: 'Circle', radius: 12 },
];

function ModuleSample({ style }: { style: DotStyle }) {
  const cells = [
    [0, 0],
    [1, 0],
    [3, 0],
    [0, 1],
    [2, 1],
    [3, 1],
    [0, 2],
    [1, 2],
    [2, 2],
    [3, 3],
    [1, 3],
  ];
  return (
    <svg
      viewBox="0 0 46 46"
      className="size-11"
      fill="currentColor"
      aria-hidden="true"
    >
      {cells.map(([x, y]) => {
        const key = `${x}-${y}`;
        if (style === 'dots')
          return <circle key={key} cx={x * 12 + 5} cy={y * 12 + 5} r="4" />;
        if (style === 'classy' || style === 'classy-rounded') {
          const radius = style === 'classy' ? 4 : 8;
          return (
            <path
              key={key}
              transform={`translate(${x * 12},${y * 12})`}
              d={`M${radius} 0H10V${10 - radius}Q10 10 ${10 - radius} 10H0V${radius}Q0 0 ${radius} 0Z`}
            />
          );
        }
        const radius = style === 'square' ? 0 : style === 'rounded' ? 2.5 : 5;
        return (
          <rect
            key={key}
            x={x * 12}
            y={y * 12}
            width="10"
            height="10"
            rx={radius}
          />
        );
      })}
    </svg>
  );
}

/** Settings only the Classic engine has. They keep their values while another style is active. */
export function ClassicOptions({
  dotStyle,
  eyeStyle,
  icon,
  iconError,
  onDotStyle,
  onEyeStyle,
  onIcon,
  onRetryIcon,
}: {
  dotStyle: DotStyle;
  eyeStyle: EyeStyle;
  icon: string;
  iconError: string;
  onDotStyle: (style: DotStyle) => void;
  onEyeStyle: (style: EyeStyle) => void;
  onIcon: (icon: string) => void;
  onRetryIcon: () => void;
}) {
  return (
    <>
      <fieldset>
        <legend className="option-label">Modules</legend>
        <div className="grid grid-cols-6 gap-2">
          {DOT_STYLES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => onDotStyle(value)}
              aria-pressed={dotStyle === value}
              aria-label={label}
              title={label}
              className="module-choice visual-choice"
            >
              <ModuleSample style={value} />
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <fieldset>
          <legend className="option-label">Finder style</legend>
          <div className="grid grid-cols-3 gap-2">
            {EYE_STYLES.map(({ value, label, radius }) => (
              <button
                key={value}
                type="button"
                className="finder-choice visual-choice"
                aria-pressed={eyeStyle === value}
                aria-label={label + ' finder'}
                onClick={() => onEyeStyle(value)}
              >
                <svg viewBox="0 0 32 32" className="size-7" aria-hidden="true">
                  <rect
                    x="4"
                    y="4"
                    width="24"
                    height="24"
                    rx={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <rect
                    x="11"
                    y="11"
                    width="10"
                    height="10"
                    rx={value === 'square' ? 0 : 5}
                    fill="currentColor"
                  />
                </svg>
                <span>{label}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <div>
          <span className="option-label">Center icon</span>
          <div className="flex gap-2">
            <IconPicker selected={icon} onSelect={onIcon} />
            {icon && (
              <Button
                variant="outline"
                size="icon-lg"
                className="h-[72px] w-11 rounded-sm"
                aria-label="Remove center icon"
                onClick={() => onIcon('')}
              >
                <X />
              </Button>
            )}
          </div>
          {iconError && (
            <output className="mt-2 block text-xs text-destructive">
              {iconError}{' '}
              <button type="button" className="underline" onClick={onRetryIcon}>
                Retry
              </button>
            </output>
          )}
        </div>
      </div>
    </>
  );
}
