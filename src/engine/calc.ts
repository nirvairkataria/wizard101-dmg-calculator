import { affectsSchool, readOrder, stackKey } from './stacking';
import { critInfo } from './crit';
import { applyGambit, effectSide, evaluateGambit, type GambitEval } from './gambit';
import type {
  BuffInstance, EnemyStats, GambitDef, LogEntry, PlayerStats, School, Settings, Step, TrackedEffect,
} from './types';

/** Buffs on the board at the moment a cast resolved (after any gambit removals). */
export interface BoardSnapshot {
  you: BuffInstance[];
  enemy: BuffInstance[];
  aura: BuffInstance | null;
  /** The enemy's aura (Attenuate cast on it, or one it cast on itself). */
  enemyAura?: BuffInstance | null;
  global: BuffInstance | null;
}

/** One cast, kept so it can be reconciled later. */
export interface CastRecord {
  id: string;
  round: number;
  name: string;
  /** The input actually resolved (gambit payout already applied). */
  input: CastInput;
  crit: boolean;
  pre: BoardSnapshot;
  damage: number;
  heal: number;
  dotUid?: string;
  hotUid?: string;
  gambitNote?: string;
  reconciled?: string;
}

export interface BattleState {
  round: number;
  /** Your bubble, in cast order (charms on you, plus wards on you such as Infection). */
  you: BuffInstance[];
  /** The enemy's bubble, in cast order (traps, shields, absorbs). */
  enemy: BuffInstance[];
  aura: BuffInstance | null;
  /** The enemy's aura slot (Attenuate on it, or its own aura). */
  enemyAura?: BuffInstance | null;
  global: BuffInstance | null;
  effects: TrackedEffect[];
  log: LogEntry[];
  damageDealt: number;
  healingDone: number;
  /** Damage on the enemy from effects you added by hand (teammates' DoTs). */
  otherDamage: number;
  /** Healing the enemy received from HoTs on it. */
  enemyHealed: number;
  /** Healing you received from HoTs added by hand (teammates' HoTs). */
  otherHealing: number;
  /** Damage you took from DoTs on you. */
  damageTaken: number;
  casts: CastRecord[];
}

export const emptyBattle = (): BattleState => ({
  round: 1, you: [], enemy: [], aura: null, enemyAura: null, global: null, effects: [], log: [], damageDealt: 0, healingDone: 0,
  otherDamage: 0, enemyHealed: 0, otherHealing: 0, damageTaken: 0, casts: [],
});

/** A fully-resolved spell cast, after the UI has applied the user's edits and pip count. */
export interface CastInput {
  name: string;
  school: School;
  hits: { school: School; base: number }[];
  dot?: { total: number; rounds: number };
  heal?: number;
  hot?: { total: number; rounds: number };
  drainPct?: number;
  /** Flat bonus from a damage enchantment (Strong, Giant, Monstrous ...). Added to each hit. */
  enchantFlat: number;
  /** Optional gambit/ramp, evaluated against the board before anything else. */
  gambit?: GambitDef;
}

export interface Ctx {
  player: PlayerStats;
  enemy: EnemyStats;
  settings: Settings;
}

export interface PartResult {
  label: string;
  school: School;
  kind: 'hit' | 'dot' | 'heal' | 'hot' | 'drain';
  steps: Step[];
  /** Final number for instant parts; caster-side total for over-time parts. */
  value: number;
  /** Over-time only: estimated total after the target's resist/boost (no future wards). */
  estimate?: number;
  perTick?: number[];
}

export interface CastResult {
  parts: PartResult[];
  instantDamage: number;
  instantHeal: number;
  dotEstimate: number;
  hotEstimate: number;
  usedYou: Set<string>;
  usedEnemy: Set<string>;
  /** Buffs that matched but were skipped because an identical copy was already used. */
  duplicates: Set<string>;
  /** Gambit evaluation (null when the spell has none). */
  gambit: GambitEval | null;
  /** Buff and effect uids the gambit removes. */
  gambitRemoved: Set<string>;
  record: CastRecord;
  newState: BattleState;
}

