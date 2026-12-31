/** One backup of everything: the calculator (characters, decks, spells…), pets and gear. */
export const STORE_KEYS = { main: 'w101-dmg-calc:v1', pets: 'w101-pets:v1', gear: 'w101-gear:v1' } as const;
export type StoreName = keyof typeof STORE_KEYS;

export interface FullBackup {
  app: 'w101-calculator';
  version: 1;
  /** When it was made (ms). */
  saved: number;
  data: Partial<Record<StoreName, unknown>>;
}

export interface BackupSummary { characters: number; pets: number; gear: number; decks: number; treasureCards?: number; plants?: number }

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function collectBackup(store: Storage = localStorage, now = Date.now()): FullBackup {
  const data: FullBackup['data'] = {};
  for (const [name, key] of Object.entries(STORE_KEYS) as [StoreName, string][]) {
    const raw = store.getItem(key);
    if (raw) {
      try { data[name] = JSON.parse(raw); } catch { /* skip a broken store */ }
    }
  }
  return { app: 'w101-calculator', version: 1, saved: now, data };
}

export function isFullBackup(x: unknown): x is FullBackup {
  return !!x && typeof x === 'object' && (x as FullBackup).app === 'w101-calculator' && typeof (x as FullBackup).data === 'object';
}

/** Put a backup's stores in place of this browser's (the page should reload after). */
export function restoreBackup(b: FullBackup, store: Storage = localStorage) {
  for (const [name, key] of Object.entries(STORE_KEYS) as [StoreName, string][]) {
    const v = b.data[name];
    if (v === undefined) store.removeItem(key); else store.setItem(key, JSON.stringify(v));
  }
}

const len = (x: unknown) => (Array.isArray(x) ? x.length : 0);

export function summarize(b: FullBackup): BackupSummary {
  const m = (b.data.main ?? {}) as { characters?: unknown; player?: unknown; decks?: unknown; tcInventory?: Record<string, { count?: number }[]>; gardens?: Record<string, { count?: number }[]> };
  const sum = (lists: Record<string, { count?: number }[]> | undefined) => Object.values(lists ?? {}).reduce((n, l) => n + (Array.isArray(l) ? l.reduce((k, h) => k + (Number(h?.count) || 0), 0) : 0), 0);
  const tcs = sum(m.tcInventory);
  const plants = sum(m.gardens);
  return {
    characters: len(m.characters) || (m.player ? 1 : 0),
    decks: len(m.decks),
    pets: len((b.data.pets as { pets?: unknown } | undefined)?.pets),
    gear: len((b.data.gear as { items?: unknown } | undefined)?.items),
    ...(tcs ? { treasureCards: tcs } : {}),
    ...(plants ? { plants } : {}),
  };
}

export const summaryText = (s: BackupSummary) =>
  [`${s.characters} character${s.characters === 1 ? '' : 's'}`, `${s.decks} deck${s.decks === 1 ? '' : 's'}`, `${s.pets} pet${s.pets === 1 ? '' : 's'}`, `${s.gear} piece${s.gear === 1 ? '' : 's'} of gear`, ...(s.treasureCards ? [`${s.treasureCards} Treasure Card${s.treasureCards === 1 ? '' : 's'}`] : []), ...(s.plants ? [`${s.plants} plant${s.plants === 1 ? '' : 's'}`] : [])].join(', ');

/** A short fingerprint of what's saved, to tell whether anything changed since the last sync. */
export function fingerprint(store: Storage = localStorage): string {
  let h = 0x811c9dc5;
  for (const key of Object.values(STORE_KEYS)) {
    const s = (store.getItem(key) ?? '') + '\u0000';
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  }
  return (h >>> 0).toString(36);
}

/** What this browser remembers about its last sync. */
export interface SyncMemo {
  /** Fingerprint of the local data right after the sync. */
  hash: string;
  fileId: string;
  /** Drive's modifiedTime for the file right after the sync. */
  remoteTime: string;
  /** When it happened (ms). */
  at: number;
}

export type SyncPlan = 'nothing' | 'upload' | 'download' | 'conflict';

/** What a sync should do, from what changed on each side since the last one. */
export function planSync(memo: SyncMemo | null, localHash: string, remote: { id: string; modifiedTime: string } | null, localBlank: boolean): SyncPlan {
  if (!remote) return localBlank ? 'nothing' : 'upload';
  // This browser never synced: take Drive's copy if there's nothing here yet, otherwise ask.
  if (!memo) return localBlank ? 'download' : 'conflict';
  const localChanged = memo.hash !== localHash;
  const remoteChanged = memo.fileId !== remote.id || memo.remoteTime !== remote.modifiedTime;
  if (localChanged && remoteChanged) return 'conflict';
  if (localChanged) return 'upload';
  if (remoteChanged) return 'download';
  return 'nothing';
}

/** Nothing worth keeping yet (a browser that just opened the app). */
export function isBlank(b: FullBackup): boolean {
  const s = summarize(b);
  if (s.pets || s.gear || s.decks || s.treasureCards || s.plants || s.characters > 1) return false;
  const m = (b.data.main ?? {}) as Record<string, unknown>;
  if (['customSpells', 'savedEnemies', 'buffPresets', 'spellPresets', 'customTcs', 'customTcRecipes', 'importedTcRecipes', 'customPlants'].some((k) => len(m[k]))) return false;
  const p = m.player as { schools?: Record<string, Record<string, number>>; maxHealth?: number } | undefined;
  const statsSet = !!p && (!!p.maxHealth || Object.values(p.schools ?? {}).some((st) => Object.values(st ?? {}).some((v) => v)));
  return !statsSet;
}
