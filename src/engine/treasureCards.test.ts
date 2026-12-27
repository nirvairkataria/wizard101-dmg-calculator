import { describe, expect, it } from 'vitest';
import { TREASURE_CARDS } from '../data/treasureCards';
import { SPELLS } from '../data/spells';
import { BUFFS } from '../data/buffs';
import { addCards, buildCatalog, newCustomTc, parseCardList, setCount, tcKey, variantLabel } from './treasureCards';
import { load, reducer } from '../state/store';
import { collectBackup, summarize } from '../sync/backup';

const catalog = buildCatalog(TREASURE_CARDS, SPELLS, BUFFS);
const find = (key: string) => catalog.find((c) => c.key === key)!;

describe('Treasure Card list', () => {
  it('has the dropped cards with their variants and schools', () => {
    const dropped = catalog.filter((c) => c.kind === 'dropped');
    expect(dropped.length).toBeGreaterThan(600);
    expect(new Set(dropped.map((c) => c.key)).size).toBe(dropped.length);
    expect(find('Fire Elf').school).toBe('fire');
    expect(find('Fire Elf (Tier 2b)')).toMatchObject({ name: 'Fire Elf', variant: 'Tier 2b', school: 'fire' });
    expect(find('Colossal').school).toBe('sun');
    expect(find('Vengeance').school).toBe('star');
    expect(find('Azoth').school).toBe('shadow');
    expect(find('Mutate Kraken (Sun)').school).toBe('sun');
    expect(find('Polymorph Jaguar').school).toBe('moon');
    expect(catalog.some((c) => c.kind === 'spell')).toBe(true);
    // Gardening and cantrip cards, school-named variants, and pack/older cards from tc_extra.json
    expect(find('Baby Sunbird').school).toBe('gardening');
    expect(find('Dual Strike 2').school).toBe('cantrip');
    expect(find("O'Leary Charlatan (Death)").school).toBe('death');
    expect(find("O'Leary Charlatan (Storm)").school).toBe('storm');
    expect(find('Epic')).toMatchObject({ school: 'sun', pips: 0, kind: 'dropped' });
    expect(find('Mutate Storm Cat')).toMatchObject({ school: 'sun', pips: 3 });
    expect(find('Sap Health').text).toContain('Sacrifice Minion');
    // Monstrology summons and a few cards only Wizard404's recipes name have no school
    expect(dropped.filter((c) => c.school === 'other').length).toBeLessThan(40);
    expect(variantLabel('Tier 2b')).toBe('Tier 2b (spellement upgrade)');
    expect(variantLabel('345-405')).toBe('345-405 damage version');
    expect(variantLabel("Wyvern's Hoard Pack")).toBe("from the Wyvern's Hoard Pack");
  });

  it('counts, uses and removes cards', () => {
    let l = addCards([], 'Colossal', 3);
    l = addCards(l, 'Colossal', 2);
    l = addCards(l, 'Feint', 1);
    expect(l).toEqual([{ key: 'Colossal', count: 5 }, { key: 'Feint', count: 1 }]);
    expect(addCards(l, 'Feint', -1)).toEqual([{ key: 'Colossal', count: 5 }]);
    expect(setCount(l, 'Colossal', 0)).toEqual([{ key: 'Feint', count: 1 }]);
  });

  it('reads a pasted list', () => {
    const r = parseCardList('Colossal x5\n3 Feint\nfire elf (tier 2b) 2\n- Tower Shield\nMade Up Card ×2', catalog);
    expect(r.found).toEqual([{ key: 'Colossal', count: 5 }, { key: 'Feint', count: 3 }, { key: 'Fire Elf (Tier 2b)', count: 2 }, { key: 'Tower Shield', count: 1 }]);
    expect(r.missing).toEqual([{ name: 'Made Up Card', count: 2 }]);
  });

  it('keeps each character’s cards apart, with your own cards, in backups', () => {
    let s = load();
    const a = s.activeCharacter;
    s = reducer(s, { type: 'tcAdd', character: a, items: [{ key: 'Colossal', count: 4 }] });
    s = reducer(s, { type: 'tcAdd', character: 'other', items: [{ key: 'Feint', count: 2 }] });
    const mine = newCustomTc('Shiny New Card', 'Tier 3', 'fire', 4, 'Does things');
    expect(mine.key).toBe('custom:' + tcKey('shiny new card', 'tier 3'));
    s = reducer(s, { type: 'saveCustomTc', tc: mine });
    s = reducer(s, { type: 'tcAdd', character: a, items: [{ key: mine.key, count: 1 }] });
    expect(s.tcInventory[a]).toEqual([{ key: 'Colossal', count: 4 }, { key: mine.key, count: 1 }]);
    expect(s.tcInventory.other).toEqual([{ key: 'Feint', count: 2 }]);
    // Renaming your card keeps its count.
    const renamed = newCustomTc('Shiny Card', 'Tier 3', 'fire');
    s = reducer(s, { type: 'saveCustomTc', tc: renamed, replaces: mine.key });
    expect(s.tcInventory[a][1]).toEqual({ key: renamed.key, count: 1 });
    expect(s.customTcs).toHaveLength(1);
    s = reducer(s, { type: 'tcSet', character: a, key: 'Colossal', count: 4, note: 'for Darkmoor' });
    expect(s.tcInventory[a][0].note).toBe('for Darkmoor');
    const store = new Map<string, string>([['w101-dmg-calc:v1', JSON.stringify(s)]]);
    const backup = collectBackup({ getItem: (k) => store.get(k) ?? null, setItem: () => {}, removeItem: () => {} });
    expect(summarize(backup).treasureCards).toBe(7);
    s = reducer(s, { type: 'deleteCustomTc', key: renamed.key });
    expect(s.tcInventory[a]).toEqual([{ key: 'Colossal', count: 4, note: 'for Darkmoor' }]);
    s = reducer(s, { type: 'tcClear', character: a });
    expect(s.tcInventory[a]).toBeUndefined();
  });
});