// ---------------------------------------------------------------------------------------------

const pct = (v: number) => `${v > 0 ? '+' : ''}${v}%`;

function mul(v: number, factor: number, s: Settings): number {
  const r = v * factor;
  return Math.max(0, s.truncateEachStep ? Math.floor(r + 1e-9) : r);
}

let uidCounter = 0;
export const newUid = () => `${Date.now().toString(36)}-${(uidCounter++).toString(36)}`;

interface Tracker {
  usedYou: Set<string>;
  usedEnemy: Set<string>;
  duplicates: Set<string>;
}

/**
 * Pick the charms that apply to one hit: walk the bubble in read order and take the first copy of
 * every distinct spell (stack key). Later identical copies are left for the next hit.
 */
function selectCharms(list: BuffInstance[], school: School, stat: 'damage' | 'healing', ctx: Ctx, t: Tracker): BuffInstance[] {
  const seen = new Set<string>();
  const out: BuffInstance[] = [];
  for (const b of readOrder(list, ctx.settings.charmOrder)) {
    if (b.layer !== 'charm' || b.stat !== stat || t.usedYou.has(b.uid) || !affectsSchool(b.affects, school)) continue;
    const key = stackKey(b, ctx.settings);
    if (seen.has(key)) { t.duplicates.add(b.uid); continue; }
    seen.add(key);
    t.usedYou.add(b.uid);
    out.push(b);
  }
  return out;
}

/** Your pierce for a school: the stat, plus a pierce aura (Cosmic Charge, Flawless...). */
function pierceFor(school: School, state: BattleState, ctx: Ctx, steps: Step[], value: number): number {
  const base = ctx.player.schools[school].pierce || 0;
  const a = state.aura;
  if (!a || a.stat !== 'pierce' || !affectsSchool(a.affects, school)) return base;
  steps.push({ label: a.name, detail: `+${a.value}% pierce (aura) → ${base + a.value}% total`, value, kind: 'aura' });
  return base + a.value;
}

/** Caster-side modifiers: base -> charms -> aura -> global -> stat -> crit. */
function casterSide(
  base: number, school: School, stat: 'damage' | 'healing', charms: BuffInstance[], state: BattleState, ctx: Ctx, crit: boolean, steps: Step[],
): number {
  const s = ctx.settings;
  let v = base;
  for (const b of charms) {
    v = mul(v, 1 + b.value / 100, s);
    steps.push({ label: b.name, detail: `${pct(b.value)} charm`, value: v, kind: 'charm' });
  }
  if (state.aura && state.aura.stat === stat && affectsSchool(state.aura.affects, school)) {
    v = mul(v, 1 + state.aura.value / 100, s);
    steps.push({ label: state.aura.name, detail: `${pct(state.aura.value)} aura`, value: v, kind: 'aura' });
  }
  if (state.global && state.global.stat === stat && affectsSchool(state.global.affects, school)) {
    v = mul(v, 1 + state.global.value / 100, s);
    steps.push({ label: state.global.name, detail: `${pct(state.global.value)} global`, value: v, kind: 'global' });
  }
  const statPct = stat === 'damage' ? ctx.player.schools[school].damage : ctx.player.outgoingHeal;
  if (statPct) {
    v = mul(v, 1 + statPct / 100, s);
    steps.push({ label: stat === 'damage' ? 'Damage stat' : 'Outgoing healing', detail: pct(statPct), value: v, kind: 'stat' });
  }
  if (crit) {
    const ci = critInfo(ctx, school, stat === 'healing' ? 'healing' : 'damage', state);
    const m = Math.round(ci.multiplier * 1000) / 1000;
    v = mul(v, m, s);
    const why = ci.manualMultiplier ? 'manual' : `crit ${ci.crit} vs block ${ci.block}`;
    steps.push({ label: 'Critical', detail: `×${m.toFixed(3)} (${why})`, value: v, kind: 'crit' });
  }
  return v;
}

