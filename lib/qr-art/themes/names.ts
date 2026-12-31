/** The sets of doodles to choose from. Kept apart from the drawings, so that the page can list them at once. */
export const THEMES = [
  { id: 'original', label: 'Original' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'web3', label: 'Web3' },
  { id: 'school', label: 'School' },
  { id: 'work', label: 'Work' },
  { id: 'business', label: 'Business' },
  { id: 'cafe', label: 'Cafe' },
  { id: 'travel', label: 'Travel' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];
