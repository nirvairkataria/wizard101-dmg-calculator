import type { School } from '../engine/types';
import type { IconKey } from './icons';
import { COMBAT_TALENTS, DERBY_TALENTS } from './petTalentList';

export type PetStat = 'str' | 'int' | 'agi' | 'will' | 'power';
export type PetStats = Record<PetStat, number>;
export type Rarity = 'common' | 'uncommon' | 'rare' | 'ultra' | 'epic';

export const STAT_LABEL: Record<PetStat, string> = { str: 'Strength', int: 'Intellect', agi: 'Agility', will: 'Will', power: 'Power' };
export const PET_STATS: PetStat[] = ['str', 'int', 'agi', 'will', 'power'];
/** Highest stats a pet can have without a selfish talent ("2.0" pet). */
export const MAX_STATS: PetStats = { str: 255, int: 250, agi: 260, will: 260, power: 250 };
/** A selfish talent raises one stat's maximum (and the stat) by this much. */
export const SELFISH_BONUS = 65;

export const RARITY_LABEL: Record<Rarity, string> = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', ultra: 'Ultra-Rare', epic: 'Epic' };
export const RARITY_COLOR: Record<Rarity, string> = { common: '#a8a8b8', uncommon: '#63d28a', rare: '#5aa8ff', ultra: '#b98cff', epic: '#f0a94b' };

/**
 * A stat-based talent's value: (2 × a + 2 × b + Power) × mult.
 * These are the community formulas (Ravenwood Academy, Gamma bot, Ravenpedia); check the number on your pet's talent in game.
 */
export interface TalentFormula {
  a: PetStat;
  b: PetStat;
  mult: number;
  /** Shown after the number: "%" or " rating" or "" (health, mana). */
  unit: string;
  /** Pierce counts rounded down in combat even though the tooltip rounds. */
  floor?: boolean;
}

export interface PetTalent {
  id: string;
  name: string;
  kind: 'combat' | 'derby';
  school: School | null;
  rarity: Rarity | null;
  /** Short group used for filtering, e.g. "Damage", "Resist", "Item card". */
  family?: string;
  icon?: IconKey;
  /** What the talent does, with "{v}" where the stat-based value goes. */
  desc?: string;
  formula?: TalentFormula;
  /** Raises this stat's maximum by 65. */
  selfish?: PetStat;
  /** The item card it gives (card talents). */
  card?: string;
  /** Your own talent, not from the list. */
  custom?: boolean;
}

const SCHOOL_BY_LETTER: Record<string, School> = { b: 'balance', d: 'death', f: 'fire', i: 'ice', l: 'life', m: 'myth', s: 'storm' };
const RARITY_BY_LETTER: Record<string, Rarity> = { C: 'common', U: 'uncommon', R: 'rare', X: 'ultra', E: 'epic' };
const SCHOOL_WORD: Record<string, School> = { balance: 'balance', death: 'death', fire: 'fire', ice: 'ice', life: 'life', myth: 'myth', storm: 'storm' };

export const talentId = (kind: 'combat' | 'derby', name: string) => (kind === 'derby' ? 'derby:' : 'pt:') + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const f = (a: PetStat, b: PetStat, mult: number, unit: string, floor?: boolean): TalentFormula => ({ a, b, mult, unit, ...(floor ? { floor } : {}) });

// Damage: Strength + Will. Resist and pierce: Strength + Agility. Accuracy and incoming healing: Intellect + Agility.
// Critical, health and pip conversion: Agility + Will. Block and mana: Intellect + Will. Pip chance and stun resist: Strength + Intellect.
const DEALER = f('str', 'will', 3 / 400, '%');
const GIVER = f('str', 'will', 1 / 200, '%');
const BOON = f('str', 'will', 1 / 400, '%');
const WARD = f('str', 'agi', 3 / 250, '%');
const PROOF = f('str', 'agi', 1 / 125, '%');
const DEFY = f('str', 'agi', 1 / 250, '%');
const SNIPER = f('int', 'agi', 3 / 400, '%');
const SHOT = f('int', 'agi', 1 / 200, '%');
const EYE = f('int', 'agi', 1 / 400, '%');

type Rule = Pick<PetTalent, 'family' | 'icon' | 'desc' | 'formula' | 'selfish'>;

/** Talents for one school: "Fire-Dealer", "Ice Striker" ... ({s} is the school's name). */
const SCHOOL_RULES: Record<string, Rule> = {
  '-dealer': { family: 'Damage', icon: 'damage', desc: '+{v} {s} damage', formula: DEALER },
  '-giver': { family: 'Damage', icon: 'damage', desc: '+{v} {s} damage', formula: GIVER },
  '-boon': { family: 'Damage', icon: 'damage', desc: '+{v} {s} damage', formula: BOON },
  '-ward': { family: 'Resist', icon: 'resist', desc: '+{v} {s} resistance', formula: WARD },
  '-proof': { family: 'Resist', icon: 'resist', desc: '+{v} {s} resistance', formula: PROOF },
  '-away': { family: 'Resist', icon: 'resist', desc: '+{v} {s} resistance', formula: DEFY },
  '-sniper': { family: 'Accuracy', desc: '+{v} {s} accuracy', formula: SNIPER },
  '-shot': { family: 'Accuracy', desc: '+{v} {s} accuracy', formula: SHOT },
  '-eye': { family: 'Accuracy', desc: '+{v} {s} accuracy', formula: EYE },
  ' assailant': { family: 'Critical', icon: 'critical', desc: '+{v} {s} critical rating', formula: f('agi', 'will', 1 / 40, ' rating') },
  ' striker': { family: 'Critical', icon: 'critical', desc: '+{v} {s} critical rating', formula: f('agi', 'will', 3 / 150, ' rating') },
};

