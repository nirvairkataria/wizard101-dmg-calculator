import { useCallback, useMemo, useState } from 'react';
import { BUFFS, CATEGORY_LABEL } from '../data/buffs';
import { customBuffDefs } from '../data/customBuff';
import { SOURCES, SOURCE_BY_ID } from '../data/sources';
import { CAST_SCHOOL_COLOR } from '../data/schools';
import { makeBuff } from '../engine/defaults';
import type { BuffDef, BuffInstance, SourceId } from '../engine/types';
import { slotOf, useStore } from '../state/store';
import { Icon } from './Icon';
import { SearchSelect, type Option } from './SearchSelect';
import { AffectsPicker, Num, affectsLabel } from './common';

export type BuffStatus = 'used' | 'dup' | 'active' | 'gambit' | 'idle';

const GROUP_ORDER: BuffDef['category'][] = ['blade', 'trap', 'shield', 'weakness', 'global', 'aura', 'absorb', 'heal-boost', 'heal-debuff'];

function BuffOptionRow({ def }: { def: BuffDef }) {
  return (
    <span className="opt-row">
      <Icon name={def.category} size={20} color={CAST_SCHOOL_COLOR[def.castSchool]} />
      <span className="opt-name">{def.name}</span>
      <span className="opt-meta">{def.flat ? def.value : `${def.value > 0 ? '+' : ''}${def.value}%`} · {affectsLabel(def.affects)}{def.stat === 'healing' ? ' · healing' : def.stat === 'crit' ? ' · crit chance' : ''}</span>
    </span>
  );
}

/** Searchable buff library; calls onPick with the chosen definition. */
export function BuffPicker({ onPick, placeholder }: { onPick: (d: BuffDef) => void; placeholder?: string }) {
  const options: Option<BuffDef>[] = useMemo(
    () =>
      [...BUFFS]
        .sort((a, b) => GROUP_ORDER.indexOf(a.category) - GROUP_ORDER.indexOf(b.category))
        .map((d) => ({
          key: d.id,
          label: d.name,
          group: CATEGORY_LABEL[d.category] + 's',
          search: `${d.aliases?.join(' ') ?? ''} ${d.castSchool} ${d.category} ${affectsLabel(d.affects)}`,
          value: d,
          render: <BuffOptionRow def={d} />,
        })),
    [],
  );
  // Anything typed can also be added under its own name, prefilled as each buff type.
  const extraOptions = useCallback(
    (q: string): Option<BuffDef>[] =>
      customBuffDefs(q).map((d, i) => ({
        key: d.id,
        label: d.name,
        group: `Add “${d.name}” as your own`,
        pinnedGroup: true,
        value: d,
        render: (
          <span className="opt-row custom-opt">
            <Icon name={d.category} size={20} />
            <span className="opt-name">{CATEGORY_LABEL[d.category]}{i === 0 && <span className="tag">best guess</span>}</span>
            <span className="opt-meta">{d.flat ? d.value : `${d.value > 0 ? '+' : ''}${d.value}%`} · {affectsLabel(d.affects)}{d.stat === 'healing' ? ' · healing' : ''}</span>
          </span>
        ),
      })),
    [],
  );
  return <SearchSelect options={options} extraOptions={extraOptions} placeholder={placeholder ?? 'Add a buff or debuff… (e.g. stormblade, tower, feint), or type any name'} onSelect={onPick} />;
}

export function BuffSearch() {
  const { state, dispatch } = useStore();
  const [side, setSide] = useState<'auto' | 'you' | 'enemy'>('auto');
  return (
    <div className="row gap buff-search">
      <div className="grow"><BuffPicker onPick={(def) => dispatch({ type: 'addBuff', buff: makeBuff(def, 'deck', state.settings), side: side === 'auto' ? undefined : side })} /></div>
      {state.settings.showAdvanced && (
        <select value={side} onChange={(e) => setSide(e.target.value as typeof side)} title="Which bubble the buff goes on">
          <option value="auto">Auto side</option>
          <option value="you">On you</option>
          <option value="enemy">On the enemy</option>
        </select>
      )}
    </div>
  );
}

