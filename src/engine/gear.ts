import { SCHOOLS, type School } from './types';
import { fixFolders, foldersOf, type Folder } from './folders';
import { nameOfCharacter, reachableBy, sharedBankLabel, type Character } from './characters';
import type { PetItemCard } from './pets';

export const GEAR_SLOTS = ['hat', 'robe', 'boots', 'wand', 'athame', 'amulet', 'ring', 'deck', 'mount', 'jewel', 'other'] as const;
export type GearSlot = (typeof GEAR_SLOTS)[number];
export const SLOT_LABEL: Record<GearSlot, string> = {
  hat: 'Hat', robe: 'Robe', boots: 'Boots', wand: 'Wand', athame: 'Athame', amulet: 'Amulet', ring: 'Ring', deck: 'Deck', mount: 'Mount', jewel: 'Jewel', other: 'Other',
};

export const GEAR_PLACES = ['equipped', 'backpack', 'bank', 'vault', 'house', 'shared', 'other'] as const;
export type GearPlace = (typeof GEAR_PLACES)[number];
export const GEAR_PLACE_LABEL: Record<GearPlace, string> = {
  equipped: 'Equipped', backpack: 'Backpack', bank: 'Bank', vault: 'Gear Vault', house: 'On House', shared: 'Shared Bank', other: 'Other',
};
/** Places that sit in one of your houses. */
export const inHouse = (p: GearPlace) => p === 'vault' || p === 'house';

export interface GearLocation {
  place: GearPlace;
  /** The house (Gear Vault, On House), where it is (Other) or the account (Shared Bank). */
  detail?: string;
  /** The character it belongs to. The Shared Bank belongs to an account instead. */
  character?: string;
}

/** Stats gear can give. Most can be for one school or all of them. */
export const GEAR_STATS = [
  'damage', 'flatDamage', 'resist', 'flatResist', 'accuracy', 'critical', 'block', 'pierce', 'health', 'mana', 'energy',
  'pipChance', 'powerPip', 'shadowPip', 'archmastery', 'pipConversion', 'outgoingHeal', 'incomingHeal', 'stunResist', 'fishingLuck', 'other',
] as const;
export type GearStatKey = (typeof GEAR_STATS)[number];
export const STAT_INFO: Record<GearStatKey, { label: string; pct?: boolean; school?: boolean }> = {
  damage: { label: 'Damage', pct: true, school: true },
  flatDamage: { label: 'Flat damage', school: true },
  resist: { label: 'Resist', pct: true, school: true },
  flatResist: { label: 'Flat resist', school: true },
  accuracy: { label: 'Accuracy', pct: true, school: true },
  critical: { label: 'Critical rating', school: true },
  block: { label: 'Block rating', school: true },
  pierce: { label: 'Pierce', pct: true, school: true },
  health: { label: 'Health' },
  mana: { label: 'Mana' },
  energy: { label: 'Energy' },
  pipChance: { label: 'Pip chance', pct: true },
  powerPip: { label: 'Power pip chance', pct: true },
  shadowPip: { label: 'Shadow pip rating' },
  archmastery: { label: 'Archmastery rating' },
  pipConversion: { label: 'Pip conversion rating', school: true },
  outgoingHeal: { label: 'Outgoing healing', pct: true },
  incomingHeal: { label: 'Incoming healing', pct: true },
  stunResist: { label: 'Stun resist', pct: true },
  fishingLuck: { label: 'Fishing luck', pct: true },
  other: { label: 'Other' },
};

export interface GearStat {
  stat: GearStatKey;
  /** One school, or every school when unset. */
  school?: School;
  value: number;
  /** What it is, for "other". */
  label?: string;
}

