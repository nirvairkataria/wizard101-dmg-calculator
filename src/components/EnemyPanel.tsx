import { SCHOOLS, type School } from '../engine/types';
import { SCHOOL_INFO } from '../data/schools';
import { useStore } from '../state/store';
import { Num, SchoolIcon } from './common';
import { Icon } from './Icon';
import { defaultEnemy } from '../engine/defaults';

export function EnemyPanel({ focus }: { focus: School[] }) {
  const { state, dispatch } = useStore();
  const e = state.enemy;
  const set = (patch: Partial<typeof e>) => dispatch({ type: 'enemy', enemy: { ...e, ...patch } });
  return (
    <section className="card">
      <div className="card-head">
        <h2>Target</h2>
        <button className="ghost" onClick={() => dispatch({ type: 'enemy', enemy: defaultEnemy() })}>Reset</button>
      </div>
      <div className="row gap wrap">
        <label className="field inline"><span>Name</span><input value={e.name} onChange={(ev) => set({ name: ev.target.value })} /></label>
        <label className="field inline"><span><Icon name="health" size={16} /> Health</span><Num value={e.maxHealth} width={90} onChange={(maxHealth) => set({ maxHealth })} /></label>
      </div>
      <p className="hint">Resist is reduced by your leftover pierce. Boost is extra damage taken (weakness to a school) and pierce doesn&apos;t affect it. Shields go on the enemy bubble above.</p>
      <table className="stats-table compact">
        <thead><tr><th /> {SCHOOLS.map((s) => <th key={s} className={focus.includes(s) ? 'focus' : ''}><SchoolIcon school={s} /></th>)}</tr></thead>
        <tbody>
          <tr>
            <td><Icon name="resist" size={16} /> Resist</td>
            {SCHOOLS.map((s) => <td key={s} className={focus.includes(s) ? 'focus' : ''}><Num value={e.resist[s]} width={52} suffix="%" onChange={(v) => set({ resist: { ...e.resist, [s]: v } })} /></td>)}
          </tr>
          <tr>
            <td><Icon name="damage" size={16} /> Boost</td>
            {SCHOOLS.map((s) => <td key={s} className={focus.includes(s) ? 'focus' : ''}><Num value={e.boost[s]} width={52} suffix="%" onChange={(v) => set({ boost: { ...e.boost, [s]: v } })} /></td>)}
          </tr>
        </tbody>
      </table>
      <div className="row gap wrap small">
        <span className="hint">Set every school:</span>
        <button className="mini" onClick={() => { const v = Number(prompt('Resist % for all schools', '0')); if (Number.isFinite(v)) set({ resist: Object.fromEntries(SCHOOLS.map((s) => [s, v])) as typeof e.resist }); }}>resist…</button>
        <button className="mini" onClick={() => { const v = Number(prompt('Boost % for all schools', '0')); if (Number.isFinite(v)) set({ boost: Object.fromEntries(SCHOOLS.map((s) => [s, v])) as typeof e.boost }); }}>boost…</button>
        {focus.map((s) => <span key={s} className="tag" style={{ ['--c' as string]: SCHOOL_INFO[s].color }}>{SCHOOL_INFO[s].label} spell</span>)}
      </div>
    </section>
  );
}
