import { X } from 'lucide-react';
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
    <svg viewBox="0 0 46 46" fill="currentColor" aria-hidden="true">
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
      <div className="flex justify-between">
        <fieldset>
          <legend className="sr-only">Modules</legend>
          <div className="choices">
            {DOT_STYLES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                onClick={() => onDotStyle(value)}
                aria-pressed={dotStyle === value}
                aria-label={label}
                title={label}
                className="module-choice choice"
              >
                <ModuleSample style={value} />
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="sr-only">Finder style</legend>
          <div className="choices">
            {EYE_STYLES.map(({ value, label, radius }) => (
              <button
                key={value}
                type="button"
                className="module-choice choice"
                aria-pressed={eyeStyle === value}
                aria-label={`${label} finder`}
                title={`${label} finder`}
                onClick={() => onEyeStyle(value)}
              >
                <svg viewBox="0 0 32 32" aria-hidden="true">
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
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="setting-row">
        <span>Center icon</span>
        <div className="flex min-w-0">
          <IconPicker selected={icon} onSelect={onIcon} />
          {icon && (
            <button
              type="button"
              className="icon-button"
              aria-label="Remove center icon"
              title="Remove"
              onClick={() => onIcon('')}
            >
              <X aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      {iconError && (
        <output className="field-hint" data-bad="true">
          {iconError}{' '}
          <button type="button" className="underline" onClick={onRetryIcon}>
            Retry
          </button>
        </output>
      )}
    </>
  );
}