export interface GearItem {
  id: string;
  name: string;
  slot: GearSlot;
  /** The school that can wear it (unset: any school). */
  school: School | null;
  /** Level needed, if you noted it. */
  level?: number;
  stats: GearStat[];
  /** Item cards it gives. */
  cards: PetItemCard[];
  /** Jewel sockets or jewels in them, as you'd describe them. */
  sockets?: string;
  location: GearLocation;
  notes: string;
  favorite?: boolean;
  folders?: string[];
  created: number;
  updated: number;
}

export interface GearData {
  items: GearItem[];
  folders: Folder[];
}

export const emptyGearData = (): GearData => ({ items: [], folders: [] });

const uid = () => Math.random().toString(36).slice(2, 10);

export function newGear(p: Partial<GearItem> = {}): GearItem {
  const now = Date.now();
  return { id: 'gear-' + uid(), name: '', slot: 'hat', school: null, stats: [], cards: [], location: { place: 'backpack' }, notes: '', created: now, updated: now, ...p };
}

export function statLabel(s: GearStat): string {
  const info = STAT_INFO[s.stat];
  const name = s.stat === 'other' ? s.label?.trim() || 'Other' : info.label;
  return info.school && s.school ? `${s.school[0].toUpperCase()}${s.school.slice(1)} ${name.toLowerCase()}` : name;
}

export const statText = (s: GearStat) => `${s.value > 0 ? '+' : ''}${s.value}${STAT_INFO[s.stat].pct ? '%' : ''} ${statLabel(s)}`;

export function gearLocationLabel(l: GearLocation, chars: Character[] = []): string {
  if (l.place === 'shared') return sharedBankLabel(l.detail, chars);
  const d = l.detail?.trim();
  const where = inHouse(l.place) ? (d ? `${GEAR_PLACE_LABEL[l.place]}: ${d}` : GEAR_PLACE_LABEL[l.place]) : l.place === 'other' ? d || 'Other' : GEAR_PLACE_LABEL[l.place];
  const who = nameOfCharacter(l.character, chars);
  return who ? `${where} (${who})` : where;
}

