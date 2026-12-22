import type { BuffDef, SpellDef } from './types';

/** A card's school as Treasure Cards show it ('other' = teleports and the like, or not known yet). */
export type TcSchool =
  | 'fire' | 'ice' | 'storm' | 'myth' | 'life' | 'death' | 'balance' | 'sun' | 'moon' | 'star' | 'shadow'
  | 'cantrip' | 'gardening' | 'other';

export const TC_SCHOOLS: TcSchool[] = ['fire', 'ice', 'storm', 'myth', 'life', 'death', 'balance', 'sun', 'moon', 'star', 'shadow', 'cantrip', 'gardening', 'other'];

export const TC_SCHOOL_LABEL: Record<TcSchool, string> = {
  fire: 'Fire', ice: 'Ice', storm: 'Storm', myth: 'Myth', life: 'Life', death: 'Death', balance: 'Balance',
  sun: 'Sun', moon: 'Moon', star: 'Star', shadow: 'Shadow', cantrip: 'Cantrip', gardening: 'Gardening', other: 'Other',
};

/** One Treasure Card (one variant of it) the tracker knows. */
export interface TcDef {
  /** Unique: "Name" or "Name (variant)"; custom cards start with "custom:". */
  key: string;
  name: string;
  /** Wiki variant, e.g. "Tier 2b", "345-405", "Wyvern's Hoard Pack". */
  variant?: string;
  school: TcSchool;
  pips?: number | 'X';
  /** What it does, when known. */
  text?: string;
  /** dropped: on the wiki's drop lists; spell: a spell in the app's list (a TC of it may exist); custom: yours. */
  kind: 'dropped' | 'spell' | 'custom';
  /** How many creatures on the wiki drop it. */
  drops?: number;
}

/** How many of a card one character holds. */
export interface TcHolding {
  key: string;
  count: number;
  note?: string;
}

export const tcKey = (name: string, variant?: string) => (variant ? `${name} (${variant})` : name);

/** Plain-English note for a wiki variant name. */
export function variantLabel(v: string): string {
  if (/^Tier \d+[a-z]?$/i.test(v)) return `${v} (spellement upgrade)`;
  if (/^\d+(-\d+)?(\+\d+)?$/.test(v)) return `${v} damage version`;
  if (/^Attack \d+$/.test(v)) return `${v} damage version`;
  if (/Pack$|Hoard$|Bundle$/.test(v)) return `from the ${v}`;
  if (/^\d+ Pips?$/.test(v)) return `${v} version`;
  return v;
}

const SCHOOL_OF: Record<string, TcSchool> = { astral: 'star' };
const toTc = (s: string): TcSchool => SCHOOL_OF[s] ?? ((TC_SCHOOLS as string[]).includes(s) ? (s as TcSchool) : 'other');

function spellText(s: SpellDef): string {
  const parts: string[] = [];
  const dmg = s.hits.map((h) => (h.min === h.max ? `${h.min}` : `${h.min}-${h.max}`)).join(' + ');
  if (dmg) parts.push(`${dmg} damage${s.aoe ? ' to all enemies' : ''}`);
  if (s.dot) parts.push(`${s.dot.total} over ${s.dot.rounds} rounds`);
  if (s.heal) parts.push(`heals ${s.heal.min === s.heal.max ? s.heal.min : `${s.heal.min}-${s.heal.max}`}`);
  if (s.hot) parts.push(`heals ${s.hot.total} over ${s.hot.rounds} rounds`);
  return s.note || parts.join(', ');
}

function buffText(b: BuffDef): string {
  const v = b.flat ? `${b.value}` : `${b.value > 0 ? '+' : ''}${b.value}%`;
  return b.note || `${v} ${b.category.replace('-', ' ')}`;
}

/**
 * A variant named after a school is that school's version (O'Leary Charlatan (Death), Dragonblade (Sun +30%)).
 * Not for Mutate (a Sun spell whichever school it turns a spell into) or Polymorph (Moon).
 */
function variantSchool(name: string, variant?: string): TcSchool | undefined {
  if (!variant || /^(Mutate|Polymorph) /.test(name)) return undefined;
  const m = variant.match(/^(Fire|Ice|Storm|Myth|Life|Death|Balance|Sun|Moon|Star|Shadow)\b/);
  return m ? (m[1].toLowerCase() as TcSchool) : undefined;
}

/**
 * Every card the tracker can pick: the wiki's dropped Treasure Cards (school and text filled from the
 * app's spell list where it has them), then the app's other spells and charms, then your own cards.
 */
