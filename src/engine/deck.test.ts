import { describe, expect, it } from 'vitest';
import { cardCatalog, cardOf, sortCards } from '../data/cards';
import { addCard, checkDeck, fromShareCode, newLoadout, toShareCode, total, type DeckLoadout } from './deck';

const catalog = cardCatalog([]);
const byKey = new Map(catalog.map((c) => [c.key, c]));
const school = (key: string) => byKey.get(key)?.school;
const check = (d: DeckLoadout) => checkDeck(d, (c) => school(c.key), (c) => cardOf(c, byKey).name);

describe('deck loadouts', () => {
  it('the catalog has spells and buff cards, without placeholder buffs', () => {
    expect(byKey.get('spell:tempest')).toMatchObject({ name: 'Tempest', school: 'storm', type: 'Damage · AoE' });
    expect(byKey.get('buff:stormblade')).toMatchObject({ type: 'Blade', pips: null });
    expect(byKey.has('buff:aura-custom')).toBe(false);
  });

  it('adds and removes copies', () => {
    let cards = addCard([], { key: 'spell:tempest' });
    cards = addCard(cards, { key: 'spell:tempest' }, 2);
    expect(cards).toEqual([{ key: 'spell:tempest', count: 3 }]);
    expect(addCard(cards, { key: 'spell:tempest' }, -3)).toEqual([]);
  });

  it('uses the school copy limit for your school and the plain one for others', () => {
    const d: DeckLoadout = { ...newLoadout('storm'), main: [{ key: 'spell:tempest', count: 6 }, { key: 'buff:fireblade', count: 5 }] };
    const r = check(d);
    expect([...r.over]).toEqual(['buff:fireblade']);
    expect(r.problems).toHaveLength(1);
  });

  it('flags a deck or side deck over its size', () => {
    const d: DeckLoadout = { ...newLoadout('storm'), limits: { size: 5, maxCopies: 9, maxSchoolCopies: 9, tcSlots: 1 }, main: [{ key: 'spell:tempest', count: 6 }], tc: [{ key: 'buff:feint', count: 2 }] };
    expect(check(d).problems.map((p) => p.split(' ')[0])).toEqual(['Main', 'Treasure']);
    expect(total(d.main)).toBe(6);
  });

  it('sorts your school first, then by pips', () => {
    const cards = ['spell:fire-cat', 'spell:tempest', 'buff:stormblade', 'spell:thunder-snake'].map((k) => byKey.get(k)!).filter(Boolean);
    expect(sortCards(cards, 'storm').map((c) => c.key)).toEqual(['buff:stormblade', 'spell:thunder-snake', 'spell:tempest', 'spell:fire-cat']);
  });

  it('a share code round-trips', () => {
    const d: DeckLoadout = { ...newLoadout('ice', 'Ice déck'), main: [{ key: 'spell:tempest', count: 2 }, { key: 'custom:x', count: 1, name: 'Beguile', school: 'death', pips: 2 }], notes: 'Darkmoor' };
    const back = fromShareCode(toShareCode(d))!;
    expect(back).toMatchObject({ name: 'Ice déck', school: 'ice', main: d.main, notes: 'Darkmoor' });
    expect(back.id).not.toBe(d.id);
    expect(fromShareCode('not a code')).toBeNull();
  });

  it('a card not in the list keeps its own name', () => {
    expect(cardOf({ key: 'custom:x', count: 1, name: 'Beguile', school: 'death', pips: 2 }, byKey)).toMatchObject({ name: 'Beguile', school: 'death', pips: 2 });
  });
});
