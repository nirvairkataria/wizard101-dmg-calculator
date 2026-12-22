import type { School } from './types';
import { MAX_STATS, PET_STATS, TALENT_BY_ID, type PetStats, type PetTalent } from '../data/petTalents';
import { petTypeByName } from '../data/petTypes';
import { fixFolders, foldersOf, type Folder } from './folders';
import { nameOfCharacter, reachableBy, sharedBankLabel, type Character } from './characters';

export const PET_AGES = ['baby', 'teen', 'adult', 'ancient', 'epic', 'mega', 'ultra'] as const;
export type PetAge = (typeof PET_AGES)[number];
export const AGE_LABEL: Record<PetAge, string> = { baby: 'Baby', teen: 'Teen', adult: 'Adult', ancient: 'Ancient', epic: 'Epic', mega: 'Mega', ultra: 'Ultra' };
/** One talent manifests at each level-up from Teen to Mega. */
export const talentSlots = (age: PetAge) => Math.min(5, PET_AGES.indexOf(age));

export const PLACES = ['backpack', 'bank', 'shared', 'house', 'equipped', 'other'] as const;
export type Place = (typeof PLACES)[number];
export const PLACE_LABEL: Record<Place, string> = { backpack: 'Backpack', bank: 'Bank', shared: 'Shared Bank', house: 'House', equipped: 'Equipped', other: 'Other' };

export interface PetLocation {
  place: Place;
  /** Which house (place "house"), where it is (place "other"), or the account (place "shared"). */
  detail?: string;
  /** The character it's on (character id). Not used for the Shared Bank, which belongs to an account. */
  character?: string;
  /** A wizard's name typed in before characters existed. */
  wizard?: string;
}

export interface PetItemCard {
  name: string;
  /** The card in the spell list, if it was picked from there ("spell:..." / "buff:..."). */
  key?: string;
  count: number;
}

export interface Pet {
  id: string;
  name: string;
  /** Pet type (species), e.g. "Storm Owl". */
  type: string;
  school: School | null;
  age: PetAge;
  /** The five pet stats, if you've typed them in. */
  stats?: PetStats;
  /** Manifested talents, in order (talent ids). */
  talents: string[];
  /** Talent from a socketed pet jewel. */
  jewel?: string;
  /** Derby talents. */
  derby: string[];
  /** Talents you know are in the pool but haven't manifested. */
  pool?: string[];
  cards: PetItemCard[];
  location: PetLocation;
  notes: string;
  favorite?: boolean;
  /** The folders it's in (folder ids). A pet can be in several, like tags. */
  folders?: string[];
  created: number;
  updated: number;
}

/** A talent you added that isn't in the list, or your own description of a listed one. */
export interface CustomTalent {
  id: string;
  name: string;
  desc: string;
  kind: 'combat' | 'derby';
  school: School | null;
}

/** A group of pets you name yourself, e.g. "Damage" or "Hatching". */
export type PetFolder = Folder;
export { ALL, FOLDER_COLORS, NO_FOLDER, foldersOf, inFolder, newFolder, sortFolders, withFolder, type FolderView } from './folders';

export interface PetData {
  pets: Pet[];
  folders: PetFolder[];
  customTalents: CustomTalent[];
  /** Your descriptions for listed talents that have none (talent id → text). */
  talentNotes: Record<string, string>;
  /** Pet types you added that aren't in the list. */
  customTypes: { name: string; school: School | null }[];
  /** The item cards a pet type gives, remembered from your pets (type name, lower case → cards). */
  typeCards: Record<string, PetItemCard[]>;
}

export const emptyPetData = (): PetData => ({ pets: [], folders: [], customTalents: [], talentNotes: {}, customTypes: [], typeCards: {} });

const uid = () => Math.random().toString(36).slice(2, 10);

export function newPet(p: Partial<Pet> = {}): Pet {
  const now = Date.now();
  return { id: 'pet-' + uid(), name: '', type: '', school: null, age: 'mega', talents: [], derby: [], cards: [], location: { place: 'backpack' }, notes: '', created: now, updated: now, ...p };
}

export const customTalentId = () => 'ct:' + uid();

/** Look a talent up: the list first, then your own talents. Unknown ids stay visible as their id. */
export function talentOf(id: string, data: Pick<PetData, 'customTalents' | 'talentNotes'>): PetTalent {
  const t = TALENT_BY_ID[id];
  if (t) return data.talentNotes[id] && !t.desc ? { ...t, desc: data.talentNotes[id] } : t;
  const c = data.customTalents.find((x) => x.id === id);
  if (c) return { id: c.id, name: c.name, kind: c.kind, school: c.school, rarity: null, desc: c.desc, family: 'My talents', custom: true };
  return { id, name: id.replace(/^\w+:/, ''), kind: 'combat', school: null, rarity: null, custom: true };
}

