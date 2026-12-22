import { useState } from 'react';
import { fmt } from '../engine/calc';
import { effectSide } from '../engine/gambit';
import { SCHOOL_INFO } from '../data/schools';
import type { School, TrackedEffect } from '../engine/types';
import { focusedFoe, useStore } from '../state/store';
import { Icon } from './Icon';
import { Num, SchoolSelect } from './common';

/** Big "rounds left" counter with one dot per tick (filled = still to come). */
function RoundsLeft({ left, total }: { left: number; total: number }) {
  return (
    <div className={'rounds-left' + (left <= 1 ? ' last' : '')} title={`${left} of ${total} ticks left`}>
      <span className="rl-num">{left}</span>
      <span className="rl-label">{left === 1 ? 'round left' : 'rounds left'}</span>
      <span className="rl-dots">{Array.from({ length: total }, (_, i) => <i key={i} className={i < total - left ? 'done' : ''} />)}</span>
    </div>
  );
}

function EffectCard({ e, removing }: { e: TrackedEffect; removing: boolean }) {
  const { dispatch } = useStore();
  const side = effectSide(e);
  const raw = e.manual || (side === 'enemy' && e.kind === 'hot') || (side === 'you' && e.kind === 'dot');
  return (
    <li className={`effect-card kind-${e.kind}` + (removing ? ' removing' : '')} style={{ ['--c' as string]: SCHOOL_INFO[e.school].color }}>
      <RoundsLeft left={e.ticks.length} total={e.totalTicks} />
      <div className="ef-main">
        <div className="ef-title">
          <Icon name={e.kind} size={18} /> <b>{side === 'enemy' ? e.name.replace(/ → .*$/, '') : e.name}</b>
          {e.crit && <span className="badge badge-crit">crit</span>}
          {e.manual && <span className="badge">by hand</span>}
          {removing && <span className="badge badge-gambit">gambit removes</span>}
        </div>
        <div className="ef-stats">
          <span>Next tick <b>{fmt(e.ticks[0] ?? 0)}</b>{!raw && <span className="hint"> {side === 'enemy' ? 'before its resist' : 'before incoming healing'}</span>}</span>
          <span>Done <b>{fmt(Math.floor(e.done))}</b></span>
          <span title="Estimated at cast time from resist and pierce; traps and shields change it">Est. total <b>{fmt(Math.floor(e.projected))}</b></span>
          <span className="hint">since round {e.castRound}</span>
        </div>
      </div>
      <button className="mini danger" title="Remove (e.g. it was cleansed)" onClick={() => dispatch({ type: 'removeEffect', uid: e.uid })}>✕</button>
    </li>
  );
}

interface EffectRow { key: number; kind: 'dot' | 'hot'; name: string; school: School; perTick: number; rounds: number; copies: number }

let rowSeq = 0;

