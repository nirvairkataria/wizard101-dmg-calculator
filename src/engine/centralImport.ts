import type { TcRecipeUse } from './tcRecipes';

/*
 * Reads a MediaWiki "Special:Export" file of Wizard101 Central wiki recipe pages and finds every
 * recipe that takes a Treasure Card.
 *
 * The recipe pages use an infobox template whose field names we can't check from here, so this reads
 * the common layouts:
 *   | reagent1 = Ninja Pigs  | reagent1num = 10 | reagent1type = Treasure Card    (name, count, type fields)
 *   | reagentnum1 = 10                                                            (count field before the number)
 *   | tc1 = Ninja Pigs | tc1num = 10   or   | treasurecard1 = ...                  (a Treasure Card field family)
 *   | reagent1 = [[TreasureCard:Ninja Pigs|Ninja Pigs]]                           (a TreasureCard: link)
 *   | reagent1 = 10 Ninja Pigs Treasure Card   or  Ninja Pigs (TC) x10             (all in one value)
 *   {{Reagent|Ninja Pigs|10|TreasureCard}}                                        (a template per ingredient)
 * A plain ingredient name that is a Treasure Card the tracker knows also counts, but only when the
 * recipe gives no type for its ingredients (these are marked `guess`).
 */

export interface CentralImport {
  uses: (TcRecipeUse & { guess?: boolean })[];
  pages: number;
  recipePages: number;
  /** Recipe pages where some ingredients were read. */
  parsed: number;
}

const decode = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&');

/** Split a template body on top-level "|" (not inside [[ ]] or {{ }}). */
function splitTop(body: string): string[] {
  const out: string[] = [];
  let depthL = 0, depthT = 0, cur = '';
  for (let i = 0; i < body.length; i++) {
    const two = body.slice(i, i + 2);
    if (two === '[[') { depthL++; cur += two; i++; continue; }
    if (two === ']]') { depthL = Math.max(0, depthL - 1); cur += two; i++; continue; }
    if (two === '{{') { depthT++; cur += two; i++; continue; }
    if (two === '}}') { depthT = Math.max(0, depthT - 1); cur += two; i++; continue; }
    if (body[i] === '|' && !depthL && !depthT) { out.push(cur); cur = ''; continue; }
    cur += body[i];
  }
  out.push(cur);
  return out;
}

/** Bodies of every top-level {{...}} template in the text. */
function templates(text: string): { name: string; parts: string[] }[] {
  const out: { name: string; parts: string[] }[] = [];
  let i = 0;
  while ((i = text.indexOf('{{', i)) !== -1) {
    let depth = 0, j = i;
    for (; j < text.length - 1; j++) {
      if (text.startsWith('{{', j)) { depth++; j++; } else if (text.startsWith('}}', j)) { depth--; j++; if (!depth) break; }
    }
    const parts = splitTop(text.slice(i + 2, j - 1));
    out.push({ name: parts[0].trim(), parts: parts.slice(1) });
    i = j + 1;
  }
  return out;
}

const TC_TYPE = /treasure\s*card|^tcs?$|^treasurecard$/i;
const TC_FAMILY = /(^|_)(tc|treasurecard|treasure_?card|card)s?$/i;

/** Name and whether a value marks itself as a Treasure Card ("[[TreasureCard:X|X]]", "X Treasure Card", "X (TC)"). */
function readName(v: string): { name: string; tc: boolean; count?: number } {
  let s = v.trim(), tc = false, count: number | undefined;
  const link = s.match(/\[\[\s*(TreasureCard|Treasure Card)\s*:\s*([^|\]]+)(?:\|[^\]]*)?\]\]/i);
  if (link) { s = s.replace(link[0], link[2]); tc = true; }
  s = s.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').replace(/<[^>]+>/g, '').replace(/'''?/g, '').trim();
  const lead = s.match(/^(\d+)\s*[x×]?\s+(.+)$/i);
  if (lead) { count = Number(lead[1]); s = lead[2]; }
  const trail = s.match(/^(.+?)\s*(?:[x×]\s*(\d+)|\((\d+)\))$/i);
  if (trail) { count = Number(trail[2] ?? trail[3]); s = trail[1]; }
  if (/\s*(\(\s*(treasure\s*card|tc)\s*\)|\s(treasure\s*cards?|tcs?))$/i.test(s)) { tc = true; s = s.replace(/\s*(\(\s*(treasure\s*card|tc)\s*\)|\s(treasure\s*cards?|tcs?))$/i, ''); }
  s = s.replace(/^(TreasureCard|Treasure Card|Reagent|Item)\s*:\s*/i, (m) => { if (/treasure/i.test(m)) tc = true; return ''; });
  return { name: s.trim(), tc, ...(count ? { count } : {}) };
}

