import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from 'react';
import { emptyPetData, fixPetData, mergePetData, rememberCards, withFolder, type CustomTalent, type Pet, type PetData, type PetFolder } from '../engine/pets';
import type { School } from '../engine/types';

export type PetAction =
  /** remember: save the pet's item cards as what its type gives. */
  | { type: 'savePet'; pet: Pet; remember?: boolean }
  | { type: 'deletePet'; id: string }
  | { type: 'deletePets'; ids: string[] }
  | { type: 'saveTalent'; talent: CustomTalent }
  /** Removes it from every pet too. */
  | { type: 'deleteTalent'; id: string }
  | { type: 'talentNote'; id: string; text: string }
  | { type: 'addType'; name: string; school: School | null }
  | { type: 'saveFolder'; folder: PetFolder }
  /** The pets in it stay (in their other folders, if any). */
  | { type: 'deleteFolder'; id: string }
  /** Add pets to a folder (on) or take them out; folder null with on false takes them out of every folder. */
  | { type: 'folderPets'; ids: string[]; folder: string | null; on: boolean }
  | { type: 'import'; data: PetData; replace: boolean };

export const PET_KEY = 'w101-pets:v1';

export function loadPets(): PetData {
  try {
    const raw = localStorage.getItem(PET_KEY);
    return raw ? fixPetData(JSON.parse(raw)) : emptyPetData();
  } catch {
    return emptyPetData();
  }
}

export function petReducer(s: PetData, a: PetAction): PetData {
  switch (a.type) {
    case 'savePet': {
      const pet = { ...a.pet, updated: Date.now() };
      const i = s.pets.findIndex((p) => p.id === pet.id);
      const pets = i < 0 ? [...s.pets, pet] : s.pets.map((p, j) => (j === i ? pet : p));
      const next = { ...s, pets };
      return a.remember && pet.type.trim() ? rememberCards(next, pet.type, pet.cards) : next;
    }
    case 'deletePet': return { ...s, pets: s.pets.filter((p) => p.id !== a.id) };
    case 'deletePets': return { ...s, pets: s.pets.filter((p) => !a.ids.includes(p.id)) };
    case 'saveTalent': return { ...s, customTalents: [...s.customTalents.filter((t) => t.id !== a.talent.id), a.talent].sort((x, y) => x.name.localeCompare(y.name)) };
    case 'deleteTalent': {
      const drop = (l: string[]) => l.filter((x) => x !== a.id);
      return {
        ...s,
        customTalents: s.customTalents.filter((t) => t.id !== a.id),
        pets: s.pets.map((p) => (petHas(p, a.id) ? { ...p, talents: drop(p.talents), derby: drop(p.derby), pool: p.pool && drop(p.pool), jewel: p.jewel === a.id ? undefined : p.jewel } : p)),
      };
    }
    case 'talentNote': {
      const talentNotes = { ...s.talentNotes };
      if (a.text.trim()) talentNotes[a.id] = a.text; else delete talentNotes[a.id];
      return { ...s, talentNotes };
    }
    case 'addType': {
      const name = a.name.trim();
      if (!name || s.customTypes.some((t) => t.name.toLowerCase() === name.toLowerCase())) return s;
      return { ...s, customTypes: [...s.customTypes, { name, school: a.school }].sort((x, y) => x.name.localeCompare(y.name)) };
    }
    case 'saveFolder': {
      const name = a.folder.name.trim();
      if (!name) return s;
      const folder = { ...a.folder, name };
      const i = s.folders.findIndex((f) => f.id === folder.id);
      return { ...s, folders: i < 0 ? [...s.folders, folder] : s.folders.map((f, j) => (j === i ? folder : f)) };
    }
    case 'deleteFolder':
      return { ...s, folders: s.folders.filter((f) => f.id !== a.id), pets: s.pets.map((p) => withFolder(p, a.id, false)) };
    case 'folderPets': {
      const now = Date.now();
      return {
        ...s,
        pets: s.pets.map((p) => {
          if (!a.ids.includes(p.id)) return p;
          const q = withFolder(p, a.folder, a.on);
          return q === p ? p : { ...q, updated: now };
        }),
      };
    }
    case 'import': return a.replace ? fixPetData(a.data) : mergePetData(s, fixPetData(a.data));
  }
}

const petHas = (p: Pet, id: string) => p.talents.includes(id) || p.derby.includes(id) || p.jewel === id || !!p.pool?.includes(id);

const Ctx = createContext<{ pets: PetData; dispatch: Dispatch<PetAction> } | null>(null);

export function PetStoreProvider({ children }: { children: ReactNode }) {
  const [pets, dispatch] = useReducer(petReducer, undefined, loadPets);
  useEffect(() => {
    try { localStorage.setItem(PET_KEY, JSON.stringify(pets)); } catch { /* storage full or disabled */ }
  }, [pets]);
  return <Ctx.Provider value={{ pets, dispatch }}>{children}</Ctx.Provider>;
}

export function usePets() {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePets outside PetStoreProvider');
  return v;
}
