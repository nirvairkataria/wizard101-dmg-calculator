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

function AddEffectForm({ on, onDone }: { on: 'you' | 'enemy'; onDone: () => void }) {
  const { dispatch } = useStore();
  const [kind, setKind] = useState<'dot' | 'hot'>(on === 'you' ? 'hot' : 'dot');
  const [name, setName] = useState('');
  const [school, setSchool] = useState<School>(on === 'you' ? 'life' : 'fire');
  const [perTick, setPerTick] = useState(100);
  const [rounds, setRounds] = useState(3);
  const add = () => {
    dispatch({ type: 'addEffect', effect: { kind, on, name: name || (kind === 'hot' ? 'Heal over time' : 'Damage over time'), school, perTick, rounds } });
    onDone();
  };
  return (
    <div className="add-effect row gap wrap">
      <select value={kind} onChange={(e) => setKind(e.target.value as 'dot' | 'hot')}>
        <option value="hot">Heal over time</option>
        <option value="dot">Damage over time</option>
      </select>
      <input value={name} placeholder={kind === 'hot' ? 'e.g. Teammate Sprite' : 'e.g. Teammate Poison'} onChange={(e) => setName(e.target.value)} style={{ width: 150 }} />
      <SchoolSelect value={school} onChange={setSchool} />
      <Num value={perTick} width={70} onChange={setPerTick} title="Amount per round" /> <span className="hint">per round ×</span>
      <Num value={rounds} min={1} width={44} onChange={setRounds} /> <span className="hint">rounds</span>
      <button className="small primary" onClick={add}>Add</button>
      <button className="small ghost" onClick={onDone}>Cancel</button>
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
        {!adding && <button className="mini ghost" onClick={() => setAdding(true)} title={on === 'you' ? "Add a teammate's HoT (counts toward Thundering Jinn) or an enemy's DoT on you" : "Add a teammate's DoT or the enemy's own HoT"}>+ Add by hand</button>}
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