/** Read one recipe page's Treasure Card ingredients. */
export function recipeCards(text: string, isKnownTc: (name: string) => boolean): { card: string; count?: number; guess?: boolean }[] | null {
  const tpls = templates(text);
  const box = tpls.find((t) => /recipe/i.test(t.name)) ?? tpls[0];
  const out = new Map<string, { card: string; count?: number; guess?: boolean }>();
  const put = (card: string, count: number | undefined, guess: boolean) => {
    if (!card || /^\d+$/.test(card)) return;
    const k = card.toLowerCase();
    const old = out.get(k);
    if (!old || (old.guess && !guess)) out.set(k, { card, ...(count ? { count } : {}), ...(guess ? { guess } : {}) });
  };
  let read = false;

  // Per-ingredient templates, e.g. {{Reagent|Name|10|TreasureCard}}
  for (const t of tpls) {
    if (t === box || !/reagent|ingredient|tc|card/i.test(t.name)) continue;
    const vals = t.parts.map((p) => p.replace(/^[^=]*=/, (m) => (/^\s*\w+\s*=/.test(m) ? '' : m)).trim());
    const name = vals.find((v) => v && !/^\d+$/.test(v) && !TC_TYPE.test(v));
    const num = vals.find((v) => /^\d+$/.test(v));
    if (!name) continue;
    read = true;
    const r = readName(name);
    if (r.tc || /tc|card/i.test(t.name) || vals.some((v) => TC_TYPE.test(v))) put(r.name, num ? Number(num) : r.count, false);
  }

  if (box) {
    const fields = new Map<string, string>();
    for (const p of box.parts) {
      const m = p.match(/^\s*([^=]+?)\s*=\s*([\s\S]*)$/);
      if (m) fields.set(m[1].trim().toLowerCase().replace(/\s+/g, '_'), m[2].trim());
    }
    // Group numbered fields: reagent1, reagent1num, reagentnum1, reagent1_type ... by (family, index)
    const groups = new Map<string, { family: string; name?: string; count?: number; type?: string }>();
    let hasTypes = false;
    for (const [key, val] of fields) {
      const m = key.match(/^([a-z_]*?)_?(\d+)_?([a-z_]*)$/);
      if (!m || !val) continue;
      let [, pre, idx, suf] = m;
      let role: 'name' | 'count' | 'type' = 'name';
      const roleOf = (s: string) => (/^(num|number|qty|quantity|amount|amt|count|n)$/.test(s) ? 'count' : /^(type|kind|cat|category)$/.test(s) ? 'type' : null);
      const sufRole = roleOf(suf.replace(/^_/, ''));
      const preMatch = pre.match(/^(.*?)_?(num|number|qty|quantity|amount|amt|count|type|kind)$/);
      if (sufRole) role = sufRole;
      else if (suf) continue; // something else, e.g. reagent1image
      else if (preMatch && preMatch[1]) { role = roleOf(preMatch[2])!; pre = preMatch[1]; }
      const g = groups.get(pre + '#' + idx) ?? { family: pre };
      if (role === 'name') g.name = val;
      else if (role === 'count') g.count = Number(val.replace(/[^\d]/g, '')) || undefined;
      else { g.type = val; hasTypes = true; }
      groups.set(pre + '#' + idx, g);
    }
    for (const g of groups.values()) {
      if (!g.name || /^(item|items|vendor|vendors|station|created|result|image|world|cost|price)$/.test(g.family)) continue;
      const r = readName(g.name);
      if (!r.name) continue;
      read = true;
      const count = g.count ?? r.count;
      if (r.tc || (g.type && TC_TYPE.test(g.type)) || TC_FAMILY.test(g.family)) put(r.name, count, false);
      else if (!hasTypes && !g.type && isKnownTc(r.name)) put(r.name, count, true);
    }
  }

  // Loose lines in the page body: "* 10 Ninja Pigs Treasure Card", "[[TreasureCard:Ninja Pigs]] x10"
  for (const line of text.split('\n')) {
    if (!/treasure\s*card|\btcs?\b/i.test(line) || line.trim().startsWith('|') || /\{\{/.test(line)) continue;
    const s = line.replace(/^[*#:;\s]+/, '');
    const r = readName(s);
    if (r.tc && r.name.length < 60) { read = true; put(r.name, r.count, false); }
  }
  return read ? [...out.values()] : null;
}

/** Read a Special:Export XML file. */
export function parseCentralExport(xml: string, isKnownTc: (name: string) => boolean): CentralImport {
  const res: CentralImport = { uses: [], pages: 0, recipePages: 0, parsed: 0 };
  const re = /<page>([\s\S]*?)<\/page>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    res.pages++;
    const title = decode((m[1].match(/<title>([\s\S]*?)<\/title>/) ?? [])[1] ?? '').trim();
    const text = decode((m[1].match(/<text[^>]*>([\s\S]*?)<\/text>/) ?? [])[1] ?? '');
    if (!/^Recipe:/i.test(title) && !/\{\{\s*Recipe/i.test(text)) continue;
    res.recipePages++;
    const cards = recipeCards(text, isKnownTc);
    if (!cards) continue;
    res.parsed++;
    const recipe = title.replace(/^Recipe:\s*/i, '');
    const station = (text.match(/\|\s*station\s*=\s*([^|\n}]+)/i) ?? [])[1]?.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').trim();
    for (const c of cards) {
      res.uses.push({
        card: c.card, recipe, kind: station ? stationKind(station) : 'Recipe',
        ...(c.count ? { count: c.count } : {}),
        source: 'https://wiki.wizard101central.com/wiki/' + encodeURIComponent(title.replace(/ /g, '_')).replace(/%3A/g, ':'),
        ...(c.guess ? { guess: true, note: 'read from a plain ingredient name' } : {}),
      });
    }
  }
  return res;
}

function stationKind(s: string): string {
  if (/card/i.test(s)) return 'Treasure Card / Spell';
  if (/equip|gear/i.test(s)) return 'Gear';
  if (/hous|furniture/i.test(s)) return 'Housing';
  if (/jewel/i.test(s)) return 'Jewel';
  if (/snack|pet/i.test(s)) return 'Snack';
  return s.replace(/\s*crafting station$/i, '') || 'Recipe';
}
