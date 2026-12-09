import { describe, expect, it } from 'vitest';
import { critChanceFromRatings, critInfo, critMultiplierFromRatings } from './crit';
import { defaultEnemy, defaultPlayer, defaultSettings } from './defaults';
import { emptyBattle, resolveCast, type Ctx } from './calc';

describe('crit formulas (match the developer examples)', () => {
  it('equal crit and block: 75% and ×1.25', () => {
    expect(critChanceFromRatings(300, 300, 100)).toBeCloseTo(0.75);
    expect(critMultiplierFromRatings(300, 300)).toBeCloseTo(1.25);
  });
  it('double crit: 86% and ×1.40', () => {
    expect(critChanceFromRatings(600, 300, 100)).toBeCloseTo(0.857, 3);
    expect(critMultiplierFromRatings(600, 300)).toBeCloseTo(1.4);
  });
  it('double block: 60% and ×1.14', () => {
    expect(critChanceFromRatings(300, 600, 100)).toBeCloseTo(0.6);
    expect(critMultiplierFromRatings(300, 600)).toBeCloseTo(1.143, 3);
  });
  it('630 crit vs 90 block: 95.5% and ×1.70', () => {
    expect(critChanceFromRatings(630, 90, 170)).toBeCloseTo(0.9545, 3);
    expect(critMultiplierFromRatings(630, 90)).toBeCloseTo(1.7);
  });
  it('level factor scales chance below level 100', () => {
    expect(critChanceFromRatings(630, 90, 50)).toBeCloseTo(0.477, 3);
  });
  it('no block means a full ×2', () => {
    expect(critMultiplierFromRatings(500, 0)).toBe(2);
  });
});

describe('critInfo', () => {
  const ctx = (): Ctx => ({ player: defaultPlayer(), enemy: defaultEnemy(), settings: defaultSettings() });

  it('uses the enemy block for damage and manual overrides when set', () => {
    const c = ctx();
    c.player.schools.storm.critRating = 630;
    c.enemy.blockRating = 90;
    expect(critInfo(c, 'storm', 'damage').multiplier).toBeCloseTo(1.7);
    c.enemy.critMultiplierOverride = 1.5;
    c.enemy.critChanceOverride = 40;
    const ci = critInfo(c, 'storm', 'damage');
    expect(ci.multiplier).toBe(1.5);
    expect(ci.chance).toBeCloseTo(0.4);
  });

  it('heals use your own block and ignore enemy overrides', () => {
    const c = ctx();
    c.player.schools.life.critRating = 300;
    c.player.schools.life.blockRating = 300;
    c.enemy.critMultiplierOverride = 1.1;
    expect(critInfo(c, 'life', 'healing').multiplier).toBeCloseTo(1.25);
  });

  it('Vengeance-style crit auras and Conviction-style block bonuses shift the chance', () => {
    const c = ctx();
    c.player.schools.fire.critRating = 300;
    c.enemy.blockRating = 300;
    const aura = { uid: 'a', defId: 'vengeance', name: 'Vengeance', castSchool: 'astral' as const, layer: 'aura' as const, stat: 'crit' as const, category: 'aura' as const, value: 20, flat: false, affects: 'all' as const, source: 'deck' as const, customStack: 1 };
    expect(critInfo(c, 'fire', 'damage', { aura, global: null }).chance).toBeCloseTo(0.95);
    c.enemy.blockChanceBonus = 20;
    expect(critInfo(c, 'fire', 'damage').chance).toBeCloseTo(0.55);
  });

  it('second-roll setting squares the chance', () => {
    const c = ctx();
    c.player.schools.fire.critRating = 300;
    c.enemy.blockRating = 300;
    c.settings.blockIsSecondRoll = true;
    expect(critInfo(c, 'fire', 'damage').chance).toBeCloseTo(0.5625);
  });

  it('a crit cast uses the rating-based multiplier', () => {
    const c = ctx();
    c.player.schools.storm.critRating = 630;
    c.enemy.blockRating = 90;
    const r = resolveCast(emptyBattle(), { name: 'x', school: 'storm', hits: [{ school: 'storm', base: 1000 }], enchantFlat: 0 }, c, true);
    expect(r.instantDamage).toBe(1700);
  });
});
