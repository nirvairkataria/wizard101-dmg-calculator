import type { Affects, BuffDef, School } from '../engine/types';

/*
 * Buff library. Values are DEFAULTS that pre-fill the calculator; every value is editable in the
 * UI because KingsIsle rebalances spells from time to time. Values follow the current
 * (post-rebalance) numbers as best we could cross-check them — see docs/MECHANICS.md and please
 * correct anything that has drifted from the wiki.
 */

const EL: School[] = ['fire', 'ice', 'storm'];
const SP: School[] = ['life', 'death', 'myth'];

type Partial_ = Omit<BuffDef, 'id' | 'layer' | 'stat' | 'category'> & { id?: string };
const id = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const blade = (name: string, castSchool: BuffDef['castSchool'], value: number, affects: Affects, extra: Partial<Partial_> = {}): BuffDef => ({
  id: id(name), name, castSchool, value, affects, layer: 'charm', stat: 'damage', category: 'blade', ...extra,
});
const weakness = (name: string, castSchool: BuffDef['castSchool'], value: number, affects: Affects, extra: Partial<Partial_> = {}): BuffDef => ({
  id: id(name), name, castSchool, value, affects, layer: 'charm', stat: 'damage', category: 'weakness', ...extra,
});
const trap = (name: string, castSchool: BuffDef['castSchool'], value: number, affects: Affects, extra: Partial<Partial_> = {}): BuffDef => ({
  id: id(name), name, castSchool, value, affects, layer: 'ward', stat: 'damage', category: 'trap', ...extra,
});
const shield = (name: string, castSchool: BuffDef['castSchool'], value: number, affects: Affects, extra: Partial<Partial_> = {}): BuffDef => ({
  id: id(name), name, castSchool, value, affects, layer: 'ward', stat: 'damage', category: 'shield', ...extra,
});
const global = (name: string, castSchool: BuffDef['castSchool'], value: number, affects: Affects, stat: 'damage' | 'healing' = 'damage', extra: Partial<Partial_> = {}): BuffDef => ({
  id: id(name), name, castSchool, value, affects, layer: 'global', stat, category: 'global', ...extra,
});

