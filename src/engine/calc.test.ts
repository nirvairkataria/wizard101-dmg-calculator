import { describe, expect, it } from 'vitest';
import { emptyBattle, nextRound, resolveCast, type BattleState, type CastInput, type Ctx } from './calc';
import { defaultEnemy, defaultPlayer, defaultSettings, makeBuff } from './defaults';
import { BUFF_BY_ID } from '../data/buffs';
import type { SourceId } from './types';

const ctx = (over: Partial<Ctx> = {}): Ctx => ({ player: defaultPlayer(), enemy: defaultEnemy(), settings: defaultSettings(), ...over });
const buff = (c: Ctx, id: string, source: SourceId = 'deck', custom = 1) => makeBuff(BUFF_BY_ID[id], source, c.settings, custom);
const storm = (base: number, extra: Partial<CastInput> = {}): CastInput => ({ name: 'Test', school: 'storm', hits: [{ school: 'storm', base }], enchantFlat: 0, ...extra });
const withBuffs = (you = [] as BattleState['you'], enemy = [] as BattleState['enemy']): BattleState => ({ ...emptyBattle(), you, enemy });

describe('stacking', () => {
  it('identical blades from the same source only trigger once', () => {
    const c = ctx();
    const s = withBuffs([buff(c, 'stormblade'), buff(c, 'stormblade')]);
    const r = resolveCast(s, storm(1000), c, false);
    expect(r.instantDamage).toBe(1350);
    expect(r.newState.you).toHaveLength(1);
    expect(r.duplicates.size).toBe(1);
  });

  it('same blade from different sources stacks', () => {
    const c = ctx();
    const s = withBuffs([buff(c, 'stormblade', 'deck'), buff(c, 'stormblade', 'item'), buff(c, 'stormblade', 'pet')]);
    const r = resolveCast(s, storm(1000), c, false);
    expect(r.instantDamage).toBe(Math.floor(Math.floor(Math.floor(1000 * 1.35) * 1.35) * 1.35));
    expect(r.newState.you).toHaveLength(0);
  });

  it('enchanted blades add the enchant bonus and stack with the plain copy', () => {
    const c = ctx();
    const e = buff(c, 'stormblade', 'ench');
    expect(e.value).toBe(55);
    const r = resolveCast(withBuffs([buff(c, 'stormblade'), e]), storm(1000), c, false);
    expect(r.instantDamage).toBe(Math.floor(1350 * 1.55));
  });

  it('treasure card copies count as deck copies unless configured otherwise', () => {
    const c = ctx();
    const s = withBuffs([buff(c, 'stormblade', 'deck'), buff(c, 'stormblade', 'tc')]);
    expect(resolveCast(s, storm(1000), c, false).instantDamage).toBe(1350);
    const c2 = ctx({ settings: { ...defaultSettings(), tcSameAsDeck: false } });
    expect(resolveCast(s, storm(1000), c2, false).instantDamage).toBe(Math.floor(1350 * 1.35));
  });

  it('custom stack ids: same number blocks, different numbers stack', () => {
    const c = ctx();
    const same = withBuffs([buff(c, 'stormblade', 'custom', 4), buff(c, 'stormblade', 'custom', 4)]);
    expect(resolveCast(same, storm(1000), c, false).instantDamage).toBe(1350);
    const diff = withBuffs([buff(c, 'stormblade', 'custom', 4), buff(c, 'stormblade', 'custom', 5)]);
    expect(resolveCast(diff, storm(1000), c, false).instantDamage).toBe(Math.floor(1350 * 1.35));
  });

  it('different percentages are treated as different spells', () => {
    const c = ctx();
    const a = buff(c, 'stormblade');
    const b = { ...buff(c, 'stormblade'), value: 40 };
    expect(resolveCast(withBuffs([a, b]), storm(1000), c, false).instantDamage).toBe(1890);
  });

  it('buffs for other schools are not consumed', () => {
    const c = ctx();
    const r = resolveCast(withBuffs([buff(c, 'fireblade')], [buff(c, 'fire-shield')]), storm(1000), c, false);
    expect(r.instantDamage).toBe(1000);
    expect(r.newState.you).toHaveLength(1);
    expect(r.newState.enemy).toHaveLength(1);
  });
});

