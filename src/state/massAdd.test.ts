import { describe, expect, it } from 'vitest';
import { ctxOf, load, reducer } from './store';
import { nextRound, resolveCast } from '../engine/calc';
import { makeBuff } from '../engine/defaults';
import { BUFF_BY_ID } from '../data/buffs';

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
