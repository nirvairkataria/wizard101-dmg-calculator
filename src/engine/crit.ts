import type { BattleState, Ctx } from './calc';
import { affectsSchool } from './stacking';
import type { School } from './types';

/*
 * PvE critical formulas in use since the Fall 2020 update (KingsIsle dev diary, as written up by
 * Ravenwood Academy, "Critical Changes Explained", Dec 2020):
 *
 *   chance     = K · L · crit / (K · crit + block)      L = min(level / 100, 1), K = 3
 *   multiplier = 2 − K · block / (crit + K · block)
 *
 * The developers' own examples check out: equal crit and block gives 75% and ×1.25, double crit
 * gives 86% and ×1.40, double block gives 60% and ×1.14.
 * Critical heals use your crit against the block of whoever you heal, and can't be blocked.
 * PvP uses different, unpublished rules, so enter a manual multiplier there.
 */

export function critChanceFromRatings(crit: number, block: number, level: number, k = 3): number {
  const l = Math.min(Math.max(level, 1) / 100, 1);
  const denom = k * crit + block;
  if (crit <= 0 || denom <= 0) return 0;
  return (k * l * crit) / denom;
}

export function critMultiplierFromRatings(crit: number, block: number, k = 3): number {
  if (block <= 0) return 2;
  const denom = crit + k * block;
  if (denom <= 0) return 1;
  return 2 - (k * block) / denom;
}

export interface CritInfo {
  /** Chance (0-1) that the hit ends up critical, after block and bonuses. */
  chance: number;
  /** Chance of the first (crit) roll before any second block roll, for display. */
  rollChance: number;
  multiplier: number;
  crit: number;
  block: number;
  bonus: number;
  manualChance: boolean;
  manualMultiplier: boolean;
}

/** Work out crit chance and multiplier for a damage hit on the enemy, or a heal on yourself. */
export function critInfo(ctx: Ctx, school: School, kind: 'damage' | 'healing', state?: Pick<BattleState, 'aura' | 'global'> & { enemyAura?: BattleState['enemyAura'] }): CritInfo {
  const { player, enemy, settings } = ctx;
  const crit = player.schools[school].critRating;
  const block = kind === 'damage' ? enemy.blockRating : player.schools[school].blockRating;
  const k = settings.critConstant || 3;

  // Vengeance-style auras add percentage points to your crit chance.
  let bonus = 0;
  for (const slot of [state?.aura, state?.global]) {
    if (slot && slot.stat === 'crit' && affectsSchool(slot.affects, school)) bonus += slot.value;
  }
  if (kind === 'damage') bonus -= enemy.blockChanceBonus || 0;
  // An enemy's Conviction-style aura adds to its block chance.
  const ea = state?.enemyAura;
  if (kind === 'damage' && ea && ea.stat === 'block' && affectsSchool(ea.affects, school)) bonus -= ea.value;

  const manualChance = kind === 'damage' && enemy.critChanceOverride !== null && enemy.critChanceOverride !== undefined;
  const base = manualChance ? (enemy.critChanceOverride as number) / 100 : critChanceFromRatings(crit, block, player.level, k);
  const rollChance = clamp01(base + bonus / 100);
  // Heals can't be blocked, so there is never a second roll for them.
  const chance = settings.blockIsSecondRoll && kind === 'damage' && !manualChance ? rollChance * rollChance : rollChance;

  const manualMultiplier = kind === 'damage' && enemy.critMultiplierOverride !== null && enemy.critMultiplierOverride !== undefined;
  const multiplier = manualMultiplier ? (enemy.critMultiplierOverride as number) : critMultiplierFromRatings(crit, block, k);

  return { chance, rollChance, multiplier, crit, block, bonus, manualChance, manualMultiplier };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