/** Named talents (lower-case name → rule). */
const NAMED: Record<string, Rule> = {
  // Odd names for the usual school talents: Life's Dealer, Balance's -Proof and -Away (same rarity as the others).
  'life-bringer': { family: 'Damage', icon: 'damage', desc: '+{v} Life damage (Life\'s Dealer)', formula: DEALER },
  'balance-it': { family: 'Resist', icon: 'resist', desc: '+{v} Balance resistance (Balance\'s -Proof)', formula: PROOF },
  'balance-off': { family: 'Resist', icon: 'resist', desc: '+{v} Balance resistance (Balance\'s -Away)', formula: DEFY },
  'pain-giver': { family: 'Damage', icon: 'damage', desc: '+{v} damage (all schools)', formula: GIVER },
  'pain-bringer': { family: 'Damage', icon: 'damage', desc: '+{v} damage (all schools)', formula: BOON },
  'spell-proof': { family: 'Resist', icon: 'resist', desc: '+{v} resistance (all schools)', formula: PROOF },
  'spell-defying': { family: 'Resist', icon: 'resist', desc: '+{v} resistance (all schools)', formula: DEFY },
  'sharp-shot': { family: 'Accuracy', desc: '+{v} accuracy (all schools)', formula: SHOT },
  'sharp-eye': { family: 'Accuracy', desc: '+{v} accuracy (all schools)', formula: EYE },
  'critical striker': { family: 'Critical', icon: 'critical', desc: '+{v} critical rating (all schools)', formula: f('agi', 'will', 3 / 125, ' rating') },
  'critical hitter': { family: 'Critical', icon: 'critical', desc: '+{v} critical rating (all schools)', formula: f('agi', 'will', 9 / 500, ' rating') },
  defender: { family: 'Block', icon: 'block', desc: '+{v} critical block rating', formula: f('int', 'will', 3 / 125, ' rating') },
  blocker: { family: 'Block', icon: 'block', desc: '+{v} critical block rating', formula: f('int', 'will', 9 / 500, ' rating') },
  'armor breaker': { family: 'Pierce', icon: 'pierce', desc: '+{v} armor piercing', formula: f('str', 'agi', 1 / 400, '%', true) },
  'armor piercer': { family: 'Pierce', icon: 'pierce', desc: '+{v} armor piercing', formula: f('str', 'agi', 3 / 2000, '%', true) },
  'pip conserver': { family: 'Pips', icon: 'pip', desc: '+{v} pip conversion rating', formula: f('agi', 'will', 3 / 125, ' rating') },
  'pip saver': { family: 'Pips', icon: 'pip', desc: '+{v} pip conversion rating', formula: f('agi', 'will', 9 / 500, ' rating') },
  "pip o'plenty": { family: 'Pips', icon: 'pip', desc: '+{v} power pip chance', formula: f('str', 'int', 1 / 250, '%') },
  'pip boost': { family: 'Pips', icon: 'pip', desc: '+5% power pip chance' },
  lively: { family: 'Healing', icon: 'incoming', desc: '+{v} incoming healing', formula: f('int', 'agi', 13 / 2000, '%') },
  healthy: { family: 'Healing', icon: 'incoming', desc: '+{v} incoming healing', formula: f('int', 'agi', 3 / 1000, '%') },
  medic: { family: 'Healing', icon: 'outgoing', desc: '+{v} outgoing healing', formula: f('str', 'will', 13 / 2000, '%') },
  healer: { family: 'Healing', icon: 'outgoing', desc: '+{v} outgoing healing', formula: f('str', 'will', 3 / 1000, '%') },
  'health bounty': { family: 'Health', icon: 'health', desc: '+{v} max health', formula: f('agi', 'will', 3 / 25, '') },
  'health gift': { family: 'Health', icon: 'health', desc: '+{v} max health', formula: f('agi', 'will', 1 / 10, '') },
  'health boost': { family: 'Health', icon: 'health', desc: '+{v} max health', formula: f('agi', 'will', 2 / 25, '') },
  'add health': { family: 'Health', icon: 'health', desc: '+{v} max health', formula: f('agi', 'will', 3 / 50, '') },
  'mana bounty': { family: 'Mana', desc: '+{v} max mana', formula: f('int', 'will', 1 / 10, '') },
  'mana gift': { family: 'Mana', desc: '+{v} max mana', formula: f('int', 'will', 2 / 25, '') },
  'mana boost': { family: 'Mana', desc: '+{v} max mana', formula: f('int', 'will', 3 / 50, '') },
  'extra mana': { family: 'Mana', desc: '+{v} max mana', formula: f('int', 'will', 1 / 25, '') },
  'stun recalcitrant': { family: 'Stun resist', desc: '+{v} stun resistance', formula: f('str', 'int', 1 / 125, '%') },
  'stun resistant': { family: 'Stun resist', desc: '+{v} stun resistance', formula: f('str', 'int', 1 / 250, '%') },
  'epic fishing luck': { family: 'Fishing', desc: '+{v} fishing luck', formula: f('int', 'will', 1 / 400, '%') },
  'fishing luck': { family: 'Fishing', desc: '+{v} fishing luck', formula: f('int', 'will', 1 / 400, '%') },
  mighty: { family: 'Selfish', desc: 'Selfish: raises the pet\'s max Strength by 65', selfish: 'str' },
  brilliant: { family: 'Selfish', desc: 'Selfish: raises the pet\'s max Intellect by 65', selfish: 'int' },
  relentless: { family: 'Selfish', desc: 'Selfish: raises the pet\'s max Agility by 65', selfish: 'agi' },
  "thinkin' cap": { family: 'Selfish', desc: 'Selfish: raises the pet\'s max Will by 65', selfish: 'will' },
  powerful: { family: 'Selfish', desc: 'Selfish: raises the pet\'s max Power by 65', selfish: 'power' },
};

