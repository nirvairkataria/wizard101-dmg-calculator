import { describe, expect, it } from 'vitest';
import { ctxOf, load, reducer } from './store';
import { nextRound, resolveCast } from '../engine/calc';
import { makeBuff } from '../engine/defaults';
import { BUFF_BY_ID } from '../data/buffs';
import { BUILT_IN_SPELL_PRESETS, spellPresetSummary } from '../data/spellPresets';
import { expandSpell } from '../components/BuffBoard';
import type { School } from '../engine/types';

describe('adding several at once', () => {
  it('adds every buff in order, as one Undo step', () => {
    let s = load();
    const set = s.settings;
    const buffs = [
      { buff: makeBuff(BUFF_BY_ID['stormblade'], 'deck', set) },
      { buff: makeBuff(BUFF_BY_ID['stormblade'], 'deck', set) },
      { buff: makeBuff(BUFF_BY_ID['stormblade'], 'item', set) },
      { buff: makeBuff(BUFF_BY_ID['feint'], 'deck', set) },
    ];
    s = reducer(s, { type: 'addBuffs', buffs });
    expect(s.battle.you.map((b) => `${b.name}/${b.source}`)).toEqual(['Stormblade/deck', 'Stormblade/deck', 'Stormblade/item']);
    expect(s.battle.enemy.map((b) => b.name)).toEqual(['Feint']);
    // Same blade, same source: one counts this hit and the other waits; the item copy stacks.
    const r = resolveCast(s.battle, { name: 'Test', school: 'storm', hits: [{ school: 'storm', base: 1000 }], enchantFlat: 0 }, ctxOf(s), false);
    expect(r.duplicates.size).toBe(1);
    expect(r.newState.you).toHaveLength(1);
    s = reducer(s, { type: 'undo' });
    expect(s.battle.you).toHaveLength(0);
    expect(s.battle.enemy).toHaveLength(0);
  });

  it('several DoTs all tick each round, as one Undo step', () => {
    let s = load();
    const dot = { kind: 'dot' as const, on: 'enemy' as const, name: 'Poison', school: 'death' as const, perTick: 100, rounds: 3 };
    s = reducer(s, { type: 'addEffects', effects: [dot, dot, { ...dot, name: 'Fire DoT', school: 'fire', perTick: 50, rounds: 2 }] });
    expect(s.battle.effects).toHaveLength(3);
    const { state, ticks } = nextRound(s.battle, ctxOf(s));
    expect(ticks).toHaveLength(3);
    expect(state.effects.map((e) => e.ticks.length)).toEqual([2, 2, 1]);
    expect(reducer(s, { type: 'undo' }).battle.effects).toHaveLength(0);
  });
});

describe('spell presets', () => {
  const byName = (n: string) => BUILT_IN_SPELL_PRESETS.find((p) => p.name === n)!;
  const hit = (school: School) => ({ name: 'Test', school, hits: [{ school, base: 1000 }], enchantFlat: 0 });

  it('Threefold Fever puts three -65% healing debuffs on the enemy', () => {
    let s = load();
    s = reducer(s, { type: 'addBuffs', ...expandSpell(byName('Threefold Fever'), s.settings) });
    expect(s.battle.enemy.map((b) => `${b.name} ${b.value} ${b.category}`)).toEqual(Array(3).fill('Threefold Fever -65 heal-debuff'));
    expect(spellPresetSummary(byName('Threefold Fever'))).toBe('-65% healing debuff ×3');
  });

  it("copies from one cast don't stack in one hit: Anubis' Bite and Ammut's Rage", () => {
    let s = load();
    s = reducer(s, { type: 'addBuffs', ...expandSpell(byName("Anubis' Bite"), s.settings) });
    expect(s.battle.you).toHaveLength(2);
    let r = resolveCast(s.battle, hit('death'), ctxOf(s), false);
    expect(r.instantDamage).toBe(1300);
    expect(r.newState.you).toHaveLength(1);
    s = reducer(load(), { type: 'addBuffs', ...expandSpell(byName("Ammut's Rage"), s.settings) });
    r = resolveCast(s.battle, hit('fire'), ctxOf(s), false);
    expect(r.newState.enemy).toHaveLength(2);
    // Wrong school: none used.
    expect(resolveCast(s.battle, hit('ice'), ctxOf(s), false).newState.enemy).toHaveLength(3);
  });

  it('every built-in has something to add, and a HoT preset adds ticking effects', () => {
    for (const p of BUILT_IN_SPELL_PRESETS) expect(p.buffs.length + p.effects.length, p.name).toBeGreaterThan(0);
    const s = reducer(load(), { type: 'addBuffs', ...expandSpell(byName('Sprite Swarm'), load().settings) });
    expect(s.battle.effects.map((e) => [e.kind, e.ticks])).toEqual([['hot', [175, 175, 175]]]);
  });

  it('saves your own spell (buffs and DoTs), overwrites by name and deletes', () => {
    let s = load();
    const preset = { id: 'spell-my-combo', name: 'My combo', buffs: byName('Mark of Shu').buffs, effects: [{ kind: 'dot' as const, on: 'enemy' as const, name: 'Burn', school: 'fire' as const, perTick: 90, rounds: 3, copies: 2 }] };
    s = reducer(s, { type: 'saveSpellPreset', preset });
    s = reducer(s, { type: 'saveSpellPreset', preset: { ...preset, effects: [] } });
    expect(s.spellPresets).toHaveLength(1);
    expect(s.spellPresets[0].effects).toEqual([]);
    const x = expandSpell(preset, s.settings);
    expect(x.buffs).toHaveLength(3);
    expect(x.effects).toHaveLength(2);
    s = reducer(s, { type: 'deleteSpellPreset', id: 'spell-my-combo' });
    expect(s.spellPresets).toHaveLength(0);
  });
});
