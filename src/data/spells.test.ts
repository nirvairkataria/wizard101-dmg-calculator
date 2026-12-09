import { describe, expect, it } from 'vitest';
import { SPELLS } from './spells';
import { BUFF_BY_ID } from './buffs';
import { emptyBattle, resolveCast, type CastInput } from '../engine/calc';
import { defaultEnemy, defaultPlayer, defaultSettings, makeBuff } from '../engine/defaults';

describe('spell library', () => {
  it('has unique ids and usable numbers', () => {
    const ids = new Set<string>();
    for (const sp of SPELLS) {
      expect(ids.has(sp.id), sp.id).toBe(false);
      ids.add(sp.id);
      expect(sp.hits.length > 0 || !!sp.dot || !!sp.heal || !!sp.hot, sp.name).toBe(true);
      for (const h of sp.hits) expect(h.min <= h.max && h.min >= 0, sp.name).toBe(true);
      if (sp.dot) expect(sp.dot.total > 0 && sp.dot.rounds > 0, sp.name).toBe(true);
    }
    expect(SPELLS.length).toBeGreaterThan(350);
  });

  it('includes spellement paths and gambit spells', () => {
    const names = SPELLS.map((s) => s.name);
    for (const n of ['Heqet', "Heqet's Strike", "Heqet's Curse", 'Thundering Jinn', 'Caldera Jinn', 'Storm Owl', 'Scion of Storm']) expect(names).toContain(n);
    expect(SPELLS.filter((s) => s.gambit).length).toBeGreaterThan(10);
  });
});

describe('instant-hit gambit (Caldera Jinn)', () => {
  const ctx = { player: defaultPlayer(), enemy: defaultEnemy(), settings: defaultSettings() };
  const jinn = SPELLS.find((s) => s.name === 'Caldera Jinn')!;
  const input: CastInput = { name: jinn.name, school: 'fire', hits: [], dot: jinn.dot, enchantFlat: 0, gambit: jinn.gambit };
  const traps = () => [0, 1, 2, 3].map(() => makeBuff(BUFF_BY_ID['fire-trap'], 'deck', ctx.settings));

  it('without 4 traps it is a 1200 DoT', () => {
    const r = resolveCast(emptyBattle(), input, ctx, false);
    expect(r.gambit?.active).toBe(false);
    expect(r.instantDamage).toBe(0);
    expect(r.newState.effects.some((e) => e.kind === 'dot')).toBe(true);
  });

  it('with 4 traps it removes them and hits for 1565 at once', () => {
    const r = resolveCast({ ...emptyBattle(), enemy: traps() }, input, ctx, false);
    expect(r.gambit?.active).toBe(true);
    expect(r.instantDamage).toBe(1565);
    expect(r.newState.enemy).toHaveLength(0);
    expect(r.newState.effects.some((e) => e.kind === 'dot')).toBe(false);
  });
});
