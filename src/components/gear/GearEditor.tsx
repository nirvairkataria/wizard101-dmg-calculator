import { useEffect, useMemo, useState } from 'react';
import { cardCatalog, type CardInfo } from '../../data/cards';
import { SCHOOL_INFO } from '../../data/schools';
import { FOLDER_COLORS, newFolder, sortFolders, withFolder } from '../../engine/folders';
import {
  GEAR_PLACES, GEAR_PLACE_LABEL, GEAR_SLOTS, GEAR_STATS, SLOT_LABEL, STAT_INFO, inHouse, statText,
  type GearItem, type GearStat, type GearStatKey,
} from '../../engine/gear';
import type { PetItemCard } from '../../engine/pets';
import { SCHOOLS, type School } from '../../engine/types';
import { useGear } from '../../state/gear';
import { useStore } from '../../state/store';
import { AccountSelect, CharacterSelect } from '../Characters';
import { SearchSelect, type Option } from '../SearchSelect';
import { gearTags, loadGearDb, type GearDbItem } from '../../engine/gearDb';
import { Num, SchoolIcon } from '../common';

/** Search the built-in gear list; picking a piece fills in its slot, school, level, stats and sockets. */
function GearListPick({ onPick }: { onPick: (g: GearDbItem) => void }) {
  const [db, setDb] = useState<GearDbItem[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => { if (!db) loadGearDb().then(setDb, () => setErr('Couldn’t load the gear list. Check your connection.')); };
  const options: Option<GearDbItem>[] = useMemo(() => (db ?? []).map((g, i) => ({
    key: String(i),
    label: g.name,
    search: `${SLOT_LABEL[g.slot]} ${g.school ?? 'any'} ${g.level ? `level ${g.level}` : ''} ${gearTags(g).join(' ')}`,
    value: g,
  })), [db]);
  return (
    <div className="field gear-list-pick">
      <span>Find it in the gear list <span className="hint">about 46,000 pieces: type a name, slot or school, e.g. “dragoon hat”</span></span>
      <SearchSelect options={options} onSelect={onPick} onOpen={load} limit={60} placeholder="Search the gear list…"
        emptyText={db ? 'No matches' : err || 'Loading the gear list…'}
        renderOption={(o) => {
          const g = o.value;
          const top = g.stats.slice(0, 5).map(statText).join(', ');
          return (
            <span className="opt-row">
              {g.school ? <SchoolIcon school={g.school} size={14} /> : <span className="icon-gap" />}
              <span className="opt-name">{g.name}</span>
              <span className="opt-meta">{[SLOT_LABEL[g.slot], g.level ? `Lv ${g.level}` : '', top, ...gearTags(g)].filter(Boolean).join(' · ')}</span>
            </span>
          );
        }} />
      {err && <p className="warn-text">{err}</p>}
    </div>
  );
}

function StatRow({ s, onChange, onRemove }: { s: GearStat; onChange: (s: GearStat) => void; onRemove: () => void }) {
  const info = STAT_INFO[s.stat];
  return (
    <li className="row gap gear-stat">
      <select value={s.stat} aria-label="Stat" onChange={(e) => {
        const stat = e.target.value as GearStatKey;
        onChange({ ...s, stat, school: STAT_INFO[stat].school ? s.school : undefined });
      }}>
        {GEAR_STATS.map((k) => <option key={k} value={k}>{STAT_INFO[k].label}</option>)}
      </select>
      {info.school && (
        <select value={s.school ?? ''} aria-label="For school" onChange={(e) => onChange({ ...s, school: (e.target.value || undefined) as School | undefined })}>
          <option value="">All schools</option>
          {SCHOOLS.map((x) => <option key={x} value={x}>{SCHOOL_INFO[x].label}</option>)}
        </select>
      )}
      {s.stat === 'other' && <input value={s.label ?? ''} placeholder="What it is" aria-label="Stat name" onChange={(e) => onChange({ ...s, label: e.target.value })} />}
      <Num value={s.value} onChange={(value) => onChange({ ...s, value })} suffix={info.pct ? '%' : undefined} width={70} />
      <button className="mini ghost danger" onClick={onRemove} title="Remove">✕</button>
    </li>
  );
}

export function GearEditor({ item: start, isNew, houses, names, onClose }: {
  item: GearItem; isNew: boolean; houses: string[];
  /** Names of gear you've added, for suggestions. */
  names: string[];
  onClose: () => void;
}) {
  const { gear, dispatch } = useGear();
  const { state } = useStore();
  const [item, setItem] = useState<GearItem>(start);
  const [newFolderName, setNewFolderName] = useState<string | null>(null);
  const [fromList, setFromList] = useState(false);
  const pick = (g: GearDbItem) => {
    setItem((cur) => ({ ...cur, name: g.name, slot: g.slot, school: g.school, level: g.level, stats: g.stats.map((x) => ({ ...x })), sockets: g.sockets || undefined }));
    setFromList(true);
  };
  const set = (p: Partial<GearItem>) => setItem((cur) => ({ ...cur, ...p }));
  const setLoc = (p: Partial<GearItem['location']>) => setItem((cur) => ({ ...cur, location: { ...cur.location, ...p } }));
  const folders = sortFolders(gear.folders);
  const myAccount = state.characters.find((c) => c.id === state.activeCharacter)?.account ?? '';

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  const catalog = useMemo(() => cardCatalog(state.customSpells), [state.customSpells]);
  const cardOpts: Option<PetItemCard>[] = useMemo(() => {
    const known = new Set(catalog.map((c) => c.name.toLowerCase()));
    const seen = new Map<string, string>();
    for (const g of gear.items) for (const c of g.cards) if (!known.has(c.name.toLowerCase())) seen.set(c.name.toLowerCase(), c.name);
    return [
      ...[...seen.values()].map((n) => ({ key: 'seen:' + n, label: n, group: 'On your gear', value: { name: n, count: 1 } })),
      ...catalog.map((c: CardInfo) => ({
        key: c.key, label: c.name, search: `${c.school} ${c.type}`,
        value: { name: c.name, key: c.key, count: 1 },
        render: <span className="opt-row"><SchoolIcon school={c.school} size={14} /><span className="opt-name">{c.name}</span><span className="opt-meta">{c.type} · {c.lines[0] ?? ''}</span></span>,
      })),
    ];
  }, [catalog, gear.items]);
  const addCard = (c: PetItemCard) => {
    const i = item.cards.findIndex((x) => x.name.toLowerCase() === c.name.toLowerCase());
    set({ cards: i < 0 ? [...item.cards, { ...c }] : item.cards.map((x, j) => (j === i ? { ...x, count: x.count + 1 } : x)) });
  };
  const addFolder = () => {
    const name = newFolderName?.trim();
    if (!name) return setNewFolderName(null);
    const existing = gear.folders.find((f) => f.name.toLowerCase() === name.toLowerCase());
    const f = existing ?? newFolder(name, FOLDER_COLORS[gear.folders.length % FOLDER_COLORS.length]);
    if (!existing) dispatch({ type: 'saveFolder', folder: f });
    setItem((cur) => withFolder(cur, f.id, true));
    setNewFolderName(null);
  };
  const save = () => {
    const loc = item.location;
    // Only keep the details that go with the place.
    const location = {
      place: loc.place,
      ...(loc.place !== 'shared' && loc.character ? { character: loc.character } : {}),
      ...((inHouse(loc.place) || loc.place === 'other' || loc.place === 'shared') && loc.detail?.trim() ? { detail: loc.detail.trim() } : {}),
    };
    dispatch({ type: 'saveGear', item: { ...item, name: item.name.trim(), location, stats: item.stats.filter((s) => s.value !== 0 || s.stat === 'other') } });
    onClose();
  };

  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card modal pet-editor gear-editor" role="dialog" aria-label={isNew ? 'Add gear' : 'Edit gear'}>
        <div className="card-head">
          <h2>{isNew ? 'Add gear' : `Edit ${item.name || 'gear'}`}</h2>
          <button className={'star ghost' + (item.favorite ? ' on' : '')} onClick={() => set({ favorite: !item.favorite })} title="Favourite">{item.favorite ? '★' : '☆'}</button>
        </div>

        <div className="pet-form">
          <GearListPick onPick={pick} />
          {fromList && <p className="hint">Filled in from the gear list. Level-scaling gear comes in many versions, so check the stats match yours.</p>}
          <div className="row gap wrap">
            <label className="field grow"><span>Name</span>
              <input value={item.name} list="gear-names" placeholder="e.g. Hat of the Shrouded Fog" autoFocus={isNew} onChange={(e) => set({ name: e.target.value })} />
              <datalist id="gear-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
            </label>
            <label className="field"><span>Slot</span>
              <select value={item.slot} onChange={(e) => set({ slot: e.target.value as GearItem['slot'] })}>{GEAR_SLOTS.map((s) => <option key={s} value={s}>{SLOT_LABEL[s]}</option>)}</select>
            </label>
            <label className="field"><span>School</span>
              <select value={item.school ?? ''} onChange={(e) => set({ school: (e.target.value || null) as School | null })}>
                <option value="">Any school</option>
                {SCHOOLS.map((s) => <option key={s} value={s}>{SCHOOL_INFO[s].label}</option>)}
              </select>
            </label>
            <label className="field"><span>Level</span>
              <Num value={item.level ?? 0} min={0} width={64} onChange={(v) => set({ level: v > 0 ? v : undefined })} />
            </label>
          </div>

          <div className="field">
            <span>Folders <span className="hint">click to put it in or take it out; gear can be in several</span></span>
            <div className="folder-picks">
              {folders.map((f) => {
                const on = !!item.folders?.includes(f.id);
                return (
                  <button key={f.id} type="button" className={'folder-tab' + (on ? ' on' : '')} style={{ ['--c' as string]: f.color }} aria-pressed={on}
                    onClick={() => setItem((cur) => withFolder(cur, f.id, !on))}>
                    <span className="folder-dot" />{f.name}{on ? ' ✓' : ''}
                  </button>
                );
              })}
              {newFolderName !== null
                ? (
                  <span className="row gap">
                    <input value={newFolderName} autoFocus placeholder="New folder name" aria-label="New folder name" onChange={(e) => setNewFolderName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addFolder(); } if (e.key === 'Escape') { e.stopPropagation(); setNewFolderName(null); } }} />
                    <button className="small" onClick={addFolder}>Add</button>
                    <button className="small ghost" onClick={() => setNewFolderName(null)}>Cancel</button>
                  </span>
                )
                : <button type="button" className="folder-tab add" onClick={() => setNewFolderName('')}>+ New folder</button>}
            </div>
          </div>

          <fieldset className="pet-section">
            <legend>Where it is</legend>
            <div className="seg place-seg">
              {GEAR_PLACES.map((p) => (
                <button key={p} className={item.location.place === p ? 'on' : ''}
                  onClick={() => setLoc({ place: p, detail: p === 'shared' ? myAccount : item.location.place === 'shared' || (inHouse(p) !== inHouse(item.location.place)) ? undefined : item.location.detail })}>
                  {GEAR_PLACE_LABEL[p]}
                </button>
              ))}
            </div>
            <div className="row gap wrap">
              {inHouse(item.location.place) && (
                <label className="field grow"><span>Which house</span>
                  <input list="gear-houses" value={item.location.detail ?? ''} placeholder="e.g. Sultan's Palace" onChange={(e) => setLoc({ detail: e.target.value })} />
                  <datalist id="gear-houses">{houses.map((h) => <option key={h} value={h} />)}</datalist>
                </label>
              )}
              {item.location.place === 'other' && (
                <label className="field grow"><span>Where</span><input value={item.location.detail ?? ''} placeholder="e.g. Attic, Gift box" onChange={(e) => setLoc({ detail: e.target.value })} /></label>
              )}
              {item.location.place === 'shared'
                ? <label className="field"><span>Shared Bank of</span><AccountSelect value={item.location.detail} onChange={(detail) => setLoc({ detail })} /></label>
                : <label className="field"><span>Character</span><CharacterSelect value={item.location.character} none="Not set" onChange={(character) => setLoc({ character })} /></label>}
            </div>
          </fieldset>

          <fieldset className="pet-section">
            <legend>Stats <span className="hint">optional</span></legend>
            {item.stats.length > 0 && (
              <ul className="gear-stats">
                {item.stats.map((s, i) => (
                  <StatRow key={i} s={s} onChange={(n) => set({ stats: item.stats.map((x, j) => (j === i ? n : x)) })} onRemove={() => set({ stats: item.stats.filter((_, j) => j !== i) })} />
                ))}
              </ul>
            )}
            <div className="row gap wrap">
              {(['damage', 'resist', 'critical', 'block', 'pierce', 'accuracy', 'health', 'powerPip'] as GearStatKey[]).map((k) => (
                <button key={k} className="mini" onClick={() => set({ stats: [...item.stats, { stat: k, value: 0, ...(STAT_INFO[k].school && item.school ? { school: item.school } : {}) }] })}>+ {STAT_INFO[k].label}</button>
              ))}
              <button className="mini" onClick={() => set({ stats: [...item.stats, { stat: 'other', value: 0 }] })}>+ Other stat</button>
            </div>
            <label className="field"><span>Jewel sockets</span><input value={item.sockets ?? ''} placeholder="e.g. 2 Circle (Fire Opal), 1 Square empty" onChange={(e) => set({ sockets: e.target.value || undefined })} /></label>
          </fieldset>

          <fieldset className="pet-section">
            <legend>Item cards</legend>
            {item.cards.length > 0 && (
              <ul className="pet-cards">
                {item.cards.map((c, i) => (
                  <li key={c.name + i}>
                    <span className="card-name">{c.name}</span>
                    <Num value={c.count} min={1} width={48} onChange={(v) => set({ cards: item.cards.map((x, j) => (j === i ? { ...x, count: Math.max(1, v) } : x)) })} suffix="×" />
                    <button className="mini ghost danger" onClick={() => set({ cards: item.cards.filter((_, j) => j !== i) })} title="Remove">✕</button>
                  </li>
                ))}
              </ul>
            )}
            <SearchSelect options={cardOpts} onSelect={addCard} placeholder="Add an item card (search spells, or type its name)…"
              extraOptions={(q) => (q.trim().length < 2 ? [] : [{
                key: 'new-card', label: `Add “${q.trim()}”`, group: 'Not in the list', pinnedGroup: true, value: { name: q.trim(), count: 1 },
                render: <span className="opt-row custom-opt"><span className="opt-name">Add “{q.trim()}” as an item card</span></span>,
              }])} />
          </fieldset>

          <label className="field"><span>Notes</span><textarea rows={2} value={item.notes} placeholder="Anything else: what it's for, who it's for…" onChange={(e) => set({ notes: e.target.value })} /></label>
        </div>

        <div className="row gap modal-actions">
          {!isNew && <button className="ghost danger" onClick={() => { if (confirm(`Delete ${item.name || 'this gear'}?`)) { dispatch({ type: 'deleteGear', ids: [item.id] }); onClose(); } }}>Delete</button>}
          <span className="grow" />
          <button className="ghost" onClick={onClose}>Cancel</button>
          <button className="primary" onClick={save}>{isNew ? 'Add gear' : 'Save'}</button>
        </div>
      </div>
    </div>
  );
}
