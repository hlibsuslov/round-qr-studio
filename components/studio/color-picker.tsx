export function ColorPicker({
  label,
  value,
  presets,
  onChange,
  automatic,
}: {
  label: string;
  value: string;
  presets: string[];
  onChange: (value: string) => void;
  /** Offers "Auto" as a value; the string says what it does. */
  automatic?: string;
}) {
  const isAuto = value === 'auto';
  return (
    <div className="color-picker">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold">{label}</span>
        <label className="relative flex min-h-9 cursor-pointer items-center gap-2 border-b border-input px-1">
          <span className="font-mono text-[10px] uppercase text-muted-foreground">
            {value}
          </span>
          {!isAuto && (
            <span
              className="size-5 rounded-sm border"
              style={{ backgroundColor: value }}
            />
          )}
          <input
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label={`Custom ${label} color`}
            type="color"
            value={isAuto ? presets[0] : value}
            onChange={(event) => onChange(event.target.value)}
          />
        </label>
      </div>
      <div className="grid grid-cols-6 gap-2">
        {presets.map((preset) => (
          <button
            key={preset}
            type="button"
            aria-label={`${label}: ${preset}`}
            aria-pressed={value === preset}
            onClick={() => onChange(preset)}
            className="color-swatch"
            style={{ backgroundColor: preset }}
          />
        ))}
        {automatic && (
          <button
            type="button"
            className="color-swatch text-[11px] font-medium"
            aria-label={`${label}: ${automatic}`}
            title={automatic}
            aria-pressed={isAuto}
            onClick={() => onChange('auto')}
          >
            Auto
          </button>
        )}
      </div>
    </div>
  );
}
