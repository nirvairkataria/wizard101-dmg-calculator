import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from 'react';
import { emptyGearData, fixGearData, mergeGearData, type GearData, type GearItem } from '../engine/gear';
import { saveFolder, withFolder, type Folder } from '../engine/folders';

export type GearAction =
  | { type: 'saveGear'; item: GearItem }
  | { type: 'deleteGear'; ids: string[] }
  | { type: 'saveFolder'; folder: Folder }
  /** The gear in it stays (in its other folders, if any). */
  | { type: 'deleteFolder'; id: string }
  | { type: 'folderGear'; ids: string[]; folder: string | null; on: boolean }
  | { type: 'import'; data: GearData; replace: boolean };

export const GEAR_KEY = 'w101-gear:v1';

export function loadGear(): GearData {
  try {
    const raw = localStorage.getItem(GEAR_KEY);
    return raw ? fixGearData(JSON.parse(raw)) : emptyGearData();
  } catch {
    return emptyGearData();
  }
}

export function gearReducer(s: GearData, a: GearAction): GearData {
  switch (a.type) {
    case 'saveGear': {
      const item = { ...a.item, updated: Date.now() };
      const i = s.items.findIndex((g) => g.id === item.id);
      return { ...s, items: i < 0 ? [...s.items, item] : s.items.map((g, j) => (j === i ? item : g)) };
    }
    case 'deleteGear': return { ...s, items: s.items.filter((g) => !a.ids.includes(g.id)) };
    case 'saveFolder': return { ...s, folders: saveFolder(s.folders, a.folder) };
    case 'deleteFolder': return { ...s, folders: s.folders.filter((f) => f.id !== a.id), items: s.items.map((g) => withFolder(g, a.id, false)) };
    case 'folderGear': {
      const now = Date.now();
      return {
        ...s,
        items: s.items.map((g) => {
          if (!a.ids.includes(g.id)) return g;
          const q = withFolder(g, a.folder, a.on);
          return q === g ? g : { ...q, updated: now };
        }),
      };
    }
    case 'import': return a.replace ? a.data : mergeGearData(s, a.data);
  }
}

const Ctx = createContext<{ gear: GearData; dispatch: Dispatch<GearAction> } | null>(null);

export function GearStoreProvider({ children }: { children: ReactNode }) {
  const [gear, dispatch] = useReducer(gearReducer, undefined, loadGear);
  useEffect(() => {
    try { localStorage.setItem(GEAR_KEY, JSON.stringify(gear)); } catch { /* storage full or disabled */ }
  }, [gear]);
  return <Ctx.Provider value={{ gear, dispatch }}>{children}</Ctx.Provider>;
}

export function useGear() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGear outside GearStoreProvider');
  return v;
}
