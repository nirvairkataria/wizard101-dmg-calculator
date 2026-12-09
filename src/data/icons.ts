/*
 * Every icon is a file bundled in public/icons/<key>.png (listed in LOCAL_ICONS). Keys without
 * their own file borrow the closest one through ALIAS. The glyphs are only a safety net in case an
 * image fails to load. To add a picture, drop a PNG into public/icons/, add its key to LOCAL_ICONS
 * and remove its ALIAS entry.
 */

export type IconKey =
  | 'fire' | 'ice' | 'storm' | 'myth' | 'life' | 'death' | 'balance' | 'astral' | 'shadow'
  | 'star' | 'sun' | 'moon' | 'universal'
  | 'blade' | 'trap' | 'shield' | 'weakness' | 'absorb' | 'aura' | 'global' | 'heal-boost' | 'heal-debuff'
  | 'damage' | 'critical' | 'pierce' | 'resist' | 'heal' | 'incoming' | 'outgoing' | 'pip' | 'health' | 'dot' | 'hot' | 'flat' | 'flat-resist' | 'block';

export const LOCAL_ICONS = new Set<IconKey>([
  'blade',
  'fire', 'ice', 'storm', 'myth', 'life', 'death', 'balance', 'shadow',
  'star', 'sun', 'moon', 'global',
  'damage', 'pierce', 'aura', 'health', 'resist', 'flat', 'flat-resist', 'critical', 'block',
  'incoming', 'outgoing', 'pip', 'dot', 'hot', 'trap', 'weakness', 'absorb',
]);

/** Keys that reuse another key's file. */
const ALIAS: Partial<Record<IconKey, IconKey>> = {
  astral: 'star', // auras such as Vengeance are Star school
  universal: 'global', // "all schools"
  heal: 'health',
  shield: 'resist',
  'heal-boost': 'outgoing', // Guiding Light: a charm on your outgoing heals
  'heal-debuff': 'incoming', // Infection: a ward on the healing you receive
};

export const GLYPH: Record<IconKey, string> = {
  fire: '🔥', ice: '❄', storm: '⚡', myth: '⬢', life: '❦', death: '☠', balance: '⚖', astral: '✦', shadow: '◐',
  star: '★', sun: '☀', moon: '☾', universal: '◌',
  blade: '⚔', trap: '✹', shield: '⛨', weakness: '↓', absorb: '▣', aura: '◎', global: '◍', 'heal-boost': '✚', 'heal-debuff': '✖',
  damage: '✦', critical: '✷', pierce: '➶', resist: '⛉', heal: '✚', incoming: '⇲', outgoing: '⇱', pip: '●', health: '♥', dot: '☄', hot: '❀', flat: '+', 'flat-resist': '⊖', block: '⛊',
};

export function iconUrls(name: IconKey): string[] {
  const key = ALIAS[name] ?? name;
  const urls: string[] = [];
  if (LOCAL_ICONS.has(key)) urls.push(`${import.meta.env.BASE_URL}icons/${key}.png`);
  return urls;
}
