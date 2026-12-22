import { useMemo, useRef, useState } from 'react';
import { SCHOOL_INFO } from '../../data/schools';
import { ALL, NO_FOLDER, foldersOf, inFolder, sortFolders, type FolderView } from '../../engine/folders';
import {
  GEAR_PLACES, GEAR_PLACE_LABEL, GEAR_SLOTS, GEAR_STATS, SLOT_LABEL, STAT_INFO, activeGearFilters, emptyGearFilter, fixGearData, gearHouses, gearLocationLabel, inHouse, matchGear, newGear, sortGear, statText,
  type GearFilter, type GearItem, type GearPlace, type GearSort, type GearStatKey,
} from '../../engine/gear';
import { SCHOOLS, type School } from '../../engine/types';
import { GearStoreProvider, useGear } from '../../state/gear';
import { useStore } from '../../state/store';
import { AccountSelect, CharacterSelect } from '../Characters';
import { FolderBar } from '../FolderBar';
import { SearchSelect, type Option } from '../SearchSelect';
import { SchoolIcon } from '../common';
import { download, todayStamp } from '../../util/files';
import { GearEditor } from './GearEditor';

const GEAR_DRAG = 'application/x-w101-gear';

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** House names from your pets, so gear and pets share one list. */
function petHouses(): string[] {
  try {
    const d = JSON.parse(localStorage.getItem('w101-pets:v1') ?? '{}');
    return (Array.isArray(d.pets) ? d.pets : []).filter((p: { location?: { place?: string } }) => p?.location?.place === 'house').map((p: { location: { detail?: string } }) => p.location.detail ?? '').filter(Boolean);
  } catch {
    return [];
  }
}

function Backup({ onClose }: { onClose: () => void }) {
  const { gear, dispatch } = useGear();
  const { state: { characters } } = useStore();
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ReturnType<typeof fixGearData> | null>(null);
  const [err, setErr] = useState('');
  const exportCsv = () => {
    const head = ['Name', 'Folders', 'Slot', 'School', 'Level', 'Stats', 'Item cards', 'Sockets', 'Location', 'Notes'];
    const rows = gear.items.map((g) => [g.name, foldersOf(g, gear.folders).map((f) => f.name).join('; '), SLOT_LABEL[g.slot], g.school ? SCHOOL_INFO[g.school].label : 'Any', g.level ? String(g.level) : '',
      g.stats.map(statText).join('; '), g.cards.map((c) => (c.count > 1 ? `${c.name} ×${c.count}` : c.name)).join('; '), g.sockets ?? '', gearLocationLabel(g.location, characters), g.notes]);
    download(`wizard101-gear-${todayStamp()}.csv`, [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
  };
  const read = async (f: File) => {
    try {
      const raw = JSON.parse(await f.text());
      // A full backup holds the gear under "gear".
      const data = fixGearData(raw.gear ?? raw);
      if (!data.items.length) throw new Error('empty');
      setPending(data); setErr('');
    } catch {
      setErr('That file doesn’t have gear from this app in it.');
    }
  };
  return (
    <div className="backup-box">
      <p className="hint">Your gear is saved in this browser. The full backup under Rules &amp; settings saves everything at once (and can sync with Google Drive).</p>
      <div className="row gap wrap">
        <button className="small" onClick={() => download(`wizard101-gear-${todayStamp()}.json`, JSON.stringify({ app: 'w101-gear', version: 1, ...gear }, null, 1))} disabled={!gear.items.length}>Download gear backup (.json)</button>
        <button className="small" onClick={exportCsv} disabled={!gear.items.length}>Download table (.csv for spreadsheets)</button>
        <button className="small" onClick={() => file.current?.click()}>Load a backup…</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ''; }} />
        <button className="small ghost" onClick={onClose}>Close</button>
      </div>
      {err && <p className="warn-text">{err}</p>}
      {pending && (
        <div className="row gap wrap import-ask">
          <span>The backup has {pending.items.length} piece{pending.items.length === 1 ? '' : 's'} of gear.</span>
          <button className="small primary" onClick={() => { dispatch({ type: 'import', data: pending, replace: false }); setPending(null); onClose(); }}>Add to my gear</button>
          <button className="small danger" onClick={() => { if (confirm(`Replace your ${gear.items.length} pieces of gear with the backup?`)) { dispatch({ type: 'import', data: pending, replace: true }); setPending(null); onClose(); } }}>Replace my gear</button>
          <button className="small ghost" onClick={() => setPending(null)}>Cancel</button>
        </div>
      )}
    </div>
  );
}

