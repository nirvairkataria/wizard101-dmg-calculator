import type { SourceId } from '../engine/types';

/**
 * How a buff can be applied. In Wizard101 two copies of the *same spell* on the same bubble
 * do not both trigger: only one is used, the other waits for the next hit. "Same spell" is
 * decided by where the card came from, not by who cast it — a teammate's deck Stormblade and
 * your own deck Stormblade are the same spell.
 *
 * Community findings (see docs/MECHANICS.md):
 *  - Deck copy and Treasure Card copy are generally reported as the same spell (configurable).
 *  - Item cards (gear, wand, jewel, mount, deck item cards) are a different spell from the deck
 *    version, but all item-card copies of one spell are the same as each other.
 *  - Cards enchanted with Sharpened Blade / Potent Trap are a different spell again.
 *  - Pet cards and pet "May Cast" talents produce their own copies.
 *  - Anything else: pick "Custom #" and give it a number — same number = same group.
 */
export interface SourceInfo {
  id: SourceId;
  label: string;
  short: string;
  description: string;
  enchanted?: boolean;
}

export const SOURCES: SourceInfo[] = [
  { id: 'deck', label: 'Deck', short: 'Deck', description: 'Learned spell cast from your main deck (or by a teammate from theirs).' },
  { id: 'tc', label: 'Treasure Card', short: 'TC', description: 'Treasure Card copy. Counts as the deck spell unless you turn that off in Settings.' },
  { id: 'item', label: 'Item Card', short: 'Item', description: 'Granted by gear, wand, jewel or mount. All item-card copies of one spell count as one.' },
  { id: 'pet', label: 'Pet Card', short: 'Pet', description: 'Item card granted by a pet.' },
  { id: 'maycast', label: 'Pet May Cast', short: 'May', description: 'Cast automatically by a pet "May Cast" talent.' },
  { id: 'ench', label: 'Enchanted (Deck/TC)', short: 'Ench', description: 'Deck or TC copy enchanted with Sharpened Blade / Potent Trap.', enchanted: true },
  { id: 'ench-item', label: 'Enchanted Item Card', short: 'Ench Item', description: 'Item card enchanted with Sharpened Blade / Potent Trap.', enchanted: true },
  { id: 'custom', label: 'Custom #', short: '#', description: 'Fallback: same spell name + same number = same group; different numbers stack.' },
];

export const SOURCE_BY_ID = Object.fromEntries(SOURCES.map((s) => [s.id, s])) as Record<SourceId, SourceInfo>;
