import { affectsSchool, readOrder, stackKey } from './stacking';
import { critInfo } from './crit';
import type {
  BuffInstance, EnemyStats, LogEntry, PlayerStats, School, Settings, Step, TrackedEffect,
} from './types';

export interface BattleState {
  round: number;
  /** Your bubble, in cast order (charms on you, plus wards on you such as Infection). */
  you: BuffInstance[];
  /** The enemy's bubble, in cast order (traps, shields, absorbs). */
  enemy: BuffInstance[];
  aura: BuffInstance | null;
  global: BuffInstance | null;
  effects: TrackedEffect[];
  log: LogEntry[];
  damageDealt: number;
  healingDone: number;
}

export const emptyBattle = (): BattleState => ({
  round: 1, you: [], enemy: [], aura: null, global: null, effects: [], log: [], damageDealt: 0, healingDone: 0,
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
  const resist = ctx.enemy.resist[school] || 0;
  if (resist > 0) {
    const pierced = Math.min(pierceLeft, resist);
    pierceLeft -= pierced;
    const eff = resist - pierced;
    v = mul(v, 1 - eff / 100, s);
    steps.push({ label: 'Enemy resist', detail: pierced ? `${resist}% − ${pierced}% pierce → ${eff}%` : `${resist}%`, value: v, kind: 'resist' });
  } else if (resist < 0) {
    v = mul(v, 1 - resist / 100, s);
    steps.push({ label: 'Enemy negative resist', detail: `${resist}%`, value: v, kind: 'resist' });
  }
  const boost = ctx.enemy.boost[school] || 0;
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

export function resolveCast(state: BattleState, input: CastInput, ctx: Ctx, crit: boolean): CastResult {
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
    steps.push({ label: 'Base damage', detail: [h.base, input.enchantFlat && `+${input.enchantFlat} enchant`, stats.flatDamage && `+${stats.flatDamage} flat`].filter(Boolean).join(' '), value: base, kind: 'base' });
    const charms = selectCharms(state.you, h.school, 'damage', ctx, t);
    charmCache.set(h.school, multiHit ? [] : charms);
    const caster = casterSide(base, h.school, 'damage', charms, state, ctx, crit, steps);
    const final = targetSideDamage(caster, h.school, stats.pierce, state, ctx, t, steps);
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
    const pierce = ctx.player.schools[school].pierce;
    const estSteps: Step[] = [];
    const perTickEst = targetSideDamage(ticks[0], school, pierce, state, ctx, null, estSteps, false);
    dotEstimate = perTickEst * ticks.length;
    steps.push({ label: 'Per tick (before target)', detail: `${ticks.length} × ${ticks[0]}`, value: ticks[0], kind: 'info' });
    steps.push({ label: 'Est. per tick after resist', detail: 'future traps/shields apply when it ticks', value: perTickEst, kind: 'info' });
    parts.push({ label: `${input.name} — over time`, school, kind: 'dot', steps, value: total, estimate: dotEstimate, perTick: ticks });
    dotEffect = { uid: newUid(), kind: 'dot', name: input.name, school, ticks, totalTicks: ticks.length, done: 0, projected: dotEstimate, pierce, crit, castRound: state.round };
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
    hotEffect = { uid: newUid(), kind: 'hot', name: input.name, school: input.school, ticks, totalTicks: ticks.length, done: 0, projected: hotEstimate, pierce: 0, crit, castRound: state.round };
  }

  const log: LogEntry[] = [...state.log];
  const critTxt = crit ? ' (critical)' : '';
  if (input.hits.length) log.push({ round: state.round, text: `${input.name}${critTxt} hit for ${fmt(instantDamage)}`, damage: instantDamage });
  if (dotEffect) log.push({ round: state.round, text: `${input.name}${critTxt} DoT applied: ${dotEffect.ticks.length} × ${fmt(dotEffect.ticks[0])} (before target modifiers)` });
  if (instantHeal) log.push({ round: state.round, text: `${input.name}${critTxt} healed ${fmt(instantHeal)}`, heal: instantHeal });
  if (hotEffect) log.push({ round: state.round, text: `${input.name}${critTxt} HoT applied: ${hotEffect.ticks.length} × ${fmt(hotEffect.ticks[0])}` });

  const newState: BattleState = {
    ...state,
    you: state.you.filter((b) => !t.usedYou.has(b.uid)),
    enemy: state.enemy.filter((b) => !t.usedEnemy.has(b.uid)),
    effects: [...state.effects, ...(dotEffect ? [dotEffect] : []), ...(hotEffect ? [hotEffect] : [])],
    log,
    damageDealt: state.damageDealt + instantDamage,
    healingDone: state.healingDone + instantHeal,
  };

  return { parts, instantDamage, instantHeal, dotEstimate, hotEstimate, usedYou: t.usedYou, usedEnemy: t.usedEnemy, duplicates: t.duplicates, newState };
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
  const nextRoundNo = state.round + 1;

  const effects: TrackedEffect[] = [];
  for (const e of state.effects) {
    if (!e.ticks.length) continue;
    const [tick, ...rest] = e.ticks;
    const t: Tracker = { usedYou: new Set(), usedEnemy: new Set(), duplicates: new Set() };
    const steps: Step[] = [{ label: 'Tick', value: tick, kind: 'base' }];
    const view: BattleState = { ...state, enemy, you };
    let amount: number;
    if (e.kind === 'dot') {
      amount = targetSideDamage(tick, e.school, e.pierce, view, ctx, t, steps, ctx.settings.dotTicksUseWards);
      damage += amount;
    } else {
      amount = targetSideHeal(tick, view, ctx, t, steps, ctx.settings.dotTicksUseWards);
      healing += amount;
    }
    enemy = enemy.filter((b) => !t.usedEnemy.has(b.uid));
    you = you.filter((b) => !t.usedYou.has(b.uid));
    reports.push({ effect: e.name, kind: e.kind, amount, steps });
    const tickNo = e.totalTicks - rest.length;
    log.push({
      round: nextRoundNo,
      text: `${e.name} ${e.kind === 'dot' ? 'ticked for' : 'healed'} ${fmt(amount)} (${tickNo}/${e.totalTicks})`,
      ...(e.kind === 'dot' ? { damage: amount } : { heal: amount }),
    });
    if (rest.length) effects.push({ ...e, ticks: rest, done: e.done + amount });
  }

  let aura = state.aura;
  if (aura && aura.roundsLeft !== undefined) {
    const left = aura.roundsLeft - 1;
    if (left <= 0) {
      log.push({ round: nextRoundNo, text: `${aura.name} wore off` });
      aura = null;
    } else aura = { ...aura, roundsLeft: left };
  }
  log.push({ round: nextRoundNo, text: `— Round ${nextRoundNo} —` });

  return {
    state: { ...state, round: nextRoundNo, enemy, you, aura, effects, log, damageDealt: state.damageDealt + damage, healingDone: state.healingDone + healing },
    ticks: reports,
  };
}

export const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 1 }));