/** Your note on a listed talent, even when the list already describes it. */
export const userNote = (id: string, data: Pick<PetData, 'talentNotes'>) => data.talentNotes[id] ?? '';

export const locationLabel = (l: PetLocation, chars: Character[] = []) => {
  if (l.place === 'shared') return sharedBankLabel(l.detail, chars);
  const where = l.place === 'house' ? (l.detail?.trim() ? `House: ${l.detail.trim()}` : 'House') : l.place === 'other' ? (l.detail?.trim() || 'Other') : PLACE_LABEL[l.place];
  const who = nameOfCharacter(l.character, chars) ?? l.wizard?.trim();
  return who ? `${where} (${who})` : where;
};

/** Pets and gear on a character: theirs, plus their account's Shared Bank. */
export const onCharacter = (l: PetLocation, charId: string, chars: Character[]) => reachableBy(l, charId, chars);

export const isMaxStats = (s?: PetStats) => !!s && PET_STATS.every((k) => s[k] >= MAX_STATS[k]);

/** Pick up a pet type's school from the list (or your own types). */
export function schoolOfType(type: string, data: Pick<PetData, 'customTypes'>): School | null | undefined {
  const known = petTypeByName(type);
  if (known) return known.school;
  return data.customTypes.find((t) => t.name.toLowerCase() === type.trim().toLowerCase())?.school;
}

/** The cards remembered for a pet type. */
export const cardsForType = (type: string, data: Pick<PetData, 'typeCards'>) => data.typeCards[type.trim().toLowerCase()] ?? [];

export function rememberCards(data: PetData, type: string, cards: PetItemCard[]): PetData {
  const k = type.trim().toLowerCase();
  if (!k) return data;
  const typeCards = { ...data.typeCards };
  if (cards.length) typeCards[k] = cards.map((c) => ({ ...c })); else delete typeCards[k];
  return { ...data, typeCards };
}

export interface PetFilter {
  text: string;
  /** These talents (manifested or jewel; pool too when includePool). */
  talents: string[];
  /** Pets with every talent picked (all) or at least one (any). */
  talentMode: 'all' | 'any';
  /** On this character (id), or '' for anyone. */
  character: string;
  includePool: boolean;
  /** Pets giving any of these item cards (names, lower case). */
  cards: string[];
  school: School | 'any' | 'none';
  place: Place | 'any';
  /** A house name, when place is "house". */
  house: string;
  age: PetAge | 'any';
  type: string;
  favorites: boolean;
}

export const emptyFilter = (): PetFilter => ({ text: '', talents: [], talentMode: 'all', character: '', includePool: false, cards: [], school: 'any', place: 'any', house: '', age: 'any', type: '', favorites: false });

export const activeFilters = (f: PetFilter) =>
  (f.text.trim() ? 1 : 0) + f.talents.length + f.cards.length + (f.school !== 'any' ? 1 : 0) + (f.place !== 'any' ? 1 : 0) + (f.age !== 'any' ? 1 : 0) + (f.type ? 1 : 0) + (f.favorites ? 1 : 0) + (f.character ? 1 : 0);

/** Every talent id a pet has: manifested, jewel and derby (plus the pool if asked). */
export function petTalentIds(p: Pet, pool = false): string[] {
  return [...p.talents, ...(p.jewel ? [p.jewel] : []), ...p.derby, ...(pool ? p.pool ?? [] : [])];
}

/** Everything the free-text search looks through. */
type Lookup = Pick<PetData, 'customTalents' | 'talentNotes'> & { folders?: PetFolder[]; characters?: Character[] };

export function petHaystack(p: Pet, data: Lookup): string {
  const talents = [...petTalentIds(p, true)].map((id) => {
    const t = talentOf(id, data);
    return `${t.name} ${t.family ?? ''}`;
  });
  const inFolders = data.folders ? foldersOf(p, data.folders).map((f) => f.name) : [];
  return [p.name, p.type, ...inFolders, p.school ?? '', AGE_LABEL[p.age], locationLabel(p.location, data.characters), p.location.detail ?? '', p.notes, ...talents, ...p.cards.map((c) => c.name)].join(' ').toLowerCase();
}

