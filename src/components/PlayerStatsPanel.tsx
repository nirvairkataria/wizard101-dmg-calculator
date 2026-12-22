import { useState } from 'react';
import { SCHOOLS, type School, type SchoolStats } from '../engine/types';
import { SCHOOL_INFO } from '../data/schools';
import { useStore } from '../state/store';
import { Icon } from './Icon';
import { CharacterBar } from './Characters';
import { Num, SchoolIcon } from './common';
import type { IconKey } from '../data/icons';

const COLS: { key: keyof SchoolStats; label: string; icon: IconKey; suffix?: string; help: string }[] = [
  { key: 'damage', label: 'Damage', icon: 'damage', suffix: '%', help: 'Damage % from your stats page (already includes universal damage).' },
  { key: 'flatDamage', label: 'Flat dmg', icon: 'flat', help: 'Flat damage, added to the spell’s base damage.' },
  { key: 'critRating', label: 'Critical rating', icon: 'critical', help: 'Critical RATING from your stats page (not a percent). Your crit chance and crit multiplier are worked out against each enemy\u2019s block.' },
  { key: 'blockRating', label: 'Block rating', icon: 'block', help: 'Your block rating. Used to work out critical heals you receive.' },
  { key: 'pierce', label: 'Pierce', icon: 'pierce', suffix: '%', help: 'Armor piercing %. Eats through shields first, then resist.' },
];

export function PlayerStatsPanel() {
  const { state, dispatch } = useStore();
  const p = state.player;
  const [fill, setFill] = useState<SchoolStats>({ damage: 0, flatDamage: 0, critRating: 0, blockRating: 0, pierce: 0 });

  const setSchool = (s: School, key: keyof SchoolStats, v: number) =>
    dispatch({ type: 'player', player: { ...p, schools: { ...p.schools, [s]: { ...p.schools[s], [key]: v } } } });
  const fillAll = (key: keyof SchoolStats) =>
    dispatch({ type: 'player', player: { ...p, schools: Object.fromEntries(SCHOOLS.map((s) => [s, { ...p.schools[s], [key]: fill[key] }])) as typeof p.schools } });

  return (
    <div className="page">
      <CharacterBar />
      <section className="card">
        <h2>Player stats</h2>
        <p className="hint">Enter the numbers from your in-game stats page. Each school row should be the full value for that school (universal + school-specific). Everything saves automatically in this browser, separately for each character.</p>
        <label className="field inline">
          <span>Character name</span>
          <input value={p.name} onChange={(e) => dispatch({ type: 'player', player: { ...p, name: e.target.value } })} />
        </label>
        <label className="field inline" title="Below level 100 your crit chance is scaled down (level ÷ 100).">
          <span>Level</span>
          <Num value={p.level} min={1} width={60} onChange={(level) => dispatch({ type: 'player', player: { ...p, level } })} />
        </label>

        <table className="stats-table">
          <thead>
            <tr>
              <th>School</th>
              {COLS.map((c) => (
                <th key={c.key} title={c.help}><Icon name={c.icon} size={18} /> {c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="fill-row">
              <td><em>Set all</em></td>
              {COLS.map((c) => (
                <td key={c.key}>
                  <Num value={fill[c.key]} onChange={(v) => setFill({ ...fill, [c.key]: v })} suffix={c.suffix} width={58} />
                  <button className="mini" onClick={() => fillAll(c.key)} title={`Copy into every school`}>↓ all</button>
                </td>
              ))}
            </tr>
            {SCHOOLS.map((s) => (
              <tr key={s} style={{ ['--c' as string]: SCHOOL_INFO[s].color }}>
                <td className="school-cell"><SchoolIcon school={s} /> {SCHOOL_INFO[s].label}</td>
                {COLS.map((c) => (
                  <td key={c.key}><Num value={p.schools[s][c.key]} onChange={(v) => setSchool(s, c.key, v)} suffix={c.suffix} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h2>Healing & health</h2>
        <div className="grid-fields">
          <label className="field"><span><span className="icon-pair"><Icon name="health" size={16} /><Icon name="outgoing" size={16} /></span> Outgoing healing</span><Num value={p.outgoingHeal} onChange={(v) => dispatch({ type: 'player', player: { ...p, outgoingHeal: v } })} suffix="%" /></label>
          <label className="field"><span><span className="icon-pair"><Icon name="health" size={16} /><Icon name="incoming" size={16} /></span> Incoming healing</span><Num value={p.incomingHeal} onChange={(v) => dispatch({ type: 'player', player: { ...p, incomingHeal: v } })} suffix="%" /></label>
          <label className="field"><span><Icon name="health" size={16} /> Max health</span><Num value={p.maxHealth} onChange={(v) => dispatch({ type: 'player', player: { ...p, maxHealth: v } })} width={90} /></label>
        </div>
        <p className="hint">Heals in the calculator target yourself: your outgoing and incoming healing both apply, along with heal wards on your bubble (for example Infection).</p>
      </section>
    </div>
  );
}
