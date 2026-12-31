// Gardening: the plants each character is growing, and what the app knows about each plant type.

export const STAGES = ['seedling', 'young', 'mature', 'elder', 'wilting', 'dead'] as const;
export type Stage = (typeof STAGES)[number];

/** What each stage means (Ravenwood Academy's Gardening101). */
export const STAGE_INFO: Record<Stage, { label: string; icon: string; what: string; harvest?: boolean }> = {
  seedling: { label: 'Seedling', icon: '🌱', what: 'Just planted. It has no needs yet: wait for it to grow.' },
  young: { label: 'Young', icon: '🌿', what: 'The first stage of growth. It has needs to tend before it grows on.' },
  mature: { label: 'Mature', icon: '🪴', what: 'Takes the longest and has the most needs. You start harvesting rewards here.', harvest: true },
  elder: { label: 'Elder', icon: '🌳', what: 'The last stage: no more tending, and the best rewards. It can be left as long as you like.', harvest: true },
  wilting: { label: 'Wilting', icon: '🥀', what: 'Its needs weren’t met. Meet them and it goes back to Young.' },
  dead: { label: 'Dead', icon: '🪦', what: 'Left alone too long. The Revive spell (30 energy) brings it back.' },
};

/** The stage a plant grows into next (null: it doesn't grow on by itself). */
export function nextStage(s: Stage): Stage | null {
  return s === 'seedling' ? 'young' : s === 'young' ? 'mature' : s === 'mature' ? 'elder' : s === 'wilting' ? 'young' : null;
}

export const SIZES = ['small', 'medium', 'large'] as const;
export type PlantSize = (typeof SIZES)[number];
export const SIZE_LABEL: Record<PlantSize, string> = { small: 'Small soil', medium: 'Medium soil', large: 'Large soil' };

export interface PlantDef {
  name: string;
  /** How many creatures drop the seed (Central drop lists). */
  drops?: number;
  size?: PlantSize;
  /** Gardening rank needed to plant it. */
  rank?: number;
  likes: string[];
  note?: string;
  source?: string;
  /** 'list': from the built-in list; 'edited': a built-in plant you added details to; 'custom': your own plant. */
  kind: 'list' | 'edited' | 'custom';
}

export interface GardenPlant {
  id: string;
  /** The plant type's name. */
  type: string;
  count: number;
  stage: Stage;
  /** Which house the plants are at. */
  house?: string;
  note?: string;
  /** When they reached this stage (ms). */
  since: number;
}

let n = 0;
export const plantId = () => `plant-${Date.now().toString(36)}-${(n++).toString(36)}`;
const key = (s: string | undefined) => (s ?? '').trim().toLowerCase();

const asSize = (v: unknown): PlantSize | undefined => (SIZES as readonly unknown[]).includes(v) ? (v as PlantSize) : undefined;