describe('pierce, shields and resist', () => {
  it('pierce is eaten by shields first, leftover goes into resist', () => {
    const c = ctx();
    c.player.schools.storm.pierce = 30;
    c.enemy.resist.storm = 40;
    const r = resolveCast(withBuffs([], [buff(c, 'tower-shield')]), storm(1000), c, false);
    // Tower -50 pierced by 30 => -20; resist 40 with no pierce left.
    expect(r.instantDamage).toBe(Math.floor(800 * 0.6));
  });

  it('leftover pierce reduces resist and never goes below zero', () => {
    const c = ctx();
    c.player.schools.storm.pierce = 70;
    c.enemy.resist.storm = 10;
    const r = resolveCast(withBuffs([], [buff(c, 'tower-shield')]), storm(1000), c, false);
    expect(r.instantDamage).toBe(1000);
  });

  it('ward read order decides which shield eats pierce (LIFO = newest first)', () => {
    const c = ctx();
    c.player.schools.storm.pierce = 20;
    const s = withBuffs([], [buff(c, 'tower-shield'), buff(c, 'storm-shield')]);
    const lifo = resolveCast(s, storm(1000), c, false);
    // newest (Storm Shield -80) eats pierce first: -60, then tower -50.
    expect(lifo.instantDamage).toBe(Math.floor(400 * 0.5));
    const fifoCtx = ctx({ player: c.player, settings: { ...defaultSettings(), wardOrder: 'fifo' } });
    const fifo = resolveCast(s, storm(1000), fifoCtx, false);
    expect(fifo.instantDamage).toBe(Math.floor(700 * 0.2));
  });

  it('boost multiplies after resist and pierce does not touch it', () => {
    const c = ctx();
    c.player.schools.storm.pierce = 20;
    c.enemy.boost.storm = 25;
    expect(resolveCast(withBuffs(), storm(1000), c, false).instantDamage).toBe(1250);
  });

  it('absorbs soak flat damage after everything else', () => {
    const c = ctx();
    const r = resolveCast(withBuffs([], [buff(c, 'absorb')]), storm(1000), c, false);
    expect(r.instantDamage).toBe(750);
  });
});

describe('stats, crit and globals', () => {
  it('applies damage stat, aura, global and crit', () => {
    const c = ctx();
    c.player.schools.storm.damage = 100;
    const s: BattleState = { ...emptyBattle(), aura: { ...buff(c, 'aura-custom'), value: 20 }, global: buff(c, 'darkwind') };
    const r = resolveCast(s, storm(1000), c, true);
    expect(r.instantDamage).toBe(Math.floor(1000 * 1.2 * 1.25 * 2 * 2));
  });

  it('flat damage and enchant are added to base', () => {
    const c = ctx();
    c.player.schools.storm.flatDamage = 50;
    expect(resolveCast(withBuffs(), storm(1000, { enchantFlat: 100 }), c, false).instantDamage).toBe(1150);
  });
});

describe('over time and rounds', () => {
  it('blades apply once to both the hit and the DoT; ticks go through wards later', () => {
    const c = ctx();
    const s = withBuffs([buff(c, 'stormblade')]);
    const r = resolveCast(s, storm(100, { dot: { total: 300, rounds: 3 } }), c, false);
    expect(r.instantDamage).toBe(135);
    expect(r.parts[1].perTick).toEqual([135, 135, 135]);
    expect(r.newState.you).toHaveLength(0);

    const withTrap: BattleState = { ...r.newState, enemy: [buff(c, 'storm-trap')] };
    const n1 = nextRound(withTrap, c);
    expect(n1.ticks[0].amount).toBe(Math.floor(135 * 1.4));
    expect(n1.state.enemy).toHaveLength(0);
    const n2 = nextRound(n1.state, c);
    const n3 = nextRound(n2.state, c);
    expect(n3.state.effects).toHaveLength(0);
    expect(n3.state.damageDealt).toBe(135 + 189 + 135 + 135);
    expect(n3.state.round).toBe(4);
  });

  it('heals use outgoing, incoming and heal wards', () => {
    const c = ctx();
    c.player.outgoingHeal = 20;
    c.player.incomingHeal = 10;
    const s = withBuffs([buff(c, 'infection')]);
    const r = resolveCast(s, { name: 'Satyr', school: 'life', hits: [], heal: 1000, enchantFlat: 0 }, c, false);
    expect(r.instantHeal).toBe(462); // 1000 × 1.2 → 1200 × 1.1 → 1320 × 0.35
  });

  it('aura counts down and expires', () => {
    const c = ctx();
    let s: BattleState = { ...emptyBattle(), aura: { ...buff(c, 'aura-custom'), roundsLeft: 2 } };
    s = nextRound(s, c).state;
    expect(s.aura?.roundsLeft).toBe(1);
    s = nextRound(s, c).state;
    expect(s.aura).toBeNull();
  });

  it('multi-hit spells consume buffs hit by hit', () => {
    const c = ctx();
    const s = withBuffs([buff(c, 'balanceblade')]);
    const r = resolveCast(s, { name: 'Hydra', school: 'balance', hits: [{ school: 'fire', base: 230 }, { school: 'ice', base: 230 }], enchantFlat: 0 }, c, false);
    expect(r.parts[0].value).toBe(Math.floor(230 * 1.25));
    expect(r.parts[1].value).toBe(230);
  });
});
