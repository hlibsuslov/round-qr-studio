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
  const custom = !isAuto && !presets.includes(value);
  return (
    <fieldset className="color-row">
      <legend className="sr-only">{label}</legend>
      <span className="option-label" aria-hidden="true">
        {label}
      </span>
      <div className="color-choices">
        {presets.map((preset) => (
          <button
            key={preset}
            type="button"
            aria-label={`${label}: ${preset}`}
            aria-pressed={value === preset}
            onClick={() => onChange(preset)}
            className="color-swatch"
          >
            <span style={{ backgroundColor: preset }} />
          </button>
        ))}
        {automatic && (
          <button
            type="button"
            className="color-swatch"
            aria-label={`${label}: ${automatic}`}
            title={automatic}
            aria-pressed={isAuto}
            onClick={() => onChange('auto')}
          >
            <span className="text-[9px] font-semibold">Auto</span>
          </button>
        )}
        <label className="color-swatch" data-custom={custom} title="Any color">
          <span className="custom-color">
            <span style={{ backgroundColor: custom ? value : undefined }} />
          </span>
          <input
            aria-label={`Custom ${label} color`}
            type="color"
            value={isAuto ? presets[0] : value}
            onChange={(event) => onChange(event.target.value)}
          />
        </label>
      </div>
    </fieldset>
  );
}