/** Add one or several DoTs/HoTs at once (e.g. a spell that puts two DoTs on). They all tick each round. */
function AddEffectForm({ on, onDone }: { on: 'you' | 'enemy'; onDone: () => void }) {
  const { dispatch } = useStore();
  const blank = (): EffectRow => ({ key: ++rowSeq, kind: on === 'you' ? 'hot' : 'dot', name: '', school: on === 'you' ? 'life' : 'fire', perTick: 100, rounds: 3, copies: 1 });
  const [rows, setRows] = useState<EffectRow[]>(() => [blank()]);
  const edit = (key: number, p: Partial<EffectRow>) => setRows((l) => l.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const total = rows.reduce((n, r) => n + r.copies, 0);
  const perRound = (kind: 'dot' | 'hot') => rows.filter((r) => r.kind === kind).reduce((n, r) => n + r.perTick * r.copies, 0);
  const add = () => {
    const effects = rows.flatMap((r) => Array.from({ length: r.copies }, () => ({
      kind: r.kind, on, school: r.school, perTick: r.perTick, rounds: r.rounds,
      name: r.name.trim() || (r.kind === 'hot' ? 'Heal over time' : 'Damage over time'),
    })));
    dispatch({ type: 'addEffects', effects });
    onDone();
  };
  return (
    <div className="add-effect">
      {rows.map((r) => (
        <div key={r.key} className="row gap wrap add-effect-row">
          <select value={r.kind} onChange={(e) => edit(r.key, { kind: e.target.value as 'dot' | 'hot' })} aria-label="Kind">
            <option value="hot">Heal over time</option>
            <option value="dot">Damage over time</option>
          </select>
          <input value={r.name} placeholder={r.kind === 'hot' ? 'e.g. Teammate Sprite' : 'e.g. Teammate Poison'} onChange={(e) => edit(r.key, { name: e.target.value })} style={{ width: 150 }} aria-label="Name" />
          <SchoolSelect value={r.school} onChange={(school) => edit(r.key, { school })} />
          <span className="nowrap"><Num value={r.perTick} width={70} onChange={(perTick) => edit(r.key, { perTick })} title="Amount per round" /> <span className="hint">per round ×</span></span>
          <span className="nowrap"><Num value={r.rounds} min={1} width={44} onChange={(rounds) => edit(r.key, { rounds })} /> <span className="hint">rounds</span></span>
          <span className="copies" title="How many of this one (they all tick every round)"><span className="hint">copies</span> <Num value={r.copies} min={1} max={10} width={44} onChange={(v) => edit(r.key, { copies: Math.max(1, Math.min(10, v)) })} /></span>
          {rows.length > 1 && <button className="mini danger" onClick={() => setRows((l) => l.filter((x) => x.key !== r.key))} title="Take this one off">✕</button>}
        </div>
      ))}
      <div className="row gap wrap">
        <button className="small ghost" onClick={() => setRows((l) => [...l, { ...(l[l.length - 1] ?? blank()), key: ++rowSeq, name: '', copies: 1 }])}>+ Another</button>
        <button className="small primary" onClick={add}>Add {total > 1 ? `all ${total}` : ''}</button>
        <button className="small ghost" onClick={onDone}>Cancel</button>
        {total > 1 && (
          <span className="hint">
            They all tick every round{perRound('dot') ? `: ${fmt(perRound('dot'))} damage` : ''}{perRound('dot') && perRound('hot') ? ' and' : perRound('hot') ? ':' : ''}{perRound('hot') ? ` ${fmt(perRound('hot'))} healing` : ''} per round{on === 'enemy' && perRound('dot') ? ', before its resist' : ''}.
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * DoTs and HoTs on you (shown under your buffs) or on the enemy in focus (shown in Target), each
 * with a big rounds-left counter. Your own are added when you cast; add teammates' or the enemy's by hand.
 */
export function EffectSection({ on, removing }: { on: 'you' | 'enemy'; removing: Set<string> }) {
  const { state } = useStore();
  const [adding, setAdding] = useState(false);
  const b = state.battle;
  const focus = focusedFoe(state);
  const list = b.effects.filter((e) => e.ticks.length > 0 && effectSide(e) === on && (on === 'you' || (e.foe ?? b.focus) === focus.uid));
  const who = on === 'you' ? 'you' : state.foes.length > 1 ? focus.name : 'the enemy';
  return (
    <div className={`effect-section on-${on}`}>
      <h3>
        <Icon name="hot" size={18} /><Icon name="dot" size={18} /> Over time on {who}
        <span className="round-pill" title="The current round. Next round ticks every DoT and HoT.">Round {b.round}</span>
        {!adding && <button className="mini ghost" onClick={() => setAdding(true)} title={on === 'you' ? "Add teammates' HoTs (they count toward Thundering Jinn) or an enemy's DoTs on you: one or several at once" : "Add teammates' DoTs or the enemy's own HoTs: one or several at once"}>+ Add by hand</button>}
      </h3>
      {adding && <AddEffectForm on={on} onDone={() => setAdding(false)} />}
      {list.length === 0 ? (
        <p className="empty">{on === 'you' ? 'No HoTs or DoTs on you. Your own HoTs are added when you cast.' : `No DoTs or HoTs on ${who}. Your DoTs are added when you cast.`}</p>
      ) : (
        <ol className="effect-list">{list.map((e) => <EffectCard key={e.uid} e={e} removing={removing.has(e.uid)} />)}</ol>
      )}
    </div>
  );
}
