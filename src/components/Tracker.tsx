import { useState } from 'react';
import { damageOn, fmt } from '../engine/calc';
import { effectSide } from '../engine/gambit';
import { SCHOOL_INFO } from '../data/schools';
import type { School, TrackedEffect } from '../engine/types';
import { focusedFoe, useStore } from '../state/store';
import { Icon } from './Icon';
import { Num, SchoolSelect } from './common';

export function RoundBar() {
  const { state, dispatch } = useStore();
  const b = state.battle;
  const bars = state.foes.filter((f) => f.maxHealth > 0);
  const focus = focusedFoe(state).uid;
  return (
    <section className="card round-bar">
      <div className="round-no">Round <b>{b.round}</b></div>
      <div className="stat"><Icon name="damage" size={16} /> Damage dealt <b>{fmt(Math.floor(b.damageDealt))}</b></div>
      <div className="stat"><Icon name="heal" size={16} /> Healing done <b>{fmt(Math.floor(b.healingDone))}</b></div>
      {(b.otherDamage > 0 || b.enemyHealed > 0 || b.damageTaken > 0 || b.otherHealing > 0) && (
        <div className="stat small" title="From effects you added by hand">
          {b.otherDamage > 0 && <span>Team dmg <b>{fmt(b.otherDamage)}</b> </span>}
          {b.enemyHealed > 0 && <span>Enemy healed <b>{fmt(b.enemyHealed)}</b> </span>}
          {b.damageTaken > 0 && <span>You took <b>{fmt(b.damageTaken)}</b> </span>}
          {b.otherHealing > 0 && <span>Healed by others <b>{fmt(b.otherHealing)}</b></span>}
        </div>
      )}
      {bars.length > 0 && (
        <div className={'hp-bars' + (bars.length > 1 ? ' several' : '')}>
          {bars.map((f) => {
            const hp = f.maxHealth;
            const left = Math.max(0, hp - damageOn(b, f.uid));
            return (
              <button key={f.uid} className={'hp' + (f.uid === focus && bars.length > 1 ? ' on' : '')} title={`${f.name}: ${fmt(Math.floor(left))} / ${fmt(hp)}. Click to target it.`}
                onClick={() => dispatch({ type: 'focusFoe', uid: f.uid })}>
                <div className="hp-fill" style={{ width: `${(left / hp) * 100}%` }} />
                <span>{f.name}: {fmt(Math.floor(left))} / {fmt(hp)}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="row gap">
        <button className="primary" onClick={() => dispatch({ type: 'nextRound' })} title="Tick all DoTs/HoTs and count down auras">Next round ▶</button>
        <button onClick={() => dispatch({ type: 'undo' })} disabled={!state.history.length}>Undo</button>
        <button className="ghost danger" onClick={() => confirm('Reset the fight? Buffs, effects, log and totals will be cleared.') && dispatch({ type: 'resetBattle' })}>New fight</button>
      </div>
    </section>
  );
}

function AddEffectForm({ advanced }: { advanced: boolean }) {
  const { state, dispatch } = useStore();
  const foe = state.foes.length > 1 ? focusedFoe(state).name : 'enemy';
  const [kind, setKind] = useState<'dot' | 'hot'>('hot');
  const [on, setOn] = useState<'you' | 'enemy'>('you');
  const [name, setName] = useState('');
  const [school, setSchool] = useState<School>('life');
  const [perTick, setPerTick] = useState(100);
  const [rounds, setRounds] = useState(3);
  const combos = advanced
    ? [['hot', 'you', 'HoT on you'], ['dot', 'enemy', `DoT on ${foe}`], ['hot', 'enemy', `HoT on ${foe}`], ['dot', 'you', 'DoT on you']]
    : [['hot', 'you', 'HoT on you'], ['dot', 'enemy', `DoT on ${foe}`]];
  return (
    <div className="add-effect row gap wrap">
      <select value={`${kind}|${on}`} onChange={(e) => { const [k, o] = e.target.value.split('|'); setKind(k as 'dot' | 'hot'); setOn(o as 'you' | 'enemy'); }}>
        {combos.map(([k, o, label]) => <option key={label} value={`${k}|${o}`}>{label}</option>)}
      </select>
      <input value={name} placeholder={kind === 'hot' ? 'e.g. Teammate Sprite' : 'e.g. Teammate Poison'} onChange={(e) => setName(e.target.value)} style={{ width: 150 }} />
      <SchoolSelect value={school} onChange={setSchool} />
      <Num value={perTick} width={70} onChange={setPerTick} title="Amount per round" /> <span className="hint">per round ×</span>
      <Num value={rounds} min={1} width={44} onChange={setRounds} /> <span className="hint">rounds</span>
      <button className="small" onClick={() => dispatch({ type: 'addEffect', effect: { kind, on, name: name || (kind === 'hot' ? 'Heal over time' : 'Damage over time'), school, perTick, rounds } })}>Add</button>
    </div>
  );
}

function EffectRow({ e, removing }: { e: TrackedEffect; removing: boolean }) {
  const { state, dispatch } = useStore();
  const side = effectSide(e);
  const foeName = state.foes.length > 1 ? state.foes.find((f) => f.uid === (e.foe ?? state.battle.focus))?.name ?? 'a removed enemy' : 'the enemy';
  return (
    <tr style={{ ['--c' as string]: SCHOOL_INFO[e.school].color }} className={removing ? 'removing' : ''}>
      <td>
        <Icon name={e.kind} size={16} /> {e.name} {e.crit && <span className="badge badge-crit">crit</span>}
        {e.manual && <span className="badge">manual</span>}
        {removing && <span className="badge badge-gambit">gambit removes</span>}
        <div className="hint">{e.kind.toUpperCase()} on {side === 'you' ? 'you' : foeName} · since round {e.castRound}</div>
      </td>
      <td>{fmt(e.ticks[0] ?? 0)}{!e.manual && <div className="hint">{side === 'enemy' && e.kind === 'dot' ? 'before target modifiers' : side === 'you' && e.kind === 'hot' ? 'before incoming' : ''}</div>}</td>
      <td>{e.ticks.length} / {e.totalTicks}</td>
      <td>{fmt(Math.floor(e.done))}</td>
      <td>{fmt(Math.floor(e.projected))}</td>
      <td><button className="mini danger" title="Remove (e.g. it was cleansed)" onClick={() => dispatch({ type: 'removeEffect', uid: e.uid })}>✕</button></td>
    </tr>
  );
}

export function Tracker({ removing }: { removing: Set<string> }) {
  const { state, dispatch } = useStore();
  const b = state.battle;
  const adv = state.settings.showAdvanced;
  const visible = b.effects.filter((e) => adv || !(effectSide(e) === 'enemy' && e.kind === 'hot') && !(effectSide(e) === 'you' && e.kind === 'dot'));
  const hidden = b.effects.length - visible.length;
  const onYou = visible.filter((e) => effectSide(e) === 'you');
  const onEnemy = visible.filter((e) => effectSide(e) === 'enemy');
  const table = (title: string, list: TrackedEffect[]) => list.length > 0 && (
    <>
      <h3>{title}</h3>
      <table className="effects">
        <thead><tr><th>Effect</th><th>Next tick</th><th>Rounds left</th><th>Done so far</th><th title="Estimated at cast time from resist and pierce; traps and shields change it">Est. total</th><th /></tr></thead>
        <tbody>{list.map((e) => <EffectRow key={e.uid} e={e} removing={removing.has(e.uid)} />)}</tbody>
      </table>
    </>
  );
  return (
    <section className="card">
      <div className="card-head">
        <h2>Over-time effects</h2>
        <label className="field inline small" title="Also track HoTs on the enemy and DoTs on you, and choose which side a buff goes on">
          <input type="checkbox" checked={adv} onChange={(e) => dispatch({ type: 'settings', settings: { ...state.settings, showAdvanced: e.target.checked } })} />
          <span>Advanced</span>
        </label>
      </div>
      <p className="hint">Your own DoTs and HoTs are added when you cast. Add teammates&apos; effects by hand. For example, HoTs on you count toward Thundering Jinn&apos;s gambit.</p>
      <AddEffectForm advanced={adv} />
      {visible.length === 0 && !b.aura && !b.enemyAura && <p className="empty">No active DoTs, HoTs or auras.</p>}
      {table('On you', onYou)}
      {table('On the enemy', onEnemy)}
      {hidden > 0 && <p className="hint">{hidden} effect(s) hidden. Turn on Advanced to see them.</p>}
      {b.aura && (
        <p className="row gap"><Icon name="aura" size={16} /> {b.aura.name} {b.aura.value > 0 ? '+' : ''}{b.aura.value}% · {b.aura.roundsLeft ?? '∞'} rounds left</p>
      )}
      {b.enemyAura && (
        <p className="row gap"><Icon name="aura" size={16} /> Enemy: {b.enemyAura.name} {b.enemyAura.value > 0 ? '+' : ''}{b.enemyAura.value}% · {b.enemyAura.roundsLeft ?? '∞'} rounds left</p>
      )}
    </section>
  );
}

export function CombatLog() {
  const { state } = useStore();
  const log = state.battle.log;
  const sign = (v: number, pos: string, neg: string) => (v >= 0 ? `${pos}${fmt(Math.floor(v))}` : `${neg}${fmt(Math.floor(-v))}`);
  return (
    <section className="card">
      <h2>Combat log</h2>
      {log.length === 0 ? <p className="empty">Cast something to start the log.</p> : (
        <ol className="log" reversed>
          {[...log].reverse().map((l, i) => (
            <li key={i} className={l.text.startsWith('—') ? 'round-sep' : ''}>
              <span className="log-round">R{l.round}</span> {l.text}
              {l.damage !== undefined && <b className="log-dmg"> {sign(l.damage, '−', '+')}</b>}
              {l.heal !== undefined && <b className="log-heal"> {sign(l.heal, '+', '−')}</b>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
