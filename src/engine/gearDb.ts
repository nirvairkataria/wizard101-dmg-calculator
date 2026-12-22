import type { School } from './types';
import type { GearSlot, GearStat, GearStatKey } from './gear';

/** A piece of gear from the built-in gear list (wisewiz101). */
export interface GearDbItem {
  name: string;
  slot: GearSlot;
  school: School | null;
  level?: number;
  stats: GearStat[];
  /** e.g. "1 Circle, 1 Tear". */
  sockets: string;
  crowns: boolean;
  noAuction: boolean;
  noTrade: boolean;
  retired: boolean;
  /** Schools it gives mastery in (mastery amulets). */
  mastery: School[];
}

const SLOT: Record<string, GearSlot> = { h: 'hat', r: 'robe', b: 'boots', w: 'wand', a: 'athame', m: 'amulet', g: 'ring', k: 'deck' };
const SCHOOL: Record<string, School> = { f: 'fire', i: 'ice', s: 'storm', m: 'myth', l: 'life', d: 'death', b: 'balance' };
const STAT: Record<string, GearStatKey> = {
  D: 'damage', F: 'flatDamage', R: 'resist', Q: 'flatResist', A: 'accuracy', C: 'critical', B: 'block', P: 'pierce',
  H: 'health', M: 'mana', E: 'energy', W: 'powerPip', S: 'shadowPip', X: 'archmastery', V: 'pipConversion',
  O: 'outgoingHeal', N: 'incomingHeal', T: 'stunResist', L: 'fishingLuck',
};
const SOCKET: Record<string, string> = { C: 'Circle', R: 'Triangle', S: 'Square', T: 'Tear' };

function sockets(code: string): string {
  const n = new Map<string, number>();
  for (const c of code) if (SOCKET[c]) n.set(SOCKET[c], (n.get(SOCKET[c]) ?? 0) + 1);
  return [...n].map(([k, v]) => `${v} ${k}`).join(', ');
}

/** Read one line of the list: name|slot|school|level|stats|sockets|flags. */
export function parseGearRow(row: string): GearDbItem | null {
  const [name, slot, school = '', level = '', stats = '', sock = '', flags = ''] = row.split('|');
  if (!name || !SLOT[slot]) return null;
  return {
    name,
    slot: SLOT[slot],
    school: SCHOOL[school] ?? null,
    level: level ? Number(level) : undefined,
    stats: stats ? stats.split(',').flatMap((s): GearStat[] => {
      const m = /^([A-Z])([a-z]?)(-?\d+)$/.exec(s);
      if (!m || !STAT[m[1]]) return [];
      return [{ stat: STAT[m[1]], ...(SCHOOL[m[2]] ? { school: SCHOOL[m[2]] } : {}), value: Number(m[3]) }];
    }) : [],
    sockets: sockets(sock),
    crowns: flags.includes('c'),
    noAuction: flags.includes('n'),
    noTrade: flags.includes('t'),
    retired: flags.includes('r'),
    mastery: [...flags.matchAll(/y([a-z])/g)].map((m) => SCHOOL[m[1]]).filter(Boolean),
  };
}

export function parseGearDb(text: string): GearDbItem[] {
  const out: GearDbItem[] = [];
  for (const row of text.split('\n')) {
    const g = parseGearRow(row);
    if (g) out.push(g);
  }
  return out;
}

export function gearTags(g: GearDbItem): string[] {
  return [g.crowns && 'Crowns', g.noAuction && 'No auction', g.noTrade && 'No trade', g.retired && 'Retired', ...g.mastery.map((s) => `${s[0].toUpperCase()}${s.slice(1)} mastery`)].filter(Boolean) as string[];
}

let loading: Promise<GearDbItem[]> | null = null;
/** The gear list is big (about 46,000 pieces): load it the first time it's needed. */
export function loadGearDb(): Promise<GearDbItem[]> {
  loading ??= import('../data/gearDb').then((m) => parseGearDb(m.GEAR_DB)).catch((e) => { loading = null; throw e; });
  return loading;
}
