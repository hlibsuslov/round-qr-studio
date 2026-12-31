import { ArrowUpDown } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { ClassicOptions } from './classic-options';
import { ColorPicker } from './color-picker';
import type { Studio } from './use-studio';

const INKS = ['#11130f', '#173c2b', '#153e75', '#5b21b6', '#9f1239', '#ffffff'];
const PAPERS = [
  '#ffffff',
  '#f4f1e8',
  '#dff86a',
  '#dff5ff',
  '#f3e8ff',
  '#11130f',
];
const FILLS = ['#ffd65c', '#ffcf9e', '#f3e07a', '#ffc9dc', '#bfe8ff'];

export function AppearancePanel({ studio }: { studio: Studio }) {
  const { design, change, centerIcon } = studio;
  const classic = design.style === 'classic';
  return (
    <>
      {classic && (
        <ClassicOptions
          dotStyle={design.dotStyle}
          eyeStyle={design.eyeStyle}
          icon={studio.icon}
          iconError={centerIcon.error}
          onDotStyle={(dotStyle) => change({ dotStyle })}
          onEyeStyle={(eyeStyle) => change({ eyeStyle })}
          onIcon={studio.setIcon}
          onRetryIcon={centerIcon.retry}
        />
      )}
      <div className="color-rows">
        <div>
          <ColorPicker
            label="Ink"
            value={design.ink}
            presets={INKS}
            onChange={studio.setInk}
          />
          <ColorPicker
            label="Paper"
            value={design.paper}
            presets={PAPERS}
            onChange={studio.setPaper}
          />
          {design.style === 'icons' && (
            <ColorPicker
              label="Fill"
              value={design.accent}
              presets={FILLS}
              automatic="Match the ink"
              onChange={(accent) => change({ accent })}
            />
          )}
        </div>
        <button
          type="button"
          className="icon-button swap-colors"
          aria-label="Swap colors"
          title="Swap colors"
          onClick={studio.swapColors}
        >
          <ArrowUpDown aria-hidden="true" />
        </button>
      </div>
      <label className="setting-row" htmlFor="transparent">
        Transparent
        <Switch
          id="transparent"
          aria-label="Transparent"
          checked={design.transparent}
          onCheckedChange={(transparent) => change({ transparent })}
        />
      </label>
    </>
  );
}
