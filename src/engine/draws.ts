/*
 * Draw odds for a deck loadout.
 *
 * How drawing works in Wizard101 (community-documented; KingsIsle hasn't published the rules):
 *  - A battle starts with a hand of 7 cards drawn at random from your main deck. Item cards from your
 *    gear (wand, jewels, mount, pet ...) are shuffled in with it and drawn the same way.
 *  - Each new round the hand is refilled up to 7 from what's left of the main deck. Cards you cast or
 *    discard are gone for the rest of the fight; the deck is not reshuffled.
 *  - Treasure Cards sit in a separate side deck. The Draw button takes one at random, only while the
 *    hand has fewer than 7 cards (so you usually discard first). A Treasure Card that fizzles goes
 *    back to the side deck; a main-deck card that fizzles is used up.
 *
 * Every draw is without replacement, so the odds are hypergeometric over the cards you haven't seen:
 * the pile minus the cards in your hand and the ones used this fight.
 */
import { usedKey, type DeckCard, type DeckLoadout, type DeckUsed, type Pile } from './deck';

export const HAND_SIZE = 7;

/** Chance of drawing at least one of `k` matching cards when drawing `n` from `N`. */
export function chanceAtLeastOne(N: number, k: number, n: number): number {
  if (k <= 0 || n <= 0 || N <= 0) return 0;
  if (n > N - k) return 1;
  // P(none) = C(N-k, n) / C(N, n) = prod_{i<n} (N-k-i) / (N-i)
  let none = 1;
  for (let i = 0; i < n; i++) none *= (N - k - i) / (N - i);
  return 1 - none;
}

/** Expected number of matching cards among `n` drawn from `N` with `k` matching. */
export const expected = (N: number, k: number, n: number) => (N > 0 ? (Math.min(n, N) * k) / N : 0);

/** What's where this fight, per card of one pile. */
export interface PileCount {
  /** usedKey(pile, key): tells a deck copy and a gear copy of the same spell apart. */
  id: string;
  pile: Pile;
  key: string;
  /** Copies in the loadout. */
  have: number;
  inHand: number;
  used: number;
  /** Still in the deck (or side deck): not drawn and not used. */
  unseen: number;
}

export function pileCounts(d: DeckLoadout, pile: Pile, used: DeckUsed | undefined, hand: DeckUsed | undefined): PileCount[] {
  return d[pile].map((c: DeckCard) => {
    const u = Math.min(c.count, used?.[usedKey(pile, c.key)] ?? 0);
    const h = Math.min(c.count - u, hand?.[usedKey(pile, c.key)] ?? 0);
    return { id: usedKey(pile, c.key), pile, key: c.key, have: c.count, inHand: h, used: u, unseen: c.count - u - h };
  });
}

export interface DrawSituation {
  /** Cards in your hand (both piles). */
  inHand: number;
  /** Cards left to draw from: the main deck plus item cards. */
  mainLeft: number;
  /** Cards left in the Treasure Card side deck. */
  tcLeft: number;
  /** Cards the next refill draws from the main deck (7 for an opening hand). */
  refill: number;
  /** True before anything has been drawn or used: the odds are for the opening hand. */
  opening: boolean;
}

export function situation(d: DeckLoadout, used: DeckUsed | undefined, hand: DeckUsed | undefined): DrawSituation {
  const draw = [...pileCounts(d, 'main', used, hand), ...pileCounts(d, 'item', used, hand)];
  const tc = pileCounts(d, 'tc', used, hand);
  const sum = (xs: PileCount[], f: (x: PileCount) => number) => xs.reduce((n, x) => n + f(x), 0);
  const inHand = sum(draw, (x) => x.inHand) + sum(tc, (x) => x.inHand);
  const mainLeft = sum(draw, (x) => x.unseen);
  const touched = inHand + sum(draw, (x) => x.used) + sum(tc, (x) => x.used);
  return {
    inHand,
    mainLeft,
    tcLeft: sum(tc, (x) => x.unseen),
    refill: Math.min(mainLeft, Math.max(0, HAND_SIZE - inHand)),
    opening: touched === 0,
  };
}

/** The cards drawn into your hand each round: the main deck and item cards together. */
export const drawCounts = (d: DeckLoadout, used: DeckUsed | undefined, hand: DeckUsed | undefined) => [...pileCounts(d, 'main', used, hand), ...pileCounts(d, 'item', used, hand)];

export interface Odds {
  /** Copies still in the pile. */
  left: number;
  /** Main deck: chance the next refill (or the opening hand) brings at least one. Treasure Cards: chance one Draw gets it. */
  next: number;
  /** Main deck: expected copies in the refill. Treasure Cards: chance within `tcDraws` Draws. */
  extra: number;
}

/**
 * Odds for a group of cards (one card, or every card of a type), by PileCount id. `from` is where they're
 * drawn from: 'draw' (main deck and item cards, each round) or 'tc' (the Treasure Card Draw button).
 */
export function oddsFor(counts: PileCount[], ids: Set<string>, from: 'draw' | 'tc', s: DrawSituation, tcDraws: number): Odds {
  const left = counts.filter((c) => ids.has(c.id)).reduce((n, c) => n + c.unseen, 0);
  if (from === 'draw') {
    return { left, next: chanceAtLeastOne(s.mainLeft, left, s.refill), extra: expected(s.mainLeft, left, s.refill) };
  }
  return { left, next: s.tcLeft ? left / s.tcLeft : 0, extra: chanceAtLeastOne(s.tcLeft, left, tcDraws) };
}