export const BUFFS: BuffDef[] = [
  // ---- Blades (charms on caster, +% outgoing) ----
  blade('Fireblade', 'fire', 35, ['fire']),
  blade('Iceblade', 'ice', 35, ['ice'], { aliases: ['Frostblade'] }),
  blade('Stormblade', 'storm', 35, ['storm']),
  blade('Mythblade', 'myth', 35, ['myth']),
  blade('Lifeblade', 'life', 35, ['life']),
  blade('Deathblade', 'death', 35, ['death']),
  blade('Balanceblade', 'balance', 25, 'all'),
  blade('Elemental Blade', 'balance', 35, EL),
  blade('Spirit Blade', 'balance', 35, SP),
  blade('Bladestorm', 'balance', 20, 'all', { note: 'Team-wide. Different spell from Balanceblade, so both stack.' }),
  blade('Dark Tribute', 'death', 35, ['death'], { note: 'Also costs the caster health.' }),

  // ---- Weaknesses (charms on the caster, -% outgoing) ----
  weakness('Weakness', 'balance', -25, 'all'),
  weakness('Elemental Weakness', 'balance', -30, EL),
  weakness('Spirit Weakness', 'balance', -30, SP),
  weakness('Fire Weakness', 'fire', -35, ['fire']),
  weakness('Ice Weakness', 'ice', -35, ['ice']),
  weakness('Storm Weakness', 'storm', -35, ['storm']),
  weakness('Myth Weakness', 'myth', -35, ['myth']),
  weakness('Life Weakness', 'life', -35, ['life']),
  weakness('Death Weakness', 'death', -35, ['death']),
  weakness('Plague', 'death', -20, 'all', { note: 'Hits all enemies.' }),

  // ---- Traps (wards on target, +% incoming) ----
  trap('Fire Trap', 'fire', 40, ['fire']),
  trap('Ice Trap', 'ice', 40, ['ice']),
  trap('Storm Trap', 'storm', 40, ['storm']),
  trap('Myth Trap', 'myth', 40, ['myth']),
  trap('Life Trap', 'life', 40, ['life']),
  trap('Death Trap', 'death', 40, ['death']),
  trap('Hex', 'balance', 30, 'all'),
  trap('Curse', 'death', 30, 'all'),
  trap('Feint', 'death', 70, 'all', { note: 'Also puts a +30% trap on the caster.' }),
  trap('Elemental Trap', 'balance', 30, EL),
  trap('Spirit Trap', 'balance', 30, SP),
  trap('Windstorm', 'storm', 25, ['storm'], { note: 'Hits all enemies.' }),
  trap('Fuel', 'fire', 40, ['fire'], { note: 'Hits all enemies.' }),

  // ---- Shields (wards on target, -% incoming; pierce reduces these) ----
  shield('Fire Shield', 'fire', -80, ['fire']),
  shield('Snow Shield', 'ice', -80, ['ice'], { aliases: ['Frost Shield', 'Ice Shield'] }),
  shield('Storm Shield', 'storm', -80, ['storm']),
  shield('Myth Shield', 'myth', -80, ['myth']),
  shield('Life Shield', 'life', -80, ['life']),
  shield('Death Shield', 'death', -80, ['death']),
  shield('Thermic Shield', 'storm', -70, ['fire', 'ice']),
  shield('Volcanic Shield', 'ice', -70, ['fire', 'storm']),
  shield('Glacial Shield', 'fire', -70, ['ice', 'storm']),
  shield('Ether Shield', 'myth', -70, ['life', 'death']),
  shield('Legend Shield', 'life', -70, ['death', 'myth']),
  shield('Dream Shield', 'death', -70, ['life', 'myth']),
  shield('Tower Shield', 'ice', -50, 'all'),
  shield('Legion Shield', 'ice', -45, 'all', { note: 'Team-wide.' }),
  shield('Elemental Shield', 'balance', -50, EL),
  shield('Spirit Shield', 'balance', -50, SP),

  // ---- Absorbs (wards, flat amount soaked up, then removed) ----
  { id: 'absorb', name: 'Absorb (flat)', castSchool: 'ice', layer: 'ward', stat: 'damage', category: 'absorb', value: 250, flat: true, affects: 'all', note: 'Generic absorb: set the amount it soaks.' },

  // ---- Auras (caster, N rounds, not consumed) ----
  { id: 'aura-custom', name: 'Aura (custom)', castSchool: 'astral', layer: 'aura', stat: 'damage', category: 'aura', value: 20, affects: 'all', rounds: 4, note: 'Set the % and the school it affects.' },

  { id: 'vengeance', name: 'Vengeance', castSchool: 'astral', layer: 'aura', stat: 'crit', category: 'aura', value: 20, affects: 'all', rounds: 4, note: '+20% critical chance for 4 rounds. Chance only, not the multiplier.' },

  // ---- Globals / bubbles ----
  global('Wyldfire', 'fire', 25, ['fire']),
  global('Balefrost', 'ice', 25, ['ice']),
  global('Darkwind', 'storm', 25, ['storm']),
  global('Time of Legend', 'myth', 25, ['myth']),
  global('Circle of Thorns', 'life', 25, ['life']),
  global('Deadzone', 'death', 25, ['death']),
  global('Balance of Power', 'balance', 25, ['balance']),
  global('Sanctuary', 'life', 35, 'all', 'healing'),
  global('Doom and Gloom', 'death', -50, 'all', 'healing'),

  // ---- Healing modifiers ----
  { id: 'guiding-light', name: 'Guiding Light', castSchool: 'life', layer: 'charm', stat: 'healing', category: 'heal-boost', value: 35, affects: 'all' },
  { id: 'heal-boost', name: 'Heal Boost (custom)', castSchool: 'life', layer: 'charm', stat: 'healing', category: 'heal-boost', value: 20, affects: 'all' },
  { id: 'infection', name: 'Infection', castSchool: 'death', layer: 'ward', stat: 'healing', category: 'heal-debuff', value: -65, affects: 'all', note: 'Reduces the next heal received.' },
];

export const BUFF_BY_ID: Record<string, BuffDef> = Object.fromEntries(BUFFS.map((b) => [b.id, b]));

export const CATEGORY_LABEL: Record<BuffDef['category'], string> = {
  blade: 'Blade',
  weakness: 'Weakness',
  trap: 'Trap',
  shield: 'Shield',
  absorb: 'Absorb',
  aura: 'Aura',
  global: 'Global',
  'heal-boost': 'Heal boost',
  'heal-debuff': 'Heal debuff',
};
