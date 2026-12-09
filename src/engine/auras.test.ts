import { describe, expect, it } from 'vitest';
import { emptyBattle, nextRound, resolveCast, type BattleState, type CastInput, type Ctx } from './calc';
import { critInfo } from './crit';
import { defaultEnemy, defaultPlayer, defaultSettings, makeBuff } from './defaults';
import { BUFFS, BUFF_BY_ID } from '../data/buffs';
import { slotOf } from '../state/store';

const ctx = (over: Partial<Ctx> = {}): Ctx => ({ player: defaultPlayer(), enemy: defaultEnemy(), settings: defaultSettings(), ...over });
const aura = (c: Ctx, id: string) => makeBuff(BUFF_BY_ID[id], 'deck', c.settings);
const hit = (school: 'storm' | 'fire', base: number): CastInput => ({ name: 'Test', school, hits: [{ school, base }], enchantFlat: 0 });

describe('Star auras', () => {
  it('the library has the Star auras, each lasting 4 rounds', () => {
    const auras = BUFFS.filter((b) => b.layer === 'aura');
    expect(auras.length).toBeGreaterThan(25);
    for (const n of ['magnify', 'furnace', 'galvanic-field', 'cosmic-charge', 'attenuate', 'conviction', 'frenzy']) expect(BUFF_BY_ID[n]?.layer).toBe('aura');
    expect(auras.every((a) => a.rounds === 4)).toBe(true);
  });

  it('a school aura only boosts its own school', () => {
    const c = ctx();
    const b = { ...emptyBattle(), aura: aura(c, 'furnace') };
    expect(resolveCast(b, hit('fire', 1000), c, false).instantDamage).toBe(1250);
    expect(resolveCast(b, hit('storm', 1000), c, false).instantDamage).toBe(1000);
  });

  it('a pierce aura adds to your pierce against resist', () => {
    const enemy = { ...defaultEnemy(), resist: { ...defaultEnemy().resist, storm: 30 } };
    const c = ctx({ enemy });
    expect(resolveCast(emptyBattle(), hit('storm', 1000), c, false).instantDamage).toBe(700);
    const b = { ...emptyBattle(), aura: aura(c, 'cosmic-charge') };
    expect(resolveCast(b, hit('storm', 1000), c, false).instantDamage).toBe(950);
  });

  it('Attenuate on the enemy makes it take more damage and is not used up', () => {
    const c = ctx();
    const att = aura(c, 'attenuate');
    expect(slotOf(att)).toBe('enemyAura');
    const b = { ...emptyBattle(), enemyAura: att };
    const r = resolveCast(b, hit('storm', 1000), c, false);
    expect(r.instantDamage).toBe(1200);
    expect(r.newState.enemyAura?.uid).toBe(att.uid);
  });

  it("an enemy's own damage aura does not change your hit", () => {
    const c = ctx();
    const b = { ...emptyBattle(), enemyAura: aura(c, 'starfall') };
    expect(resolveCast(b, hit('storm', 1000), c, false).instantDamage).toBe(1000);
  });

  it("an enemy's Conviction lowers your crit chance", () => {
    const player = { ...defaultPlayer(), schools: { ...defaultPlayer().schools, fire: { ...defaultPlayer().schools.fire, critRating: 500 } } };
    const c = ctx({ player, enemy: { ...defaultEnemy(), blockRating: 0 } });
    const before = critInfo(c, 'fire', 'damage', emptyBattle()).rollChance;
    const after = critInfo(c, 'fire', 'damage', { ...emptyBattle(), enemyAura: aura(c, 'conviction') }).rollChance;
    expect(before - after).toBeCloseTo(0.2);
  });

  it('both auras count down and wear off', () => {
    const c = ctx();
    let s: BattleState = { ...emptyBattle(), aura: aura(c, 'magnify'), enemyAura: aura(c, 'attenuate') };
    for (let i = 0; i < 3; i++) s = nextRound(s, c).state;
    expect(s.aura?.roundsLeft).toBe(1);
    expect(s.enemyAura?.roundsLeft).toBe(1);
    s = nextRound(s, c).state;
    expect(s.aura).toBeNull();
    expect(s.enemyAura).toBeNull();
  });
});

describe('auras on the enemy', () => {
  it('only "damage taken" and block auras change your hit; its own buffs do not', () => {
    const c = ctx();
    const onEnemy = (id: string) => ({ ...emptyBattle(), enemyAura: { ...aura(c, id), onEnemy: true } });
    const dmg = (id: string) => resolveCast(onEnemy(id), hit('storm', 1000), c, false).instantDamage;
    for (const id of ['amplify', 'magnify', 'frenzy', 'galvanic-field', 'cosmic-charge', 'vengeance', 'mend', 'starfall', 'pathogen']) expect(dmg(id)).toBe(1000);
    expect(dmg('attenuate')).toBe(1200);
    expect(dmg('fortify')).toBe(850);
    expect(dmg('stabilize')).toBe(750);
  });
});