/** House names used so far (Gear Vaults and gear on houses). */
export function gearHouses(items: GearItem[], more: string[] = []): string[] {
  const seen = new Map<string, string>();
  for (const h of more) if (h.trim()) seen.set(h.trim().toLowerCase(), h.trim());
  for (const g of items) {
    const d = inHouse(g.location.place) ? g.location.detail?.trim() : '';
    if (d && !seen.has(d.toLowerCase())) seen.set(d.toLowerCase(), d);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export interface GearFilter {
  text: string;
  slot: GearSlot | 'any';
  school: School | 'any' | 'none';
  place: GearPlace | 'any';
  /** A house, when place is the Gear Vault or On House. */
  house: string;
  character: string;
  /** Gear with these stats (any school of them), every one (all) or at least one (any). */
  stats: GearStatKey[];
  statMode: 'all' | 'any';
  /** Gear giving any of these item cards (names, lower case). */
  cards: string[];
  favorites: boolean;
}

export const emptyGearFilter = (): GearFilter => ({ text: '', slot: 'any', school: 'any', place: 'any', house: '', character: '', stats: [], statMode: 'all', cards: [], favorites: false });

export const activeGearFilters = (f: GearFilter) =>
  (f.text.trim() ? 1 : 0) + (f.slot !== 'any' ? 1 : 0) + (f.school !== 'any' ? 1 : 0) + (f.place !== 'any' ? 1 : 0) + (f.character ? 1 : 0) + f.stats.length + f.cards.length + (f.favorites ? 1 : 0);

type Lookup = { folders?: Folder[]; characters?: Character[] };

export function gearHaystack(g: GearItem, data: Lookup): string {
  return [
    g.name, SLOT_LABEL[g.slot], g.school ?? 'any school', g.level ? `level ${g.level}` : '', gearLocationLabel(g.location, data.characters), g.location.detail ?? '',
    g.notes, g.sockets ?? '', ...g.stats.map(statText), ...g.cards.map((c) => c.name), ...(data.folders ? foldersOf(g, data.folders).map((f) => f.name) : []),
  ].join(' ').toLowerCase();
}

export function matchGear(g: GearItem, f: GearFilter, data: Lookup): boolean {
  if (f.favorites && !g.favorite) return false;
  if (f.slot !== 'any' && g.slot !== f.slot) return false;
  if (f.school === 'none' ? g.school !== null : f.school !== 'any' && g.school !== f.school) return false;
  if (f.place !== 'any') {
    if (g.location.place !== f.place) return false;
    if (inHouse(f.place) && f.house && (g.location.detail ?? '').trim().toLowerCase() !== f.house.toLowerCase()) return false;
  }
  if (f.character && !reachableBy(g.location, f.character, data.characters ?? [])) return false;
  if (f.stats.length) {
    const have = new Set(g.stats.filter((s) => s.value !== 0).map((s) => s.stat));
    if (!(f.statMode === 'any' ? f.stats.some((s) => have.has(s)) : f.stats.every((s) => have.has(s)))) return false;
  }
  if (f.cards.length) {
    const have = new Set(g.cards.map((c) => c.name.toLowerCase()));
    if (!f.cards.some((c) => have.has(c))) return false;
  }
  const terms = f.text.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length) {
    const hay = gearHaystack(g, data);
    if (!terms.every((t) => hay.includes(t))) return false;
  }
  return true;
}

export type GearSort = 'name' | 'slot' | 'school' | 'level' | 'place' | 'updated';

export function sortGear(list: GearItem[], by: GearSort, dir: 1 | -1, chars: Character[] = []): GearItem[] {
  const key = (g: GearItem): string | number => {
    switch (by) {
      case 'name': return g.name.toLowerCase();
      case 'slot': return GEAR_SLOTS.indexOf(g.slot);
      case 'school': return g.school ?? '~';
      case 'level': return g.level ?? -1;
      case 'place': return gearLocationLabel(g.location, chars).toLowerCase();
      case 'updated': return g.updated;
    }
  };
  return [...list].sort((a, b) => {
    const x = key(a), y = key(b);
    const c = x < y ? -1 : x > y ? 1 : 0;
    return (c || a.name.localeCompare(b.name)) * dir;
  });
}

/** Tidy an imported or older save. */
export function fixGearData(raw: unknown): GearData {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<GearData>;
  const items = Array.isArray(d.items) ? d.items.filter((g) => g && typeof g === 'object').map((g) => {
    const base = newGear();
    const item: GearItem = {
      ...base, ...g,
      name: typeof g.name === 'string' ? g.name : '',
      slot: GEAR_SLOTS.includes(g.slot as GearSlot) ? g.slot : 'other',
      school: SCHOOLS.includes(g.school as School) ? g.school : null,
      stats: Array.isArray(g.stats) ? g.stats.filter((s) => s && GEAR_STATS.includes(s.stat)).map((s) => ({ ...s, value: Number(s.value) || 0 })) : [],
      cards: Array.isArray(g.cards) ? g.cards.filter((c) => c && typeof c.name === 'string').map((c) => ({ ...c, count: Math.max(1, Number(c.count) || 1) })) : [],
      location: { ...base.location, ...(g.location ?? {}) },
      folders: Array.isArray(g.folders) ? g.folders.filter((x) => typeof x === 'string') : undefined,
    };
    if (!GEAR_PLACES.includes(item.location.place)) item.location = { ...item.location, place: 'other' };
    if (!item.folders?.length) delete item.folders;
    return item;
  }) : [];
  return { items, folders: fixFolders(d.folders) };
}

export function mergeGearData(cur: GearData, add: GearData): GearData {
  const byId = <T extends { id: string }>(a: T[], b: T[]) => [...a.filter((x) => !b.some((y) => y.id === x.id)), ...b];
  return { items: byId(cur.items, add.items), folders: byId(cur.folders, add.folders) };
}
