import type { School } from '../engine/types';
import { PET_TYPES } from './petTypeList';

export interface PetType {
  name: string;
  school: School | null;
  /** Coming soon or not officially released yet, in the source list. */
  isNew?: boolean;
  retired?: boolean;
  /** Exclusive pet: special hatching rules apply to its body. */
  exclusive?: boolean;
  unhatchable?: boolean;
  unobtainable?: boolean;
}

const SCHOOL_BY_LETTER: Record<string, School> = { b: 'balance', d: 'death', f: 'fire', i: 'ice', l: 'life', m: 'myth', s: 'storm' };

export const PET_TYPE_LIST: PetType[] = PET_TYPES.split('\n').filter(Boolean).map((line) => {
  const [name, s, flags] = line.split('|');
  return {
    name,
    school: SCHOOL_BY_LETTER[s] ?? null,
    ...(flags.includes('n') ? { isNew: true } : {}),
    ...(flags.includes('r') ? { retired: true } : {}),
    ...(flags.includes('x') ? { exclusive: true } : {}),
    ...(flags.includes('u') ? { unhatchable: true } : {}),
    ...(flags.includes('o') ? { unobtainable: true } : {}),
  };
});

const BY_NAME = new Map(PET_TYPE_LIST.map((t) => [t.name.toLowerCase(), t]));
export const petTypeByName = (name: string): PetType | undefined => BY_NAME.get(name.trim().toLowerCase());

export function petTypeTags(t: PetType): string[] {
  return [t.isNew && 'new', t.retired && 'retired', t.exclusive && 'exclusive', t.unhatchable && "can't hatch", t.unobtainable && 'unobtainable'].filter(Boolean) as string[];
}
