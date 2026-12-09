import { describe, expect, it } from 'vitest';
import { addManualEffect, applyReconcile, emptyBattle, nextRound, resolveCast, type BattleState, type CastInput, type Ctx } from './calc';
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
    expect(e.value).toBe(45);
    const r = resolveCast(withBuffs([buff(c, 'stormblade'), e]), storm(1000), c, false);
    expect(r.instantDamage).toBe(Math.floor(1350 * 1.45));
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

describe('gambits', () => {
  const jinn = (extra: Partial<import('./types').GambitDef> = {}): CastInput => ({
    name: 'Thundering Jinn', school: 'storm', hits: [{ school: 'storm', base: 830 }], enchantFlat: 0,
    gambit: { side: 'you', counts: 'hot', mode: 'threshold', min: 3, max: 3, consumes: true, payout: 'setBase', amount: 2320, ...extra },
  });

  it('Thundering Jinn: not enough HoTs = normal damage', () => {
    const c = ctx();
    let s = addManualEffect(emptyBattle(), { kind: 'hot', on: 'you', name: 'Sprite', school: 'life', perTick: 70, rounds: 4 });
    s = addManualEffect(s, { kind: 'hot', on: 'you', name: 'Regenerate', school: 'life', perTick: 383, rounds: 3 });
    const r = resolveCast(s, jinn(), c, false);
    expect(r.gambit?.active).toBe(false);
    expect(r.instantDamage).toBe(830);
    expect(r.newState.effects).toHaveLength(2);
  });

  it('Thundering Jinn: 3 HoTs on you are removed and the base becomes 2320', () => {
    const c = ctx();
    let s = emptyBattle();
    for (const n of ['Sprite', 'Regenerate', 'Sprite Swarm', 'Rebirth']) s = addManualEffect(s, { kind: 'hot', on: 'you', name: n, school: 'life', perTick: 100, rounds: 3 });
    // A HoT on the enemy must not count.
    s = addManualEffect(s, { kind: 'hot', on: 'enemy', name: 'Enemy Sprite', school: 'life', perTick: 100, rounds: 3 });
    const r = resolveCast({ ...s, you: [buff(c, 'stormblade')] }, jinn(), c, false);
    expect(r.gambit?.active).toBe(true);
    expect(r.instantDamage).toBe(Math.floor(2320 * 1.35));
    expect(r.newState.effects.map((e) => e.name)).toEqual(['Rebirth', 'Enemy Sprite']);
    expect(r.record.input.hits[0].base).toBe(2320);
  });

  it('consumed shields are cleared before the hit, so they do not reduce it', () => {
    const c = ctx();
    const s = withBuffs([], [buff(c, 'tower-shield'), buff(c, 'storm-shield'), buff(c, 'storm-trap')]);
    const r = resolveCast(s, storm(1000, { gambit: { side: 'enemy', counts: 'shield', mode: 'perItem', min: 1, max: 5, consumes: true, payout: 'addPercent', amount: 10 } }), c, false);
    expect(r.gambit?.used).toBe(2);
    expect(r.instantDamage).toBe(Math.floor(1200 * 1.4));
    expect(r.newState.enemy).toHaveLength(0);
  });

  it('ramps count without removing', () => {
    const c = ctx();
    const s = withBuffs([buff(c, 'stormblade'), buff(c, 'balanceblade')]);
    const r = resolveCast(s, storm(1000, { gambit: { side: 'you', counts: 'blade', mode: 'perItem', min: 1, max: 4, consumes: false, payout: 'addFlat', amount: 100 } }), c, false);
    expect(r.instantDamage).toBe(Math.floor(Math.floor(1200 * 1.35) * 1.25));
  });
});

describe('manual effects', () => {
  it('teammate DoTs on the enemy tick raw and count as other damage; enemy HoTs count as healing', () => {
    const c = ctx();
    let s = addManualEffect(emptyBattle(), { kind: 'dot', on: 'enemy', name: 'Team Poison', school: 'death', perTick: 150, rounds: 2 });
    s = addManualEffect(s, { kind: 'hot', on: 'enemy', name: 'Boss Regen', school: 'life', perTick: 500, rounds: 1 });
    s = addManualEffect(s, { kind: 'dot', on: 'you', name: 'Boss Fire Elf', school: 'fire', perTick: 80, rounds: 1 });
    s = nextRound(s, c).state;
    expect(s.otherDamage).toBe(150);
    expect(s.enemyHealed).toBe(500);
    expect(s.damageTaken).toBe(80);
    expect(s.damageDealt).toBe(0);
    s = nextRound(s, c).state;
    expect(s.effects).toHaveLength(0);
  });
});

describe('reconcile', () => {
  it('recomputes a past cast with a shield the enemy cast first and adjusts totals and DoT ticks', () => {
    const c = ctx();
    const r = resolveCast(withBuffs([buff(c, 'stormblade')]), storm(1000, { dot: { total: 300, rounds: 3 } }), c, false);
    expect(r.newState.damageDealt).toBe(1350);
    const rec = r.newState.casts[0];
    const shield = buff(c, 'tower-shield');
    const s2 = applyReconcile(r.newState, rec.id, { removeUids: [], addYou: [], addEnemy: [shield], crit: false }, c);
    expect(s2.damageDealt).toBe(675);
    expect(s2.casts[0].reconciled).toContain('1,350 → 675');
    // DoT per tick unchanged (the shield was used by the hit), still 135.
    expect(s2.effects[0].ticks).toEqual([135, 135, 135]);
  });

  it('removing a blade that was not really there lowers the DoT ticks too; actual damage overrides', () => {
    const c = ctx();
    const blade = buff(c, 'stormblade');
    const r = resolveCast(withBuffs([blade]), storm(1000, { dot: { total: 300, rounds: 3 } }), c, false);
    const s1 = nextRound(r.newState, c).state;
    const s2 = applyReconcile(s1, s1.casts[0].id, { removeUids: [blade.uid], addYou: [], addEnemy: [], crit: false }, c);
    expect(s2.effects[0].ticks).toEqual([100, 100]);
    const s3 = applyReconcile(s2, s2.casts[0].id, { removeUids: [], addYou: [], addEnemy: [], crit: false, actualDamage: 1111 }, c);
    expect(s3.casts[0].damage).toBe(1111);
  });
});

describe('universal resist', () => {
  it('adds to the school resist and is pierced as one number', () => {
    const c = ctx();
    c.enemy.universalResist = 20;
    c.enemy.resist.storm = 15;
    c.player.schools.storm.pierce = 10;
    const r = resolveCast(withBuffs(), storm(1000), c, false);
    expect(r.instantDamage).toBe(750);
    c.enemy.universalBoost = 10;
    expect(resolveCast(withBuffs(), storm(1000), c, false).instantDamage).toBe(825);
  });
});
