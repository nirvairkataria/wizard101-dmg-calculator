import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from 'react';
import { addManualEffect, applyReconcile, damageOn, emptyBattle, newUid, nextRound, refocus, removeEffect, removeFoeFromBattle, setCastDamage, type BattleState, type Ctx, type ReconcileMods } from '../engine/calc';
import { defaultEnemy, defaultPlayer, defaultSettings } from '../engine/defaults';
import { newCharacter, type Character } from '../engine/characters';
import { effectSide } from '../engine/gambit';
import { allCards, copiesLeft, fixLoadout, PILES, pileFor, spend, usedKey, type DeckLoadout, type Pile } from '../engine/deck';
import { HAND_SIZE } from '../engine/draws';
import { SPELLS } from '../data/spells';
import { BUFF_BY_ID } from '../data/buffs';
import { addCards, fixHoldings, setCount, type TcDef, type TcHolding } from '../engine/treasureCards';
import { fixImportedRecipes, fixRecipeUses, mergeRecipes, type TcRecipeUse } from '../engine/tcRecipes';
import { addPlants, buildPlantCatalog, fixGarden, fixPlantDefs, movePlants, updatePlant, visitHouse, type GardenPlant, type PlantDef, type Stage } from '../engine/garden';
import { PLANTS } from '../data/plants';
import type { BuffInstance, BuffPreset, EnemyStats, Foe, GambitDef, PlayerStats, SavedEnemy, School, Settings, SpellDef, SpellPreset, SpellPresetEffect } from '../engine/types';

/** Editable copy of the selected spell (all numbers can be overridden by the user). */
export interface SpellDraft {
  spellId: string | null;
  name: string;
  variant?: string;
  gambit?: GambitDef;
  /** Let the gambit trigger when its condition is met. */
  gambitOn?: boolean;
  school: SpellDef['school'];
  isX: boolean;
  pips: number;
  /** min–max is the card's damage range (equal when fixed); base is the value the calculator uses. */
  hits: { school: SpellDef['school']; min: number; max: number; base: number; all?: boolean; range?: boolean }[];
  dotTotal: number;
  dotRounds: number;
  /** The DoT lands on every enemy (only matters when the spell isn't an AoE). */
  dotAll?: boolean;
  /** The whole spell hits every enemy. */
  aoe?: boolean;
  heal: number;
  hotTotal: number;
  hotRounds: number;
  drainPct: number;
  enchantFlat: number;
}

export interface AppState {
  /** The stats of the character you're playing (a working copy of the active character's). */
  player: PlayerStats;
  /** Your saved wizards. There's always at least one. */
  characters: Character[];
  /** The character whose stats are in use. */
  activeCharacter: string;
  /** Every enemy in the fight. The one in focus is state.battle.focus (see focusedFoe). */
  foes: Foe[];
  /** Enemies left out of AoE spells (e.g. already defeated). */
  aoeSkip: string[];
  settings: Settings;
  battle: BattleState;
  history: BattleState[];
  draft: SpellDraft | null;
  customSpells: SpellDef[];
  savedEnemies: SavedEnemy[];
  buffPresets: BuffPreset[];
  /** Your saved spells that put several buffs/DoTs on at once. */
  spellPresets: SpellPreset[];
  /** Treasure Cards each character holds (by character id). */
  tcInventory: Record<string, TcHolding[]>;
  /** Treasure Cards you added that aren't in the list. */
  customTcs: TcDef[];
  /** Crafting recipes you added that take a Treasure Card. */
  customTcRecipes: TcRecipeUse[];
  /** Recipes read from a Wizard101 Central wiki export (Treasure Cards tab, Import recipes). */
  importedTcRecipes: TcRecipeUse[];
  /** Plants each character is growing (by character id). */
  gardens: Record<string, GardenPlant[]>;
  /** Your own plants, and details you added to plants in the list (matched by name). */
  customPlants: PlantDef[];
  /** Deck loadouts (Deck builder tab). */
  decks: DeckLoadout[];
  /** The loadout shown in the Deck builder. */
  activeDeck: string | null;
  /** The loadout you're fighting with: shown under the calculator, listed first in the searches, counted as you cast. */
  deckInUse: string | null;
  /** Show copies left this fight instead of the whole deck. */
  deckLive: boolean;
  /** Show the draw statistics. */
  deckStats: boolean;
}