export function buildCatalog(rows: string, spells: SpellDef[], buffs: BuffDef[], custom: TcDef[] = []): TcDef[] {
  const spell = new Map(spells.filter((s) => !s.custom).map((s) => [s.name.toLowerCase(), s]));
  const buff = new Map(buffs.filter((b) => !/custom/.test(b.id)).map((b) => [b.name.toLowerCase(), b]));
  const out: TcDef[] = [];
  const names = new Set<string>();
  for (const line of rows.split('\n')) {
    const [name, variant, school, drops, pips, text] = line.split('|');
    if (!name) continue;
    const sp = spell.get(name.toLowerCase());
    const bf = buff.get(name.toLowerCase());
    names.add(name.toLowerCase());
    out.push({
      key: tcKey(name, variant),
      name,
      ...(variant ? { variant } : {}),
      school: variantSchool(name, variant) ?? (school ? toTc(school) : sp ? toTc(sp.school) : bf ? toTc(bf.castSchool) : 'other'),
      ...(sp ? { pips: sp.pips } : pips ? { pips: pips === 'X' ? ('X' as const) : Number(pips) } : {}),
      ...(sp || bf ? { text: sp ? spellText(sp) : buffText(bf!) } : text ? { text } : {}),
      kind: 'dropped',
      drops: Number(drops) || 0,
    });
  }
  for (const s of spell.values()) {
    if (names.has(s.name.toLowerCase())) continue;
    names.add(s.name.toLowerCase());
    out.push({ key: s.name, name: s.name, school: toTc(s.school), pips: s.pips, text: spellText(s), kind: 'spell' });
  }
  for (const b of buff.values()) {
    if (names.has(b.name.toLowerCase())) continue;
    names.add(b.name.toLowerCase());
    out.push({ key: b.name, name: b.name, school: toTc(b.castSchool), text: buffText(b), kind: 'spell' });
  }
  return [...out, ...custom];
}

export function newCustomTc(name: string, variant: string, school: TcSchool, pips?: number, text?: string): TcDef {
  const n = name.trim();
  const v = variant.trim();
  return {
    key: 'custom:' + tcKey(n, v).toLowerCase(),
    name: n,
    ...(v ? { variant: v } : {}),
    school,
    ...(pips !== undefined && !Number.isNaN(pips) ? { pips } : {}),
    ...(text?.trim() ? { text: text.trim() } : {}),
    kind: 'custom',
  };
}

/** Add n copies (n can be negative); a card that reaches 0 comes off the list. */
export function addCards(list: TcHolding[], key: string, n: number): TcHolding[] {
  const i = list.findIndex((h) => h.key === key);
  if (i < 0) return n > 0 ? [...list, { key, count: n }] : list;
  const count = list[i].count + n;
  return count > 0 ? list.map((h, j) => (j === i ? { ...h, count } : h)) : list.filter((_, j) => j !== i);
}

export function setCount(list: TcHolding[], key: string, count: number): TcHolding[] {
  const c = Math.max(0, Math.floor(count));
  if (!c) return list.filter((h) => h.key !== key);
  return list.some((h) => h.key === key) ? list.map((h) => (h.key === key ? { ...h, count: c } : h)) : [...list, { key, count: c }];
}

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();

/**
 * Read a pasted list, one card per line: "Colossal x5", "5 Colossal", "Colossal 5", "Fire Elf (Tier 2b) ×2".
 * Returns the cards it matched and the names it didn't.
 */
export function parseCardList(text: string, catalog: TcDef[]): { found: { key: string; count: number }[]; missing: { name: string; count: number }[] } {
  const byKey = new Map<string, TcDef>();
  for (const c of catalog) {
    const k = norm(tcKey(c.name, c.variant));
    // Prefer the plain dropped card over a same-named spell or custom one.
    if (!byKey.has(k)) byKey.set(k, c);
  }
  const found = new Map<string, number>();
  const missing: { name: string; count: number }[] = [];
  for (const raw of text.split(/\n|,|;/)) {
    let line = raw.replace(/^[-*•\s]+/, '').trim();
    if (!line) continue;
    let count = 1;
    const m = line.match(/^(\d+)\s*[x×]?\s+(.+)$/i) ?? line.match(/^(.+?)\s*(?:[x×:]\s*|\s+)(\d+)$/i);
    if (m) {
      const [a, b] = /^\d+$/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]];
      line = a.trim();
      count = Number(b);
    }
    const c = byKey.get(norm(line));
    if (c && count > 0) found.set(c.key, (found.get(c.key) ?? 0) + count);
    else if (count > 0) missing.push({ name: line, count });
  }
  return { found: [...found].map(([key, count]) => ({ key, count })), missing };
}

export const fixHoldings = (list: unknown): TcHolding[] =>
  Array.isArray(list)
    ? list.filter((h): h is TcHolding => !!h && typeof (h as TcHolding).key === 'string' && Number((h as TcHolding).count) > 0)
      .map((h) => ({ key: h.key, count: Math.floor(Number(h.count)), ...(h.note ? { note: String(h.note) } : {}) }))
    : [];