/** Read the generated rows, then lay your own plants and details over them (yours win, matched by name). */
export function buildPlantCatalog(rows: string, mine: PlantDef[] = []): PlantDef[] {
  const map = new Map<string, PlantDef>();
  for (const line of rows.split('\n')) {
    if (!line.trim()) continue;
    const [name, drops, size, rank, likes, note, source] = line.split('|');
    map.set(key(name), {
      name, kind: 'list', drops: Number(drops) || undefined, size: asSize(size), rank: Number(rank) || undefined,
      likes: likes ? likes.split(';').filter(Boolean) : [], note: note || undefined, source: source || undefined,
    });
  }
  for (const p of mine) {
    const base = map.get(key(p.name));
    map.set(key(p.name), base ? { ...base, ...p, name: base.name, drops: base.drops, kind: 'edited', source: p.source ?? base.source } : { ...p, kind: 'custom' });
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function plantMeta(p: PlantDef | undefined): string {
  if (!p) return 'your plant';
  return [
    p.size ? SIZE_LABEL[p.size] : '',
    p.rank ? `rank ${p.rank}` : '',
    p.likes.length ? `${p.likes.length} like${p.likes.length === 1 ? '' : 's'}` : '',
    p.drops ? `dropped by ${p.drops}` : '',
    p.kind === 'custom' ? 'your plant' : '',
  ].filter(Boolean).join(' · ');
}

/** Add plants: they join a row of the same plant, stage and house, or start a new one. */
export function addPlants(list: GardenPlant[], p: { type: string; count: number; stage: Stage; house?: string; note?: string }, now = Date.now()): GardenPlant[] {
  if (!p.type.trim() || p.count <= 0) return list;
  const i = list.findIndex((x) => key(x.type) === key(p.type) && x.stage === p.stage && key(x.house) === key(p.house));
  if (i >= 0) return list.map((x, j) => (j === i ? { ...x, count: x.count + p.count, since: Math.min(x.since, now) } : x));
  return [...list, { id: plantId(), type: p.type.trim(), count: p.count, stage: p.stage, house: p.house?.trim() || undefined, note: p.note || undefined, since: now }];
}

/** Move some (or all) plants of a row to another stage. */
export function movePlants(list: GardenPlant[], id: string, n: number, stage: Stage, now = Date.now()): GardenPlant[] {
  const row = list.find((x) => x.id === id);
  if (!row || row.stage === stage) return list;
  const moved = Math.max(0, Math.min(row.count, Math.floor(n)));
  if (!moved) return list;
  const rest = moved === row.count ? list.filter((x) => x.id !== id) : list.map((x) => (x.id === id ? { ...x, count: x.count - moved } : x));
  const target = rest.findIndex((x) => key(x.type) === key(row.type) && x.stage === stage && key(x.house) === key(row.house));
  if (target >= 0) return rest.map((x, j) => (j === target ? { ...x, count: x.count + moved, since: now } : x));
  const moving: GardenPlant = { ...row, id: moved === row.count ? row.id : plantId(), count: moved, stage, since: now };
  // Keep the row where it was when all of it moves.
  if (moved === row.count) return list.map((x) => (x.id === id ? moving : x));
  return [...rest, moving];
}

export function updatePlant(list: GardenPlant[], id: string, patch: Partial<Omit<GardenPlant, 'id' | 'stage' | 'since'>>): GardenPlant[] {
  return list
    .map((x) => (x.id === id ? { ...x, ...patch, house: patch.house !== undefined ? patch.house.trim() || undefined : x.house, note: patch.note !== undefined ? patch.note || undefined : x.note } : x))
    .filter((x) => x.count > 0);
}

export interface GardenSummary { total: number; byStage: Record<Stage, number>; houses: string[] }

export function gardenSummary(list: GardenPlant[]): GardenSummary {
  const byStage = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>;
  const houses = new Map<string, string>();
  let total = 0;
  for (const p of list) {
    byStage[p.stage] += p.count; total += p.count;
    if (p.house) houses.set(key(p.house), p.house);
  }
  return { total, byStage, houses: [...houses.values()].sort((a, b) => a.localeCompare(b)) };
}

/** "today", "1 day", "5 days" since a time. */
export function sinceText(since: number, now = Date.now()): string {
  const days = Math.floor((now - since) / 86_400_000);
  if (days < 1) {
    const hours = Math.floor((now - since) / 3_600_000);
    return hours < 1 ? 'just now' : `${hours} hour${hours === 1 ? '' : 's'}`;
  }
  return `${days} day${days === 1 ? '' : 's'}`;
}

export function fixGarden(raw: unknown): GardenPlant[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is Partial<GardenPlant> => !!p && typeof p === 'object' && typeof (p as GardenPlant).type === 'string' && !!(p as GardenPlant).type.trim())
    .map((p) => ({
      id: typeof p.id === 'string' ? p.id : plantId(),
      type: p.type!.trim(),
      count: Math.max(0, Math.floor(Number(p.count) || 0)),
      stage: (STAGES as readonly unknown[]).includes(p.stage) ? (p.stage as Stage) : 'seedling',
      house: typeof p.house === 'string' && p.house.trim() ? p.house.trim() : undefined,
      note: typeof p.note === 'string' && p.note ? p.note : undefined,
      since: Number.isFinite(p.since) ? Number(p.since) : Date.now(),
    }))
    .filter((p) => p.count > 0);
}

export function fixPlantDefs(raw: unknown): PlantDef[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is Partial<PlantDef> => !!p && typeof p === 'object' && typeof (p as PlantDef).name === 'string' && !!(p as PlantDef).name.trim())
    .map((p) => ({
      name: p.name!.trim(),
      size: asSize(p.size),
      rank: Number(p.rank) > 0 ? Math.floor(Number(p.rank)) : undefined,
      likes: Array.isArray(p.likes) ? p.likes.filter((l): l is string => typeof l === 'string' && !!l.trim()).map((l) => l.trim()) : [],
      note: typeof p.note === 'string' && p.note ? p.note : undefined,
      source: typeof p.source === 'string' && p.source ? p.source : undefined,
      kind: 'custom' as const,
    }));
}
