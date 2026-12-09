import { defaultEnemy } from '../engine/defaults';
import { SCHOOLS, type EnemyStats, type School } from '../engine/types';

/*
 * Reads a creature's infobox copied from a Wizard101 Central wiki page and turns it into target stats.
 * Works with a plain copy from the browser (tabs between label and value, or label and value on
 * separate lines) and with copies that keep links as [text](url). Example:
 *
 *   Belloq
 *   Rank	10 Boss
 *   Health	5,070
 *   Critical Block Rating	18 AnyCritical Block
 *   Incoming Boost	25% to MythLifeDeath
 *   Incoming Resist	80% to BalanceResistance
 *
 * The school icons come through as their names ("MythLifeDeath", "BalanceResistance", "Any..."),
 * so schools are found by name inside the value.
 */

const KEYS = [
  'Rank', 'Health', 'Classification', 'School', 'Cheats', 'Starting Pips', 'Shadow Pips', 'School Pips',
  'Critical Block Rating', 'Critical Rating', 'Incoming Boost', 'Incoming Resist',
  'Outgoing Boost', 'Outgoing Resist', 'Outgoing Pierce', 'Outgoing Damage', 'Outgoing Accuracy',
  'Outgoing Healing', 'Incoming Healing',
  'Stunable', 'Beguilable', 'Minion', 'Minions',
].sort((a, b) => b.length - a.length);
const SECTIONS = ['Battle Statistics', 'Allies', 'Location', 'Locations', 'Drops', 'Spells', 'Description', 'Documentation'];
const SCHOOL_RE = /fire|ice|storm|myth|life|death|balance|shadow|any|all|universal/gi;

export interface CentralParse {
  enemy: EnemyStats;
  /** What was filled in, for a short confirmation. */
  filled: string[];
  /** Things on the page the calculator has no field for (kept in the notes). */
  skipped: string[];
}

/** True when pasted text looks like a Wizard101 Central creature infobox rather than a plain name. */
export function looksLikeCentral(text: string): boolean {
  return /\n/.test(text.trim()) && /^\s*(rank|health|incoming (resist|boost)|critical (block )?rating)\b/im.test(stripLinks(text));
}

const stripLinks = (s: string) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1');
const num = (s: string) => {
  const m = s.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};