/**
 * Target-side damage: wards (traps / shields, with pierce eaten by each shield in turn) ->
 * resist (leftover pierce) -> boost -> absorbs.
 */
function targetSideDamage(
  value: number, school: School, pierce: number, state: BattleState, ctx: Ctx, t: Tracker | null, steps: Step[], useWards = true,
): number {
  const s = ctx.settings;
  let v = value;
  let pierceLeft = Math.max(0, pierce);
  if (useWards && t) {
    const seen = new Set<string>();
    for (const b of readOrder(state.enemy, s.wardOrder)) {
      if (b.layer !== 'ward' || b.stat !== 'damage' || b.flat || t.usedEnemy.has(b.uid) || !affectsSchool(b.affects, school)) continue;
      const key = stackKey(b, s);
      if (seen.has(key)) { t.duplicates.add(b.uid); continue; }
      seen.add(key);
      t.usedEnemy.add(b.uid);
      if (b.value < 0) {
        const pierced = Math.min(pierceLeft, -b.value);
        pierceLeft -= pierced;
        const eff = b.value + pierced;
        v = mul(v, 1 + eff / 100, s);
        steps.push({ label: b.name, detail: pierced ? `${pct(b.value)} shield, ${pierced}% pierced → ${pct(eff)}` : `${pct(b.value)} shield`, value: v, kind: 'ward' });
      } else {
        v = mul(v, 1 + b.value / 100, s);
        steps.push({ label: b.name, detail: `${pct(b.value)} trap`, value: v, kind: 'ward' });
      }
    }
  }
  const ea = state.enemyAura;
  if (ea && ea.stat === 'incoming' && ea.value && affectsSchool(ea.affects, school)) {
    v = mul(v, 1 + ea.value / 100, s);
    steps.push({ label: ea.name, detail: `${pct(ea.value)} damage taken (enemy aura)`, value: v, kind: 'aura' });
  }
  const uniR = ctx.enemy.universalResist || 0;
  const resist = uniR + (ctx.enemy.resist[school] || 0);
  const rsrc = uniR ? ` (${uniR}% universal + ${resist - uniR}% school)` : '';
  if (resist > 0) {
    const pierced = Math.min(pierceLeft, resist);
    pierceLeft -= pierced;
    const eff = resist - pierced;
    v = mul(v, 1 - eff / 100, s);
    steps.push({ label: 'Enemy resist', detail: (pierced ? `${resist}% − ${pierced}% pierce → ${eff}%` : `${resist}%`) + rsrc, value: v, kind: 'resist' });
  } else if (resist < 0) {
    v = mul(v, 1 - resist / 100, s);
    steps.push({ label: 'Enemy negative resist', detail: `${resist}%`, value: v, kind: 'resist' });
  }
  const boost = (ctx.enemy.universalBoost || 0) + (ctx.enemy.boost[school] || 0);
  if (boost) {
    v = mul(v, 1 + boost / 100, s);
    steps.push({ label: 'Enemy boost', detail: pct(boost), value: v, kind: 'resist' });
  }
  if (pierce > 0 && pierceLeft > 0 && pierceLeft < pierce) steps.push({ label: 'Unused pierce', detail: `${pierceLeft}%`, value: v, kind: 'info' });
  if (useWards && t) {
    for (const b of readOrder(state.enemy, s.wardOrder)) {
      if (v <= 0) break;
      if (b.layer !== 'ward' || b.stat !== 'damage' || !b.flat || t.usedEnemy.has(b.uid) || !affectsSchool(b.affects, school)) continue;
      t.usedEnemy.add(b.uid);
      const soaked = Math.min(v, b.value);
      v -= soaked;
      steps.push({ label: b.name, detail: `absorbs ${b.value}`, value: v, kind: 'absorb' });
    }
  }
  return v;
}