export function matchPet(p: Pet, f: PetFilter, data: Lookup): boolean {
  if (f.favorites && !p.favorite) return false;
  if (f.school === 'none' ? p.school !== null : f.school !== 'any' && p.school !== f.school) return false;
  if (f.age !== 'any' && p.age !== f.age) return false;
  if (f.type && p.type.trim().toLowerCase() !== f.type.toLowerCase()) return false;
  if (f.place !== 'any') {
    if (p.location.place !== f.place) return false;
    if (f.place === 'house' && f.house && (p.location.detail ?? '').trim().toLowerCase() !== f.house.toLowerCase()) return false;
  }
  if (f.talents.length) {
    const have = new Set(petTalentIds(p, f.includePool));
    if (!(f.talentMode === 'any' ? f.talents.some((t) => have.has(t)) : f.talents.every((t) => have.has(t)))) return false;
  }
  if (f.character && !onCharacter(p.location, f.character, data.characters ?? [])) return false;
  if (f.cards.length) {
    const have = new Set(p.cards.map((c) => c.name.toLowerCase()));
    if (!f.cards.some((c) => have.has(c))) return false;
  }
  const terms = f.text.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length) {
    const hay = petHaystack(p, data);
    if (!terms.every((t) => hay.includes(t))) return false;
  }
  return true;
}

export type PetSort = 'name' | 'type' | 'school' | 'age' | 'place' | 'updated';

export function sortPets(list: Pet[], by: PetSort, dir: 1 | -1, chars: Character[] = []): Pet[] {
  const key = (p: Pet): string | number => {
    switch (by) {
      case 'name': return (p.name || p.type).toLowerCase();
      case 'type': return p.type.toLowerCase();
      case 'school': return p.school ?? '~';
      case 'age': return PET_AGES.indexOf(p.age);
      case 'place': return locationLabel(p.location, chars).toLowerCase();
      case 'updated': return p.updated;
    }
  };
  return [...list].sort((a, b) => {
    const x = key(a), y = key(b);
    const c = x < y ? -1 : x > y ? 1 : 0;
    return (c || (a.name || a.type).localeCompare(b.name || b.type)) * dir;
  });
}

/** House names used so far (for the house picker and the filter). */
export function houseNames(pets: Pet[]): string[] {
  const seen = new Map<string, string>();
  for (const p of pets) {
    const d = p.location.place === 'house' ? p.location.detail?.trim() : '';
    if (d && !seen.has(d.toLowerCase())) seen.set(d.toLowerCase(), d);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** The single folder id older saves kept on a pet. */
const old = (p: unknown) => (p as { folder?: unknown }).folder;

/** Tidy an imported or older save. */
export function fixPetData(raw: unknown): PetData {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<PetData>;
  const pets = Array.isArray(d.pets) ? d.pets.filter((p) => p && typeof p === 'object').map((p) => {
    const base = newPet();
    const pet = {
      ...base, ...p,
      talents: Array.isArray(p.talents) ? p.talents.filter((x) => typeof x === 'string') : [],
      derby: Array.isArray(p.derby) ? p.derby.filter((x) => typeof x === 'string') : [],
      pool: Array.isArray(p.pool) ? p.pool.filter((x) => typeof x === 'string') : undefined,
      cards: Array.isArray(p.cards) ? p.cards.filter((c) => c && typeof c.name === 'string').map((c) => ({ ...c, count: Math.max(1, Number(c.count) || 1) })) : [],
      location: { ...base.location, ...(p.location ?? {}) },
      age: PET_AGES.includes(p.age as PetAge) ? p.age : base.age,
      // Older saves had one folder per pet.
      folders: Array.isArray(p.folders) ? p.folders.filter((x) => typeof x === 'string') : typeof old(p) === 'string' ? [old(p) as string] : undefined,
    } as Pet & { folder?: string };
    delete pet.folder;
    if (!pet.folders?.length) delete pet.folders;
    return pet as Pet;
  }) : [];
  const folders = fixFolders(d.folders);
  return {
    pets,
    folders,
    customTalents: Array.isArray(d.customTalents) ? d.customTalents : [],
    talentNotes: d.talentNotes && typeof d.talentNotes === 'object' ? d.talentNotes : {},
    customTypes: Array.isArray(d.customTypes) ? d.customTypes : [],
    typeCards: d.typeCards && typeof d.typeCards === 'object' ? d.typeCards : {},
  };
}

/** Merge a backup into what you have: pets and talents with the same id are replaced. */
export function mergePetData(cur: PetData, add: PetData): PetData {
  const byId = <T extends { id: string }>(a: T[], b: T[]) => [...a.filter((x) => !b.some((y) => y.id === x.id)), ...b];
  return {
    pets: byId(cur.pets, add.pets),
    folders: byId(cur.folders, add.folders),
    customTalents: byId(cur.customTalents, add.customTalents),
    talentNotes: { ...cur.talentNotes, ...add.talentNotes },
    customTypes: [...cur.customTypes.filter((t) => !add.customTypes.some((u) => u.name.toLowerCase() === t.name.toLowerCase())), ...add.customTypes],
    typeCards: { ...cur.typeCards, ...add.typeCards },
  };
}

/** How many of your pets have each talent (for the talent list). */
export function talentCounts(pets: Pet[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of pets) for (const id of new Set(petTalentIds(p))) m.set(id, (m.get(id) ?? 0) + 1);
  return m;
}
