import type { Look, QrStyle } from '../qr-art/types.ts';
import type { ThemeId } from '../qr-art/themes/names.ts';
import { ART_SPACING } from '../qr-art/frame.ts';
import { MAX_QR_BYTES } from '../qr-content.ts';
import { CLASSIC_SPACING } from '../qr-shape.ts';

/** How much each style holds at most. */
export const STYLE_BYTES: Record<QrStyle, number> = {
  classic: MAX_QR_BYTES,
  doodle: 106,
  icons: 263,
};

export type Design = {
  readonly style: QrStyle;
  readonly theme: ThemeId;
  /** Null leaves it to the style. */
  readonly spacing: number | null;
} & Omit<Look, 'iconData' | 'spacing'>;

/** The space around the code that suits a style best. */
export const spacingOf = ({
  style,
  spacing,
}: Pick<Design, 'style' | 'spacing'>) =>
  spacing ?? (style === 'classic' ? CLASSIC_SPACING : ART_SPACING);

/** Starting points made of ordinary settings: everything stays editable, and content is never touched. */
export const PRESETS: {
  readonly name: string;
  readonly hint: string;
  readonly design: Partial<Design> & { readonly style: QrStyle };
}[] = [
  {
    name: 'Mono Classic',
    hint: 'Round dots in a circle',
    design: {
      style: 'classic',
      shape: 'circle',
      ink: '#11130f',
      paper: '#ffffff',
      dotStyle: 'dots',
      eyeStyle: 'extra-rounded',
    },
  },
  {
    name: 'Ink Doodle',
    hint: 'Blue pen on cream paper',
    design: {
      style: 'doodle',
      shape: 'circle',
      ink: '#153e75',
      paper: '#f4f1e8',
    },
  },
  {
    name: 'Playful Icons',
    hint: 'Bright icons on white',
    design: {
      style: 'icons',
      shape: 'square',
      ink: '#5b21b6',
      paper: '#ffffff',
      accent: '#ffd65c',
    },
  },
];

export const INITIAL_DESIGN: Design = {
  style: 'classic',
  theme: 'original',
  shape: 'circle',
  ink: '#11130f',
  paper: '#ffffff',
  transparent: false,
  spacing: null,
  accent: 'auto',
  dotStyle: 'dots',
  eyeStyle: 'extra-rounded',
};
