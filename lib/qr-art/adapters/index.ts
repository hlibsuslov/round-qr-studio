import type { QrStyle, StyleAdapter } from '../types.ts';

/** Each engine is loaded when its style is first used. */
export async function loadAdapter(style: QrStyle): Promise<StyleAdapter> {
  if (style === 'classic') return (await import('./classic.ts')).classicAdapter;
  return (await import('./art.ts')).artAdapter(style);
}