/** "25% to MythLifeDeath" / "80% to BalanceResistance" / "15% to Fire 30% to AnyResistance" */
export function parseSchoolPercents(value: string): { pct: number; schools: (School | 'universal')[] }[] {
  const out: { pct: number; schools: (School | 'universal')[] }[] = [];
  const re = /(-?\d+(?:\.\d+)?)\s*%([^%]*?)(?=-?\d+(?:\.\d+)?\s*%|$)/g;
  for (const m of value.replace(/,/g, '').matchAll(re)) {
    const pct = Number(m[1]);
    const names = (m[2].match(SCHOOL_RE) ?? []).map((x) => x.toLowerCase());
    const schools = new Set<School | 'universal'>();
    for (const n of names) {
      if (n === 'any' || n === 'all' || n === 'universal') schools.add('universal');
      else if ((SCHOOLS as readonly string[]).includes(n)) schools.add(n as School);
    }
    // No school named (or only Shadow, which the calculator doesn't have) → nothing to fill.
    if (!schools.size && !names.length) schools.add('universal');
    if (schools.size) out.push({ pct, schools: [...schools] });
  }
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const schoolList = (l: (School | 'universal')[]) => l.map((s) => (s === 'universal' ? 'all schools' : cap(s))).join(', ');

export function parseCentral(text: string): CentralParse | null {
  const lines = stripLinks(text)
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+$/, '').replace(/^\s+/, ''))
    .filter((l) => l && !/creature image$/i.test(l) && !/^view drops/i.test(l) && !/^-{3,}$/.test(l));
  if (!lines.length) return null;

  const fields = new Map<string, string[]>();
  let name = '';
  let section = '';
  const location: string[] = [];
  const allies: string[] = [];
  let lastKey = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const sec = SECTIONS.find((s) => line.toLowerCase() === s.toLowerCase());
    if (sec) { section = sec.toLowerCase(); lastKey = ''; continue; }
    const key = KEYS.find((k) => line.toLowerCase() === k.toLowerCase() || new RegExp(`^${k}(\\t|:|\\s)`, 'i').test(line));
    if (key) {
      let value = line.slice(key.length).replace(/^[\t :]+/, '').trim();
      // Label and value on separate lines (some browsers copy table cells that way).
      if (!value && i + 1 < lines.length && !KEYS.some((k) => lines[i + 1].toLowerCase().startsWith(k.toLowerCase()))) value = lines[++i].trim();
      if (/^minions?$/i.test(key)) allies.push(value);
      else fields.set(key.toLowerCase(), [...(fields.get(key.toLowerCase()) ?? []), value]);
      lastKey = key.toLowerCase();
      continue;
    }
    // A row with several values puts each one on its own line ("Incoming Resist  20% to Death…",
    // then "25% to FireIce…" on the next line).
    if (lastKey && /^-?\d+(\.\d+)?\s*%/.test(line)) {
      fields.set(lastKey, [...(fields.get(lastKey) ?? []), line]);
      continue;
    }
    lastKey = '';
    if (section.startsWith('location')) { location.push(line.split('\t').map((x) => x.trim()).filter(Boolean).join(' › ')); continue; }
    if (section === 'allies') { allies.push(line.replace(/\t+/g, ' ')); continue; }
    if (section === 'drops' || section === 'spells' || section === 'description' || section === 'documentation') continue;
    if (!name) name = line.replace(/^creature:\s*/i, '').split('\t')[0].trim();
  }

  const get = (k: string) => fields.get(k.toLowerCase())?.[0];
  const all = (k: string) => fields.get(k.toLowerCase()) ?? [];
  if (!name && !fields.size) return null;

  const enemy: EnemyStats = { ...defaultEnemy(), name: name || 'Enemy' };
  const filled: string[] = [];
  const skippedSet = new Set<string>();

  const hv = get('Health');
  const health = hv ? num(hv) : null;
  if (health) { enemy.maxHealth = health; filled.push(`health ${health.toLocaleString()}`); }

  const bv = get('Critical Block Rating');
  const block = bv ? num(bv) : null;
  if (block !== null) { enemy.blockRating = block; filled.push(`block rating ${block}`); }

  const apply = (key: 'Incoming Resist' | 'Incoming Boost', target: 'resist' | 'boost') => {
    for (const v of all(key)) {
      for (const { pct, schools } of parseSchoolPercents(v)) {
        for (const s of schools) {
          if (s === 'universal') {
            if (target === 'resist') enemy.universalResist += pct; else enemy.universalBoost += pct;
          } else enemy[target][s] += pct;
        }
        filled.push(`${pct}% ${target} to ${schoolList(schools)}`);
      }
      if (/shadow/i.test(v)) skippedSet.add(`${key.toLowerCase()} to Shadow`);
    }
  };
  apply('Incoming Resist', 'resist');
  apply('Incoming Boost', 'boost');

  const notes: string[] = [];
  const add = (label: string, key: string) => { const v = get(key); if (v) notes.push(label ? `${label} ${v}` : v); };
  add('Rank', 'Rank');
  add('', 'School');
  add('', 'Classification');
  // Icons come through as words ("47 AnyCritical"); keep just the numbers and any school named.
  const cr = get('Critical Rating');
  if (cr) notes.push(`Crit rating ${cr.replace(/\s*(any)?\s*critical\b/gi, ' ').replace(/\s+/g, ' ').trim()}`);
  // Icon words after the numbers ("20% Armor Piercing", "120% Damage", "16% OutgoingHealing").
  const clean = (v: string) => v.replace(/\b(armor piercing|damage|outgoing ?healing|incoming ?healing|accuracy|resistance)\b/gi, '').replace(/\s+/g, ' ').trim();
  for (const k of ['Outgoing Boost', 'Outgoing Pierce', 'Outgoing Damage', 'Outgoing Resist', 'Outgoing Accuracy', 'Outgoing Healing', 'Incoming Healing']) {
    const v = all(k).map(clean).filter((x) => x && !/^none$/i.test(x)).join(', ');
    if (v) { notes.push(`${k} ${v}`); skippedSet.add(k.toLowerCase()); }
  }
  add('Pips:', 'Starting Pips');
  const sp = get('Shadow Pips');
  if (sp && num(sp) !== null) notes.push(`Shadow pips: ${num(sp)}`);
  const school = get('School Pips');
  if (school) notes.push(`School pips: ${school.replace(/\s*school pips?\b/gi, '').trim()}`);
  add('Cheats:', 'Cheats');
  add('Stunable:', 'Stunable');
  add('Beguilable:', 'Beguilable');
  if (allies.length) notes.push(`Minions: ${allies.join(', ')}`);
  if (location.length) notes.push(`Location: ${location.join('; ')}`);
  notes.push('From Wizard101 Central');
  enemy.notes = notes.join(' · ');
  if (get('Critical Rating')) skippedSet.add('its critical rating');

  return { enemy, filled, skipped: [...skippedSet] };
}
