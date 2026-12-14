import { describe, expect, it } from 'vitest';
import { resolveTargets } from '../engine/calc';
import { copiesLeft, fixLoadout, fromShareCode, newLoadout, toShareCode, type DeckLoadout } from '../engine/deck';
import { makeBuff } from '../engine/defaults';
import { BUFF_BY_ID } from '../data/buffs';
import { SPELLS } from '../data/spells';
import { draftFromSpell, draftToInput } from '../components/SpellPanel';
import { castTargets } from '../components/Foes';
import { ctxOf, load, reducer, type AppState } from './store';

const deck: DeckLoadout = { ...newLoadout('storm', 'Storm'), main: [{ key: 'spell:tempest', count: 2 }, { key: 'buff:stormblade', count: 1 }], item: [], tc: [{ key: 'spell:tempest', count: 1 }] };

function start(): AppState {
  let s = load();
  s = reducer(s, { type: 'saveDeck', deck });
  s = reducer(s, { type: 'deckInUse', id: deck.id });
  return reducer(s, { type: 'draft', draft: draftFromSpell(SPELLS.find((x) => x.id === 'tempest')!) });
}
function cast(s: AppState): AppState {
  const input = draftToInput(s.draft!);
  const { targets, primary } = castTargets(s, input);
  return reducer(s, { type: 'battle', battle: resolveTargets(s.battle, input, ctxOf(s), false, targets, primary).newState });
}
const left = (s: AppState, pile: 'main' | 'tc', key: string) => copiesLeft(deck, s.battle.deckUsed, pile, key);

describe('live deck counts', () => {
  it('casting a spell from the deck in use uses a copy: main deck first, then Treasure Cards', () => {
    let s = start();
    s = cast(s);
    expect(left(s, 'main', 'spell:tempest')).toBe(1);
    s = cast(cast(s));
    expect(left(s, 'main', 'spell:tempest')).toBe(0);
    expect(left(s, 'tc', 'spell:tempest')).toBe(0);
    // Nothing left: casting again changes nothing.
    expect(cast(s).battle.deckUsed).toEqual(s.battle.deckUsed);
  });

  it('the saved loadout never changes', () => {
    const s = cast(start());
    expect(s.decks[0]).toEqual(deck);
  });

  it('Undo gives the copy back and New fight refills the deck', () => {
    let s = cast(cast(start()));
    s = reducer(s, { type: 'undo' });
    expect(left(s, 'main', 'spell:tempest')).toBe(1);
    s = reducer(s, { type: 'resetBattle' });
    expect(left(s, 'main', 'spell:tempest')).toBe(2);
  });

  it('copies survive Next round', () => {
    let s = cast(start());
    s = reducer(s, { type: 'nextRound' });
    expect(left(s, 'main', 'spell:tempest')).toBe(1);
  });

  it('a buff counts only when it comes from the deck', () => {
    let s = start();
    s = reducer(s, { type: 'addBuff', buff: makeBuff(BUFF_BY_ID['stormblade'], 'deck', s.settings) });
    expect(left(s, 'main', 'buff:stormblade')).toBe(1);
    s = reducer(s, { type: 'addBuff', buff: makeBuff(BUFF_BY_ID['stormblade'], 'deck', s.settings), fromDeck: true });
    expect(left(s, 'main', 'buff:stormblade')).toBe(0);
  });

  it('spells not in the deck, or with no deck in use, are not counted', () => {
    let s = reducer(start(), { type: 'deckInUse', id: null });
    s = cast(s);
    expect(s.battle.deckUsed ?? {}).toEqual({});
  });

  it('manual corrections stay between none used and the whole pile', () => {
    let s = start();
    s = reducer(s, { type: 'spendCard', pile: 'main', key: 'spell:tempest', n: 5 });
    expect(left(s, 'main', 'spell:tempest')).toBe(0);
    s = reducer(s, { type: 'spendCard', pile: 'main', key: 'spell:tempest', n: -9 });
    expect(left(s, 'main', 'spell:tempest')).toBe(2);
    s = reducer(reducer(s, { type: 'spendCard', pile: 'tc', key: 'spell:tempest', n: 1 }), { type: 'refillDeck' });
    expect(s.battle.deckUsed).toEqual({});
  });
});

describe('live hand tracking', () => {
  it('draw, cast from the calculator, discard and a fizzled Treasure Card', () => {
    let s = start();
    s = reducer(s, { type: 'deckDraw', pile: 'main', key: 'spell:tempest', n: 1 });
    s = reducer(s, { type: 'deckDraw', pile: 'tc', key: 'spell:tempest', n: 1 });
    expect(s.battle.deckHand).toEqual({ 'main|spell:tempest': 1, 'tc|spell:tempest': 1 });
    // Casting takes the copy in your hand (main deck first).
    s = cast(s);
    expect(s.battle.deckHand).toEqual({ 'tc|spell:tempest': 1 });
    expect(left(s, 'main', 'spell:tempest')).toBe(1);
    // A fizzled Treasure Card goes back to the side deck.
    s = reducer(s, { type: 'deckPlay', pile: 'tc', key: 'spell:tempest', how: 'fizzle' });
    expect(s.battle.deckHand).toEqual({});
    expect(left(s, 'tc', 'spell:tempest')).toBe(1);
    // Discarding a card you didn't mark as drawn still uses it up.
    s = reducer(s, { type: 'deckPlay', pile: 'main', key: 'buff:stormblade', how: 'discard' });
    expect(left(s, 'main', 'buff:stormblade')).toBe(0);
    expect(s.battle.log.at(-1)!.text).toBe('Discarded Stormblade from your deck');
  });

  it("can't draw more copies than are left, or past 7 in hand", () => {
    let s = start();
    s = reducer(s, { type: 'deckDraw', pile: 'main', key: 'spell:tempest', n: 5 });
    expect(s.battle.deckHand).toEqual({ 'main|spell:tempest': 2 });
    s = reducer(s, { type: 'deckPlay', pile: 'main', key: 'buff:stormblade', how: 'cast' });
    s = reducer(s, { type: 'deckPlay', pile: 'main', key: 'buff:stormblade', how: 'cast' });
    expect(left(s, 'main', 'buff:stormblade')).toBe(0);
  });
});

describe('item cards', () => {
  it('casts use the main deck, then item cards, then Treasure Cards', () => {
    const gear: DeckLoadout = { ...deck, id: 'gear', item: [{ key: 'spell:tempest', count: 1 }] };
    let s = load();
    s = reducer(s, { type: 'saveDeck', deck: gear });
    s = reducer(s, { type: 'deckInUse', id: 'gear' });
    s = reducer(s, { type: 'draft', draft: draftFromSpell(SPELLS.find((x) => x.id === 'tempest')!) });
    s = cast(cast(cast(s)));
    expect(s.battle.deckUsed).toEqual({ 'main|spell:tempest': 2, 'item|spell:tempest': 1 });
    s = cast(s);
    expect(s.battle.deckUsed?.['tc|spell:tempest']).toBe(1);
  });

  it('older saves get an empty item pile', () => {
    const { item: _i, ...old } = deck;
    void _i;
    expect(fixLoadout(old as DeckLoadout).item).toEqual([]);
    expect(fromShareCode(toShareCode({ ...deck, item: [{ key: 'buff:fireblade', count: 2 }] }))!.item).toEqual([{ key: 'buff:fireblade', count: 2 }]);
  });
});
