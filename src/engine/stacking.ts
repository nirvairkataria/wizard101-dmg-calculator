import type { Affects, BuffInstance, School, Settings } from './types';

/**
 * Two buffs are "the same spell" (and therefore do not both trigger on one hit) when they share
 * a name, a value and a source group. Different values => assumed to be different spells
 * (e.g. an item-card blade with a different %), so they stack.
 */
export function stackGroup(b: Pick<BuffInstance, 'source' | 'customStack'>, settings: Pick<Settings, 'tcSameAsDeck'>): string {
  if (b.source === 'custom') return `custom-${b.customStack}`;
  if (b.source === 'tc' && settings.tcSameAsDeck) return 'deck';
  return b.source;
}

export function stackKey(b: BuffInstance, settings: Pick<Settings, 'tcSameAsDeck'>): string {
  return `${b.name.trim().toLowerCase()}|${b.value}|${b.flat ? 'flat' : 'pct'}|${stackGroup(b, settings)}`;
}

export function affectsSchool(affects: Affects, school: School): boolean {
  return affects === 'all' || affects.includes(school);
}

/**
 * Lists are stored in cast order (index 0 = cast first). Returns them in the order the game
 * reads them: 'fifo' = oldest first, 'lifo' = newest first.
 */
export function readOrder<T>(list: T[], order: 'fifo' | 'lifo'): T[] {
  return order === 'fifo' ? [...list] : [...list].reverse();
}