function SourcePicker({ buff, onChange }: { buff: BuffInstance; onChange: (b: BuffInstance) => void }) {
  const { state } = useStore();
  const enchantable = buff.category === 'blade' || buff.category === 'trap';
  const change = (source: SourceId) => {
    const was = SOURCE_BY_ID[buff.source].enchanted;
    const now = SOURCE_BY_ID[source].enchanted;
    let value = buff.value;
    if (enchantable && was !== now) value += now ? state.settings.enchantBonus : -state.settings.enchantBonus;
    onChange({ ...buff, source, value });
  };
  return (
    <span className="source-picker">
      <select className={`source-btn src-${buff.source}`} value={buff.source} onChange={(e) => change(e.target.value as SourceId)} title={SOURCE_BY_ID[buff.source].description}>
        {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      {buff.source === 'custom' && (
        <Num value={buff.customStack} min={1} width={44} title="Stack id: same name + same number = same spell" onChange={(v) => onChange({ ...buff, customStack: v })} />
      )}
    </span>
  );
}

export function BuffRow({ buff, index, status, showOrder = true, canUp, canDown }: {
  buff: BuffInstance; index: number; status: BuffStatus; showOrder?: boolean; canUp?: boolean; canDown?: boolean;
}) {
  const { dispatch } = useStore();
  const update = (b: BuffInstance) => dispatch({ type: 'updateBuff', buff: b });
  const statusLabel = { used: 'used', dup: 'duplicate, waits', active: 'applies', gambit: 'gambit removes', idle: '' }[status];
  return (
    <li className={`buff-row status-${status}`} style={{ ['--c' as string]: CAST_SCHOOL_COLOR[buff.castSchool] }}>
      {showOrder && <span className="order" title="Cast order (1 = cast first)">{index + 1}</span>}
      <Icon name={buff.category} size={24} color={CAST_SCHOOL_COLOR[buff.castSchool]} title={CATEGORY_LABEL[buff.category]} />
      <div className="buff-main">
        <div className="buff-line">
          <input className="buff-name" value={buff.name} onChange={(e) => update({ ...buff, name: e.target.value })} />
          <Num value={buff.value} onChange={(v) => update({ ...buff, value: v })} suffix={buff.flat ? '' : '%'} width={58} />
          {buff.layer === 'aura' && (
            <span className="rounds"><Num value={buff.roundsLeft ?? 0} min={0} width={44} onChange={(v) => update({ ...buff, roundsLeft: v })} /> rds</span>
          )}
          {buff.layer !== 'aura' && buff.layer !== 'global' && <SourcePicker buff={buff} onChange={update} />}
          {statusLabel && <span className={`badge badge-${status}`}>{statusLabel}</span>}
        </div>
        <div className="buff-line small">
          <span className="cat">{CATEGORY_LABEL[buff.category]}{buff.stat === 'healing' ? ' (healing)' : buff.stat === 'crit' ? ' (crit chance)' : ''}</span>
          <AffectsPicker value={buff.affects} onChange={(a) => update({ ...buff, affects: a })} />
        </div>
      </div>
      <div className="row-actions">
        {showOrder && <button className="mini" disabled={!canUp} onClick={() => dispatch({ type: 'moveBuff', uid: buff.uid, dir: -1 })} title="Cast earlier">▲</button>}
        {showOrder && <button className="mini" disabled={!canDown} onClick={() => dispatch({ type: 'moveBuff', uid: buff.uid, dir: 1 })} title="Cast later">▼</button>}
        <button className="mini danger" onClick={() => dispatch({ type: 'removeBuff', uid: buff.uid })} title="Remove">✕</button>
      </div>
    </li>
  );
}

export function BuffBoard({ used, dups, active, gambit }: { used: Set<string>; dups: Set<string>; active: Set<string>; gambit: Set<string> }) {
  const { state, dispatch } = useStore();
  const b = state.battle;
  const status = (x: BuffInstance): BuffStatus => (gambit.has(x.uid) ? 'gambit' : used.has(x.uid) ? 'used' : dups.has(x.uid) ? 'dup' : active.has(x.uid) ? 'active' : 'idle');
  const list = (items: BuffInstance[], title: string, hint: string, readOrder: string) => (
    <div className="bubble">
      <h3>{title} <span className="hint">— {hint}; read {readOrder}</span></h3>
      {items.length === 0 ? <p className="empty">Nothing here yet.</p> : (
        <ol className="buff-list">
          {items.map((x, i) => <BuffRow key={x.uid} buff={x} index={i} status={status(x)} canUp={i > 0} canDown={i < items.length - 1} />)}
        </ol>
      )}
    </div>
  );
  const ord = (o: 'fifo' | 'lifo') => (o === 'fifo' ? 'oldest first' : 'newest first');
  return (
    <section className="card">
      <div className="card-head">
        <h2>Buffs & debuffs</h2>
        <button className="ghost" onClick={() => dispatch({ type: 'clearBuffs' })}>Clear all</button>
      </div>
      <p className="hint">Add buffs in the order they were cast. Pick each buff&apos;s <b>source</b>: copies of the same spell from the same source don&apos;t stack, and the extra copy waits for the next hit. Buffs marked <span className="badge badge-used">used</span> will be used up by the spell below.</p>
      <BuffSearch />
      <div className="bubbles">
        {list(b.you, 'On you', 'blades, weaknesses, heal modifiers' + (state.settings.showAdvanced ? ', shields on you' : ''), ord(state.settings.charmOrder))}
        {list(b.enemy, 'On the enemy', 'traps, shields, absorbs' + (state.settings.showAdvanced ? ', the enemy\u2019s own charms' : ''), ord(state.settings.wardOrder))}
      </div>
      <div className="slots">
        <div className="slot">
          <h3><Icon name="aura" size={18} /> Aura <span className="hint">— one at a time, lasts several rounds</span></h3>
          {b.aura ? <ol className="buff-list"><BuffRow buff={b.aura} index={0} status={status(b.aura)} showOrder={false} /></ol> : <p className="empty">No aura. Add &quot;Aura (custom)&quot; from the search box.</p>}
        </div>
        <div className="slot">
          <h3><Icon name="global" size={18} /> Global <span className="hint">— one bubble at a time; a new one replaces it</span></h3>
          {b.global ? <ol className="buff-list"><BuffRow buff={b.global} index={0} status={status(b.global)} showOrder={false} /></ol> : <p className="empty">No global.</p>}
        </div>
      </div>
    </section>
  );
}

export { slotOf };