export type Action =
  | { type: 'player'; player: PlayerStats }
  /** Play as another character: their stats go into the calculator. */
  | { type: 'selectCharacter'; id: string }
  /** Add or change a character (makes it active when select is set). */
  | { type: 'saveCharacter'; character: Character; select?: boolean }
  | { type: 'deleteCharacter'; id: string }
  | { type: 'enemy'; enemy: EnemyStats }
  | { type: 'addFoe'; copy?: boolean }
  | { type: 'removeFoe'; uid: string }
  | { type: 'clearFoes' }
  | { type: 'focusFoe'; uid: string }
  | { type: 'toggleAoeSkip'; uid: string }
  | { type: 'settings'; settings: Settings }
  | { type: 'draft'; draft: SpellDraft | null }
  | { type: 'battle'; battle: BattleState; snapshot?: boolean }
  /** fromDeck: the buff came out of the deck in use, so a copy is used. */
  | { type: 'addBuff'; buff: BuffInstance; side?: 'you' | 'enemy'; fromDeck?: boolean }
  | { type: 'addEffect'; effect: { kind: 'dot' | 'hot'; on: 'you' | 'enemy'; name: string; school: School; perTick: number; rounds: number } }
  | { type: 'removeEffect'; uid: string }
  | { type: 'reconcile'; castId: string; mods: ReconcileMods }
  /** Cast, then set the damage each target actually took (castId → damage seen in game). */
  | { type: 'castConfirmed'; battle: BattleState; actual: Record<string, number> }
  /** Several buffs (and DoTs/HoTs) at once, in order: one Undo step. */
  | { type: 'addBuffs'; buffs: { buff: BuffInstance; side?: 'you' | 'enemy' }[]; effects?: Omit<SpellPresetEffect, 'copies'>[] }
  | { type: 'saveSpellPreset'; preset: SpellPreset }
  | { type: 'deleteSpellPreset'; id: string }
  /** Add (or with a negative n, use up) Treasure Cards for a character. */
  | { type: 'tcAdd'; character: string; items: { key: string; count: number }[] }
  | { type: 'tcSet'; character: string; key: string; count: number; note?: string }
  | { type: 'tcClear'; character: string }
  | { type: 'saveCustomTc'; tc: TcDef; replaces?: string }
  | { type: 'deleteCustomTc'; key: string }
  | { type: 'addTcRecipe'; use: TcRecipeUse }
  | { type: 'deleteTcRecipe'; id: string }
  | { type: 'importTcRecipes'; uses: TcRecipeUse[] }
  | { type: 'clearImportedTcRecipes' }
  | { type: 'gardenAdd'; character: string; plant: { type: string; count: number; stage: Stage; house?: string; note?: string } }
  /** Move n plants of a row to another stage. */
  | { type: 'gardenMove'; character: string; id: string; n: number; stage: Stage }
  | { type: 'gardenUpdate'; character: string; id: string; patch: { count?: number; house?: string; note?: string; type?: string; likes?: number; since?: number; midVisited?: boolean } }
  /** You visited a house: plants whose time is up grow to the next stage. */
  | { type: 'gardenVisit'; character: string; house: string; now?: number }
  | { type: 'gardenClear'; character: string }
  | { type: 'savePlant'; plant: PlantDef }
  | { type: 'deletePlant'; name: string }
  /** Several DoTs/HoTs by hand at once (one Undo step). */
  | { type: 'addEffects'; effects: { kind: 'dot' | 'hot'; on: 'you' | 'enemy'; name: string; school: School; perTick: number; rounds: number }[] }
  | { type: 'updateBuff'; buff: BuffInstance }
  | { type: 'removeBuff'; uid: string }
  | { type: 'moveBuff'; uid: string; dir: -1 | 1 }
  | { type: 'nextRound' }
  | { type: 'undo' }
  | { type: 'resetBattle' }
  | { type: 'clearBuffs' }
  | { type: 'saveSpell'; spell: SpellDef }
  | { type: 'deleteSpell'; id: string }
  | { type: 'saveEnemy'; enemy: SavedEnemy }
  | { type: 'deleteEnemy'; id: string }
  | { type: 'savePreset'; preset: BuffPreset }
  | { type: 'deletePreset'; id: string }
  | { type: 'applyPreset'; preset: BuffPreset; replace: boolean }
  | { type: 'saveDeck'; deck: DeckLoadout; activate?: boolean }
  | { type: 'deleteDeck'; id: string }
  | { type: 'activeDeck'; id: string | null }
  | { type: 'deckInUse'; id: string | null }
  | { type: 'deckLive'; on: boolean }
  /** Use (or give back, n < 0) copies of a card in the deck in use. */
  | { type: 'spendCard'; pile: Pile; key: string; n: number }
  | { type: 'refillDeck' }
  /** Live draw tracking: cards drawn into your hand (n < 0 takes them back out). */
  | { type: 'deckDraw'; pile: Pile; key: string; n: number }
  /** A card leaves your hand: cast or discarded (used up), or a fizzled Treasure Card (back to the side deck). */
  | { type: 'deckPlay'; pile: Pile; key: string; how: 'cast' | 'discard' | 'fizzle' }
  | { type: 'clearHand' }
  | { type: 'deckStats'; on: boolean };

