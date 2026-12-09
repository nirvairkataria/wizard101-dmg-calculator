import { fmt } from '../engine/calc';
import { SCHOOL_INFO } from '../data/schools';
import { useStore } from '../state/store';
import { Icon } from './Icon';

export function RoundBar() {
  const { state, dispatch } = useStore();
  const b = state.battle;
  const hp = state.enemy.maxHealth;
  const left = Math.max(0, hp - b.damageDealt);
  return (
    <section className="card round-bar">
      <div className="round-no">Round <b>{b.round}</b></div>
      <div className="stat"><Icon name="damage" size={16} /> Damage dealt <b>{fmt(Math.floor(b.damageDealt))}</b></div>
      <div className="stat"><Icon name="heal" size={16} /> Healing done <b>{fmt(Math.floor(b.healingDone))}</b></div>
      {hp > 0 && (
        <div className="hp" title={`${state.enemy.name}: ${fmt(left)} / ${fmt(hp)}`}>
          <div className="hp-fill" style={{ width: `${(left / hp) * 100}%` }} />
          <span>{state.enemy.name}: {fmt(Math.floor(left))} / {fmt(hp)}</span>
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

export function Tracker() {
  const { state } = useStore();
  const b = state.battle;
  return (
    <section className="card">
      <h2>Over-time effects</h2>
      {b.effects.length === 0 && !b.aura ? <p className="empty">No active DoTs, HoTs or auras.</p> : (
        <table className="effects">
          <thead><tr><th>Effect</th><th>Next tick</th><th>Rounds left</th><th>Done so far</th><th title="Estimated at cast time from resist and pierce; traps and shields change it">Est. total</th></tr></thead>
          <tbody>
            {b.effects.map((e) => (
              <tr key={e.uid} style={{ ['--c' as string]: SCHOOL_INFO[e.school].color }}>
                <td><Icon name={e.kind} size={16} /> {e.name} {e.crit && <span className="badge badge-crit">crit</span>}<div className="hint">{e.kind === 'dot' ? 'damage on enemy' : 'healing on you'} · cast round {e.castRound}</div></td>
                <td>{fmt(e.ticks[0] ?? 0)}<div className="hint">before target modifiers</div></td>
                <td>{e.ticks.length} / {e.totalTicks}</td>
                <td>{fmt(Math.floor(e.done))}</td>
                <td>{fmt(Math.floor(e.projected))}</td>
              </tr>
            ))}
            {b.aura && (
              <tr><td><Icon name="aura" size={16} /> {b.aura.name}</td><td>{b.aura.value > 0 ? '+' : ''}{b.aura.value}%</td><td>{b.aura.roundsLeft ?? '∞'}</td><td>—</td><td>—</td></tr>
            )}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function CombatLog() {
  const { state } = useStore();
  const log = state.battle.log;
  return (
    <section className="card">
      <h2>Combat log</h2>
      {log.length === 0 ? <p className="empty">Cast something to start the log.</p> : (
        <ol className="log" reversed>
          {[...log].reverse().map((l, i) => (
            <li key={i} className={l.text.startsWith('—') ? 'round-sep' : ''}>
              <span className="log-round">R{l.round}</span> {l.text}
              {l.damage !== undefined && <b className="log-dmg"> −{fmt(Math.floor(l.damage))}</b>}
              {l.heal !== undefined && <b className="log-heal"> +{fmt(Math.floor(l.heal))}</b>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
