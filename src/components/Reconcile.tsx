import { useMemo, useState } from 'react';
import { fmt, previewReconcile, type CastRecord, type ReconcileMods } from '../engine/calc';
import { makeBuff } from '../engine/defaults';
import type { BuffInstance } from '../engine/types';
import { CATEGORY_LABEL } from '../data/buffs';
import { ctxOf, useStore } from '../state/store';
import { BuffPicker } from './BuffBoard';
import { Num } from './common';

const pctLabel = (b: BuffInstance) => (b.flat ? `${b.value}` : `${b.value > 0 ? '+' : ''}${b.value}%`);

function Editor({ rec, onDone }: { rec: CastRecord; onDone: () => void }) {
  const { state, dispatch } = useStore();
  const [removeUids, setRemove] = useState<string[]>([]);
  const [addYou, setAddYou] = useState<BuffInstance[]>([]);
  const [addEnemy, setAddEnemy] = useState<BuffInstance[]>([]);
  const [side, setSide] = useState<'you' | 'enemy'>('enemy');
  const [crit, setCrit] = useState(rec.crit);
  const [actualDamage, setActualDamage] = useState<number | null>(null);
  const [actualHeal, setActualHeal] = useState<number | null>(null);

  const mods: ReconcileMods = { removeUids, addYou, addEnemy, crit, actualDamage, actualHeal };
  // Work it out against the enemy that cast hit.
  const ctx = { ...ctxOf(state), enemy: state.foes.find((f) => f.uid === rec.foe) ?? ctxOf(state).enemy };
  const preview = useMemo(() => previewReconcile(rec, mods, ctx), [rec, removeUids, addYou, addEnemy, crit, actualDamage, actualHeal, state.player, state.foes, state.settings]); // eslint-disable-line react-hooks/exhaustive-deps
  const delta = preview.damage - rec.damage;
  const hasHeal = rec.heal > 0 || preview.heal > 0;

  const board = [
    ...rec.pre.you.map((b) => ({ b, where: 'you' })),
    ...rec.pre.enemy.map((b) => ({ b, where: 'enemy' })),
    ...(rec.pre.aura ? [{ b: rec.pre.aura, where: 'aura' }] : []),
    ...(rec.pre.enemyAura ? [{ b: rec.pre.enemyAura, where: 'enemy aura' }] : []),
    ...(rec.pre.global ? [{ b: rec.pre.global, where: 'global' }] : []),
  ];
  const toggle = (uid: string) => setRemove((r) => (r.includes(uid) ? r.filter((x) => x !== uid) : [...r, uid]));
  const editAdded = (list: BuffInstance[], set: (l: BuffInstance[]) => void, uid: string, value: number | null) =>
    set(value === null ? list.filter((x) => x.uid !== uid) : list.map((x) => (x.uid === uid ? { ...x, value } : x)));

  return (
    <div className="rec-editor">
      <div>
        <strong>On the board when it hit</strong> <span className="hint">— untick anything that wasn&apos;t really there</span>
        {board.length === 0 ? <p className="empty">No buffs were on the board.</p> : (
          <ul className="rec-list">
            {board.map(({ b, where }) => (
              <li key={b.uid}><label><input type="checkbox" checked={!removeUids.includes(b.uid)} onChange={() => toggle(b.uid)} />{b.name} {pctLabel(b)} <span className="hint">({where === 'you' ? 'on you' : where === 'enemy' ? 'on enemy' : where})</span></label></li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <strong>Add what was missing</strong> <span className="hint">— e.g. the enemy went first and put up a shield. Added buffs count as the newest.</span>
        <div className="row gap">
          <select value={side} onChange={(e) => setSide(e.target.value as 'you' | 'enemy')}>
            <option value="enemy">On the enemy</option>
            <option value="you">On you</option>
          </select>
          <div className="grow">
            <BuffPicker placeholder="Search a buff to add…" onPick={(d) => {
              const nb = makeBuff(d, 'deck', state.settings);
              if (side === 'you') setAddYou([...addYou, nb]); else setAddEnemy([...addEnemy, nb]);
            }} />
          </div>
        </div>
        <ul className="rec-list">
          {[...addYou.map((b) => ({ b, you: true })), ...addEnemy.map((b) => ({ b, you: false }))].map(({ b, you }) => (
            <li key={b.uid}>
              + {b.name} ({CATEGORY_LABEL[b.category]}, {you ? 'on you' : 'on enemy'})
              <Num value={b.value} width={56} suffix={b.flat ? '' : '%'} onChange={(v) => (you ? editAdded(addYou, setAddYou, b.uid, v) : editAdded(addEnemy, setAddEnemy, b.uid, v))} />
              <button className="mini danger" onClick={() => (you ? editAdded(addYou, setAddYou, b.uid, null) : editAdded(addEnemy, setAddEnemy, b.uid, null))}>✕</button>
            </li>
          ))}
        </ul>
      </div>
      <div className="row gap wrap">
        <label className="field inline"><input type="checkbox" checked={crit} onChange={(e) => setCrit(e.target.checked)} /><span>It was a critical</span></label>
        <label className="field inline" title="Optional: the number the game showed. Overrides the recalculated damage.">
          <span>Actual damage seen</span>
          <input type="checkbox" checked={actualDamage !== null} onChange={(e) => setActualDamage(e.target.checked ? Math.round(preview.result.instantDamage) : null)} />
          {actualDamage !== null && <Num value={actualDamage} width={80} onChange={setActualDamage} />}
        </label>
        {hasHeal && (
          <label className="field inline">
            <span>Actual heal seen</span>
            <input type="checkbox" checked={actualHeal !== null} onChange={(e) => setActualHeal(e.target.checked ? Math.round(preview.result.instantHeal) : null)} />
            {actualHeal !== null && <Num value={actualHeal} width={80} onChange={setActualHeal} />}
          </label>
        )}
      </div>
      <div className="row gap wrap">
        <span>Recalculated: <b>{fmt(Math.floor(preview.result.instantDamage))}</b>{preview.result.parts.some((p) => p.kind === 'dot') && <span className="hint"> (DoT ticks still to come are updated too)</span>}</span>
        <span>Recorded: <b>{fmt(Math.floor(rec.damage))}</b> → <b>{fmt(Math.floor(preview.damage))}</b> <span className={'rec-delta ' + (delta < 0 ? 'down' : 'up')}>{delta >= 0 ? '+' : ''}{fmt(Math.floor(delta))}</span></span>
        <button className="primary" onClick={() => { dispatch({ type: 'reconcile', castId: rec.id, mods }); onDone(); }}>Apply</button>
        <button className="ghost" onClick={onDone}>Cancel</button>
      </div>
      <p className="hint">Reconciling fixes the numbers for that cast: totals, enemy HP and its future DoT/HoT ticks. It doesn&apos;t put back or take away buffs on the current board, so adjust those yourself if needed. Ticks that already happened stay as logged.</p>
    </div>
  );
}

export function Reconcile() {
  const { state } = useStore();
  const casts = state.battle.casts ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  if (!casts.length) return null;
  const list = [...casts].reverse().slice(0, showAll ? undefined : 4);
  return (
    <section className="card">
      <h2>Reconcile casts</h2>
      <p className="hint">Went second, or the enemy shielded or debuffed before your hit? Fix an earlier cast here and the totals update.</p>
      <ul className="casts">
        {list.map((c) => (
          <li key={c.id} className="cast-item">
            <div className="cast-head">
              <span className="log-round">R{c.round}</span>
              <span className="grow"><b>{c.name}</b>{c.crit && <span className="badge badge-crit">crit</span>} {c.damage > 0 && <>dealt <b>{fmt(Math.floor(c.damage))}</b></>}{c.heal > 0 && <> healed <b>{fmt(Math.floor(c.heal))}</b></>}
                {c.gambitNote && <span className="badge badge-gambit" title={c.gambitNote}>gambit</span>}
                {c.reconciled && <div className="hint">Reconciled: {c.reconciled}</div>}
              </span>
              <button className="small" onClick={() => setOpen(open === c.id ? null : c.id)}>{open === c.id ? 'Close' : 'Reconcile'}</button>
            </div>
            {open === c.id && <Editor rec={c} onDone={() => setOpen(null)} />}
          </li>
        ))}
      </ul>
      {casts.length > 4 && <button className="ghost small" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `Show all ${casts.length}`}</button>}
    </section>
  );
}
