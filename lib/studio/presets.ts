import type { Look, QrStyle } from '../qr-art/types.ts';

export type Design = { readonly style: QrStyle } & Omit<Look, 'iconData'>;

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
  shape: 'circle',
  ink: '#11130f',
  paper: '#ffffff',
  transparent: false,
  accent: 'auto',
  dotStyle: 'dots',
  eyeStyle: 'extra-rounded',
};
