import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { BUFFS, BUFF_BY_ID, CATEGORY_LABEL } from '../data/buffs';
import { customBuffDefs } from '../data/customBuff';
import { SOURCES, SOURCE_BY_ID } from '../data/sources';
import { CAST_SCHOOL_COLOR } from '../data/schools';
import { makeBuff } from '../engine/defaults';
import type { BuffDef, BuffInstance, BuffPreset, SourceId } from '../engine/types';
import { focusedFoe, slotOf, useStore } from '../state/store';
import { FoeTabs } from './Foes';
import { EffectSection } from './Effects';
import { Icon } from './Icon';
import { useDeckLead } from './DeckInUse';
import { pileFor } from '../engine/deck';
import { SearchSelect, type Option } from './SearchSelect';
import { AffectsPicker, Num, affectsLabel } from './common';

export type BuffStatus = 'used' | 'dup' | 'active' | 'gambit' | 'idle';

const GROUP_ORDER: BuffDef['category'][] = ['blade', 'trap', 'shield', 'weakness', 'global', 'aura', 'absorb', 'heal-boost', 'heal-debuff'];

/** On the enemy, only "damage it takes" and block-chance auras change your hit. */
export const countsOnEnemy = (d: Pick<BuffDef, 'stat'>) => d.stat === 'incoming' || d.stat === 'block';

/** What a buff's number changes, in a few words ('' for plain damage). */
export function statLabel(b: Pick<BuffDef, 'stat' | 'onEnemy' | 'layer'>): string {
  const enemy = b.layer === 'aura' && b.onEnemy;
  switch (b.stat) {
    case 'healing': return enemy ? 'healing it gets, not counted' : 'healing';
    case 'crit': return 'crit chance';
    case 'pierce': return 'pierce';
    case 'incoming': return enemy ? 'damage it takes' : 'damage you take, not counted';
    case 'block': return enemy ? 'its block chance' : 'your block chance, not counted';
    case 'other': return 'not counted';
    default: return enemy ? 'its damage, not counted' : '';
  }
}

const valueLabel = (d: Pick<BuffDef, 'stat' | 'flat' | 'value'>) => (d.stat === 'other' ? '—' : d.flat ? `${d.value}` : `${d.value > 0 ? '+' : ''}${d.value}%`);

function BuffOptionRow({ def }: { def: BuffDef }) {
  const what = statLabel(def);
  const tagged = def.layer === 'aura' && BUFF_BY_ID[def.id]?.onEnemy;
  return (
    <span className="opt-row" title={def.note}>
      <Icon name={def.category} size={20} color={CAST_SCHOOL_COLOR[def.castSchool]} />
      <span className="opt-name">{def.name}{tagged && <span className="tag">on enemy</span>}</span>
      <span className="opt-meta">{valueLabel(def)} · {affectsLabel(def.affects)}{what ? ` · ${what}` : ''}</span>
    </span>
  );
}

/** Searchable buff library; calls onPick with the chosen definition. */
export function BuffPicker({ onPick, placeholder, filter, custom, forEnemy, leadOptions }: {
  /** fromDeck: picked from the deck-in-use options at the top. */
  onPick: (d: BuffDef, fromDeck?: boolean) => void;
  /** Listed first while nothing is typed (the deck in use). */
  leadOptions?: Option<BuffDef>[];
  placeholder?: string;
  /** Only offer these buffs (keep the function stable, e.g. defined outside the component). */
  filter?: (d: BuffDef) => boolean;
  /** What a typed name can be added as (defaults to every buff type, best guess first). */
  custom?: (name: string) => BuffDef[];
  /** Picking for the enemy's aura slot: label and group each aura by whether it changes your hit. */
  forEnemy?: boolean;
}) {
  const options: Option<BuffDef>[] = useMemo(
    () =>
      BUFFS.filter((d) => !filter || filter(d))
        .map((d) => (forEnemy ? { ...d, onEnemy: true } : d))
        .sort((a, b) => GROUP_ORDER.indexOf(a.category) - GROUP_ORDER.indexOf(b.category)
          // For the enemy: auras that change your hit first, then cards meant for the enemy.
          || (forEnemy ? Number(!countsOnEnemy(a)) - Number(!countsOnEnemy(b)) || Number(!!BUFF_BY_ID[b.id]?.onEnemy) - Number(!!BUFF_BY_ID[a.id]?.onEnemy) : 0))
        .map((d) => ({
          key: d.id,
          label: d.name,
          group: forEnemy ? (countsOnEnemy(d) ? 'Changes your damage' : 'Doesn\u2019t change your damage') : CATEGORY_LABEL[d.category] + 's',
          search: `${d.aliases?.join(' ') ?? ''} ${d.castSchool} ${d.category} ${affectsLabel(d.affects)} ${d.stat} ${d.layer === 'aura' ? (d.castSchool === 'astral' ? 'star astral ' : '') + (d.onEnemy ? 'enemy debuff' : '') : ''} ${d.note ?? ''}`,
          value: d,
          render: <BuffOptionRow def={d} />,
        })),
    [filter, forEnemy],
  );
  // Anything typed can also be added under its own name, prefilled as each buff type.
  const extraOptions = useCallback(
    (q: string): Option<BuffDef>[] =>
      (custom ?? customBuffDefs)(q).map((d, i) => ({
        key: d.id,
        label: d.name,
        group: `Add “${d.name}” as your own`,
        pinnedGroup: true,
        value: d,
        render: (
          <span className="opt-row custom-opt">
            <Icon name={d.category} size={20} />
            <span className="opt-name">{CATEGORY_LABEL[d.category]}{i === 0 && !custom && <span className="tag">best guess</span>}</span>
            <span className="opt-meta">{valueLabel(d)} · {affectsLabel(d.affects)}{statLabel(d) ? ` · ${statLabel(d)}` : ''}</span>
          </span>
        ),
      })),
    [custom],
  );
  return <SearchSelect options={options} leadOptions={leadOptions} extraOptions={extraOptions} placeholder={placeholder ?? 'Add a buff or debuff… (e.g. stormblade, tower, feint), or type any name'} onSelect={(d, o) => onPick(d, o.key.startsWith('deck:'))} />;
}