const KEY = 'w101-dmg-calc:v1';
/** Bump when a default changes in a way saved settings should pick up. */
const DATA_VERSION = 2;

const newFoe = (name = 'Enemy'): Foe => ({ ...defaultEnemy(), name, uid: 'foe-' + newUid() });
/** Fill in any fields an older save is missing. */
const fixFoe = (f: Partial<Foe>, uid: string): Foe => {
  const d = defaultEnemy();
  return { ...d, ...f, uid: f.uid ?? uid, resist: { ...d.resist, ...f.resist }, boost: { ...d.boost, ...f.boost } };
};

export function load(): AppState {
  const first = newFoe();
  const me = newCharacter();
  const base: AppState = {
    player: me.stats, characters: [me], activeCharacter: me.id, foes: [first], aoeSkip: [], settings: defaultSettings(), battle: { ...emptyBattle(), focus: first.uid },
    history: [], draft: null, customSpells: [], savedEnemies: [], buffPresets: [], spellPresets: [], tcInventory: {}, customTcs: [], customTcRecipes: [], importedTcRecipes: [], gardens: {}, customPlants: [], decks: [], activeDeck: null, deckInUse: null, deckLive: false, deckStats: true,
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw);
    // Older saves had one enemy in saved.enemy.
    const foes: Foe[] = Array.isArray(saved.foes) && saved.foes.length
      ? saved.foes.map((f: Partial<Foe>, i: number) => fixFoe(f, `foe-${i + 1}`))
      : [fixFoe(saved.enemy ?? {}, 'foe-1')];
    const { enemy: _old, ...rest } = saved;
    void _old;
    return normalize({
      ...base,
      ...rest,
      foes,
      aoeSkip: saved.aoeSkip ?? [],
      tcInventory: saved.tcInventory && typeof saved.tcInventory === 'object'
        ? Object.fromEntries(Object.entries(saved.tcInventory as Record<string, unknown>).map(([c, l]) => [c, fixHoldings(l)]).filter(([, l]) => (l as TcHolding[]).length))
        : {},
      customTcs: Array.isArray(saved.customTcs) ? saved.customTcs.filter((c: Partial<TcDef>) => c && typeof c.key === 'string' && typeof c.name === 'string').map((c: TcDef) => ({ ...c, kind: 'custom' as const })) : [],
      customTcRecipes: fixRecipeUses(saved.customTcRecipes),
      importedTcRecipes: fixImportedRecipes(saved.importedTcRecipes),
      gardens: saved.gardens && typeof saved.gardens === 'object'
        ? Object.fromEntries(Object.entries(saved.gardens as Record<string, unknown>).map(([c, l]) => [c, fixGarden(l)]).filter(([, l]) => (l as GardenPlant[]).length))
        : {},
      customPlants: fixPlantDefs(saved.customPlants),
      spellPresets: Array.isArray(saved.spellPresets) ? saved.spellPresets.filter((p: Partial<SpellPreset>) => p && typeof p.id === 'string' && Array.isArray(p.buffs)).map((p: SpellPreset) => ({ ...p, effects: Array.isArray(p.effects) ? p.effects : [] })) : [],
      decks: Array.isArray(saved.decks) ? saved.decks.map(fixLoadout) : [],
      player: { ...base.player, ...saved.player, schools: { ...base.player.schools, ...saved.player?.schools } },
      characters: Array.isArray(saved.characters) ? saved.characters.filter((c: Partial<Character>) => c && typeof c.id === 'string').map(fixCharacter) : [],
      activeCharacter: typeof saved.activeCharacter === 'string' ? saved.activeCharacter : '',
      settings: migrateSettings({ ...base.settings, ...saved.settings }, saved.version ?? 1),
      battle: { ...emptyBattle(), ...saved.battle },
      history: [],
    });
  } catch {
    return base;
  }
}

