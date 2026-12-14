import type { School } from './types';

/** main: your deck. item: cards your gear, wand, jewels, mount and pet add (shuffled in with the main deck). tc: Treasure Cards. */
export type Pile = 'main' | 'item' | 'tc';
export const PILES: readonly Pile[] = ['main', 'item', 'tc'];

/** A card in a loadout. Cards that aren't in the spell list carry their own name, school and pips. */
export interface DeckCard {
  /** 'spell:<id>', 'buff:<id>' or 'custom:<random>'. */
  key: string;
  count: number;
  name?: string;
  school?: School | 'astral' | 'shadow';
  pips?: number | 'X' | null;
}

/** The numbers on your deck's tooltip in game. */
export interface DeckLimits {
  /** Total cards in the main deck. */
  size: number;
  /** Copies of any one spell from another school. */
  maxCopies: number;
  /** Copies of any one spell from your own school. */
  maxSchoolCopies: number;
  /** Treasure Cards in the side deck. */
  tcSlots: number;
}

export interface DeckLoadout {
  id: string;
  name: string;
  /** Your wizard's school: its spells use the school copy limit. */
  school: School;
  limits: DeckLimits;
  main: DeckCard[];
  /** Item cards from your gear: drawn with the main deck, not counted in its size or copy limits. */
  item: DeckCard[];
  tc: DeckCard[];
  notes?: string;
}

export const defaultLimits = (): DeckLimits => ({ size: 64, maxCopies: 4, maxSchoolCopies: 6, tcSlots: 40 });

export const newLoadout = (school: School, name = 'New loadout'): DeckLoadout => ({
  id: 'deck-' + Math.random().toString(36).slice(2, 9),
  name,
  school,
  limits: defaultLimits(),
  main: [],
  item: [],
  tc: [],
});

/** Every card of a loadout, all piles. */
export const allCards = (d: DeckLoadout) => [...d.main, ...d.item, ...d.tc];

/** Older saves have no item cards. */
export const fixLoadout = (d: DeckLoadout): DeckLoadout => (Array.isArray(d.item) ? d : { ...d, item: [] });

export const total = (cards: DeckCard[]) => cards.reduce((n, c) => n + c.count, 0);

/** How many copies of this card the main deck may hold. */
export const copyLimit = (d: DeckLoadout, cardSchool: string | undefined) => (cardSchool === d.school ? d.limits.maxSchoolCopies : d.limits.maxCopies);

export interface DeckCheck {
  problems: string[];
  /** Keys of main-deck cards over their copy limit. */
  over: Set<string>;
}

/** What breaks the deck's limits. `schoolOf` gives a card's school (from the spell list or the card itself). */
export function checkDeck(d: DeckLoadout, schoolOf: (c: DeckCard) => string | undefined, nameOf: (c: DeckCard) => string): DeckCheck {
  const problems: string[] = [];
  const over = new Set<string>();
  const main = total(d.main);
  const tc = total(d.tc);
  if (main > d.limits.size) problems.push(`Main deck has ${main} cards, ${main - d.limits.size} over the limit of ${d.limits.size}.`);
  if (tc > d.limits.tcSlots) problems.push(`Treasure Cards: ${tc}, ${tc - d.limits.tcSlots} over the limit of ${d.limits.tcSlots}.`);
  for (const c of d.main) {
    const lim = copyLimit(d, schoolOf(c));
    if (c.count > lim) {
      over.add(c.key);
      problems.push(`${nameOf(c)}: ${c.count} copies, the most is ${lim}.`);
    }
  }
  return { problems, over };
}

/** Add one copy (or a new card) to a list. */
export function addCard(cards: DeckCard[], card: Omit<DeckCard, 'count'>, n = 1): DeckCard[] {
  const i = cards.findIndex((c) => c.key === card.key);
  if (i < 0) return n > 0 ? [...cards, { ...card, count: n }] : cards;
  const count = cards[i].count + n;
  return count <= 0 ? cards.filter((_, j) => j !== i) : cards.map((c, j) => (j === i ? { ...c, count } : c));
}

/** A share code: the loadout as compact text (base64 JSON) to paste into someone else's calculator. */
export function toShareCode(d: DeckLoadout): string {
  const json = JSON.stringify({ v: 1, ...d, id: undefined });
  return btoa(String.fromCharCode(...new TextEncoder().encode(json)));
}

export function fromShareCode(code: string): DeckLoadout | null {
  try {
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.trim()), (ch) => ch.charCodeAt(0))));
    if (!o || typeof o.name !== 'string' || !Array.isArray(o.main)) return null;
    const ok = (c: DeckCard) => typeof c?.key === 'string' && Number.isFinite(c.count) && c.count > 0;
    return {
      ...newLoadout(o.school ?? 'fire', o.name),
      limits: { ...defaultLimits(), ...o.limits },
      main: o.main.filter(ok),
      item: Array.isArray(o.item) ? o.item.filter(ok) : [],
      tc: Array.isArray(o.tc) ? o.tc.filter(ok) : [],
      notes: typeof o.notes === 'string' ? o.notes : undefined,
    };
  } catch {
    return null;
  }
}

/** Copies used this fight, keyed by usedKey(pile, card key). Kept in the battle, so Undo and New fight handle it. */
export type DeckUsed = Record<string, number>;

export const usedKey = (pile: Pile, key: string) => `${pile}|${key}`;

/** Copies of a card still in a pile this fight. */
export function copiesLeft(d: DeckLoadout, used: DeckUsed | undefined, pile: Pile, key: string): number {
  const have = d[pile].find((c) => c.key === key)?.count ?? 0;
  return Math.max(0, have - (used?.[usedKey(pile, key)] ?? 0));
}

/** Which pile a cast of this card comes out of: the main deck while it has copies, then item cards, then Treasure Cards. */
export function pileFor(d: DeckLoadout, used: DeckUsed | undefined, key: string): Pile | null {
  return PILES.find((p) => copiesLeft(d, used, p, key) > 0) ?? null;
}

/** Use n copies (negative gives them back), never below none used or above what the pile holds. */
export function spend(d: DeckLoadout, used: DeckUsed | undefined, pile: Pile, key: string, n = 1): DeckUsed {
  const have = d[pile].find((c) => c.key === key)?.count ?? 0;
  const k = usedKey(pile, key);
  const next = Math.min(have, Math.max(0, (used?.[k] ?? 0) + n));
  const out = { ...(used ?? {}) };
  if (next) out[k] = next; else delete out[k];
  return out;
}