/** Healing received: incoming heal stat -> heal wards on you (Infection etc). */
function targetSideHeal(value: number, state: BattleState, ctx: Ctx, t: Tracker | null, steps: Step[], useWards = true): number {
  const s = ctx.settings;
  let v = value;
  if (ctx.player.incomingHeal) {
    v = mul(v, 1 + ctx.player.incomingHeal / 100, s);
    steps.push({ label: 'Incoming healing', detail: pct(ctx.player.incomingHeal), value: v, kind: 'stat' });
  }
  if (useWards && t) {
    const seen = new Set<string>();
    for (const b of readOrder(state.you, s.wardOrder)) {
      if (b.layer !== 'ward' || b.stat !== 'healing' || t.usedYou.has(b.uid)) continue;
      const key = stackKey(b, s);
      if (seen.has(key)) { t.duplicates.add(b.uid); continue; }
      seen.add(key);
      t.usedYou.add(b.uid);
      v = mul(v, 1 + b.value / 100, s);
      steps.push({ label: b.name, detail: `${pct(b.value)} heal ward`, value: v, kind: 'ward' });
    }
  }
  return v;
}

function splitTicks(total: number, rounds: number): number[] {
  const n = Math.max(1, Math.round(rounds));
  return Array.from({ length: n }, () => Math.floor(total / n));
}

// ---------------------------------------------------------------------------------------------