export const deckInUse = (s: Pick<AppState, 'decks' | 'deckInUse'>): DeckLoadout | null => s.decks.find((d) => d.id === s.deckInUse) ?? null;

/** A copy of this card leaves the deck in use (main deck first, then Treasure Cards), if it's in there. */
function spendFromDeck(s: AppState, battle: BattleState, key: string | null | undefined): BattleState {
  const d = deckInUse(s);
  if (!d || !key) return battle;
  // A copy you marked as in your hand is the one cast; otherwise main deck first, then Treasure Cards.
  const inHand = PILES.find((p) => (battle.deckHand?.[usedKey(p, key)] ?? 0) > 0);
  const pile = inHand ?? pileFor(d, battle.deckUsed, key);
  if (!pile) return battle;
  return { ...battle, deckUsed: spend(d, battle.deckUsed, pile, key), deckHand: inHand ? bump(battle.deckHand, usedKey(pile, key), -1) : battle.deckHand };
}

const copiesLeftIn = (d: DeckLoadout, b: BattleState, pile: Pile, key: string) => copiesLeft(d, b.deckUsed, pile, key);

/** A deck card's name for the log. */
function cardName(s: AppState, key: string): string {
  const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  if (kind === 'spell') return [...s.customSpells, ...SPELLS].find((x) => x.id === id)?.name ?? id;
  if (kind === 'buff') return BUFF_BY_ID[id]?.name ?? id;
  const d = deckInUse(s);
  return (d && allCards(d).find((c) => c.key === key)?.name) ?? id;
}

/** Change a count in a key → number map, dropping zeros. */
function bump(m: Record<string, number> | undefined, k: string, n: number, max = Infinity): Record<string, number> {
  const out = { ...(m ?? {}) };
  const v = Math.min(max, Math.max(0, (out[k] ?? 0) + n));
  if (v) out[k] = v; else delete out[k];
  return out;
}

/** The enemy being edited in the Target panel and hit by single-target spells. */
export function focusedFoe(s: Pick<AppState, 'foes' | 'battle'>): Foe {
  return s.foes.find((f) => f.uid === s.battle.focus) ?? s.foes[0];
}

export function fixCharacter(c: Partial<Character>): Character {
  const d = defaultPlayer();
  const st = (c.stats ?? {}) as Partial<PlayerStats>;
  return { id: c.id ?? newCharacter().id, school: c.school ?? null, ...(c.account ? { account: c.account } : {}), stats: { ...d, ...st, schools: { ...d.schools, ...st.schools } } };
}

/** There's always a character, and the active one holds the stats in use (older saves get one from their stats). */
function withCharacters(s: AppState): AppState {
  if (!s.characters?.length) {
    const c = newCharacter({ stats: s.player });
    return { ...s, characters: [c], activeCharacter: c.id };
  }
  if (!s.characters.some((c) => c.id === s.activeCharacter)) return { ...s, activeCharacter: s.characters[0].id, player: s.characters[0].stats };
  return s;
}

/** Keep the enemy list and the battle's focus in step (after undo, removals, new fights). */
function normalize(s0: AppState): AppState {
  const s = withCharacters(s0);
  const foes = s.foes.length ? s.foes : [newFoe()];
  let battle = s.battle;
  if (!battle.focus || !foes.some((f) => f.uid === battle.focus)) {
    // The bubble on screen belongs to the first enemy when a fight starts; otherwise bring that enemy's forward.
    battle = battle.focus ? refocus({ ...battle, focus: undefined }, foes[0].uid) : { ...battle, focus: foes[0].uid };
  }
  // Older saves only kept fight totals: they all belong to the one enemy there was.
  if (!battle.foeDamage) battle = { ...battle, foeDamage: { [battle.focus!]: damageOn(battle, battle.focus!) } };
  return foes === s.foes && battle === s.battle ? s : { ...s, foes, battle };
}

function migrateSettings(s: Settings, from: number): Settings {
  // v2: all charms and wards read newest first; Sharpened Blade / Potent Trap are +10%.
  if (from < 2) return { ...s, charmOrder: 'lifo', wardOrder: 'lifo', enchantBonus: 10 };
  return s;
}

export const ctxOf = (s: AppState): Ctx => ({ player: s.player, enemy: focusedFoe(s), settings: s.settings, foes: s.foes });

