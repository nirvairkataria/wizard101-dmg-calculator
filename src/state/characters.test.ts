import { describe, expect, it } from 'vitest';
import { load, reducer } from './store';
import { newCharacter, reachableBy, sharedBankLabel, sharedWith } from '../engine/characters';
import { defaultPlayer } from '../engine/defaults';

describe('characters', () => {
  it('always has one, holding the stats in use', () => {
    const s = load();
    expect(s.characters).toHaveLength(1);
    expect(s.activeCharacter).toBe(s.characters[0].id);
  });

  it('older saves (no characters) get one from their stats', () => {
    const s = reducer({ ...load(), characters: [], activeCharacter: '', player: { ...defaultPlayer(), name: 'Old Wiz', level: 150 } }, { type: 'nextRound' });
    expect(s.characters).toHaveLength(1);
    expect(s.characters[0].stats.name).toBe('Old Wiz');
    expect(s.activeCharacter).toBe(s.characters[0].id);
  });

  it('keeps each character’s stats apart', () => {
    let s = load();
    const first = s.activeCharacter;
    s = reducer(s, { type: 'player', player: { ...s.player, name: 'Fire Wiz', maxHealth: 9000 } });
    expect(s.characters[0].stats.maxHealth).toBe(9000);
    const ice = newCharacter({ stats: { ...defaultPlayer(), name: 'Ice Wiz', maxHealth: 12000 }, school: 'ice' });
    s = reducer(s, { type: 'saveCharacter', character: ice, select: true });
    expect(s.player.name).toBe('Ice Wiz');
    s = reducer(s, { type: 'player', player: { ...s.player, outgoingHeal: 20 } });
    expect(s.characters.find((c) => c.id === ice.id)?.stats.outgoingHeal).toBe(20);
    expect(s.characters.find((c) => c.id === first)?.stats.outgoingHeal).toBe(0);
    s = reducer(s, { type: 'selectCharacter', id: first });
    expect(s.player.name).toBe('Fire Wiz');
    expect(s.player.maxHealth).toBe(9000);
    // Deleting the active one switches to another; the last one can't go.
    s = reducer(s, { type: 'deleteCharacter', id: first });
    expect(s.characters.map((c) => c.stats.name)).toEqual(['Ice Wiz']);
    expect(s.player.name).toBe('Ice Wiz');
    expect(reducer(s, { type: 'deleteCharacter', id: ice.id }).characters).toHaveLength(1);
  });

  it('characters on one account share a Shared Bank', () => {
    const a = newCharacter({ stats: { ...defaultPlayer(), name: 'Ann' }, account: 'Main' });
    const b = newCharacter({ stats: { ...defaultPlayer(), name: 'Bo' }, account: 'main' });
    const c = newCharacter({ stats: { ...defaultPlayer(), name: 'Cy' }, account: 'Alt' });
    const all = [a, b, c];
    expect(sharedWith('Main', all).map((x) => x.stats.name)).toEqual(['Ann', 'Bo']);
    expect(sharedBankLabel('Main', all, true)).toBe('Shared Bank: Main (Ann, Bo)');
    expect(reachableBy({ place: 'shared', detail: 'Main' }, b.id, all)).toBe(true);
    expect(reachableBy({ place: 'shared', detail: 'Main' }, c.id, all)).toBe(false);
    expect(reachableBy({ place: 'bank', character: a.id }, a.id, all)).toBe(true);
    expect(reachableBy({ place: 'bank', character: a.id }, b.id, all)).toBe(false);
  });
});
