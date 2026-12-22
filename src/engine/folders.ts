/** Folders you name yourself (for pets and gear). They work like tags: an item can be in several. */
export interface Folder {
  id: string;
  name: string;
  color: string;
}

/** Anything that can sit in folders. */
export interface Foldered {
  folders?: string[];
}

export const FOLDER_COLORS = ['#e8c46a', '#e8572a', '#56b6e8', '#a46ee6', '#4fbf5b', '#d29a5a', '#e66aa8', '#8f8f9c'];

const uid = () => Math.random().toString(36).slice(2, 10);
export const newFolder = (name: string, color: string): Folder => ({ id: 'folder-' + uid(), name: name.trim(), color });

/** The folder view: everything, things in no folder, or one folder. */
export type FolderView = 'all' | 'none' | string;
export const ALL = 'all';
export const NO_FOLDER = 'none';

export function sortFolders(folders: Folder[]): Folder[] {
  return [...folders].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/** The folders an item is in, in folder-name order (folders that were removed don't count). */
export const foldersOf = (p: Foldered, folders: Folder[]): Folder[] => (p.folders?.length ? sortFolders(folders.filter((f) => p.folders!.includes(f.id))) : []);

export function inFolder(p: Foldered, view: FolderView, folders: Folder[]): boolean {
  if (view === ALL) return true;
  if (view === NO_FOLDER) return foldersOf(p, folders).length === 0;
  return !!p.folders?.includes(view);
}

/** Put an item in a folder or take it out (folder null with on false: out of every folder). */
export function withFolder<T extends Foldered>(p: T, folder: string | null, on: boolean): T {
  const cur = p.folders ?? [];
  const next = folder === null ? (on ? cur : []) : on ? (cur.includes(folder) ? cur : [...cur, folder]) : cur.filter((x) => x !== folder);
  if (next.length === cur.length && next.every((x, i) => x === cur[i])) return p;
  const { folders: _f, ...rest } = p;
  void _f;
  return (next.length ? { ...rest, folders: next } : rest) as T;
}

/** Tidy folders from a save or backup. */
export function fixFolders(raw: unknown): Folder[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string')
    .map((x, i) => ({ id: x.id, name: x.name, color: typeof x.color === 'string' ? x.color : FOLDER_COLORS[i % FOLDER_COLORS.length] }));
}

/** Add or rename a folder (an empty name is ignored). */
export function saveFolder(list: Folder[], f: Folder): Folder[] {
  const name = f.name.trim();
  if (!name) return list;
  const folder = { ...f, name };
  const i = list.findIndex((x) => x.id === folder.id);
  return i < 0 ? [...list, folder] : list.map((x, j) => (j === i ? folder : x));
}
