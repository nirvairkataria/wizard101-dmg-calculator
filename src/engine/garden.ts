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
  /** Hours each stage takes with all of the plant's likes: [seedling→young, young→mature, mature→elder]. */
  times?: (number | undefined)[];
  /** Hours between harvests while Mature. */
  harvest?: number;
  timesSource?: string;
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
  /** When they reached this stage (ms): the visit that triggered it, which starts the stage's timer. */
  since: number;
  /** How many of the plant's likes are in place (unset: all of them). */
  likes?: number;
  /** A long stage's halfway visit is done. */
  midVisited?: boolean;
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
    const [name, drops, size, rank, likes, note, source, times, harvest, timesSource] = line.split('|');
    const t = (times ?? '').split(';').map((x) => (Number(x) > 0 ? Number(x) : undefined));
    map.set(key(name), {
      name, kind: 'list', drops: Number(drops) || undefined, size: asSize(size), rank: Number(rank) || undefined,
      likes: likes ? likes.split(';').filter(Boolean) : [], note: note || undefined, source: source || undefined,
      times: t.some((x) => x) ? t : undefined, harvest: Number(harvest) || undefined, timesSource: timesSource || undefined,
    });
  }
  for (const p of mine) {
    const base = map.get(key(p.name));
    map.set(key(p.name), base
      ? { ...base, ...p, name: base.name, drops: base.drops, kind: 'edited', source: p.source ?? base.source, times: p.times ?? base.times, harvest: p.harvest ?? base.harvest, timesSource: p.times ? p.timesSource : base.timesSource }
      : { ...p, kind: 'custom' });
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
  if (target >= 0) return rest.map((x, j) => (j === target ? { ...x, count: x.count + moved, since: now, midVisited: undefined } : x));
  const moving: GardenPlant = { ...row, id: moved === row.count ? row.id : plantId(), count: moved, stage, since: now, midVisited: undefined };
  // Keep the row where it was when all of it moves.
  if (moved === row.count) return list.map((x) => (x.id === id ? moving : x));
  return [...rest, moving];
}

export function updatePlant(list: GardenPlant[], id: string, patch: Partial<Omit<GardenPlant, 'id' | 'stage'>>): GardenPlant[] {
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
      likes: Number.isFinite(p.likes) && Number(p.likes) >= 0 ? Math.floor(Number(p.likes)) : undefined,
      midVisited: p.midVisited === true ? true : undefined,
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
      times: Array.isArray(p.times) && p.times.some((t) => Number(t) > 0) ? [0, 1, 2].map((i) => (Number(p.times![i]) > 0 ? Number(p.times![i]) : undefined)) : undefined,
      harvest: Number(p.harvest) > 0 ? Number(p.harvest) : undefined,
      timesSource: typeof p.timesSource === 'string' && p.timesSource ? p.timesSource : undefined,
      kind: 'custom' as const,
    }));
}

// ---------- Stage times and visits ----------

/**
 * All of a plant's likes together make it about 80% faster (Wizard101 Central, as quoted on the official forums),
 * and "100% faster is half the time". How each like adds up isn't published: the app splits the 80% evenly.
 */
export const ALL_LIKES_SPEED = 0.8;
/** A stage longer than this needs a visit half way, or the plant goes back to the start of the stage (players' reports). */
export const MIDWAY_AFTER_HOURS = 96;
const HOUR = 3_600_000;

/** Read "5h", "11.5h", "3.5d", "2d 21h", "4h20m", "45m" or a plain number of hours. */
export function parseDuration(text: string): number | undefined {
  const t = text.trim().toLowerCase();
  if (!t) return undefined;
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t) || undefined;
  let hours = 0, found = false;
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|m)(?![a-z])/g)) {
    found = true;
    const v = Number(m[1]);
    hours += m[2].startsWith('d') ? v * 24 : m[2].startsWith('h') ? v : v / 60;
  }
  return found && hours > 0 ? hours : undefined;
}

/** "3d 12h", "4h 20m", "45m". */
export function formatDuration(hours: number): string {
  const mins = Math.max(0, Math.round(hours * 60));
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  if (d) return h ? `${d}d ${h}h` : `${d}d`;
  if (h) return m ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}

/** How much longer than its all-likes time a stage takes with only some of the likes in place. */
export function likesFactor(def: PlantDef | undefined, likes: number | undefined): number {
  const total = def?.likes.length ?? 0;
  if (!total || likes === undefined || likes >= total) return 1;
  return (1 + ALL_LIKES_SPEED) / (1 + ALL_LIKES_SPEED * Math.max(0, likes) / total);
}

