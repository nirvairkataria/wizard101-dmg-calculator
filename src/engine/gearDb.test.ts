import { describe, expect, it } from 'vitest';
import { gearTags, parseGearDb, parseGearRow } from './gearDb';
import { statText } from './gear';
import { GEAR_DB } from '../data/gearDb';

describe('gear list', () => {
  it('reads a row with school stats, sockets and flags', () => {
    const g = parseGearRow("Dragoon's Fiery Helm|h|f|130|H788,Df30,Af8,Pf5,Cf162,W13,S14|CT|cny")!;
    expect(g.name).toBe("Dragoon's Fiery Helm");
    expect(g.slot).toBe('hat');
    expect(g.school).toBe('fire');
    expect(g.level).toBe(130);
    expect(g.stats.map(statText)).toEqual(['+788 Health', '+30% Fire damage', '+8% Fire accuracy', '+5% Fire pierce', '+162 Fire critical rating', '+13% Power pip chance', '+14 Shadow pip rating']);
    expect(g.sockets).toBe('1 Circle, 1 Tear');
    expect(gearTags(g)).toEqual(['Crowns', 'No auction']);
    expect(parseGearRow('Amulet|m|b||D3|S|nyb')!.mastery).toEqual(['balance']);
    expect(parseGearRow('Odd|z')).toBeNull();
  });

  it('has the whole list, with values matching the game', () => {
    const all = parseGearDb(GEAR_DB);
    expect(all.length).toBeGreaterThan(40000);
    expect(new Set(all.map((g) => g.slot))).toEqual(new Set(['hat', 'robe', 'boots', 'wand', 'athame', 'amulet', 'ring', 'deck']));
    // Checked against Wizard101 Central by wisewiz101's author.
    const helm = all.find((g) => g.name === "Dragoon's Fiery Helm" && g.level === 130)!;
    expect(helm.stats.find((s) => s.stat === 'health')?.value).toBe(788);
    expect(helm.stats.find((s) => s.stat === 'damage')).toEqual({ stat: 'damage', school: 'fire', value: 30 });
    const hood = all.find((g) => g.name === 'Frostbit Hood')!;
    expect(hood.stats.map(statText)).toContain('+12% Ice damage');
    expect(all.some((g) => g.name === 'Maycast spell')).toBe(false);
  });
});