function Filters({ f, set, shown, total, houses }: { f: GearFilter; set: (f: GearFilter) => void; shown: number; total: number; houses: string[] }) {
  const { gear } = useGear();
  const cards: Option<string>[] = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of gear.items) for (const c of g.cards) m.set(c.name.toLowerCase(), c.name);
    return [...m].sort((a, b) => a[1].localeCompare(b[1])).map(([k, v]) => ({ key: k, label: v, value: k }));
  }, [gear.items]);
  const statOpts: Option<GearStatKey>[] = GEAR_STATS.filter((k) => k !== 'other').map((k) => ({ key: k, label: STAT_INFO[k].label, value: k }));
  const n = activeGearFilters(f);
  return (
    <div className="pet-filters">
      <input type="search" className="grow full" value={f.text} placeholder="Search names, stats, item cards, places, notes… (e.g. “fire damage”)" onChange={(e) => set({ ...f, text: e.target.value })} />
      <div className="row gap wrap filter-row">
        <span className="filter-label">Stats</span>
        <div className="filter-pick"><SearchSelect options={statOpts} onSelect={(k: GearStatKey) => !f.stats.includes(k) && set({ ...f, stats: [...f.stats, k] })} placeholder="Has stat…" /></div>
        <div className="seg" role="radiogroup" aria-label="Stat match">
          <button role="radio" aria-checked={f.statMode === 'all'} className={f.statMode === 'all' ? 'on' : ''} onClick={() => set({ ...f, statMode: 'all' })}>Has all (AND)</button>
          <button role="radio" aria-checked={f.statMode === 'any'} className={f.statMode === 'any' ? 'on' : ''} onClick={() => set({ ...f, statMode: 'any' })}>Has any (OR)</button>
        </div>
        {f.stats.map((k, i) => (
          <span key={k} className="row gap">
            {i > 0 && <span className="and-or">{f.statMode === 'all' ? 'and' : 'or'}</span>}
            <span className="card-chip hit">{STAT_INFO[k].label}<button type="button" className="t-chip-x" onClick={() => set({ ...f, stats: f.stats.filter((x) => x !== k) })}>✕</button></span>
          </span>
        ))}
        <span className="filter-label">Item cards</span>
        <div className="filter-pick"><SearchSelect options={cards} onSelect={(c: string) => !f.cards.includes(c) && set({ ...f, cards: [...f.cards, c] })} placeholder={cards.length ? 'Gives item card…' : 'No item cards yet'} /></div>
        {f.cards.map((c) => <span key={c} className="card-chip">{cards.find((o) => o.value === c)?.label ?? c}<button type="button" className="t-chip-x" onClick={() => set({ ...f, cards: f.cards.filter((x) => x !== c) })}>✕</button></span>)}
      </div>
      <div className="row gap wrap">
        <CharacterSelect value={f.character} onChange={(c) => set({ ...f, character: c ?? '' })} none="Any character" />
        <select value={f.slot} aria-label="Slot" onChange={(e) => set({ ...f, slot: e.target.value as GearFilter['slot'] })}>
          <option value="any">Any slot</option>
          {GEAR_SLOTS.map((s) => <option key={s} value={s}>{SLOT_LABEL[s]}</option>)}
        </select>
        <select value={f.school} aria-label="School" onChange={(e) => set({ ...f, school: e.target.value as School | 'any' | 'none' })}>
          <option value="any">Any school</option>
          {SCHOOLS.map((s) => <option key={s} value={s}>{SCHOOL_INFO[s].label}</option>)}
          <option value="none">Any-school gear</option>
        </select>
        <select value={inHouse(f.place as GearPlace) && f.house ? `${f.place}:${f.house}` : f.place} aria-label="Location"
          onChange={(e) => { const [p, ...h] = e.target.value.split(':'); set({ ...f, place: p as GearFilter['place'], house: h.join(':') }); }}>
          <option value="any">Anywhere</option>
          {GEAR_PLACES.map((p) => <option key={p} value={p}>{inHouse(p) ? `${GEAR_PLACE_LABEL[p]} (any house)` : GEAR_PLACE_LABEL[p]}</option>)}
          {houses.map((h) => <option key={'v' + h} value={'vault:' + h}>Gear Vault: {h}</option>)}
          {houses.map((h) => <option key={'h' + h} value={'house:' + h}>On House: {h}</option>)}
        </select>
        <label className="check small"><input type="checkbox" checked={f.favorites} onChange={(e) => set({ ...f, favorites: e.target.checked })} /> ★ only</label>
        <span className="grow" />
        <span className="hint">{shown === total ? `${total} piece${total === 1 ? '' : 's'}` : `Showing ${shown} of ${total}`}</span>
        {n > 0 && <button className="small ghost" onClick={() => set(emptyGearFilter())}>Clear filters</button>}
      </div>
      {f.character && <p className="hint filter-note">Includes their account’s Shared Bank.</p>}
    </div>
  );
}

