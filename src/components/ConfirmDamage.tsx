import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt, type BattleState, type MultiResult } from '../engine/calc';
import { focusedFoe, useStore, type AppState } from '../state/store';
import { hpLeft } from './Foes';

interface Row {
  castId: string;
  name: string;
  calc: number;
  lo: number;
  hi: number;
  /** Health before this cast, when the enemy's max health is known. */
  hpBefore: number | null;
}

/** A cast worked out as chosen, and at the low end, middle and high end of its damage range. */
export interface CastSet { cast: MultiResult; lo: MultiResult; avg: MultiResult; hi: MultiResult }

export function confirmRows(state: AppState, cast: MultiResult, lo: MultiResult, hi: MultiResult): Row[] {
  const before = new Set(state.battle.casts.map((c) => c.id));
  const at = (r: MultiResult, uid: string | undefined) => r.targets.find((t) => t.foe.uid === uid)?.damage;
  return cast.newState.casts
    .filter((c) => !before.has(c.id))
    .map((c) => {
      const foe = state.foes.find((f) => f.uid === c.foe) ?? focusedFoe(state);
      const calc = Math.floor(c.damage);
      const a = Math.floor(at(lo, foe.uid) ?? calc);
      const b = Math.floor(at(hi, foe.uid) ?? calc);
      return { castId: c.id, name: foe.name, calc, lo: Math.min(a, b), hi: Math.max(a, b), hpBefore: hpLeft(state, foe) };
    })
    .filter((r) => r.hi > 0);
}

/**
 * Cast, then type what each enemy actually took (or its health now) so its health bar matches the
 * game. Opens on Cast for a card with a damage range, or from the Reconcile button for any spell.
 */
export function ConfirmDamage({ sets, crit: crit0, ask, onClose }: { sets: { normal: CastSet; crit: CastSet }; crit: boolean; ask: 'ranged' | 'reconcile'; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const [crit, setCrit] = useState(crit0);
  const { cast, lo, hi } = crit ? sets.crit : sets.normal;
  const rows = useMemo(() => confirmRows(state, cast, lo, hi), [state, cast, lo, hi]);
  const [dmg, setDmg] = useState<Record<string, number | ''>>({});
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.select(), [crit]);
  const valueOf = (r: Row) => dmg[r.castId] ?? r.calc;

  const castAs = (battle: BattleState, actual: Record<string, number> = {}) => {
    dispatch(Object.keys(actual).length ? { type: 'castConfirmed', battle, actual } : { type: 'battle', battle });
    onClose();
  };
  const confirm = () => {
    const actual: Record<string, number> = {};
    for (const r of rows) {
      const v = valueOf(r);
      if (v !== '' && v !== r.calc) actual[r.castId] = v;
    }
    castAs(cast.newState, actual);
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLInputElement && e.target.type === 'checkbox')) confirm();
  };
  const spell = cast.newState.casts.at(-1)?.input.name.split(' → ')[0] ?? 'This spell';

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal card" role="dialog" aria-modal="true" aria-labelledby="confirm-title" onKeyDown={keys}>
        <h2 id="confirm-title">How much did it do?</h2>
        <p className="hint">{ask === 'ranged'
          ? <>{spell} has a damage range, so the real hit may differ from the calculated one. Type the damage shown in game, or the enemy's health now.</>
          : <>Cast {spell} with the damage the game showed. Type it, or the enemy's health now.</>}</p>
        <label className="field inline crit-toggle">
          <input type="checkbox" checked={crit} onChange={(e) => { setCrit(e.target.checked); setDmg({}); }} /> <span>It crit</span>
        </label>
        <table className="confirm-table">
          <thead>
            <tr><th>Enemy</th><th>Possible</th><th>Damage</th><th>Health now</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={4} className="muted">No enemy takes damage from this cast.</td></tr>}
            {rows.map((r, i) => {
              const v = valueOf(r);
              const n = v === '' ? r.calc : v;
              const off = n < r.lo || n > r.hi;
              return (
                <tr key={r.castId}>
                  <td>{r.name}</td>
                  <td className="muted">{r.lo === r.hi ? fmt(r.lo) : `${fmt(r.lo)}–${fmt(r.hi)}`}</td>
                  <td>
                    <input ref={i === 0 ? first : undefined} type="number" min={0} value={v} aria-label={`Damage to ${r.name}`} style={{ width: 90 }}
                      onChange={(e) => setDmg({ ...dmg, [r.castId]: e.target.value === '' ? '' : Math.max(0, Number(e.target.value)) })} />
                    {off && <div className="hint warn">{r.lo === r.hi ? 'Differs from the calculation' : 'Outside the range'}: a buff may be missing or extra. You can fix that later in Reconcile casts.</div>}
                  </td>
                  <td>
                    {r.hpBefore === null ? <span className="muted" title="Set the enemy's max health to use this">—</span> : (
                      <>
                        <input type="number" min={0} value={v === '' ? '' : r.hpBefore - n} aria-label={`Health of ${r.name} now`} style={{ width: 90 }}
                          onChange={(e) => setDmg({ ...dmg, [r.castId]: e.target.value === '' ? '' : Math.max(0, (r.hpBefore ?? 0) - Number(e.target.value)) })} />
                        <span className="muted"> was {fmt(r.hpBefore)}</span>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="row modal-actions">
          <button className="primary" onClick={confirm}>Confirm</button>
          <button onClick={() => castAs(cast.newState)} title="Cast with the calculated damage">Use calculated</button>
          <button className="ghost" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
