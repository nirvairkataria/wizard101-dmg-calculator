import { useState, type ReactNode } from 'react';
import type { CastResult, PartResult } from '../engine/calc';
import { fmt } from '../engine/calc';
import type { Foe, School } from '../engine/types';

export interface TargetRow { foe: Foe; normal: number; crit: number; dot: number; chance: number }
import { SCHOOL_INFO } from '../data/schools';
import type { CritInfo } from '../engine/crit';
import { Icon } from './Icon';

function Breakdown({ part }: { part: PartResult }) {
  return (
    <ol className="steps">
      {part.steps.map((s, i) => (
        <li key={i} className={`step step-${s.kind ?? 'info'}`}>
          <span className="step-label">{s.label}</span>
          <span className="step-detail">{s.detail}</span>
          <span className="step-value">{fmt(s.value)}</span>
        </li>
      ))}
    </ol>
  );
}

export function Results({ normal, crit, dmgCrit, healCrit, school, onCast, perTarget = [], picker }: {
  normal: CastResult; crit: CastResult; dmgCrit: CritInfo; healCrit: CritInfo; school: School; onCast: (crit: boolean) => void;
  /** One row per enemy hit, when the spell hits several. */
  perTarget?: TargetRow[];
  /** Which enemies to work it out against. */
  picker?: ReactNode;
}) {
  const [show, setShow] = useState<'normal' | 'crit'>('normal');
  const p = dmgCrit.chance;
  const ph = healCrit.chance;
  const expH = (a: number, b: number) => a * (1 - ph) + b * ph;
  const exp = (a: number, b: number) => a * (1 - p) + b * p;
  const several = perTarget.length > 1;
  // With several targets each has its own crit chance (block rating), so add them up one by one.
  const expected = several ? perTarget.reduce((sum, t) => sum + t.normal * (1 - t.chance) + t.crit * t.chance, 0) : exp(normal.instantDamage, crit.instantDamage);
  const shown = show === 'crit' ? crit : normal;
  const hasDamage = normal.parts.some((x) => x.kind === 'hit' || x.kind === 'dot');
  const hasHeal = normal.parts.some((x) => x.kind === 'heal' || x.kind === 'hot' || x.kind === 'drain');

  return (
    <section className="card results" style={{ ['--c' as string]: SCHOOL_INFO[school].color }}>
      <h2>Result</h2>
      {picker}
      <div className="totals">
        {hasDamage && (
          <>
            <div className="total"><span className="t-label"><Icon name="damage" size={16} /> Hit{several ? ` (${perTarget.length} enemies)` : ''}</span><span className="t-val">{fmt(normal.instantDamage)}</span></div>
            <div className="total crit"><span className="t-label"><Icon name="critical" size={16} /> Crit hit{several ? '' : ` (×${dmgCrit.multiplier.toFixed(2)})`}</span><span className="t-val">{fmt(crit.instantDamage)}</span></div>
            <div className="total"><span className="t-label">Expected{several ? '' : ` (${(p * 100).toFixed(1)}% crit)`}</span><span className="t-val">{fmt(Math.round(expected))}</span></div>
            {normal.dotEstimate > 0 && (
              <div className="total"><span className="t-label"><Icon name="dot" size={16} /> DoT est. (normal / crit)</span><span className="t-val">{fmt(normal.dotEstimate)} / {fmt(crit.dotEstimate)}</span></div>
            )}
          </>
        )}
        {hasHeal && (
          <>
            <div className="total heal"><span className="t-label"><Icon name="heal" size={16} /> Heal (normal / crit ×{healCrit.multiplier.toFixed(2)})</span><span className="t-val">{fmt(normal.instantHeal)} / {fmt(crit.instantHeal)}</span></div>
            <div className="total heal"><span className="t-label">Expected heal ({(ph * 100).toFixed(1)}% crit)</span><span className="t-val">{fmt(Math.round(expH(normal.instantHeal, crit.instantHeal)))}</span></div>
            {normal.hotEstimate > 0 && <div className="total heal"><span className="t-label"><Icon name="hot" size={16} /> HoT est. (normal / crit)</span><span className="t-val">{fmt(normal.hotEstimate)} / {fmt(crit.hotEstimate)}</span></div>}
          </>
        )}
      </div>

      {several && hasDamage && (
        <table className="target-table">
          <thead><tr><th>Enemy</th><th>Hit</th><th>Crit hit</th><th>Crit chance</th>{perTarget.some((t) => t.dot) && <th>DoT est.</th>}</tr></thead>
          <tbody>
            {perTarget.map((t) => (
              <tr key={t.foe.uid}>
                <td>{t.foe.name}</td><td>{fmt(t.normal)}</td><td>{fmt(t.crit)}</td><td>{(t.chance * 100).toFixed(1)}%</td>
                {perTarget.some((x) => x.dot) && <td>{fmt(t.dot)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {normal.gambit && (
        <div className={'gambit-status ' + (normal.gambit.active ? 'on' : 'off')}>
          <b>{normal.gambit.active ? 'Gambit active' : 'Gambit not met'}</b>: {normal.gambit.summary}
        </div>
      )}
      <div className="row gap cast-row">
        <button className="primary" onClick={() => onCast(false)}>Cast</button>
        <button className="primary crit" onClick={() => onCast(true)}>Cast (crit)</button>
        <span className="hint">Casting uses up the buffs marked &quot;used&quot;, logs the damage and starts tracking any DoT/HoT.</span>
      </div>

      <div className="tabs small">
        <button className={show === 'normal' ? 'on' : ''} onClick={() => setShow('normal')}>Breakdown: normal</button>
        <button className={show === 'crit' ? 'on' : ''} onClick={() => setShow('crit')}>Breakdown: crit</button>
      </div>
      {shown.parts.map((part, i) => (
        <div key={i} className="part-result">
          <h4>{part.label} <span className="part-value">{fmt(part.kind === 'dot' || part.kind === 'hot' ? part.estimate ?? part.value : part.value)}</span></h4>
          <Breakdown part={part} />
        </div>
      ))}
    </section>
  );
}