function Bulk({ ids, done, view, houses }: { ids: string[]; done: () => void; view: FolderView; houses: string[] }) {
  const { gear, dispatch } = useGear();
  const [place, setPlace] = useState<GearPlace>('bank');
  const [detail, setDetail] = useState('');
  const [account, setAccount] = useState('');
  const [who, setWho] = useState('');
  const folders = sortFolders(gear.folders);
  const [folder, setFolder] = useState(() => folders.find((f) => f.id !== view)?.id ?? folders[0]?.id ?? '');
  const current = folders.find((f) => f.id === view);
  const tag = (f: string | null, on: boolean) => { dispatch({ type: 'folderGear', ids, folder: f, on }); done(); };
  const move = () => {
    for (const g of gear.items) {
      if (!ids.includes(g.id)) continue;
      const character = place === 'shared' || who === 'none' ? undefined : who || g.location.character;
      const d = place === 'shared' ? account : inHouse(place) || place === 'other' ? detail : '';
      dispatch({ type: 'saveGear', item: { ...g, location: { place, ...(character ? { character } : {}), ...(d.trim() ? { detail: d.trim() } : {}) } } });
    }
    done();
  };
  return (
    <div className="row gap wrap bulk-bar">
      <b>{ids.length} selected</b>
      {folders.length > 0 && (
        <>
          <select value={folder} aria-label="Folder" onChange={(e) => setFolder(e.target.value)}>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <button className="small primary" onClick={() => tag(folder, true)} disabled={!folder}>Add to folder</button>
          <button className="small" onClick={() => tag(folder, false)} disabled={!folder}>Remove from folder</button>
          {current && current.id !== folder && <button className="small" onClick={() => tag(current.id, false)}>Remove from {current.name}</button>}
          <button className="small ghost" onClick={() => tag(null, false)} title="Take them out of every folder">No folders</button>
          <span className="sep" />
        </>
      )}
      <span>Put in</span>
      <select value={place} aria-label="Put in" onChange={(e) => setPlace(e.target.value as GearPlace)}>{GEAR_PLACES.map((p) => <option key={p} value={p}>{GEAR_PLACE_LABEL[p]}</option>)}</select>
      {(inHouse(place) || place === 'other') && (
        <>
          <input list="bulk-gear-houses" value={detail} placeholder={place === 'other' ? 'Where' : 'Which house'} onChange={(e) => setDetail(e.target.value)} />
          <datalist id="bulk-gear-houses">{houses.map((h) => <option key={h} value={h} />)}</datalist>
        </>
      )}
      {place === 'shared'
        ? <AccountSelect value={account} onChange={setAccount} />
        : <CharacterSelect value={who} onChange={(v) => setWho(v ?? '')} none="Keep their character" label="On character" extra={[['none', 'No character']]} />}
      <button className="small primary" onClick={move}>Move</button>
      <span className="sep" />
      <button className="small danger" onClick={() => { if (confirm(`Delete ${ids.length} piece${ids.length === 1 ? '' : 's'} of gear?`)) { dispatch({ type: 'deleteGear', ids }); done(); } }}>Delete</button>
      <button className="small ghost" onClick={done}>Clear selection</button>
    </div>
  );
}