export function resolveCast(state0: BattleState, input0: CastInput, ctx: Ctx, crit: boolean): CastResult {
  // Gambits clear what they count BEFORE buffs and debuffs are applied.
  let state = state0;
  let input: CastInput = { ...input0, gambit: undefined };
  let gambit: GambitEval | null = null;
  if (input0.gambit) {
    gambit = evaluateGambit(state0, input0.gambit, ctx.settings);
    if (gambit.active) {
      const rb = new Set(gambit.removeBuffs);
      const re = new Set(gambit.removeEffects);
      state = { ...state0, you: state0.you.filter((b) => !rb.has(b.uid)), enemy: state0.enemy.filter((b) => !rb.has(b.uid)), effects: state0.effects.filter((e) => !re.has(e.uid)) };
      input = applyGambit(input, input0.gambit, gambit.used);
    }
  }
  const t: Tracker = { usedYou: new Set(), usedEnemy: new Set(), duplicates: new Set() };
  const parts: PartResult[] = [];
  const charmCache = new Map<School, BuffInstance[]>();
  const multiHit = input.hits.length > 1;
  let instantDamage = 0;
  let instantHeal = 0;

  // Instant hits (in order: each one consumes what it uses before the next is resolved).
  input.hits.forEach((h, i) => {
    const steps: Step[] = [];
    const stats = ctx.player.schools[h.school];
    const base = Math.max(0, h.base + input.enchantFlat + (stats.flatDamage || 0));
    if (gambit?.active && i === 0) steps.push({ label: 'Gambit', detail: gambit.summary, value: h.base, kind: 'info' });
    steps.push({ label: 'Base damage', detail: [h.base, input.enchantFlat && `+${input.enchantFlat} enchant`, stats.flatDamage && `+${stats.flatDamage} flat`].filter(Boolean).join(' '), value: base, kind: 'base' });
    const charms = selectCharms(state.you, h.school, 'damage', ctx, t);
    charmCache.set(h.school, multiHit ? [] : charms);
    const caster = casterSide(base, h.school, 'damage', charms, state, ctx, crit, steps);
    const final = targetSideDamage(caster, h.school, pierceFor(h.school, state, ctx, steps, caster), state, ctx, t, steps);
    instantDamage += final;
    parts.push({ label: multiHit ? `${input.name} — hit ${i + 1}` : input.name, school: h.school, kind: 'hit', steps, value: final });
  });

  // Damage over time: caster-side modifiers locked in at cast, target side applied per tick.
  let dotEstimate = 0;
  let dotEffect: TrackedEffect | null = null;
  if (input.dot && input.dot.total > 0) {
    const steps: Step[] = [];
    const school = input.school;
    const base = input.dot.total + (input.hits.length === 0 ? input.enchantFlat : 0);
    steps.push({ label: 'Base over-time damage', detail: `${input.dot.total} over ${input.dot.rounds} rounds`, value: base, kind: 'base' });
    const charms = charmCache.get(school) ?? selectCharms(state.you, school, 'damage', ctx, t);
    const total = casterSide(base, school, 'damage', charms, state, ctx, crit, steps);
    const ticks = splitTicks(total, input.dot.rounds);
    const pierce = pierceFor(school, state, ctx, steps, ticks[0]);
    const estSteps: Step[] = [];
    const perTickEst = targetSideDamage(ticks[0], school, pierce, state, ctx, null, estSteps, false);
    dotEstimate = perTickEst * ticks.length;
    steps.push({ label: 'Per tick (before target)', detail: `${ticks.length} × ${ticks[0]}`, value: ticks[0], kind: 'info' });
    steps.push({ label: 'Est. per tick after resist', detail: 'future traps/shields apply when it ticks', value: perTickEst, kind: 'info' });
    parts.push({ label: `${input.name} — over time`, school, kind: 'dot', steps, value: total, estimate: dotEstimate, perTick: ticks });
    dotEffect = { uid: newUid(), kind: 'dot', on: 'enemy', name: input.name, school, ticks, totalTicks: ticks.length, done: 0, projected: dotEstimate, pierce, crit, castRound: state.round };
  }

  // Healing.
  const healCharmSchool = input.school;
  let healCharms: BuffInstance[] | null = null;
  const getHealCharms = () => (healCharms ??= selectCharms(state.you, healCharmSchool, 'healing', ctx, t));

  if (input.heal && input.heal > 0) {
    const steps: Step[] = [{ label: 'Base heal', value: input.heal, kind: 'base' }];
    const caster = casterSide(input.heal, input.school, 'healing', getHealCharms(), state, ctx, crit, steps);
    const final = targetSideHeal(caster, state, ctx, t, steps);
    instantHeal += final;
    parts.push({ label: `${input.name} — heal`, school: input.school, kind: 'heal', steps, value: final });
  }

  if (input.drainPct && instantDamage > 0) {
    const steps: Step[] = [];
    let v = Math.floor((instantDamage * input.drainPct) / 100);
    steps.push({ label: 'Drain', detail: `${input.drainPct}% of ${Math.floor(instantDamage)} damage`, value: v, kind: 'base' });
    if (ctx.player.outgoingHeal) {
      v = mul(v, 1 + ctx.player.outgoingHeal / 100, ctx.settings);
      steps.push({ label: 'Outgoing healing', detail: pct(ctx.player.outgoingHeal), value: v, kind: 'stat' });
    }
    v = targetSideHeal(v, state, ctx, null, steps, false);
    instantHeal += v;
    parts.push({ label: `${input.name} — drain heal`, school: input.school, kind: 'drain', steps, value: v });
  }

  let hotEstimate = 0;
  let hotEffect: TrackedEffect | null = null;
  if (input.hot && input.hot.total > 0) {
    const steps: Step[] = [{ label: 'Base heal over time', detail: `${input.hot.total} over ${input.hot.rounds} rounds`, value: input.hot.total, kind: 'base' }];
    const total = casterSide(input.hot.total, input.school, 'healing', getHealCharms(), state, ctx, crit, steps);
    const ticks = splitTicks(total, input.hot.rounds);
    const est = targetSideHeal(ticks[0], state, ctx, null, [], false);
    hotEstimate = est * ticks.length;
    steps.push({ label: 'Per tick (before incoming)', detail: `${ticks.length} × ${ticks[0]}`, value: ticks[0], kind: 'info' });
    parts.push({ label: `${input.name} — heal over time`, school: input.school, kind: 'hot', steps, value: total, estimate: hotEstimate, perTick: ticks });
    hotEffect = { uid: newUid(), kind: 'hot', on: 'you', name: input.name, school: input.school, ticks, totalTicks: ticks.length, done: 0, projected: hotEstimate, pierce: 0, crit, castRound: state.round };
  }

  const log: LogEntry[] = [...state.log];
  const critTxt = crit ? ' (critical)' : '';
  if (gambit?.active) log.push({ round: state.round, text: `${input.name} gambit: ${gambit.summary}` });
  if (input.hits.length) log.push({ round: state.round, text: `${input.name}${critTxt} hit for ${fmt(instantDamage)}`, damage: instantDamage });
  if (dotEffect) log.push({ round: state.round, text: `${input.name}${critTxt} DoT applied: ${dotEffect.ticks.length} × ${fmt(dotEffect.ticks[0])} (before target modifiers)` });
  if (instantHeal) log.push({ round: state.round, text: `${input.name}${critTxt} healed ${fmt(instantHeal)}`, heal: instantHeal });
  if (hotEffect) log.push({ round: state.round, text: `${input.name}${critTxt} HoT applied: ${hotEffect.ticks.length} × ${fmt(hotEffect.ticks[0])}` });

  const record: CastRecord = {
    id: newUid(), round: state.round, name: input.name, input, crit,
    pre: { you: state.you, enemy: state.enemy, aura: state.aura, enemyAura: state.enemyAura ?? null, global: state.global },
    damage: instantDamage, heal: instantHeal, dotUid: dotEffect?.uid, hotUid: hotEffect?.uid,
    gambitNote: gambit?.active ? gambit.summary : undefined,
  };

  const newState: BattleState = {
    ...state,
    you: state.you.filter((b) => !t.usedYou.has(b.uid)),
    enemy: state.enemy.filter((b) => !t.usedEnemy.has(b.uid)),
    effects: [...state.effects, ...(dotEffect ? [dotEffect] : []), ...(hotEffect ? [hotEffect] : [])],
    log,
    damageDealt: state.damageDealt + instantDamage,
    healingDone: state.healingDone + instantHeal,
    casts: [...(state.casts ?? []), record],
  };

  const gambitRemoved = new Set([...(gambit?.active ? [...gambit.removeBuffs, ...gambit.removeEffects] : [])]);
  return { parts, instantDamage, instantHeal, dotEstimate, hotEstimate, usedYou: t.usedYou, usedEnemy: t.usedEnemy, duplicates: t.duplicates, gambit, gambitRemoved, record, newState };
}

