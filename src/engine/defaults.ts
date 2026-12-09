import { SCHOOLS } from './types';
import type { BuffDef, BuffInstance, EnemyStats, PlayerStats, School, SchoolStats, Settings, SourceId } from './types';
import { newUid } from './calc';
import { SOURCE_BY_ID } from '../data/sources';

const perSchool = <T,>(f: (s: School) => T) => Object.fromEntries(SCHOOLS.map((s) => [s, f(s)])) as Record<School, T>;

export const defaultPlayer = (): PlayerStats => ({
  name: 'My Wizard',
  level: 170,
  schools: perSchool((): SchoolStats => ({ damage: 0, flatDamage: 0, critRating: 0, blockRating: 0, pierce: 0 })),
  outgoingHeal: 0,
  incomingHeal: 0,
  maxHealth: 0,
});

export const defaultEnemy = (): EnemyStats => ({
  name: 'Enemy',
  maxHealth: 0,
  resist: perSchool(() => 0),
  boost: perSchool(() => 0),
  universalResist: 0,
  universalBoost: 0,
  blockRating: 0,
  blockChanceBonus: 0,
  critMultiplierOverride: null,
  critChanceOverride: null,
  notes: '',
});

export const defaultSettings = (): Settings => ({
  charmOrder: 'lifo',
  wardOrder: 'lifo',
  truncateEachStep: true,
  critConstant: 3,
  blockIsSecondRoll: false,
  enchantBonus: 10,
  tcSameAsDeck: true,
  dotTicksUseWards: true,
  showAdvanced: false,
  confirmRanged: true,
});

/** Blades and traps get the enchant bonus when cast from an enchanted card. */
export function enchantable(category: BuffDef['category']) {
  return category === 'blade' || category === 'trap';
}

export function makeBuff(def: BuffDef, source: SourceId, settings: Settings, customStack = 1): BuffInstance {
  const enchanted = SOURCE_BY_ID[source]?.enchanted && enchantable(def.category);
  return {
    uid: newUid(),
    defId: def.id,
    name: def.name,
    castSchool: def.castSchool,
    layer: def.layer,
    stat: def.stat,
    category: def.category,
    value: def.value + (enchanted ? settings.enchantBonus : 0),
    flat: !!def.flat,
    affects: def.affects === 'all' ? 'all' : [...def.affects],
    source,
    customStack,
    roundsLeft: def.rounds,
    ...(def.onEnemy ? { onEnemy: true } : {}),
  };
}
