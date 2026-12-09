// Core domain types shared by the data files, the calculation engine and the UI.

export const SCHOOLS = ['fire', 'ice', 'storm', 'myth', 'life', 'death', 'balance'] as const;
export type School = (typeof SCHOOLS)[number];

/** Which schools a buff applies to. 'all' means universal. */
export type Affects = School[] | 'all';

/**
 * Where a buff lives:
 * - charm:  on the caster's bubble, modifies what the caster sends out (blades, weaknesses, heal boosts)
 * - ward:   on the receiver's bubble, modifies what they take in (traps, shields, absorbs, heal debuffs)
 * - aura:   on the caster, lasts N rounds, not consumed per hit (one at a time)
 * - global: battlefield bubble, affects everyone, not consumed (one at a time)
 */
export type Layer = 'charm' | 'ward' | 'aura' | 'global';

/** What a buff modifies. */
/** 'crit' = bonus critical chance in percentage points (e.g. Vengeance). */
export type Stat = 'damage' | 'healing' | 'crit';

export type BuffCategory =
  | 'blade'
  | 'weakness'
  | 'trap'
  | 'shield'
  | 'absorb'
  | 'aura'
  | 'global'
  | 'heal-boost'
  | 'heal-debuff';

export interface BuffDef {
  id: string;
  name: string;
  /** School of the card itself (for the icon / colour), not what it affects. */
  castSchool: School | 'astral' | 'shadow';
  layer: Layer;
  stat: Stat;
  category: BuffCategory;
  /** Percent (e.g. 35 = +35%, -80 = -80%) or, for absorbs, a flat amount. */
  value: number;
  flat?: boolean;
  affects: Affects;
  /** Duration for auras. */
  rounds?: number;
  aliases?: string[];
  note?: string;
}

/** A buff that has been placed on a bubble during the fight. */
export interface BuffInstance {
  uid: string;
  defId: string | null;
  name: string;
  castSchool: BuffDef['castSchool'];
  layer: Layer;
  stat: Stat;
  category: BuffCategory;
  value: number;
  flat: boolean;
  affects: Affects;
  /** How the buff was applied (deck, item card, pet, enchanted ...). Drives stacking. */
  source: SourceId;
  /** Used when source === 'custom': same name + same custom id = same stack group. */
  customStack: number;
  /** Remaining rounds for auras. */
  roundsLeft?: number;
}

export type SourceId = 'deck' | 'tc' | 'item' | 'pet' | 'maycast' | 'ench' | 'ench-item' | 'custom';

export interface Hit {
  school: School;
  min: number;
  max: number;
}

export interface OverTime {
  /** Total over all rounds (before modifiers). */
  total: number;
  rounds: number;
}

export interface SpellDef {
  id: string;
  name: string;
  school: School;
  /** Pip cost; 'X' spells scale with pips spent (values below are per pip). */
  pips: number | 'X';
  kind: 'damage' | 'heal';
  /** Instant damage hits (in order). Multi-hit spells (e.g. Hydra) have several. */
  hits: Hit[];
  dot?: OverTime;
  /** Instant heal on the caster/ally. */
  heal?: { min: number; max: number };
  hot?: OverTime;
  /** Percent of damage dealt returned as healing (e.g. 50 for Ghoul/Vampire). */
  drainPct?: number;
  aoe?: boolean;
  note?: string;
  aliases?: string[];
  custom?: boolean;
}

/** Per-school player stats as shown on the in-game stats page (already including universal). */
export interface SchoolStats {
  damage: number; // %
  flatDamage: number;
  /** Critical rating (not a percent): chance and multiplier are worked out against the target's block. */
  critRating: number;
  /** Block rating: used against critical heals you receive. */
  blockRating: number;
  pierce: number; // %
}

export interface PlayerStats {
  name: string;
  level: number;
  schools: Record<School, SchoolStats>;
  outgoingHeal: number; // %
  incomingHeal: number; // %
  maxHealth: number;
}

export interface EnemyStats {
  name: string;
  maxHealth: number;
  /** Positive resist % per school. */
  resist: Record<School, number>;
  /** Boost % per school (enemy takes extra damage). */
  boost: Record<School, number>;
  /** The enemy's block rating (compared against your critical rating). */
  blockRating: number;
  /** Extra block chance in percentage points (e.g. Conviction +20). */
  blockChanceBonus: number;
  /** Manual override of the critical damage multiplier (null = work it out from ratings). */
  critMultiplierOverride: number | null;
  /** Manual override of your critical chance % against this enemy (null = from ratings). */
  critChanceOverride: number | null;
  /** Free-text notes, e.g. where the numbers came from. */
  notes?: string;
}

export interface SavedEnemy extends EnemyStats {
  id: string;
}

export interface Settings {
  /** Order charms on your bubble are read in. */
  charmOrder: 'fifo' | 'lifo';
  /** Order wards on the target are read in. */
  wardOrder: 'fifo' | 'lifo';
  /** Truncate to whole numbers after every multiplier, like the game client. */
  truncateEachStep: boolean;
  /** Constant in the published crit formulas (3). Only change if KingsIsle retunes it. */
  critConstant: number;
  /** Treat the block as a second roll after the crit roll (crit lands = chance²) instead of one roll. */
  blockIsSecondRoll: boolean;
  /** Bonus percent added when a blade/trap is enchanted (Sharpened Blade / Potent Trap). */
  enchantBonus: number;
  /** Treat Treasure Card copies as the same spell as the deck copy (do not stack). */
  tcSameAsDeck: boolean;
  /** DoT ticks pass through traps/shields on the target and consume them. */
  dotTicksUseWards: boolean;
}

/** A damage- or heal-over-time effect being tracked across rounds. */
export interface TrackedEffect {
  uid: string;
  kind: 'dot' | 'hot';
  name: string;
  school: School;
  /** Remaining per-tick amounts (already including caster-side modifiers). */
  ticks: number[];
  totalTicks: number;
  /** Total actually dealt/healed so far. */
  done: number;
  /** Projected total including future ticks (pre target modifiers for DoTs). */
  projected: number;
  pierce: number;
  crit: boolean;
  castRound: number;
}

export interface LogEntry {
  round: number;
  text: string;
  damage?: number;
  heal?: number;
}

export interface Step {
  label: string;
  detail?: string;
  value: number;
  kind?: 'base' | 'charm' | 'ward' | 'aura' | 'global' | 'stat' | 'resist' | 'crit' | 'absorb' | 'info';
}