export interface TickReport {
  effect: string;
  kind: 'dot' | 'hot';
  amount: number;
  steps: Step[];
}

/** Advance one round: tick every DoT/HoT (through the target's current wards), age the aura. */
export function nextRound(state: BattleState, ctx: Ctx): { state: BattleState; ticks: TickReport[] } {
  let enemy = state.enemy;
  let you = state.you;
  const reports: TickReport[] = [];
  const log = [...state.log];
  let damage = 0;
  let healing = 0;
  let otherDamage = 0;
  let enemyHealed = 0;
  let otherHealing = 0;
  let damageTaken = 0;
  const nextRoundNo = state.round + 1;

  const effects: TrackedEffect[] = [];
  for (const e of state.effects) {
    if (!e.ticks.length) continue;
    const [tick, ...rest] = e.ticks;
    const t: Tracker = { usedYou: new Set(), usedEnemy: new Set(), duplicates: new Set() };
    const steps: Step[] = [{ label: 'Tick', value: tick, kind: 'base' }];
    const view: BattleState = { ...state, enemy, you };
    const side = effectSide(e);
    let amount: number;
    if (e.manual || (side === 'you' && e.kind === 'dot') || (side === 'enemy' && e.kind === 'hot')) {
      // Effects added by hand, enemy HoTs and DoTs on you tick for the number entered.
      amount = tick;
    } else if (e.kind === 'dot') {
      amount = targetSideDamage(tick, e.school, e.pierce, view, ctx, t, steps, ctx.settings.dotTicksUseWards);
    } else {
      amount = targetSideHeal(tick, view, ctx, t, steps, ctx.settings.dotTicksUseWards);
    }
    if (e.manual && side === 'enemy' && e.kind === 'dot') otherDamage += amount;
    else if (side === 'enemy' && e.kind === 'dot') damage += amount;
    else if (side === 'enemy') enemyHealed += amount;
    else if (e.kind === 'dot') damageTaken += amount;
    else if (e.manual) otherHealing += amount;
    else healing += amount;
    enemy = enemy.filter((b) => !t.usedEnemy.has(b.uid));
    you = you.filter((b) => !t.usedYou.has(b.uid));
    reports.push({ effect: e.name, kind: e.kind, amount, steps });
    const tickNo = e.totalTicks - rest.length;
    log.push({
      round: nextRoundNo,
      text: `${e.name} ${e.kind === 'dot' ? 'ticked for' : 'healed'} ${fmt(amount)} ${side === 'you' ? 'on you' : 'on the enemy'} (${tickNo}/${e.totalTicks})${e.manual ? ' [manual]' : ''}`,
      ...(e.kind === 'dot' && side === 'enemy' ? { damage: amount } : e.kind === 'hot' && side === 'you' ? { heal: amount } : {}),
    });
    if (rest.length) effects.push({ ...e, ticks: rest, done: e.done + amount });
  }

  const age = (a: BuffInstance | null | undefined, whose: string): BuffInstance | null => {
    if (!a) return null;
    if (a.roundsLeft === undefined) return a;
    const left = a.roundsLeft - 1;
    if (left <= 0) {
      log.push({ round: nextRoundNo, text: `${a.name} wore off${whose}` });
      return null;
    }
    return { ...a, roundsLeft: left };
  };
  const aura = age(state.aura, '');
  const enemyAura = age(state.enemyAura, ' (enemy)');
  log.push({ round: nextRoundNo, text: `— Round ${nextRoundNo} —` });

  return {
    state: {
      ...state, round: nextRoundNo, enemy, you, aura, enemyAura, effects, log,
      damageDealt: state.damageDealt + damage,
      healingDone: state.healingDone + healing,
      otherDamage: (state.otherDamage ?? 0) + otherDamage,
      enemyHealed: (state.enemyHealed ?? 0) + enemyHealed,
      otherHealing: (state.otherHealing ?? 0) + otherHealing,
      damageTaken: (state.damageTaken ?? 0) + damageTaken,
    },
    ticks: reports,
  };
}

