import { ArrowLeftRight, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MIN_CONTRAST } from '@/lib/color-contrast';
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
  const { design, change, contrast, centerIcon } = studio;
  const classic = design.style === 'classic';
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="section-label mb-0">Appearance</h2>
        <span
          className={`contrast-label ${contrast >= MIN_CONTRAST ? 'text-muted-foreground' : 'text-amber-800'}`}
        >
          {classic && design.transparent
            ? 'Contrast depends on placement'
            : `${contrast.toFixed(1)}:1 contrast`}
        </span>
      </div>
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
      <div className="grid gap-3 sm:grid-cols-2">
        <ColorPicker
          label={classic ? 'QR modules' : 'Ink'}
          value={design.ink}
          presets={INKS}
          onChange={studio.setInk}
        />
        <ColorPicker
          label="Shape background"
          value={design.paper}
          presets={PAPERS}
          onChange={studio.setPaper}
        />
        {design.style === 'icons' && (
          <ColorPicker
            label="Icon fill"
            value={design.accent}
            presets={FILLS}
            automatic="Match the ink"
            onChange={(accent) => change({ accent })}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-sm"
          onClick={studio.swapColors}
        >
          <ArrowLeftRight /> Swap colors
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-sm"
          onClick={studio.raiseContrast}
        >
          <Sparkles /> Auto contrast
        </Button>
      </div>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm font-medium">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-black"
          checked={design.transparent}
          onChange={(event) => change({ transparent: event.target.checked })}
          aria-describedby="transparent-background-hint"
        />
        <span>
          Transparent background
          <span
            id="transparent-background-hint"
            className="mt-1 block text-xs font-normal text-muted-foreground"
          >
            {classic
              ? 'Keep only the QR code and decorative dots in PNG and SVG.'
              : 'The code keeps a light square of its own, so that it still scans on any background.'}
          </span>
        </span>
      </label>
    </>
  );
}