/** Which list a buff belongs in. */
export function slotOf(b: Pick<BuffInstance, 'layer' | 'stat' | 'onEnemy'>): 'you' | 'enemy' | 'aura' | 'enemyAura' | 'global' {
  if (b.layer === 'aura') return b.onEnemy ? 'enemyAura' : 'aura';
  if (b.layer === 'global') return 'global';
  if (b.layer === 'charm') return 'you';
  return b.stat === 'healing' ? 'you' : 'enemy';
}

/** Put a buff on its bubble: an aura on whichever side was picked, otherwise its own default side. */
export function placeBuff(b: BattleState, buff: BuffInstance, side?: 'you' | 'enemy'): BattleState {
  const slot = buff.layer === 'aura' && side ? (side === 'enemy' ? 'enemyAura' : 'aura')
    : buff.layer === 'aura' || buff.layer === 'global' ? slotOf(buff) : side ?? slotOf(buff);
  if (slot === 'aura') return { ...b, aura: { ...buff, onEnemy: undefined } };
  if (slot === 'enemyAura') return { ...b, enemyAura: { ...buff, onEnemy: true } };
  if (slot === 'global') return { ...b, global: buff };
  return { ...b, [slot]: [...b[slot], buff] };
}

function withSnapshot(s: AppState, battle: BattleState): AppState {
  return { ...s, battle, history: [...s.history.slice(-49), s.battle] };
}

function mapBuff(battle: BattleState, uid: string, f: (list: BuffInstance[]) => BuffInstance[]): BattleState {
  return {
    ...battle,
    you: battle.you.some((b) => b.uid === uid) ? f(battle.you) : battle.you,
    enemy: battle.enemy.some((b) => b.uid === uid) ? f(battle.enemy) : battle.enemy,
  };
}

/** Copy a preset onto your bubble with fresh ids, after what's there or in place of it. */
export function applyPreset(b: BattleState, p: BuffPreset, replace: boolean): BattleState {
  const fresh = (x: BuffInstance): BuffInstance => ({ ...x, uid: newUid() });
  const buffs = p.buffs.map(fresh);
  return {
    ...b,
    you: replace ? buffs : [...b.you, ...buffs],
    aura: p.aura ? fresh(p.aura) : replace ? null : b.aura,
  };
}

export function reducer(s: AppState, a: Action): AppState {
  return normalize(reduce(s, a));
}