function describe(name: string): Rule & { card?: string } {
  const lower = name.toLowerCase();
  if (NAMED[lower]) return NAMED[lower];
  const card = name.match(/^(.*) \(Card\)$/);
  if (card) return { family: 'Item card', desc: `Gives the ${card[1]} item card`, card: card[1] };
  const may = name.match(/^(.*) \(Maycast\)$/);
  if (may) return { family: 'May cast', desc: `May cast ${may[1]} during battle` };
  for (const [suffix, rule] of Object.entries(SCHOOL_RULES)) {
    if (!lower.endsWith(suffix)) continue;
    const school = SCHOOL_WORD[lower.slice(0, -suffix.length)];
    if (school) return { ...rule, desc: rule.desc!.replace('{s}', school[0].toUpperCase() + school.slice(1)) };
  }
  return {};
}

function parse(list: string, kind: 'combat' | 'derby'): PetTalent[] {
  return list.split('\n').filter(Boolean).map((line) => {
    const [name, s, r] = line.split('|');
    const d = kind === 'combat' ? describe(name) : { family: 'Derby' };
    return { id: talentId(kind, name), name, kind, school: SCHOOL_BY_LETTER[s] ?? null, rarity: RARITY_BY_LETTER[r] ?? null, ...d };
  });
}

export const PET_TALENTS: PetTalent[] = [...parse(COMBAT_TALENTS, 'combat'), ...parse(DERBY_TALENTS, 'derby')];
export const TALENT_BY_ID: Record<string, PetTalent> = Object.fromEntries(PET_TALENTS.map((t) => [t.id, t]));

/** Wizard101 Central's page for a listed talent. */
export const centralUrl = (t: Pick<PetTalent, 'name' | 'custom'>) => (t.custom ? null : `https://wiki.wizard101central.com/wiki/PetAbility:${encodeURIComponent(t.name.replace(/ /g, '_'))}`);

/** Raw value of a stat-based talent before rounding. */
export function rawValue(fm: TalentFormula, s: PetStats): number {
  return (2 * s[fm.a] + 2 * s[fm.b] + s.power) * fm.mult;
}

/** The number the game shows (rounded; at least 1), and for pierce the whole number combat uses. */
export function talentValue(fm: TalentFormula, s: PetStats): { shown: number; used: number; raw: number } {
  const raw = rawValue(fm, s);
  const shown = Math.max(1, Math.round(raw));
  return { shown, used: fm.floor ? Math.max(1, Math.floor(raw)) : shown, raw };
}

/** A talent's description with its value filled in from the pet's stats (or "X" without stats). */
export function describeTalent(t: PetTalent, stats?: PetStats | null): string {
  if (!t.desc) return '';
  if (!t.formula) return t.desc;
  if (!stats) return t.desc.replace('{v}', 'X' + (t.formula.unit === '%' ? '%' : ''));
  const v = talentValue(t.formula, stats);
  const n = t.formula.unit === '%' ? `${v.shown}%` : `${v.shown}`;
  return t.desc.replace('{v}', n) + (t.formula.floor && v.used !== v.shown ? ` (counts as ${v.used}% in battle)` : '');
}

/** The stat a selfish talent lifts, so its max can be raised. */
export function statMax(talents: PetTalent[]): PetStats {
  const m = { ...MAX_STATS };
  for (const t of talents) if (t.selfish) m[t.selfish] += SELFISH_BONUS;
  return m;
}
