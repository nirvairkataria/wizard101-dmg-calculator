import type { School } from '../engine/types';

export const SCHOOL_INFO: Record<School, { label: string; color: string }> = {
  fire: { label: 'Fire', color: '#e8572a' },
  ice: { label: 'Ice', color: '#56b6e8' },
  storm: { label: 'Storm', color: '#a46ee6' },
  myth: { label: 'Myth', color: '#e6c22e' },
  life: { label: 'Life', color: '#4fbf5b' },
  death: { label: 'Death', color: '#8f8f9c' },
  balance: { label: 'Balance', color: '#d29a5a' },
};

export const CAST_SCHOOL_COLOR: Record<string, string> = {
  ...Object.fromEntries(Object.entries(SCHOOL_INFO).map(([k, v]) => [k, v.color])),
  astral: '#e9e3c9',
  shadow: '#5a4a6e',
};
