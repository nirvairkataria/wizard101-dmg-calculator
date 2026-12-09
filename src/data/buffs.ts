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

const aura = (name: string, value: number, affects: Affects, extra: Partial<Partial_> & { stat?: BuffDef['stat'] } = {}): BuffDef => ({
  id: id(name), name, castSchool: 'astral', value, affects, layer: 'aura', stat: 'damage', category: 'aura', rounds: 4, ...extra,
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

  // ---- Auras (one at a time, 4 rounds, not used up) ----
  // Star school cards (spellcards0 card images, March 2026). Only the main number is counted; the
  // rest of each card is in its note.
  { id: 'aura-custom', name: 'Aura (custom)', castSchool: 'astral', layer: 'aura', stat: 'damage', category: 'aura', value: 20, affects: 'all', rounds: 4, note: 'Set the % and the school it affects.' },
  aura('Amplify', 15, 'all', { note: '+15% damage to all spells for 4 rounds. Level 52.' }),
  aura('Magnify', 20, 'all', { note: '+20% damage to all spells for 4 rounds. Level 110.' }),
  aura('Berserk', 30, 'all', { note: '+30% outgoing damage, but you also take +40% more damage, for 4 rounds. Level 66.' }),
  aura('Frenzy', 40, 'all', { note: '+40% outgoing damage, but you also take +30% more damage, for 4 rounds. Level 110.' }),
  aura('Furnace', 25, ['fire'], { note: '+25% Fire damage, +5% accuracy, and you take +10% more Ice damage, for 4 rounds. Level 84.' }),
  aura('Sleet Storm', 25, ['ice'], { note: '+25% Ice damage, +5% accuracy, and you take +10% more Fire damage, for 4 rounds. Level 84.' }),
  aura('Galvanic Field', 25, ['storm'], { note: '+25% Storm damage, +5% accuracy, and you take +10% more Myth damage, for 4 rounds. Level 84.' }),
  aura('Reliquary', 25, ['myth'], { note: '+25% Myth damage, +5% power pip chance, and you take +10% more Storm damage, for 4 rounds. Level 84.' }),
  aura('Devotion', 25, ['life'], { note: '+25% Life damage, +5% power pip chance, and you take +10% more Death damage, for 4 rounds. Level 84.' }),
  aura('Virulence', 25, ['death'], { note: '+25% Death damage, +5% power pip chance, and you take +10% more Life damage, for 4 rounds. Level 84.' }),
  aura('Chastisement', 25, ['balance'], { note: '+25% Balance damage, +5% power pip chance, and you take +5% more Storm, Fire and Ice damage, for 4 rounds. Level 84.' }),
  aura('Punishment', 25, ['balance'], { note: '+25% Balance damage, +5% power pip chance, and you take +5% more Death, Life and Myth damage, for 4 rounds. Level 84.' }),
  aura('Cycle of Life', 25, 'all', { stat: 'healing', note: '+25% outgoing healing, +5% power pip chance, and you take +10% more Death damage, for 4 rounds. Level 84.' }),
  aura('Mend', 20, 'all', { stat: 'healing', note: '+20% outgoing healing for 4 rounds. Level 66.' }),
  aura('Renew', 25, 'all', { stat: 'healing', note: '+25% outgoing healing for 4 rounds. Level 110.' }),
  aura('Cosmic Charge', 25, 'all', { stat: 'pierce', note: '+25% outgoing pierce for 4 rounds. 1 pip. Level 66.' }),
  aura('Infallible', 15, 'all', { stat: 'pierce', note: '+15% pierce and +15% accuracy for 4 rounds. Level 54.' }),
  aura('Flawless', 15, 'all', { stat: 'pierce', note: '+15% pierce and +20% accuracy for 4 rounds. Level 110.' }),
  { id: 'vengeance', name: 'Vengeance', castSchool: 'astral', layer: 'aura', stat: 'crit', category: 'aura', value: 20, affects: 'all', rounds: 4, note: '+20% critical for 4 rounds. Counted as +20 points of crit chance, not the multiplier. Level 56.' },
  aura('Fortify', -15, 'all', { stat: 'incoming', note: '−15% damage from incoming spells for 4 rounds. Level 52.' }),
  aura('Brace', -20, 'all', { stat: 'incoming', note: '−20% damage from incoming spells for 4 rounds. Level 110.' }),
  aura('Stabilize', -25, 'all', { stat: 'incoming', note: '−25% incoming damage for 4 rounds. Level 170.' }),
  aura('Empowerment', 0, 'all', { stat: 'other', note: 'Gain 1 pip from incoming spells ranked 4+. Level 58.' }),
  aura('Adapt', 0, 'all', { stat: 'other', note: 'Gain 1 power pip from incoming spells ranked 6+. Level 110.' }),
  // Cast on the enemy (purple target icon on the card), or auras enemies put on themselves.
  aura('Attenuate', 20, 'all', { stat: 'incoming', onEnemy: true, note: 'Cast on the enemy: it takes +20% damage for 4 rounds. Level 56.' }),
  aura('Starfall', -15, 'all', { stat: 'damage', onEnemy: true, note: 'Cast on the enemy: −15% to its outgoing damage for 4 rounds. Level 56.' }),
  aura('Pathogen', -50, 'all', { stat: 'healing', onEnemy: true, note: 'Cast on the enemy: −50% to its incoming healing for 4 rounds. Level 52.' }),
  aura('Conviction', 20, 'all', { stat: 'block', onEnemy: true, note: 'When an enemy has it: +20% critical block (counted here as +20 points of block chance) and +90% to a second defensive stat, for 4 rounds. Level 84. Put it on your side if you cast it yourself.' }),
  { id: 'enemy-aura-custom', name: 'Enemy aura (custom)', castSchool: 'astral', layer: 'aura', stat: 'incoming', category: 'aura', value: 20, affects: 'all', rounds: 4, onEnemy: true, note: 'An aura on the enemy. Set how much more (or less) damage it takes.' },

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