const STAGE_INDEX: Partial<Record<Stage, number>> = { seedling: 0, young: 1, mature: 2 };

/** Hours the plant's current stage takes, with the likes in place (undefined: not known). */
export function stageHours(def: PlantDef | undefined, stage: Stage, likes?: number): number | undefined {
  const i = STAGE_INDEX[stage];
  const t = i === undefined ? undefined : def?.times?.[i];
  return t ? t * likesFactor(def, likes) : undefined;
}

export type TimerStatus =
  /** Its time is up: visiting the house moves it to the next stage. */
  | 'ready'
  /** A long stage is half way: visit to keep it growing. */
  | 'midway'
  /** Wilting or dead: visit to tend or revive it. */
  | 'tend'
  | 'growing'
  /** No stage time known. */
  | 'unknown'
  /** Elder: nothing more to do. */
  | 'done';

export interface PlantTimer { status: TimerStatus; hours?: number; readyAt?: number; midAt?: number; nextVisit?: number }

export function plantTimer(p: GardenPlant, def: PlantDef | undefined, now = Date.now()): PlantTimer {
  if (p.stage === 'elder') return { status: 'done' };
  if (p.stage === 'wilting' || p.stage === 'dead') return { status: 'tend', nextVisit: now };
  const hours = stageHours(def, p.stage, p.likes);
  if (!hours) return { status: 'unknown' };
  const readyAt = p.since + hours * HOUR;
  if (now >= readyAt) return { status: 'ready', hours, readyAt, nextVisit: readyAt };
  if (hours > MIDWAY_AFTER_HOURS && !p.midVisited) {
    const midAt = p.since + (hours / 2) * HOUR;
    return now >= midAt ? { status: 'midway', hours, readyAt, midAt, nextVisit: midAt } : { status: 'growing', hours, readyAt, midAt, nextVisit: midAt };
  }
  return { status: 'growing', hours, readyAt, nextVisit: readyAt };
}

export const NO_HOUSE = '';

export interface HouseVisit {
  house: string;
  /** Rows to deal with now. */
  due: { plant: GardenPlant; timer: PlantTimer }[];
  /** The next time a visit is needed, if nothing is due now. */
  next?: number;
  /** Rows whose visit is at `next`. */
  upcoming: { plant: GardenPlant; timer: PlantTimer }[];
  /** Rows with no stage time known. */
  unknown: number;
}

/** When to visit each house: what's due now, and when the next visit is. Houses with something due come first. */
export function visitPlan(list: GardenPlant[], defOf: (type: string) => PlantDef | undefined, now = Date.now()): HouseVisit[] {
  const houses = new Map<string, HouseVisit>();
  for (const p of list) {
    const k = key(p.house);
    const h = houses.get(k) ?? { house: p.house ?? NO_HOUSE, due: [], upcoming: [], unknown: 0 };
    houses.set(k, h);
    const timer = plantTimer(p, defOf(p.type), now);
    if (timer.status === 'ready' || timer.status === 'midway' || timer.status === 'tend') h.due.push({ plant: p, timer });
    else if (timer.status === 'unknown') h.unknown++;
    else if (timer.status === 'growing' && timer.nextVisit) {
      if (h.next === undefined || timer.nextVisit < h.next - 60_000) { h.next = timer.nextVisit; h.upcoming = [{ plant: p, timer }]; }
      else if (timer.nextVisit <= h.next + 60_000) h.upcoming.push({ plant: p, timer });
    }
  }
  return [...houses.values()]
    .filter((h) => h.due.length || h.next !== undefined || h.unknown)
    .sort((a, b) => (b.due.length ? 1 : 0) - (a.due.length ? 1 : 0) || (a.next ?? Infinity) - (b.next ?? Infinity) || a.house.localeCompare(b.house));
}

/**
 * You visited a house: plants whose time is up move to the next stage (their next timer starts now), and long stages
 * that were half way count as visited. Wilting and dead plants still need tending by hand.
 */
export function visitHouse(list: GardenPlant[], house: string, defOf: (type: string) => PlantDef | undefined, now = Date.now()): GardenPlant[] {
  let out = list;
  for (const p of list.filter((x) => key(x.house) === key(house))) {
    const t = plantTimer(p, defOf(p.type), now);
    const next = nextStage(p.stage);
    if (t.status === 'ready' && next) out = movePlants(out, p.id, p.count, next, now);
    else if (t.status === 'midway') out = out.map((x) => (x.id === p.id ? { ...x, midVisited: true } : x));
  }
  return out;
}
