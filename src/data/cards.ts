import type { BuffDef, School, SpellDef } from '../engine/types';
import type { DeckCard } from '../engine/deck';
import type { IconKey } from './icons';
import { BUFFS, CATEGORY_LABEL } from './buffs';
import { SCHOOL_INFO } from './schools';
import { SPELLS } from './spells';

export type CardSchool = School | 'astral' | 'shadow';

/** What a deck card shows: drawn from the spell or buff it stands for. */
export interface CardInfo {
  key: string;
  name: string;
  school: CardSchool;
  /** Unknown for buffs (the list has no pip costs). */
  pips: number | 'X' | null;
  type: string;
  /** Icon for the kind of card (damage, heal, blade, trap, aura ...). */
  typeIcon?: IconKey;
  /** Short text for the card face, e.g. "405–465 Storm", "+35% Storm damage". */
  lines: string[];
  spell?: SpellDef;
  buff?: BuffDef;
  /** Not in the spell list: a card added by name. */
  custom?: boolean;
  /** A saved custom spell that has since been deleted. */
  missing?: boolean;
}

const label = (s: string) => (s in SCHOOL_INFO ? SCHOOL_INFO[s as School].label : s[0].toUpperCase() + s.slice(1));
const range = (min: number, max: number) => (min === max ? `${min}` : `${min}–${max}`);

function spellLines(sp: SpellDef): string[] {
  const per = sp.pips === 'X' ? ' per pip' : '';
  const lines: string[] = [];
  const hits = sp.hits.map((h) => `${range(h.min, h.max)} ${label(h.school)}${h.all ? ' to all' : ''}`);
  if (hits.length) lines.push(hits.join(' + ') + per);
  if (sp.dot) lines.push(`${sp.dot.total} over ${sp.dot.rounds} rounds${sp.dot.all ? ' to all' : ''}${per}`);
  if (sp.heal) lines.push(`Heal ${range(sp.heal.min, sp.heal.max)}${per}`);
  if (sp.hot) lines.push(`Heal ${sp.hot.total} over ${sp.hot.rounds} rounds${per}`);
  if (sp.drainPct) lines.push(`Heals you ${sp.drainPct}% of the damage`);
  if (sp.aoe) lines.push('All enemies');
  return lines;
}

function spellType(sp: SpellDef): string {
  if (!sp.hits.length && !sp.dot) return 'Heal';
  if (sp.drainPct) return 'Steal';
  return sp.aoe ? 'Damage · AoE' : 'Damage';
}

function spellIcon(sp: SpellDef): IconKey {
  if (!sp.hits.length && !sp.dot) return sp.heal || !sp.hot ? 'heal' : 'hot';
  return !sp.hits.length && sp.dot ? 'dot' : 'damage';
}

function buffLines(b: BuffDef): string[] {
  const v = b.flat ? `${b.value}` : `${b.value > 0 ? '+' : ''}${b.value}%`;
  const what = b.affects === 'all' ? '' : b.affects.map(label).join('/') + ' ';
  const stat: Record<BuffDef['stat'], string> = {
    damage: 'damage', healing: 'healing', crit: 'crit', pierce: 'pierce', incoming: 'damage taken', block: 'block', other: '',
  };
  const lines = [`${v} ${what}${b.flat ? 'absorbed' : stat[b.stat]}`.trim()];
  if (b.rounds) lines.push(`${b.rounds} rounds`);
  return lines;
}

const spellKey = (sp: SpellDef) => 'spell:' + sp.id;

export function spellCard(sp: SpellDef): CardInfo {
  return {
    key: spellKey(sp),
    name: sp.variant ? `${sp.name} (${sp.variant})` : sp.name,
    school: sp.school,
    pips: sp.pips,
    type: spellType(sp),
    typeIcon: spellIcon(sp),
    lines: spellLines(sp),
    spell: sp,
    custom: sp.custom,
  };
}

export function buffCard(b: BuffDef): CardInfo {
  return { key: 'buff:' + b.id, name: b.name, school: b.castSchool, pips: null, type: CATEGORY_LABEL[b.category], typeIcon: b.category, lines: buffLines(b), buff: b };
}

/** Placeholder buffs in the buff list that aren't real cards. */
const NOT_CARDS = new Set(['aura-custom', 'enemy-aura-custom', 'heal-boost', 'absorb']);

/** Every card you can put in a deck: your custom spells, the spell list and the buff list. */
export function cardCatalog(customSpells: SpellDef[]): CardInfo[] {
  return [
    ...customSpells.map(spellCard),
    ...SPELLS.map(spellCard),
    ...BUFFS.filter((b) => !NOT_CARDS.has(b.id)).map(buffCard),
  ];
}

/** The card a deck entry stands for. */
export function cardOf(c: DeckCard, byKey: Map<string, CardInfo>): CardInfo {
  const known = byKey.get(c.key);
  if (known) return known;
  return {
    key: c.key,
    name: c.name ?? c.key.replace(/^\w+:/, ''),
    school: c.school ?? 'balance',
    pips: c.pips ?? null,
    type: c.key.startsWith('custom:') ? 'Card' : 'Missing',
    lines: c.key.startsWith('custom:') ? [] : ['No longer in your spells'],
    custom: true,
    missing: !c.key.startsWith('custom:'),
  };
}

const SCHOOL_ORDER: CardSchool[] = ['fire', 'ice', 'storm', 'myth', 'life', 'death', 'balance', 'astral', 'shadow'];

/** Your school first, then the other schools in game order, then by pips and name. */
export function sortCards(cards: CardInfo[], yourSchool: School): CardInfo[] {
  const rank = (s: CardSchool) => (s === yourSchool ? -1 : SCHOOL_ORDER.indexOf(s));
  const pip = (p: CardInfo['pips']) => (p === null ? -1 : p === 'X' ? 99 : p);
  return [...cards].sort((a, b) => rank(a.school) - rank(b.school) || pip(a.pips) - pip(b.pips) || a.name.localeCompare(b.name));
}
