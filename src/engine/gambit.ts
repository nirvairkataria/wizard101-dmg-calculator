import { affectsSchool, readOrder } from './stacking';
import type { BuffInstance, GambitDef, Settings, TrackedEffect } from './types';
import type { BattleState, CastInput } from './calc';

export const effectSide = (e: TrackedEffect): 'you' | 'enemy' => e.on ?? (e.kind === 'dot' ? 'enemy' : 'you');

export const GAMBIT_COUNT_LABEL: Record<GambitDef['counts'], string> = {
  hot: 'Heal over time effects',
  dot: 'Damage over time effects',
  blade: 'Blades',
  trap: 'Traps',
  shield: 'Shields',
  weakness: 'Weaknesses',
  absorb: 'Absorbs',
  'charm+': 'Positive charms',
  'charm-': 'Negative charms',
  'ward+': 'Positive wards',
  'ward-': 'Negative wards',
  'any-buff': 'Any charm or ward',
  name: 'Buffs/effects named…',
};

function buffMatches(b: BuffInstance, g: GambitDef): boolean {
  if (g.school && !affectsSchool(b.affects, g.school)) return false;
  switch (g.counts) {
    case 'blade': case 'trap': case 'shield': case 'weakness': case 'absorb': return b.category === g.counts;
    case 'charm+': return b.layer === 'charm' && b.value > 0;
    case 'charm-': return b.layer === 'charm' && b.value < 0;
    case 'ward+': return b.layer === 'ward' && b.value > 0;
    case 'ward-': return b.layer === 'ward' && b.value < 0;
    case 'any-buff': return b.layer === 'charm' || b.layer === 'ward';
    case 'name': return !!g.nameMatch && b.name.toLowerCase().includes(g.nameMatch.trim().toLowerCase());
    default: return false;
  }
}

function effectMatches(e: TrackedEffect, g: GambitDef): boolean {
  if (g.school && e.school !== g.school) return false;
  if (g.counts === 'hot' || g.counts === 'dot') return e.kind === g.counts;
  if (g.counts === 'name') return !!g.nameMatch && e.name.toLowerCase().includes(g.nameMatch.trim().toLowerCase());
  return false;
}

export interface GambitEval {
  /** How many matching effects are present. */
  count: number;
  /** How many the gambit uses (and removes, if it consumes). */
  used: number;
  active: boolean;
  removeBuffs: string[];
  removeEffects: string[];
  summary: string;
}

export function evaluateGambit(state: BattleState, g: GambitDef, settings: Settings): GambitEval {
  const list = g.side === 'you' ? state.you : state.enemy;
  const order = list === state.you ? settings.charmOrder : settings.wardOrder;
  const buffs = readOrder(list, order).filter((b) => buffMatches(b, g));
  // Over-time effects are taken oldest first.
  const effects = state.effects.filter((e) => effectSide(e) === g.side && e.ticks.length > 0 && effectMatches(e, g));
  const items: { kind: 'buff' | 'effect'; uid: string }[] = [
    ...effects.map((e) => ({ kind: 'effect' as const, uid: e.uid })),
    ...buffs.map((b) => ({ kind: 'buff' as const, uid: b.uid })),
  ];
  const count = items.length;
  const min = Math.max(1, g.min || 1);
  let used = 0;
  if (g.mode === 'threshold') used = count >= min ? min : 0;
  else used = count >= min ? Math.min(count, Math.max(min, g.max || count)) : 0;
  const active = used > 0;
  const taken = g.consumes ? items.slice(0, used) : [];
  const what = g.counts === 'name' ? `"${g.nameMatch ?? ''}"` : GAMBIT_COUNT_LABEL[g.counts].toLowerCase();
  const where = g.side === 'you' ? 'on you' : 'on the enemy';
  const need = g.mode === 'threshold' ? `${min}` : `${min}+ (max ${g.max || '∞'})`;
  return {
    count, used, active,
    removeBuffs: taken.filter((t) => t.kind === 'buff').map((t) => t.uid),
    removeEffects: taken.filter((t) => t.kind === 'effect').map((t) => t.uid),
    summary: `${count} ${what} ${where} (needs ${need})${active ? ` → uses ${used}${g.consumes ? ', removed' : ''}` : ''}`,
  };
}

/** Apply a gambit payout to the cast's base values. */
export function applyGambit(input: CastInput, g: GambitDef, used: number): CastInput {
  const n = g.mode === 'perItem' ? used : 1;
  const base = (v: number) => {
    switch (g.payout) {
      case 'setBase': return g.amount;
      case 'addFlat': return v + g.amount * n;
      case 'addPercent': return Math.floor(v * (1 + (g.amount * n) / 100));
      case 'multiply': return Math.floor(v * (g.mode === 'perItem' ? Math.pow(g.amount, n) : g.amount));
      default: return v;
    }
  };
  if (g.payout === 'instead') return { ...input, gambit: undefined, hits: [{ school: input.school, base: g.amount }], dot: undefined };
  return { ...input, gambit: undefined, hits: input.hits.map((h) => ({ ...h, base: base(h.base) })) };
}

export function describeGambit(g: GambitDef): string {
  const what = g.counts === 'name' ? `"${g.nameMatch ?? ''}"` : GAMBIT_COUNT_LABEL[g.counts].toLowerCase();
  const sch = g.school ? ` (${g.school})` : '';
  const where = g.side === 'you' ? 'on you' : 'on the enemy';
  const verb = g.consumes ? 'Remove' : 'With';
  const cond = g.mode === 'threshold' ? `${verb} ${g.min} ${what}${sch} ${where}` : `${verb} each of up to ${g.max || '∞'} ${what}${sch} ${where}`;
  const pay = {
    setBase: `base damage becomes ${g.amount}`,
    addFlat: `+${g.amount} damage${g.mode === 'perItem' ? ' each' : ''}`,
    addPercent: `+${g.amount}% damage${g.mode === 'perItem' ? ' each' : ''}`,
    multiply: `×${g.amount} damage${g.mode === 'perItem' ? ' each' : ''}`,
    instead: `deals ${g.amount} at once instead of over time`,
  }[g.payout];
  return `${cond}: ${pay}.`;
}
