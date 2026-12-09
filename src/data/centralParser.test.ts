import { describe, expect, it } from 'vitest';
import { looksLikeCentral, parseCentral, parseSchoolPercents } from './centralParser';

const BELLOQ = `Belloq
[Belloq Creature Image](https://wiki.wizard101central.com/wiki/File:%28Creature%29_Belloq.png)
[View Drops ⧨](https://wiki.wizard101central.com/wiki/Creature:Belloq#drop-infobox)
Rank	10 Boss
Health	5,070
Classification	[Elephant](https://wiki.wizard101central.com/wiki/Category:Elephant)
School	[Balance](https://wiki.wizard101central.com/wiki/Category:Balance_School_Creatures)
Cheats	Yes
Battle Statistics
Starting Pips	4 Pip / Power Pip
Critical Rating	47 AnyCritical
Critical Block Rating	18 AnyCritical Block
Incoming Boost	25% to MythLifeDeath
Incoming Resist	80% to BalanceResistance
Stunable	No
Beguilable	No
Allies
Minion	[Greyhorn Mercenary](https://wiki.wizard101central.com/wiki/Creature:Greyhorn_Mercenary)
Location
[Zafaria](https://wiki.wizard101central.com/wiki/Location:Zafaria)	[Waterfront](https://wiki.wizard101central.com/wiki/Location:Waterfront) - [Belloq's Tent](https://wiki.wizard101central.com/wiki/Location:Belloq%27s_Tent)
`;

describe('Wizard101 Central paste', () => {
  it('recognises an infobox but not a plain name', () => {
    expect(looksLikeCentral(BELLOQ)).toBe(true);
    expect(looksLikeCentral('Belloq')).toBe(false);
    expect(looksLikeCentral('Belloq\nthe elephant')).toBe(false);
  });

  it('parses Belloq', () => {
    const r = parseCentral(BELLOQ)!;
    const e = r.enemy;
    expect(e.name).toBe('Belloq');
    expect(e.maxHealth).toBe(5070);
    expect(e.blockRating).toBe(18);
    expect(e.resist.balance).toBe(80);
    expect(e.resist.fire).toBe(0);
    expect(e.boost).toMatchObject({ myth: 25, life: 25, death: 25, fire: 0, balance: 0 });
    expect(e.universalResist).toBe(0);
    expect(e.notes).toContain('Rank 10 Boss');
    expect(e.notes).toContain('Crit rating 47 ·');
    expect(e.notes).toContain('Minions: Greyhorn Mercenary');
    expect(e.notes).toContain("Location: Zafaria › Waterfront - Belloq's Tent");
    expect(e.notes).toContain('Cheats: Yes');
  });

  it('parses a plain copy with label and value on separate lines', () => {
    const plain = BELLOQ.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\t/g, '\n');
    const e = parseCentral(plain)!.enemy;
    expect(e.name).toBe('Belloq');
    expect(e.maxHealth).toBe(5070);
    expect(e.resist.balance).toBe(80);
    expect(e.boost.death).toBe(25);
  });

  it('reads several values, "Any" as universal, and negatives', () => {
    expect(parseSchoolPercents('15% to Fire 30% to AnyResistance')).toEqual([
      { pct: 15, schools: ['fire'] }, { pct: 30, schools: ['universal'] },
    ]);
    expect(parseSchoolPercents('-20% to StormIce')).toEqual([{ pct: -20, schools: ['storm', 'ice'] }]);
    const e = parseCentral('Boss\nHealth\t100,000\nIncoming Resist\t30% to AnyResistance\nIncoming Boost\t10% to Fire')!.enemy;
    expect(e.maxHealth).toBe(100000);
    expect(e.universalResist).toBe(30);
    expect(e.boost.fire).toBe(10);
  });
});