export const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 1 }));

// ---------------------------------------------------------------------------------------------
// Manually tracked effects (teammates' DoTs/HoTs, enemy HoTs, DoTs on you).

export function addManualEffect(state: BattleState, e: { kind: 'dot' | 'hot'; on: 'you' | 'enemy'; name: string; school: School; perTick: number; rounds: number }): BattleState {
  const n = Math.max(1, Math.round(e.rounds));
  const effect: TrackedEffect = {
    uid: newUid(), kind: e.kind, on: e.on, manual: true, name: e.name, school: e.school,
    ticks: Array.from({ length: n }, () => e.perTick), totalTicks: n, done: 0, projected: e.perTick * n, pierce: 0, crit: false, castRound: state.round,
  };
  return { ...state, effects: [...state.effects, effect], log: [...state.log, { round: state.round, text: `Added ${e.kind.toUpperCase()} ${e.name} on ${e.on === 'you' ? 'you' : 'the enemy'}: ${n} × ${fmt(e.perTick)}` }] };
}

export function removeEffect(state: BattleState, uid: string): BattleState {
  return { ...state, effects: state.effects.filter((e) => e.uid !== uid) };
}

// ---------------------------------------------------------------------------------------------
// Reconcile: recompute an earlier cast with the board as it really was (e.g. you went second and
// the enemy shielded first), or with the number the game actually showed.

