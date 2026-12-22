import type { PlayerStats, School } from './types';
import { defaultPlayer } from './defaults';

/** One of your wizards: their stats page, school and the account they're on. */
export interface Character {
  id: string;
  /** Their stats page (stats.name is the character's name). */
  stats: PlayerStats;
  school: School | null;
  /** The account they're on. Characters on the same account share a Shared Bank. */
  account?: string;
}

const uid = () => Math.random().toString(36).slice(2, 10);

export function newCharacter(p: Partial<Omit<Character, 'stats'>> & { stats?: PlayerStats } = {}): Character {
  return { id: 'char-' + uid(), school: null, ...p, stats: p.stats ?? defaultPlayer() };
}

export const charName = (c: Character) => c.stats.name.trim() || 'Unnamed wizard';

export const sortCharacters = (list: Character[]) => [...list].sort((a, b) => charName(a).localeCompare(charName(b), undefined, { sensitivity: 'base' }));

/** A character's name from their id, or undefined. */
export const nameOfCharacter = (id: string | undefined, list: Character[]) => {
  const c = id ? list.find((x) => x.id === id) : undefined;
  return c ? charName(c) : undefined;
};

/** The account names in use (characters without one share the unnamed account). */
export function accountsOf(list: Character[]): string[] {
  return [...new Set(list.map((c) => (c.account ?? '').trim()))].sort((a, b) => a.localeCompare(b));
}

/** Who can reach a Shared Bank: the characters on that account. */
export const sharedWith = (account: string | undefined, list: Character[]) =>
  sortCharacters(list.filter((c) => (c.account ?? '').trim().toLowerCase() === (account ?? '').trim().toLowerCase()));

/** "Shared Bank" or "Shared Bank: Main", and who uses it. */
export function sharedBankLabel(account: string | undefined, list: Character[], withNames = false): string {
  const a = account?.trim();
  const base = a ? `Shared Bank: ${a}` : 'Shared Bank';
  if (!withNames) return base;
  const who = sharedWith(account, list).map(charName);
  return who.length ? `${base} (${who.join(', ')})` : base;
}

/** Whether an item stored on a character (or in a Shared Bank) can be reached by this character. */
export function reachableBy(loc: { place: string; character?: string; detail?: string }, charId: string, list: Character[]): boolean {
  if (loc.place === 'shared') {
    const c = list.find((x) => x.id === charId);
    return !!c && (c.account ?? '').trim().toLowerCase() === (loc.detail ?? '').trim().toLowerCase();
  }
  return loc.character === charId;
}
