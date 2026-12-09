/*
 * Icon sources, tried in order:
 *  1. a file bundled in public/icons/<key>.png (listed in LOCAL_ICONS): school, stat and blade icons;
 *  2. the Wizard101 Central wiki (Special:FilePath redirects to the image by file name);
 *  3. a built-in glyph, so a missing or blocked image never breaks the UI.
 *
 * The wiki file names below follow the wiki's "(Icon) Name.png" convention but have not all been
 * verified. To fix or add one, put the correct file name here, or drop a PNG into public/icons/
 * and add its key to LOCAL_ICONS.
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

/**
 * Keys that reuse another key's file: astral spells (auras such as Vengeance) are Star school,
 * and "universal" (all schools) uses the Global swirl.
 */
const ALIAS: Partial<Record<IconKey, IconKey>> = { astral: 'star', universal: 'global' };

const WIKI = 'https://wiki.wizard101central.com/wiki/Special:FilePath/';

export const WIKI_FILE: Partial<Record<IconKey, string>> = {
  fire: '(Icon) Fire.png',
  ice: '(Icon) Ice.png',
  storm: '(Icon) Storm.png',
  myth: '(Icon) Myth.png',
  life: '(Icon) Life.png',
  death: '(Icon) Death.png',
  balance: '(Icon) Balance.png',
  astral: '(Icon) Astral.png',
  shadow: '(Icon) Shadow.png',
  trap: '(Icon) Trap.png',
  shield: '(Icon) Shield.png',
  weakness: '(Icon) Weakness.png',
  aura: '(Icon) Aura.png',
  global: '(Icon) Global.png',
  damage: '(Icon) Damage.png',
  critical: '(Icon) Critical.png',
  pierce: '(Icon) Pierce.png',
  resist: '(Icon) Resist.png',
  heal: '(Icon) Heal.png',
  incoming: '(Icon) Incoming.png',
  outgoing: '(Icon) Outgoing.png',
  pip: '(Icon) Pip.png',
  health: '(Icon) Health.png',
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
  const wiki = WIKI_FILE[key];
  if (wiki) urls.push(WIKI + encodeURIComponent(wiki.replace(/ /g, '_')));
  return urls;
}
