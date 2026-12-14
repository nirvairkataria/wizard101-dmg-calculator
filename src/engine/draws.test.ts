import { describe, expect, it } from 'vitest';
import { newLoadout, type DeckLoadout } from './deck';
import { chanceAtLeastOne, drawCounts, expected, oddsFor, pileCounts, situation } from './draws';

// 25-card deck with 4 Tempests: C(21,7)/C(25,7) = 116280/480700 of no Tempest in the opening hand.
const deck: DeckLoadout = { ...newLoadout('storm'), main: [{ key: 'spell:tempest', count: 4 }, { key: 'buff:stormblade', count: 21 }], item: [], tc: [{ key: 'buff:feint', count: 2 }, { key: 'spell:storm-lord', count: 3 }] };

describe('draw odds', () => {
  it('hypergeometric: at least one in the opening hand', () => {
    expect(chanceAtLeastOne(25, 4, 7)).toBeCloseTo(1 - 116280 / 480700, 10);
    expect(chanceAtLeastOne(25, 0, 7)).toBe(0);
    expect(chanceAtLeastOne(5, 1, 7)).toBe(1);
    expect(chanceAtLeastOne(10, 4, 7)).toBe(1); // only 6 other cards
    expect(expected(25, 4, 7)).toBeCloseTo(1.12);
  });

  it('a fresh fight is the opening hand: 7 from the whole main deck', () => {
    const s = situation(deck, undefined, undefined);
    expect(s).toMatchObject({ opening: true, refill: 7, mainLeft: 25, tcLeft: 5, inHand: 0 });
    const o = oddsFor(pileCounts(deck, 'main', undefined, undefined), new Set(['main|spell:tempest']), 'draw', s, 1);
    expect(o.next).toBeCloseTo(0.7581, 4);
  });

  it('live: the refill draws up to 7 from the cards not seen yet', () => {
    // 5 in hand (1 Tempest, 4 blades), 2 cast: the refill draws 2 from the 18 left, 3 of them Tempests.
    const hand = { 'main|spell:tempest': 1, 'main|buff:stormblade': 4 };
    const used = { 'main|buff:stormblade': 2 };
    const s = situation(deck, used, hand);
    expect(s).toMatchObject({ opening: false, inHand: 5, mainLeft: 18, refill: 2 });
    const o = oddsFor(pileCounts(deck, 'main', used, hand), new Set(['main|spell:tempest']), 'draw', s, 1);
    expect(o.left).toBe(3);
    expect(o.next).toBeCloseTo(1 - (15 / 18) * (14 / 17), 10);
  });

  it('a full hand draws nothing', () => {
    const s = situation(deck, undefined, { 'main|buff:stormblade': 7 });
    expect(s.refill).toBe(0);
    expect(oddsFor(pileCounts(deck, 'main', undefined, { 'main|buff:stormblade': 7 }), new Set(['main|spell:tempest']), 'draw', s, 1).next).toBe(0);
  });

  it('item cards are drawn with the main deck but kept apart from deck copies', () => {
    const withGear: DeckLoadout = { ...deck, item: [{ key: 'spell:tempest', count: 2 }, { key: 'buff:fireblade', count: 3 }] };
    const s = situation(withGear, undefined, undefined);
    expect(s.mainLeft).toBe(30);
    const counts = drawCounts(withGear, undefined, undefined);
    // 4 deck Tempests + 2 gear Tempests out of 30.
    expect(oddsFor(counts, new Set(['main|spell:tempest', 'item|spell:tempest']), 'draw', s, 1).next).toBeCloseTo(chanceAtLeastOne(30, 6, 7), 10);
    expect(oddsFor(counts, new Set(['item|spell:tempest']), 'draw', s, 1).left).toBe(2);
  });

  it('Treasure Cards: one random card per Draw from the side deck', () => {
    const s = situation(deck, undefined, undefined);
    const counts = pileCounts(deck, 'tc', undefined, undefined);
    const o = oddsFor(counts, new Set(['tc|buff:feint']), 'tc', s, 2);
    expect(o.next).toBeCloseTo(2 / 5);
    expect(o.extra).toBeCloseTo(1 - (3 / 5) * (2 / 4)); // within 2 draws
  });
});
