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

const TITAN = `Titan's Trident (Standard)
[Titan's Trident (Standard) Creature Image](https://wiki.wizard101central.com/wiki/File:%28Creature%29_Titan%27s_Trident.png)
[View Drops ⧨](https://wiki.wizard101central.com/wiki/Creature:Titan%27s_Trident_%28Standard%29#drop-infobox)
Rank	18 Boss
Health	25,000
Classification	[Titan](https://wiki.wizard101central.com/wiki/Category:Titan) / [Triton](https://wiki.wizard101central.com/wiki/Category:Triton) / [Elemental](https://wiki.wizard101central.com/wiki/Category:Elemental)
School	[Shadow](https://wiki.wizard101central.com/wiki/Category:Shadow_School_Creatures) [Storm](https://wiki.wizard101central.com/wiki/Category:Storm_School_Creatures)
Cheats	Yes
Battle Statistics
Shadow Pips	5 [Shadow Pip](https://wiki.wizard101central.com/wiki/Category:Shadow_Spells) max
Starting Pips	5 Pip / Power Pip
Outgoing Pierce	20% Armor Piercing
Outgoing Boost	120% Damage
Incoming Boost	5% to MythLife
Incoming Resist	20% to DeathBalanceResistance
25% to FireIceResistance
50% to ShadowResistance
70% to StormResistance
Stunable	No
Beguilable	No
`;

const NAHN = `Nahn Sapwe (Standard)
[Nahn Sapwe (Standard) Creature Image](https://wiki.wizard101central.com/wiki/index.php?title=Special:Upload&wpDestFile=%28Creature%29_Nahn_Sapwe_%28Standard%29.png)
Rank	50 Boss
Health	121,250
Classification	[Triton](https://wiki.wizard101central.com/wiki/Category:Triton)
School	[Storm](https://wiki.wizard101central.com/wiki/Category:Storm_School_Creatures)
Battle Statistics
Shadow Pips	2 [Shadow Pip](https://wiki.wizard101central.com/wiki/Category:Shadow_Spells) max
Starting Pips	6 Pip / Power Pip
School Pips	[Storm School Pip](https://wiki.wizard101central.com/wiki/Category:School_Pip_Spells)
Critical Rating	939 AnyCritical
Critical Block Rating	414 AnyCritical Block
Outgoing Pierce	46% Armor Piercing
Outgoing Boost	222% Damage
Incoming Boost	None
Incoming Resist	7% to MythResistance
74% to FireIceLifeDeathBalanceSunMoonStarShadowResistance
104% to StormResistance
Outgoing Healing	16% OutgoingHealing
Stunable	No
Beguilable	No
`;

const plain = (s: string) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\t/g, '\n');

describe('more Wizard101 Central pages', () => {
  for (const [label, conv] of [['as pasted', (s: string) => s], ['plain, one value per line', plain]] as const) {
    it(`Titan's Trident (${label}): resist over several lines, Shadow skipped`, () => {
      const r = parseCentral(conv(TITAN))!;
      const e = r.enemy;
      expect(e.name).toBe("Titan's Trident (Standard)");
      expect(e.maxHealth).toBe(25000);
      expect(e.blockRating).toBe(0);
      expect(e.resist).toEqual({ fire: 25, ice: 25, storm: 70, myth: 0, life: 0, death: 20, balance: 20 });
      expect(e.boost).toEqual({ fire: 0, ice: 0, storm: 0, myth: 5, life: 5, death: 0, balance: 0 });
      expect(r.skipped.join(' ')).toMatch(/Shadow/);
      expect(e.notes).toContain('Outgoing Pierce 20%');
      expect(e.notes).toContain('Outgoing Boost 120%');
      expect(e.notes).toContain('Shadow pips: 5');
      expect(e.notes).toContain('Shadow Storm');
    });

    it(`Nahn Sapwe (${label}): "None", Sun/Moon/Star ignored, 104% resist`, () => {
      const r = parseCentral(conv(NAHN))!;
      const e = r.enemy;
      expect(e.name).toBe('Nahn Sapwe (Standard)');
      expect(e.maxHealth).toBe(121250);
      expect(e.blockRating).toBe(414);
      expect(e.resist).toEqual({ fire: 74, ice: 74, storm: 104, myth: 7, life: 74, death: 74, balance: 74 });
      expect(Object.values(e.boost).every((v) => v === 0)).toBe(true);
      expect(e.universalBoost).toBe(0);
      expect(e.notes).toContain('Crit rating 939');
      expect(e.notes).toContain('Outgoing Healing 16%');
      expect(e.notes).toContain('School pips: Storm');
    });
  }
});