export interface ReconcileMods {
  /** Buff uids (from the cast's snapshot) that were NOT actually there. */
  removeUids: string[];
  /** Buffs that were there but missing from the calculator, appended as the newest. */
  addYou: BuffInstance[];
  addEnemy: BuffInstance[];
  crit: boolean;
  /** Numbers seen in game; override the recomputed values when set. */
  actualDamage?: number | null;
  actualHeal?: number | null;
}

export function reconcileBoard(rec: CastRecord, mods: ReconcileMods): BoardSnapshot {
  const rm = new Set(mods.removeUids);
  return {
    you: [...rec.pre.you.filter((b) => !rm.has(b.uid)), ...mods.addYou],
    enemy: [...rec.pre.enemy.filter((b) => !rm.has(b.uid)), ...mods.addEnemy],
    aura: rec.pre.aura && !rm.has(rec.pre.aura.uid) ? rec.pre.aura : null,
    enemyAura: rec.pre.enemyAura && !rm.has(rec.pre.enemyAura.uid) ? rec.pre.enemyAura : null,
    global: rec.pre.global && !rm.has(rec.pre.global.uid) ? rec.pre.global : null,
  };
}

export function previewReconcile(rec: CastRecord, mods: ReconcileMods, ctx: Ctx): { result: CastResult; damage: number; heal: number } {
  const board = reconcileBoard(rec, mods);
  const temp: BattleState = { ...emptyBattle(), round: rec.round, ...board };
  const result = resolveCast(temp, rec.input, ctx, mods.crit);
  const damage = mods.actualDamage ?? result.instantDamage;
  const heal = mods.actualHeal ?? result.instantHeal;
  return { result, damage, heal };
}

export function applyReconcile(state: BattleState, castId: string, mods: ReconcileMods, ctx: Ctx): BattleState {
  const rec = state.casts.find((c) => c.id === castId);
  if (!rec) return state;
  const { result, damage, heal } = previewReconcile(rec, mods, ctx);
  const dDmg = damage - rec.damage;
  const dHeal = heal - rec.heal;
  const note = `R${rec.round} ${rec.name}: ${fmt(Math.floor(rec.damage))} → ${fmt(Math.floor(damage))}${dHeal ? `, heal ${fmt(Math.floor(rec.heal))} → ${fmt(Math.floor(heal))}` : ''}`;

  // Update DoT/HoT ticks that have not happened yet.
  const dotPart = result.parts.find((p) => p.kind === 'dot');
  const hotPart = result.parts.find((p) => p.kind === 'hot');
  const effects = state.effects.map((e) => {
    const part = e.uid === rec.dotUid ? dotPart : e.uid === rec.hotUid ? hotPart : undefined;
    if (!part?.perTick) return e;
    const perTick = part.perTick[0];
    return { ...e, ticks: e.ticks.map(() => perTick), crit: mods.crit, projected: e.done + perTick * e.ticks.length };
  });

  const updated: CastRecord = {
    ...rec, crit: mods.crit, pre: reconcileBoard(rec, mods), damage, heal,
    reconciled: (rec.reconciled ? rec.reconciled + '; ' : '') + note,
  };
  return {
    ...state,
    effects,
    damageDealt: state.damageDealt + dDmg,
    healingDone: state.healingDone + dHeal,
    casts: state.casts.map((c) => (c.id === castId ? updated : c)),
    log: [...state.log, { round: state.round, text: `Reconciled ${note}`, ...(dDmg ? { damage: dDmg } : {}), ...(dHeal ? { heal: dHeal } : {}) }],
  };
}