interface MassEntry { key: string; def: BuffDef; count: number; source: SourceId; side: 'auto' | 'you' | 'enemy' }

/** Build a list of buffs and debuffs (with how many of each) and add them all at once, e.g. for a spell that casts several. */
function MassAddBuffs({ onDone }: { onDone: () => void }) {
  const { state, dispatch } = useStore();
  const [list, setList] = useState<MassEntry[]>([]);
  const pick = (def: BuffDef) => setList((l) => {
    const i = l.findIndex((x) => x.def.id === def.id && x.def.name === def.name);
    return i >= 0 ? l.map((x, j) => (j === i ? { ...x, count: x.count + 1 } : x)) : [...l, { key: newKey(), def, count: 1, source: 'deck', side: 'auto' }];
  });
  const edit = (key: string, p: Partial<MassEntry>) => setList((l) => l.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const total = list.reduce((n, x) => n + x.count, 0);
  // Copies of one spell from one source: only one counts per hit, the rest wait.
  const waits = list.some((x) => x.count > 1 && x.def.layer !== 'aura' && x.def.layer !== 'global');
  const add = () => {
    const buffs = list.flatMap((x) => Array.from({ length: x.count }, () => ({ buff: makeBuff(x.def, x.source, state.settings), side: x.side === 'auto' ? undefined : x.side })));
    dispatch({ type: 'addBuffs', buffs });
    onDone();
  };
  return (
    <div className="mass-add">
      <div className="row gap wrap mass-head">
        <b>Add several at once</b>
        <span className="hint">Pick each buff or debuff the spell gives. Picking one again adds another copy.</span>
      </div>
      <BuffPicker onPick={pick} placeholder="Pick a buff or debuff to add to the list… (e.g. stormblade, feint)" />
      {list.length > 0 && (
        <ol className="mass-list">
          {list.map((x) => (
            <li key={x.key} className="row gap wrap">
              <Icon name={x.def.category} size={20} color={CAST_SCHOOL_COLOR[x.def.castSchool]} />
              <span className="mass-name">{x.def.name}</span>
              <span className="hint">{valueLabel(x.def)}</span>
              <span className="row gap"><span className="hint">×</span><Num value={x.count} min={1} max={20} width={48} title="How many copies" onChange={(v) => edit(x.key, { count: Math.max(1, Math.min(20, v)) })} /></span>
              {x.def.layer !== 'aura' && x.def.layer !== 'global' && (
                <select className={`source-btn src-${x.source}`} value={x.source} title="Source: copies of the same spell from the same source don't stack" onChange={(e) => edit(x.key, { source: e.target.value as SourceId })}>
                  {SOURCES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              )}
              {state.settings.showAdvanced && (
                <select value={x.side} onChange={(e) => edit(x.key, { side: e.target.value as MassEntry['side'] })} title="Which bubble it goes on">
                  <option value="auto">Auto side</option>
                  <option value="you">On you</option>
                  <option value="enemy">On the enemy</option>
                </select>
              )}
              <button className="mini danger" onClick={() => setList((l) => l.filter((y) => y.key !== x.key))} title="Take off the list">✕</button>
            </li>
          ))}
        </ol>
      )}
      {waits && <p className="hint">Copies of the same spell from the same source don’t stack in one hit: one is used and the rest show <span className="badge badge-dup">duplicate, waits</span> until later hits. Pick a different source for copies that do stack.</p>}
      <div className="row gap">
        <button className="small primary" disabled={!total} onClick={add}>Add {total || ''} {total === 1 ? 'buff' : 'buffs'}</button>
        <button className="small ghost" onClick={onDone}>Cancel</button>
        {list.length > 0 && <button className="small ghost" onClick={() => setList([])}>Clear list</button>}
      </div>
    </div>
  );
}

let keySeq = 0;
const newKey = () => 'm' + ++keySeq;

export function BuffSearch() {
  const { state, dispatch } = useStore();
  const [side, setSide] = useState<'auto' | 'you' | 'enemy'>('auto');
  const [mass, setMass] = useState(false);
  const lead = useDeckLead<BuffDef>('buff', (c) => c.buff, (c) => <BuffOptionRow def={c.buff!} />);
  const add = (def: BuffDef, fromDeck?: boolean) => {
    // A copy from the deck in use: main deck first, then item cards, then Treasure Cards (sets the buff's source).
    const d = fromDeck ? state.decks.find((x) => x.id === state.deckInUse) : undefined;
    const pile = d ? pileFor(d, state.battle.deckUsed, 'buff:' + def.id) : null;
    const source: SourceId = pile === 'tc' ? 'tc' : pile === 'item' ? 'item' : 'deck';
    dispatch({ type: 'addBuff', buff: makeBuff(def, source, state.settings), side: side === 'auto' ? undefined : side, fromDeck });
  };
  if (mass) return <MassAddBuffs onDone={() => setMass(false)} />;
  return (
    <div className="row gap buff-search">
      <div className="grow"><BuffPicker onPick={add} leadOptions={lead} /></div>
      {state.settings.showAdvanced && (
        <select value={side} onChange={(e) => setSide(e.target.value as typeof side)} title="Which bubble the buff goes on">
          <option value="auto">Auto side</option>
          <option value="you">On you</option>
          <option value="enemy">On the enemy</option>
        </select>
      )}
      <button className="small" onClick={() => setMass(true)} title="Add several buffs and debuffs at once, e.g. a spell that casts more than one">+ Add several</button>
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
  const note = buff.defId ? BUFF_BY_ID[buff.defId]?.note : undefined;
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
          <span className="cat">{CATEGORY_LABEL[buff.category]}{statLabel(buff) ? ` (${statLabel(buff)})` : ''}</span>
          {note && <span className="buff-note" title={note}>ℹ</span>}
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

const presetId = (name: string) => 'preset-' + name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');

function presetSummary(p: BuffPreset) {
  const names = [...p.buffs, ...(p.aura ? [p.aura] : [])].map((x) => `${x.name} ${x.flat ? x.value : `${x.value > 0 ? '+' : ''}${x.value}%`}`);
  return names.join(', ') || 'empty';
}

/** Save what's on your bubble (and your aura) under a name, and load it back in one click. */
export function PresetBar() {
  const { state, dispatch } = useStore();
  const b = state.battle;
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [replace, setReplace] = useState(false);
  const presets = state.buffPresets;
  const nothing = b.you.length === 0 && !b.aura;
  const existing = presets.find((p) => p.id === presetId(name));
  const save = () => {
    if (!name.trim() || nothing) return;
    dispatch({ type: 'savePreset', preset: { id: presetId(name), name: name.trim(), buffs: b.you, aura: b.aura } });
    setNaming(false);
    setName('');
  };
  return (
    <div className="preset-bar">
      <span className="preset-label">Presets</span>
      {presets.length === 0 && !naming && <span className="hint">Set up the buffs on you, then save them to load in one click next time.</span>}
      {presets.map((p) => (
        <span key={p.id} className="preset-chip">
          <button className="preset-load" title={`${replace ? 'Replace your buffs with' : 'Add'}: ${presetSummary(p)}`} onClick={() => dispatch({ type: 'applyPreset', preset: p, replace })}>
            {p.name} <span className="count">{p.buffs.length + (p.aura ? 1 : 0)}</span>
          </button>
          <button className="preset-del" title={`Delete preset “${p.name}”`} onClick={() => { if (confirm(`Delete preset “${p.name}”?`)) dispatch({ type: 'deletePreset', id: p.id }); }}>✕</button>
        </span>
      ))}
      {presets.length > 0 && (
        <label className="check" title="Off: the preset's buffs go after the ones already on you. On: they replace them.">
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> replace
        </label>
      )}
      {naming ? (
        <span className="preset-save">
          <input autoFocus value={name} placeholder="Preset name, e.g. Storm opener" list="preset-names"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setNaming(false); }} />
          <datalist id="preset-names">{presets.map((p) => <option key={p.id} value={p.name} />)}</datalist>
          <button className="mini" disabled={!name.trim()} onClick={save}>{existing ? 'Overwrite' : 'Save'}</button>
          <button className="mini ghost" onClick={() => setNaming(false)}>Cancel</button>
        </span>
      ) : (
        <button className="mini ghost" disabled={nothing} title={nothing ? 'Add buffs on you (or an aura) first' : 'Save the buffs on you and your aura as a preset'} onClick={() => { setNaming(true); setName(''); }}>+ Save current</button>
      )}
    </div>
  );
}

const isAura = (d: BuffDef) => d.layer === 'aura' && d.id !== 'aura-custom';
const customEnemyAura = (name: string): BuffDef[] => {
  const n = name.trim();
  return n ? [{ ...BUFF_BY_ID['enemy-aura-custom'], id: 'custom-enemy-aura', name: n, note: undefined }] : [];
};

/** The enemy's aura slot (Attenuate cast on it, or an aura it cast on itself), shown in the Target panel. */
export function EnemyAuraSlot({ active }: { active: boolean }) {
  const { state, dispatch } = useStore();
  const a = state.battle.enemyAura;
  return (
    <div className="enemy-aura">
      <h3><Icon name="aura" size={18} /> Aura on the enemy <span className="hint">— one at a time. Only “damage it takes” auras (Attenuate, or its own Fortify) and Conviction change your hit</span></h3>
      {a && <ol className="buff-list"><BuffRow buff={a} index={0} status={active ? 'active' : 'idle'} showOrder={false} /></ol>}
      <BuffPicker
        filter={isAura}
        forEnemy
        custom={customEnemyAura}
        placeholder={a ? 'Replace it with another aura…' : 'Add an aura on the enemy… (e.g. attenuate, conviction), or type any name'}
        onPick={(def) => dispatch({ type: 'addBuff', buff: makeBuff(def, 'deck', state.settings), side: 'enemy' })}
      />
    </div>
  );
}

export function BuffBoard({ used, dups, active, gambit }: { used: Set<string>; dups: Set<string>; active: Set<string>; gambit: Set<string> }) {
  const { state, dispatch } = useStore();
  const b = state.battle;
  const several = state.foes.length > 1;
  const status = (x: BuffInstance): BuffStatus => (gambit.has(x.uid) ? 'gambit' : used.has(x.uid) ? 'used' : dups.has(x.uid) ? 'dup' : active.has(x.uid) ? 'active' : 'idle');
  const list = (items: BuffInstance[], title: string, hint: string, readOrder: string, extra?: ReactNode) => (
    <div className="bubble">
      <h3>{title} <span className="hint">— {hint}; read {readOrder}</span></h3>
      {extra}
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
        <div className="row gap">
          <label className="field inline small" title="Pick which side a buff goes on, and show shields on you and the enemy's own charms">
            <input type="checkbox" checked={state.settings.showAdvanced} onChange={(e) => dispatch({ type: 'settings', settings: { ...state.settings, showAdvanced: e.target.checked } })} />
            <span>Advanced</span>
          </label>
          <button className="ghost" onClick={() => dispatch({ type: 'clearBuffs' })}>Clear all</button>
        </div>
      </div>
      <p className="hint">Add buffs in the order they were cast. Pick each buff&apos;s <b>source</b>: copies of the same spell from the same source don&apos;t stack, and the extra copy waits for the next hit. Buffs marked <span className="badge badge-used">used</span> will be used up by the spell below.</p>
      <BuffSearch />
      <div className="bubbles">
        {list(b.you, 'On you', 'blades, weaknesses, heal modifiers' + (state.settings.showAdvanced ? ', shields on you' : ''), ord(state.settings.charmOrder), <PresetBar />)}
        <EffectSection on="you" removing={gambit} />
        {list(b.enemy, several ? `On ${focusedFoe(state).name}` : 'On the enemy', 'traps, shields, absorbs' + (state.settings.showAdvanced ? ', the enemy\u2019s own charms' : ''), ord(state.settings.wardOrder), several ? <FoeTabs /> : undefined)}
      </div>
      <div className="slots">
        <div className="slot">
          <h3><Icon name="aura" size={18} /> Your aura <span className="hint">— one at a time, lasts several rounds</span></h3>
          {b.aura ? <ol className="buff-list"><BuffRow buff={b.aura} index={0} status={status(b.aura)} showOrder={false} /></ol> : <p className="empty">No aura. Type &quot;aura&quot; in the search box to see them all.</p>}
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