function GearTable({ list, filter, onEdit, sort, setSort, selected, setSelected, view }: {
  list: GearItem[]; filter: GearFilter; onEdit: (g: GearItem) => void; view: FolderView;
  sort: { by: GearSort; dir: 1 | -1 }; setSort: (s: { by: GearSort; dir: 1 | -1 }) => void;
  selected: Set<string>; setSelected: (s: Set<string>) => void;
}) {
  const { gear, dispatch } = useGear();
  const { state: { characters } } = useStore();
  const head = (by: GearSort, label: string) => (
    <th><button className="th-sort" onClick={() => setSort({ by, dir: sort.by === by ? (-sort.dir as 1 | -1) : 1 })}>{label}{sort.by === by ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</button></th>
  );
  const all = list.length > 0 && list.every((g) => selected.has(g.id));
  const toggle = (id: string) => { const s = new Set(selected); if (s.has(id)) s.delete(id); else s.add(id); setSelected(s); };
  const statHit = new Set(filter.stats);
  const cardHit = new Set(filter.cards);
  return (
    <div className="table-scroll">
      <table className="stats-table pet-table gear-table">
        <thead>
          <tr>
            <th><input type="checkbox" checked={all} aria-label="Select all shown" onChange={() => setSelected(all ? new Set() : new Set(list.map((g) => g.id)))} /></th>
            <th />
            {head('name', 'Name')}
            {head('slot', 'Slot')}
            {head('level', 'Level')}
            <th>Stats</th>
            <th>Item cards</th>
            {head('place', 'Where')}
            <th>Notes</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {list.map((g) => (
            <tr key={g.id} className={selected.has(g.id) ? 'sel' : ''} onDoubleClick={() => onEdit(g)} draggable
              onDragStart={(e) => {
                const ids = selected.has(g.id) ? [...selected] : [g.id];
                e.dataTransfer.setData(GEAR_DRAG, JSON.stringify(ids));
                e.dataTransfer.setData('text/plain', `${ids.length} piece${ids.length === 1 ? '' : 's'} of gear`);
                e.dataTransfer.effectAllowed = 'move';
              }}>
              <td><input type="checkbox" checked={selected.has(g.id)} onChange={() => toggle(g.id)} aria-label={`Select ${g.name}`} /></td>
              <td><button className={'star mini ghost' + (g.favorite ? ' on' : '')} onClick={() => dispatch({ type: 'saveGear', item: { ...g, favorite: !g.favorite } })} title="Favourite">{g.favorite ? '★' : '☆'}</button></td>
              <td className="pet-name">
                {g.school && <SchoolIcon school={g.school} size={15} />} <button className="link" onClick={() => onEdit(g)}>{g.name || <i>Unnamed</i>}</button>
                {foldersOf(g, gear.folders).filter((f) => view === ALL || f.id !== view).map((f) => <span key={f.id} className="folder-tag" style={{ ['--c' as string]: f.color }}>{f.name}</span>)}
              </td>
              <td>{SLOT_LABEL[g.slot]}</td>
              <td>{g.level ?? <span className="hint">–</span>}</td>
              <td className="gear-stats-cell">
                {g.stats.length ? g.stats.map((s, i) => <span key={i} className={'card-chip' + (statHit.has(s.stat) ? ' hit' : '')}>{statText(s)}</span>) : <span className="hint">–</span>}
              </td>
              <td className="pet-cards-cell">
                {g.cards.length ? g.cards.map((c) => <span key={c.name} className={'card-chip' + (cardHit.has(c.name.toLowerCase()) ? ' hit' : '')}>{c.name}{c.count > 1 ? ` ×${c.count}` : ''}</span>) : <span className="hint">–</span>}
              </td>
              <td className="pet-where">{gearLocationLabel(g.location, characters)}</td>
              <td className="pet-notes" title={g.notes}>{g.notes}</td>
              <td className="row-actions">
                <button className="mini ghost" onClick={() => onEdit(g)}>Edit</button>
                <button className="mini ghost" title="Make a copy" onClick={() => dispatch({ type: 'saveGear', item: { ...g, id: newGear().id, name: `${g.name} (copy)`, created: Date.now() } })}>Copy</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GearInner() {
  const { gear, dispatch } = useGear();
  const { state: { characters, activeCharacter } } = useStore();
  const [editing, setEditing] = useState<{ item: GearItem; isNew: boolean } | null>(null);
  const [filter, setFilter] = useState<GearFilter>(emptyGearFilter);
  const [sort, setSort] = useState<{ by: GearSort; dir: 1 | -1 }>({ by: 'slot', dir: 1 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [backup, setBackup] = useState(false);
  const [viewRaw, setViewRaw] = useState<FolderView>(() => localStorage.getItem('w101-gear-folder') || ALL);
  const view = viewRaw === ALL || viewRaw === NO_FOLDER || gear.folders.some((f) => f.id === viewRaw) ? viewRaw : ALL;
  const setView = (v: FolderView) => { setViewRaw(v); setSelected(new Set()); localStorage.setItem('w101-gear-folder', v); };

  const houses = useMemo(() => gearHouses(gear.items, petHouses()), [gear.items]);
  const names = useMemo(() => [...new Set(gear.items.map((g) => g.name.trim()).filter(Boolean))].sort(), [gear.items]);
  const inView = useMemo(() => gear.items.filter((g) => inFolder(g, view, gear.folders)), [gear, view]);
  const lookup = useMemo(() => ({ folders: gear.folders, characters }), [gear.folders, characters]);
  const list = useMemo(() => sortGear(inView.filter((g) => matchGear(g, filter, lookup)), sort.by, sort.dir, characters), [inView, filter, lookup, sort, characters]);
  const folderName = gear.folders.find((f) => f.id === view)?.name;
  const sel = [...selected].filter((id) => gear.items.some((g) => g.id === id));
  const add = () => setEditing({ item: newGear({ ...(folderName ? { folders: [view] } : {}), location: { place: 'backpack', character: activeCharacter } }), isNew: true });

  return (
    <div className="page pets-page">
      <section className="card">
        <div className="card-head">
          <h2>My gear</h2>
          <div className="row gap wrap">
            <button className="ghost small" onClick={() => setBackup(!backup)}>Backup &amp; export</button>
            <button className="primary" onClick={add}>+ Add gear{folderName ? ` to ${folderName}` : ''}</button>
          </div>
        </div>
        {backup && <Backup onClose={() => setBackup(false)} />}
        {gear.items.length === 0 ? (
          <div className="pets-empty">
            <p>Keep track of gear you aren’t wearing: what it gives and where you left it.</p>
            <ul className="hint">
              <li>Note each piece’s slot, school, level, stats and item cards.</li>
              <li>Say where it is: a character’s Backpack or Bank, a Gear Vault or a house (with the house’s name), the Shared Bank, or somewhere else.</li>
              <li>Add your characters on the Player stats tab to pick them here. Characters on the same account share a Shared Bank.</li>
              <li>Sort gear into your own folders, and filter by slot, school, stat, character or place.</li>
            </ul>
          </div>
        ) : (
          <>
            <FolderBar view={view} setView={setView} folders={gear.folders} items={gear.items} noun={['piece of gear', 'gear']} drag={GEAR_DRAG}
              onSave={(folder) => dispatch({ type: 'saveFolder', folder })} onDelete={(id) => dispatch({ type: 'deleteFolder', id })}
              onTag={(ids, folder, on) => dispatch({ type: 'folderGear', ids, folder, on })} />
            <Filters f={filter} set={setFilter} shown={list.length} total={inView.length} houses={houses} />
            {sel.length > 0 && <Bulk ids={sel} view={view} houses={houses} done={() => setSelected(new Set())} />}
            {list.length ? <GearTable list={list} filter={filter} view={view} onEdit={(g) => setEditing({ item: g, isNew: false })} sort={sort} setSort={setSort} selected={selected} setSelected={setSelected} />
              : <p className="empty">{inView.length ? 'No gear matches these filters.' : view === NO_FOLDER ? 'All your gear is in folders.' : 'No gear in this folder yet. Drag gear onto its tab, select it and use Add to folder, or add some here.'}</p>}
          </>
        )}
      </section>
      <p className="hint credits">
        The gear list (about 46,000 pieces with their stats) comes from <a href="https://github.com/MarsGetsGitty/wisewiz101" target="_blank" rel="noreferrer">wisewiz101</a>,
        which reads it from Wizard101’s game files. It may miss newer gear or gear from areas its author hadn’t loaded, so check stats against the game.
      </p>
      {editing && <GearEditor key={editing.item.id} item={editing.item} isNew={editing.isNew} houses={houses} names={names} onClose={() => setEditing(null)} />}
    </div>
  );
}

export default function GearPage() {
  return <GearStoreProvider><GearInner /></GearStoreProvider>;
}
