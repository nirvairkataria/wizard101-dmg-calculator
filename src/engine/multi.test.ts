import { describe, expect, it } from 'vitest';
import { applyReconcile, bubbleOf, damageOn, emptyBattle, nextRound, refocus, removeFoeFromBattle, resolveTargets, type BattleState, type CastInput, type Ctx } from './calc';
import { defaultEnemy, defaultPlayer, defaultSettings, makeBuff } from './defaults';
import { BUFF_BY_ID } from '../data/buffs';
import type { Foe } from './types';

const foe = (uid: string, name: string, over: Partial<Foe> = {}): Foe => ({ ...defaultEnemy(), uid, name, ...over });
const A = foe('a', 'Belloq', { resist: { ...defaultEnemy().resist, storm: 50 } });
const B = foe('b', 'Minion');
const C = foe('c', 'Other minion');
const foes = [A, B, C];
const ctx = (): Ctx => ({ player: defaultPlayer(), enemy: A, settings: defaultSettings(), foes });
const buff = (id: string) => makeBuff(BUFF_BY_ID[id], 'deck', defaultSettings());
const start = (): BattleState => ({ ...emptyBattle(), focus: 'a' });
const tempest: CastInput = { name: 'Tempest', school: 'storm', hits: [{ school: 'storm', base: 1000 }], enchantFlat: 0, aoe: true };
const single: CastInput = { name: 'Bolt', school: 'storm', hits: [{ school: 'storm', base: 1000 }], enchantFlat: 0 };

describe('several enemies', () => {
  it('an AoE hits each enemy with its own resist and uses your blade once', () => {
    const s = { ...start(), you: [buff('stormblade')] };
    const r = resolveTargets(s, tempest, ctx(), false, foes, 'a');
    expect(r.targets.map((t) => [t.foe.uid, t.damage])).toEqual([['a', 675], ['b', 1350], ['c', 1350]]);
    expect(r.instantDamage).toBe(675 + 1350 * 2);
    expect(r.newState.you).toHaveLength(0);
    expect(damageOn(r.newState, 'b')).toBe(1350);
  });

  it("each enemy's traps are used only on its own hit", () => {
    let s = start();
    s = { ...s, foes: { b: { enemy: [buff('storm-trap')], enemyAura: null } } };
    const r = resolveTargets(s, tempest, ctx(), false, foes, 'a');
    expect(r.targets.find((t) => t.foe.uid === 'b')!.damage).toBe(1400);
    expect(r.targets.find((t) => t.foe.uid === 'c')!.damage).toBe(1000);
    expect(bubbleOf(r.newState, 'b').enemy).toHaveLength(0);
  });

  it('a single-target spell only hits the chosen enemy', () => {
    const r = resolveTargets(start(), single, ctx(), false, [B], 'b');
    expect(r.targets).toHaveLength(1);
    expect(r.instantDamage).toBe(1000);
    expect(damageOn(r.newState, 'a')).toBe(0);
  });

  it('mixed spells: the big hit on the main target, the "all" part on everyone', () => {
    const sunSerpent: CastInput = { name: 'Sun Serpent', school: 'fire', hits: [{ school: 'fire', base: 835 }, { school: 'fire', base: 330, all: true }], enchantFlat: 0 };
    const r = resolveTargets(start(), sunSerpent, ctx(), false, foes, 'b');
    expect(r.targets.map((t) => [t.foe.uid, t.damage])).toEqual([['b', 1165], ['a', 330], ['c', 330]]);
  });

  it("an AoE DoT ticks on each enemy through that enemy's own wards", () => {
    const dot: CastInput = { name: 'Rain', school: 'fire', hits: [], dot: { total: 300, rounds: 3 }, enchantFlat: 0, aoe: true };
    const r = resolveTargets(start(), dot, ctx(), false, [A, B], 'a');
    expect(r.newState.effects.map((e) => e.foe)).toEqual(['a', 'b']);
    let s: BattleState = { ...r.newState, foes: { b: { enemy: [buff('fire-trap')], enemyAura: null } } };
    s = nextRound(s, ctx()).state;
    expect(damageOn(s, 'a')).toBe(100);
    expect(damageOn(s, 'b')).toBe(140);
    expect(bubbleOf(s, 'b').enemy).toHaveLength(0);
  });

  it('switching focus keeps each bubble with its enemy', () => {
    let s: BattleState = { ...start(), enemy: [buff('storm-trap')] };
    s = refocus(s, 'b');
    expect(s.enemy).toHaveLength(0);
    expect(bubbleOf(s, 'a').enemy).toHaveLength(1);
    s = refocus(s, 'a');
    expect(s.enemy).toHaveLength(1);
  });

  it('removing an enemy drops its bubble and the effects on it', () => {
    const dot: CastInput = { name: 'Rain', school: 'fire', hits: [], dot: { total: 300, rounds: 3 }, enchantFlat: 0, aoe: true };
    const s = resolveTargets(start(), dot, ctx(), false, [A, B], 'a').newState;
    const out = removeFoeFromBattle(s, 'b');
    expect(out.effects.map((e) => e.foe)).toEqual(['a']);
    expect(out.foeDamage?.b).toBeUndefined();
  });

  it('reconciling a cast corrects the damage on the enemy it hit', () => {
    const r = resolveTargets(start(), tempest, ctx(), false, [A, B], 'a');
    const rec = r.newState.casts.find((c) => c.foe === 'b')!;
    const s = applyReconcile(r.newState, rec.id, { removeUids: [], addYou: [], addEnemy: [], crit: false, actualDamage: 900 }, { ...ctx(), enemy: B });
    expect(damageOn(s, 'b')).toBe(900);
    expect(damageOn(s, 'a')).toBe(500);
  });
});