function reduce(s: AppState, a: Action): AppState {
  const b = s.battle;
  switch (a.type) {
    case 'player': return { ...s, player: a.player, characters: s.characters.map((c) => (c.id === s.activeCharacter ? { ...c, stats: a.player } : c)) };
    case 'selectCharacter': {
      const c = s.characters.find((x) => x.id === a.id);
      return c ? { ...s, activeCharacter: c.id, player: c.stats } : s;
    }
    case 'saveCharacter': {
      const i = s.characters.findIndex((c) => c.id === a.character.id);
      const characters = i < 0 ? [...s.characters, a.character] : s.characters.map((c, j) => (j === i ? a.character : c));
      const active = a.select ? a.character.id : s.activeCharacter;
      return { ...s, characters, activeCharacter: active, player: active === a.character.id ? a.character.stats : s.player };
    }
    case 'deleteCharacter': {
      if (s.characters.length <= 1) return s;
      const characters = s.characters.filter((c) => c.id !== a.id);
      return a.id === s.activeCharacter ? { ...s, characters, activeCharacter: characters[0].id, player: characters[0].stats } : { ...s, characters };
    }
    case 'enemy': {
      const f = focusedFoe(s);
      return { ...s, foes: s.foes.map((x) => (x.uid === f.uid ? { ...a.enemy, uid: f.uid } : x)) };
    }
    case 'addFoe': {
      const f = focusedFoe(s);
      const name = (base: string) => {
        let n = 2;
        while (s.foes.some((x) => x.name === `${base} ${n}`)) n++;
        return `${base} ${n}`;
      };
      const foe: Foe = a.copy ? { ...f, uid: newFoe().uid, name: name(f.name.replace(/ \d+$/, '')) } : newFoe(name('Enemy'));
      return { ...s, foes: [...s.foes, foe], battle: refocus(b, foe.uid) };
    }
    case 'removeFoe': {
      if (s.foes.length <= 1) return reduce(s, { type: 'clearFoes' });
      const foes = s.foes.filter((f) => f.uid !== a.uid);
      let battle = removeFoeFromBattle(b, a.uid);
      if (!battle.focus) battle = refocus(battle, foes[0].uid);
      return { ...s, foes, battle, aoeSkip: s.aoeSkip.filter((u) => u !== a.uid) };
    }
    case 'clearFoes': {
      const foe = newFoe();
      const effects = b.effects.filter((e) => effectSide(e) !== 'enemy');
      return { ...s, foes: [foe], aoeSkip: [], battle: { ...b, effects, enemy: [], enemyAura: null, foes: {}, foeDamage: {}, focus: foe.uid } };
    }
    case 'focusFoe': return { ...s, battle: refocus(b, a.uid) };
    case 'toggleAoeSkip': return { ...s, aoeSkip: s.aoeSkip.includes(a.uid) ? s.aoeSkip.filter((u) => u !== a.uid) : [...s.aoeSkip, a.uid] };
    case 'settings': return { ...s, settings: a.settings };
    case 'draft': return { ...s, draft: a.draft };
    // A cast: a copy of the spell leaves the deck in use.
    case 'battle': return a.snapshot === false ? { ...s, battle: a.battle } : withSnapshot(s, spendFromDeck(s, a.battle, s.draft?.spellId && 'spell:' + s.draft.spellId));
    case 'addEffect': return withSnapshot(s, addManualEffect(b, a.effect));
    case 'removeEffect': return withSnapshot(s, removeEffect(b, a.uid));
    case 'reconcile': {
      const rec = b.casts.find((c) => c.id === a.castId);
      const enemy = s.foes.find((f) => f.uid === rec?.foe) ?? focusedFoe(s);
      return withSnapshot(s, applyReconcile(b, a.castId, a.mods, { ...ctxOf(s), enemy }));
    }
    case 'castConfirmed': {
      let nb = a.battle;
      for (const [id, dmg] of Object.entries(a.actual)) nb = setCastDamage(nb, id, dmg);
      return withSnapshot(s, spendFromDeck(s, nb, s.draft?.spellId && 'spell:' + s.draft.spellId));
    }
    case 'addBuff': {
      const nb = a.fromDeck ? spendFromDeck(s, b, a.buff.defId && 'buff:' + a.buff.defId) : b;
      return withSnapshot(s, placeBuff(nb, a.buff, a.side));
    }
    case 'addBuffs': {
      if (!a.buffs.length && !a.effects?.length) return s;
      const withBuffs = a.buffs.reduce((acc, x) => placeBuff(acc, x.buff, x.side), b);
      return withSnapshot(s, (a.effects ?? []).reduce((acc, e) => addManualEffect(acc, e), withBuffs));
    }
    case 'saveSpellPreset': return { ...s, spellPresets: [...s.spellPresets.filter((x) => x.id !== a.preset.id), { ...a.preset, builtIn: undefined }].sort((x, y) => x.name.localeCompare(y.name)) };
    case 'tcAdd': {
      const list = a.items.reduce((l, x) => addCards(l, x.key, x.count), s.tcInventory[a.character] ?? []);
      return { ...s, tcInventory: { ...s.tcInventory, [a.character]: list } };
    }
    case 'tcSet': {
      let list = setCount(s.tcInventory[a.character] ?? [], a.key, a.count);
      if (a.note !== undefined) list = list.map((h) => (h.key === a.key ? { ...h, note: a.note || undefined } : h));
      return { ...s, tcInventory: { ...s.tcInventory, [a.character]: list } };
    }
    case 'gardenAdd': return { ...s, gardens: { ...s.gardens, [a.character]: addPlants(s.gardens[a.character] ?? [], a.plant) } };
    case 'gardenMove': return { ...s, gardens: { ...s.gardens, [a.character]: movePlants(s.gardens[a.character] ?? [], a.id, a.n, a.stage) } };
    case 'gardenUpdate': return { ...s, gardens: { ...s.gardens, [a.character]: updatePlant(s.gardens[a.character] ?? [], a.id, a.patch) } };
    case 'gardenVisit': {
      const catalog = buildPlantCatalog(PLANTS, s.customPlants);
      const defOf = (t: string) => catalog.find((p) => p.name.toLowerCase() === t.trim().toLowerCase());
      return { ...s, gardens: { ...s.gardens, [a.character]: visitHouse(s.gardens[a.character] ?? [], a.house, defOf, a.now) } };
    }
    case 'gardenClear': {
      const { [a.character]: _gone, ...rest } = s.gardens;
      void _gone;
      return { ...s, gardens: rest };
    }
    case 'savePlant': {
      const k = a.plant.name.trim().toLowerCase();
      return { ...s, customPlants: [...s.customPlants.filter((p) => p.name.toLowerCase() !== k), { ...a.plant, name: a.plant.name.trim(), kind: 'custom' as const }].sort((x, y) => x.name.localeCompare(y.name)) };
    }
    case 'deletePlant': return { ...s, customPlants: s.customPlants.filter((p) => p.name.toLowerCase() !== a.name.toLowerCase()) };
    case 'tcClear': {
      const { [a.character]: _gone, ...rest } = s.tcInventory;
      void _gone;
      return { ...s, tcInventory: rest };
    }
    case 'saveCustomTc': {
      const customTcs = [...s.customTcs.filter((c) => c.key !== a.tc.key && c.key !== a.replaces), a.tc].sort((x, y) => x.name.localeCompare(y.name));
      // A renamed card keeps its counts.
      const tcInventory = a.replaces && a.replaces !== a.tc.key
        ? Object.fromEntries(Object.entries(s.tcInventory).map(([c, l]) => [c, l.map((h) => (h.key === a.replaces ? { ...h, key: a.tc.key } : h))]))
        : s.tcInventory;
      return { ...s, customTcs, tcInventory };
    }
    case 'deleteCustomTc': return {
      ...s,
      customTcs: s.customTcs.filter((c) => c.key !== a.key),
      tcInventory: Object.fromEntries(Object.entries(s.tcInventory).map(([c, l]) => [c, l.filter((h) => h.key !== a.key)])),
    };
    case 'addTcRecipe': return { ...s, customTcRecipes: [...s.customTcRecipes, a.use] };
    case 'importTcRecipes': return { ...s, importedTcRecipes: mergeRecipes(s.importedTcRecipes, fixImportedRecipes(a.uses)) };
    case 'clearImportedTcRecipes': return { ...s, importedTcRecipes: [] };
    case 'deleteTcRecipe': return { ...s, customTcRecipes: s.customTcRecipes.filter((u) => u.id !== a.id) };
    case 'deleteSpellPreset': return { ...s, spellPresets: s.spellPresets.filter((x) => x.id !== a.id) };
    case 'addEffects': return a.effects.length ? withSnapshot(s, a.effects.reduce((acc, e) => addManualEffect(acc, e), b)) : s;
    case 'updateBuff': {
      if (b.aura?.uid === a.buff.uid) return { ...s, battle: { ...b, aura: a.buff } };
      if (b.enemyAura?.uid === a.buff.uid) return { ...s, battle: { ...b, enemyAura: a.buff } };
      if (b.global?.uid === a.buff.uid) return { ...s, battle: { ...b, global: a.buff } };
      return { ...s, battle: mapBuff(b, a.buff.uid, (l) => l.map((x) => (x.uid === a.buff.uid ? a.buff : x))) };
    }
    case 'removeBuff': {
      if (b.aura?.uid === a.uid) return withSnapshot(s, { ...b, aura: null });
      if (b.enemyAura?.uid === a.uid) return withSnapshot(s, { ...b, enemyAura: null });
      if (b.global?.uid === a.uid) return withSnapshot(s, { ...b, global: null });
      return withSnapshot(s, mapBuff(b, a.uid, (l) => l.filter((x) => x.uid !== a.uid)));
    }
    case 'moveBuff':
      return { ...s, battle: mapBuff(b, a.uid, (l) => {
        const i = l.findIndex((x) => x.uid === a.uid);
        const j = i + a.dir;
        if (i < 0 || j < 0 || j >= l.length) return l;
        const copy = [...l];
        [copy[i], copy[j]] = [copy[j], copy[i]];
        return copy;
      }) };
    case 'nextRound': return withSnapshot(s, nextRound(b, ctxOf(s)).state);
    case 'undo': {
      if (!s.history.length) return s;
      return { ...s, battle: s.history[s.history.length - 1], history: s.history.slice(0, -1) };
    }
    case 'resetBattle': return withSnapshot(s, { ...emptyBattle(), focus: b.focus });
    case 'clearBuffs': return withSnapshot(s, { ...b, you: [], enemy: [], aura: null, enemyAura: null, global: null, foes: {} });
    case 'saveSpell': return { ...s, customSpells: [...s.customSpells.filter((x) => x.id !== a.spell.id), a.spell] };
    case 'deleteSpell': return { ...s, customSpells: s.customSpells.filter((x) => x.id !== a.id) };
    case 'saveEnemy': return { ...s, savedEnemies: [...s.savedEnemies.filter((x) => x.id !== a.enemy.id), a.enemy].sort((x, y) => x.name.localeCompare(y.name)) };
    case 'deleteEnemy': return { ...s, savedEnemies: s.savedEnemies.filter((x) => x.id !== a.id) };
    case 'saveDeck': {
      const i = s.decks.findIndex((d) => d.id === a.deck.id);
      const decks = i < 0 ? [...s.decks, a.deck] : s.decks.map((d, j) => (j === i ? a.deck : d));
      return { ...s, decks, activeDeck: a.activate || !s.activeDeck ? a.deck.id : s.activeDeck };
    }
    case 'deleteDeck': {
      const decks = s.decks.filter((d) => d.id !== a.id);
      return { ...s, decks, activeDeck: s.activeDeck === a.id ? decks[0]?.id ?? null : s.activeDeck, deckInUse: s.deckInUse === a.id ? null : s.deckInUse };
    }
    case 'activeDeck': return { ...s, activeDeck: a.id };
    case 'deckInUse': return { ...s, deckInUse: a.id };
    case 'deckLive': return { ...s, deckLive: a.on };
    case 'spendCard': {
      const d = deckInUse(s);
      return d ? withSnapshot(s, { ...b, deckUsed: spend(d, b.deckUsed, a.pile, a.key, a.n) }) : s;
    }
    case 'refillDeck': return withSnapshot(s, { ...b, deckUsed: {}, deckHand: {} });
    case 'deckDraw': {
      const d = deckInUse(s);
      if (!d) return s;
      const k = usedKey(a.pile, a.key);
      const have = d[a.pile].find((c) => c.key === a.key)?.count ?? 0;
      const handTotal = Object.values(b.deckHand ?? {}).reduce((n, x) => n + x, 0);
      // Only unseen copies can be drawn, and the hand holds 7.
      const room = a.n > 0 ? Math.min(have - (b.deckUsed?.[k] ?? 0) - (b.deckHand?.[k] ?? 0), HAND_SIZE - handTotal) : a.n;
      const n = a.n > 0 ? Math.min(a.n, room) : a.n;
      return n ? withSnapshot(s, { ...b, deckHand: bump(b.deckHand, k, n) }) : s;
    }
    case 'deckPlay': {
      const d = deckInUse(s);
      if (!d) return s;
      const k = usedKey(a.pile, a.key);
      const name = cardName(s, a.key);
      const fromHand = (b.deckHand?.[k] ?? 0) > 0;
      // A fizzled Treasure Card goes back to the side deck; anything else is used up.
      if (a.how === 'fizzle' && a.pile === 'tc') {
        return fromHand ? withSnapshot(s, { ...b, deckHand: bump(b.deckHand, k, -1), log: [...b.log, { round: b.round, text: `${name} fizzled and went back to the Treasure Cards` }] }) : s;
      }
      if (copiesLeftIn(d, b, a.pile, a.key) <= 0 && !fromHand) return s;
      const verb = a.how === 'discard' ? 'Discarded' : a.how === 'fizzle' ? 'Fizzled (used up)' : 'Cast';
      return withSnapshot(s, {
        ...b,
        deckUsed: spend(d, b.deckUsed, a.pile, a.key),
        deckHand: fromHand ? bump(b.deckHand, k, -1) : b.deckHand,
        log: [...b.log, { round: b.round, text: `${verb} ${name}${a.pile === 'tc' ? ' (TC)' : a.pile === 'item' ? ' (item card)' : ''} from your deck` }],
      });
    }
    case 'clearHand': return withSnapshot(s, { ...b, deckHand: {} });
    case 'deckStats': return { ...s, deckStats: a.on };
    case 'savePreset': return { ...s, buffPresets: [...s.buffPresets.filter((x) => x.id !== a.preset.id), a.preset].sort((x, y) => x.name.localeCompare(y.name)) };
    case 'deletePreset': return { ...s, buffPresets: s.buffPresets.filter((x) => x.id !== a.id) };
    case 'applyPreset': return withSnapshot(s, applyPreset(b, a.preset, a.replace));
  }
}

const Ctx_ = createContext<{ state: AppState; dispatch: Dispatch<Action> } | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);
  useEffect(() => {
    const { history: _h, ...persist } = state;
    void _h;
    try { localStorage.setItem(KEY, JSON.stringify({ ...persist, version: DATA_VERSION })); } catch { /* storage full or disabled */ }
  }, [state]);
  return <Ctx_.Provider value={{ state, dispatch }}>{children}</Ctx_.Provider>;
}

export function useStore() {
  const v = useContext(Ctx_);
  if (!v) throw new Error('useStore outside StoreProvider');
  return v;
}
