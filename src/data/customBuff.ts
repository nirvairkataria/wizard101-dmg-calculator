import { SCHOOLS, type BuffCategory, type BuffDef, type School } from '../engine/types';
import { CATEGORY_LABEL } from './buffs';

/** Starting values for a buff typed in by name that isn't in the library. Everything stays editable. */
const TEMPLATE: Record<BuffCategory, Omit<BuffDef, 'id' | 'name' | 'castSchool' | 'affects' | 'category'>> = {
  blade: { layer: 'charm', stat: 'damage', value: 35 },
  trap: { layer: 'ward', stat: 'damage', value: 40 },
  weakness: { layer: 'charm', stat: 'damage', value: -25 },
  shield: { layer: 'ward', stat: 'damage', value: -50 },
  absorb: { layer: 'ward', stat: 'damage', value: 250, flat: true },
  aura: { layer: 'aura', stat: 'damage', value: 20, rounds: 4 },
  global: { layer: 'global', stat: 'damage', value: 25 },
  'heal-boost': { layer: 'charm', stat: 'healing', value: 35 },
  'heal-debuff': { layer: 'ward', stat: 'healing', value: -30 },
};

export const CUSTOM_ORDER: BuffCategory[] = ['blade', 'trap', 'weakness', 'shield', 'absorb', 'aura', 'global', 'heal-boost', 'heal-debuff'];

/**
 * Words in a name that hint at its type, checked in this order: card-type words (trap, blade, shield)
 * come before theme words (doom, aura) so "Firetrap of Doom" reads as a trap.
 */
const HINTS: [BuffCategory, RegExp][] = [
  ['heal-debuff', /infect|poison|plague|heal\s*(down|debuff|cut)/],
  ['heal-boost', /guiding|heal\s*(up|boost)|healing\s*(charm|blade)/],
  ['absorb', /absorb|bracer/],
  ['shield', /shield|tower|legion|armou?r|aegis|guard|ward\b/],
  ['weakness', /weak|dampen|smoke/],
  ['trap', /trap|hex|curse|feint|mark/],
  ['blade', /blade|sharp|charm|boost/],
  ['aura', /aura|amplify|furnace|vengeance|virulence|frenzy|berserk/],
  ['global', /global|sanctuary|doom|bubble/],
];

export function guessCategory(name: string): BuffCategory | null {
  const n = name.toLowerCase();
  return HINTS.find(([, re]) => re.test(n))?.[0] ?? null;
}

export function guessSchool(name: string): School | null {
  const n = name.toLowerCase();
  return SCHOOLS.find((s) => n.includes(s)) ?? null;
}

/** One ready-made definition per buff type for a custom name; the best guess comes first. */
export function customBuffDefs(rawName: string): BuffDef[] {
  const name = rawName.trim();
  if (!name) return [];
  const guess = guessCategory(name) ?? 'blade';
  const school = guessSchool(name);
  const order = [guess, ...CUSTOM_ORDER.filter((c) => c !== guess)];
  return order.map((category) => ({
    ...TEMPLATE[category],
    id: `custom-${category}`,
    name,
    category,
    castSchool: school ?? (category === 'aura' ? 'astral' : 'balance'),
    affects: school ? [school] : 'all',
    note: `Custom ${CATEGORY_LABEL[category].toLowerCase()}: check the value and schools.`,
  }));
}
