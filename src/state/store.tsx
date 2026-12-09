import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from 'react';
import { addManualEffect, applyReconcile, emptyBattle, newUid, nextRound, removeEffect, type BattleState, type Ctx, type ReconcileMods } from '../engine/calc';
import { defaultEnemy, defaultPlayer, defaultSettings } from '../engine/defaults';
import type { BuffInstance, BuffPreset, EnemyStats, GambitDef, PlayerStats, SavedEnemy, School, Settings, SpellDef } from '../engine/types';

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
  hits: { school: SpellDef['school']; min: number; max: number; base: number }[];
  dotTotal: number;
  dotRounds: number;
  heal: number;
  hotTotal: number;
  hotRounds: number;
  drainPct: number;
  enchantFlat: number;
}

export interface AppState {
  player: PlayerStats;
  enemy: EnemyStats;
  settings: Settings;
  battle: BattleState;
  history: BattleState[];
  draft: SpellDraft | null;
  customSpells: SpellDef[];
  savedEnemies: SavedEnemy[];
  buffPresets: BuffPreset[];
}

export type Action =
  | { type: 'player'; player: PlayerStats }
  | { type: 'enemy'; enemy: EnemyStats }
  | { type: 'settings'; settings: Settings }
  | { type: 'draft'; draft: SpellDraft | null }
  | { type: 'battle'; battle: BattleState; snapshot?: boolean }
  | { type: 'addBuff'; buff: BuffInstance; side?: 'you' | 'enemy' }
  | { type: 'addEffect'; effect: { kind: 'dot' | 'hot'; on: 'you' | 'enemy'; name: string; school: School; perTick: number; rounds: number } }
  | { type: 'removeEffect'; uid: string }
  | { type: 'reconcile'; castId: string; mods: ReconcileMods }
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
  | { type: 'applyPreset'; preset: BuffPreset; replace: boolean };

const KEY = 'w101-dmg-calc:v1';
/** Bump when a default changes in a way saved settings should pick up. */
const DATA_VERSION = 2;

function load(): AppState {
  const base: AppState = {
    player: defaultPlayer(), enemy: defaultEnemy(), settings: defaultSettings(), battle: emptyBattle(), history: [], draft: null, customSpells: [], savedEnemies: [], buffPresets: [],
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw);
    return {
      ...base,
      ...saved,
      player: { ...base.player, ...saved.player, schools: { ...base.player.schools, ...saved.player?.schools } },
      enemy: { ...base.enemy, ...saved.enemy, resist: { ...base.enemy.resist, ...saved.enemy?.resist }, boost: { ...base.enemy.boost, ...saved.enemy?.boost } },
      settings: migrateSettings({ ...base.settings, ...saved.settings }, saved.version ?? 1),
      battle: { ...base.battle, ...saved.battle },
      history: [],
    };
  } catch {
    return base;
  }
}

function migrateSettings(s: Settings, from: number): Settings {
  // v2: all charms and wards read newest first; Sharpened Blade / Potent Trap are +10%.
  if (from < 2) return { ...s, charmOrder: 'lifo', wardOrder: 'lifo', enchantBonus: 10 };
  return s;
}

export const ctxOf = (s: AppState): Ctx => ({ player: s.player, enemy: s.enemy, settings: s.settings });

/** Which list a buff belongs in. */
export function slotOf(b: Pick<BuffInstance, 'layer' | 'stat' | 'onEnemy'>): 'you' | 'enemy' | 'aura' | 'enemyAura' | 'global' {
  if (b.layer === 'aura') return b.onEnemy ? 'enemyAura' : 'aura';
  if (b.layer === 'global') return 'global';
  if (b.layer === 'charm') return 'you';
  return b.stat === 'healing' ? 'you' : 'enemy';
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

function reducer(s: AppState, a: Action): AppState {
  const b = s.battle;
  switch (a.type) {
    case 'player': return { ...s, player: a.player };
    case 'enemy': return { ...s, enemy: a.enemy };
    case 'settings': return { ...s, settings: a.settings };
    case 'draft': return { ...s, draft: a.draft };
    case 'battle': return a.snapshot === false ? { ...s, battle: a.battle } : withSnapshot(s, a.battle);
    case 'addEffect': return withSnapshot(s, addManualEffect(b, a.effect));
    case 'removeEffect': return withSnapshot(s, removeEffect(b, a.uid));
    case 'reconcile': return withSnapshot(s, applyReconcile(b, a.castId, a.mods, ctxOf(s)));
    case 'addBuff': {
      // An aura goes on whichever side was picked; otherwise its own default side.
      const slot = a.buff.layer === 'aura' && a.side ? (a.side === 'enemy' ? 'enemyAura' : 'aura')
        : a.buff.layer === 'aura' || a.buff.layer === 'global' ? slotOf(a.buff) : a.side ?? slotOf(a.buff);
      if (slot === 'aura') return withSnapshot(s, { ...b, aura: { ...a.buff, onEnemy: undefined } });
      if (slot === 'enemyAura') return withSnapshot(s, { ...b, enemyAura: { ...a.buff, onEnemy: true } });
      if (slot === 'global') return withSnapshot(s, { ...b, global: a.buff });
      return withSnapshot(s, { ...b, [slot]: [...b[slot], a.buff] });
    }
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
    case 'resetBattle': return withSnapshot(s, emptyBattle());
    case 'clearBuffs': return withSnapshot(s, { ...b, you: [], enemy: [], aura: null, enemyAura: null, global: null });
    case 'saveSpell': return { ...s, customSpells: [...s.customSpells.filter((x) => x.id !== a.spell.id), a.spell] };
    case 'deleteSpell': return { ...s, customSpells: s.customSpells.filter((x) => x.id !== a.id) };
    case 'saveEnemy': return { ...s, savedEnemies: [...s.savedEnemies.filter((x) => x.id !== a.enemy.id), a.enemy].sort((x, y) => x.name.localeCompare(y.name)) };
    case 'deleteEnemy': return { ...s, savedEnemies: s.savedEnemies.filter((x) => x.id !== a.id) };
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
