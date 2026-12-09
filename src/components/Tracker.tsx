import { damageOn, fmt } from '../engine/calc';
import { focusedFoe, useStore } from '../state/store';
import { Icon } from './Icon';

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
