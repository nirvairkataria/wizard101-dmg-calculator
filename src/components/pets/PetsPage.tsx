import { useMemo, useRef, useState } from 'react';
import { SCHOOL_INFO } from '../../data/schools';
import {
  ALL, AGE_LABEL, NO_FOLDER, PET_AGES, PLACES, PLACE_LABEL, activeFilters, emptyFilter, fixPetData, foldersOf, houseNames, inFolder, locationLabel, matchPet, newPet, sortFolders, sortPets, talentCounts, talentOf,
  type FolderView, type Pet, type PetFilter, type PetSort, type Place,
} from '../../engine/pets';
import { FolderBar, PET_DRAG } from './Folders';
import { useStore } from '../../state/store';
import { AccountSelect, CharacterSelect } from '../Characters';
import { SCHOOLS, type School } from '../../engine/types';
import { PetStoreProvider, usePets } from '../../state/pets';
import { SearchSelect, type Option } from '../SearchSelect';
import { SchoolIcon } from '../common';
import { PetEditor } from './PetEditor';
import { TalentGuide } from './TalentGuide';
import { TalentChip, download, talentOptions, todayStamp } from './petBits';
import type { PetTalent } from '../../data/petTalents';

function csvCell(v: string) {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

function Backup({ onClose }: { onClose: () => void }) {
  const { pets, dispatch } = usePets();
  const { state: { characters } } = useStore();
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ReturnType<typeof fixPetData> | null>(null);
  const [err, setErr] = useState('');
  const exportJson = () => download(`wizard101-pets-${todayStamp()}.json`, JSON.stringify({ app: 'w101-pets', version: 1, ...pets }, null, 1));
  const exportCsv = () => {
    const head = ['Name', 'Folders', 'Type', 'School', 'Age', 'Talents', 'Jewel', 'Pool', 'Derby', 'Item cards', 'Location', 'Notes'];
    const t = (ids: string[]) => ids.map((id) => talentOf(id, pets).name).join('; ');
    const rows = pets.pets.map((p) => [p.name, foldersOf(p, pets.folders).map((f) => f.name).join('; '), p.type, p.school ? SCHOOL_INFO[p.school].label : '', AGE_LABEL[p.age], t(p.talents), p.jewel ? talentOf(p.jewel, pets).name : '', t(p.pool ?? []), t(p.derby),
      p.cards.map((c) => (c.count > 1 ? `${c.name} ×${c.count}` : c.name)).join('; '), locationLabel(p.location, characters), p.notes]);
    download(`wizard101-pets-${todayStamp()}.csv`, [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
  };
  const read = async (f: File) => {
    try {
      const data = fixPetData(JSON.parse(await f.text()));
      if (!data.pets.length && !data.customTalents.length) throw new Error('empty');
      setPending(data); setErr('');
    } catch {
      setErr('That file isn’t a pet backup from this app.');
    }
  };
  return (
    <div className="backup-box">
      <p className="hint">Your pets are saved in this browser. Download a backup to keep them safe or to move them to another computer or browser.</p>
      <div className="row gap wrap">
        <button className="small" onClick={exportJson} disabled={!pets.pets.length && !pets.customTalents.length}>Download backup (.json)</button>
        <button className="small" onClick={exportCsv} disabled={!pets.pets.length}>Download table (.csv for spreadsheets)</button>
        <button className="small" onClick={() => file.current?.click()}>Load a backup…</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ''; }} />
        <button className="small ghost" onClick={onClose}>Close</button>
      </div>
      {err && <p className="warn-text">{err}</p>}
      {pending && (
        <div className="row gap wrap import-ask">
          <span>The backup has {pending.pets.length} pet{pending.pets.length === 1 ? '' : 's'}.</span>
          <button className="small primary" onClick={() => { dispatch({ type: 'import', data: pending, replace: false }); setPending(null); onClose(); }}>Add to my pets</button>
          <button className="small danger" onClick={() => { if (confirm(`Replace your ${pets.pets.length} pets with the backup?`)) { dispatch({ type: 'import', data: pending, replace: true }); setPending(null); onClose(); } }}>Replace my pets</button>
          <button className="small ghost" onClick={() => setPending(null)}>Cancel</button>
        </div>
      )}
    </div>
  );
}

function Filters({ f, set, shown, total }: { f: PetFilter; set: (f: PetFilter) => void; shown: number; total: number }) {
  const { pets } = usePets();
  const combat = useMemo(() => talentOptions(pets, 'combat'), [pets]);
  const derby = useMemo(() => talentOptions(pets, 'derby'), [pets]);
  const talentOpts = useMemo(() => [...combat, ...derby.map((o) => ({ ...o, group: 'Derby', search: `${o.search} derby` }))], [combat, derby]);
  // Before you type: the talents your pets have, most common first.
  const onMyPets = useMemo(() => {
    const counts = talentCounts(pets.pets);
    return talentOpts.filter((o) => counts.has(o.value.id)).sort((a, b) => (counts.get(b.value.id) ?? 0) - (counts.get(a.value.id) ?? 0))
      .map((o) => ({ ...o, key: 'mine:' + o.key, group: 'On your pets', render: <span className="opt-row">{o.render}<span className="opt-meta">{counts.get(o.value.id)} pet{counts.get(o.value.id) === 1 ? '' : 's'}</span></span> }));
  }, [pets.pets, talentOpts]);
  const houses = useMemo(() => houseNames(pets.pets), [pets.pets]);
  const types = useMemo(() => [...new Set(pets.pets.map((p) => p.type.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [pets.pets]);
  const cards: Option<string>[] = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of pets.pets) for (const c of p.cards) m.set(c.name.toLowerCase(), c.name);
    return [...m].sort((a, b) => a[1].localeCompare(b[1])).map(([k, v]) => ({ key: k, label: v, value: k }));
  }, [pets.pets]);
  const n = activeFilters(f);
  return (
    <div className="pet-filters">
      <div className="row gap wrap">
        <input type="search" className="grow" value={f.text} placeholder="Search names, types, talents, item cards, places, notes…" onChange={(e) => set({ ...f, text: e.target.value })} />
      </div>
      <div className="row gap wrap filter-row talent-filter">
        <span className="filter-label">Talents</span>
        <div className="filter-pick"><SearchSelect options={talentOpts} leadOptions={onMyPets} onSelect={(t: PetTalent) => !f.talents.includes(t.id) && set({ ...f, talents: [...f.talents, t.id] })} placeholder="Add a talent to filter by…" /></div>
        <div className="seg" role="radiogroup" aria-label="Talent match">
          <button role="radio" aria-checked={f.talentMode === 'all'} className={f.talentMode === 'all' ? 'on' : ''} onClick={() => set({ ...f, talentMode: 'all' })} title="Pets with every talent picked">Has all (AND)</button>
          <button role="radio" aria-checked={f.talentMode === 'any'} className={f.talentMode === 'any' ? 'on' : ''} onClick={() => set({ ...f, talentMode: 'any' })} title="Pets with at least one of the talents picked">Has any (OR)</button>
        </div>
        <label className="check small" title="Also match talents you listed as in the pool"><input type="checkbox" checked={f.includePool} onChange={(e) => set({ ...f, includePool: e.target.checked })} /> Count pool talents</label>
        {f.talents.length > 0 && (
          <span className="row gap wrap filter-chips">
            {f.talents.map((id, i) => (
              <span key={id} className="row gap">
                {i > 0 && <span className="and-or">{f.talentMode === 'all' ? 'and' : 'or'}</span>}
                <TalentChip t={talentOf(id, pets)} hit onRemove={() => set({ ...f, talents: f.talents.filter((x) => x !== id) })} />
              </span>
            ))}
            <button className="small ghost" onClick={() => set({ ...f, talents: [] })}>Clear talents</button>
          </span>
        )}
      </div>
      <div className="row gap wrap filter-row">
        <span className="filter-label">Item cards</span>
        <div className="filter-pick"><SearchSelect options={cards} onSelect={(c: string) => !f.cards.includes(c) && set({ ...f, cards: [...f.cards, c] })} placeholder={cards.length ? 'Gives item card…' : 'No item cards yet'} /></div>
        {f.cards.length > 1 && <span className="hint">any of</span>}
        {f.cards.map((c) => <span key={c} className="card-chip">{cards.find((o) => o.value === c)?.label ?? c}<button type="button" className="t-chip-x" onClick={() => set({ ...f, cards: f.cards.filter((x) => x !== c) })}>✕</button></span>)}
      </div>
      <div className="row gap wrap">
        <CharacterSelect value={f.character} onChange={(c) => set({ ...f, character: c ?? '' })} none="Any character" />
        <select value={f.school} onChange={(e) => set({ ...f, school: e.target.value as School | 'any' | 'none' })} aria-label="School">
          <option value="any">Any school</option>
          {SCHOOLS.map((s) => <option key={s} value={s}>{SCHOOL_INFO[s].label}</option>)}
          <option value="none">School unknown</option>
        </select>
        <select value={f.type} onChange={(e) => set({ ...f, type: e.target.value })} aria-label="Pet type">
          <option value="">Any pet type</option>
          {types.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select value={f.age} onChange={(e) => set({ ...f, age: e.target.value as PetFilter['age'] })} aria-label="Age">
          <option value="any">Any age</option>
          {PET_AGES.map((a) => <option key={a} value={a}>{AGE_LABEL[a]}</option>)}
        </select>
        <select value={f.place === 'house' && f.house ? 'house:' + f.house : f.place} aria-label="Location"
          onChange={(e) => { const v = e.target.value; set(v.startsWith('house:') ? { ...f, place: 'house', house: v.slice(6) } : { ...f, place: v as Place | 'any', house: '' }); }}>
          <option value="any">Anywhere</option>
          {PLACES.map((p) => <option key={p} value={p}>{p === 'house' ? 'Any house' : PLACE_LABEL[p]}</option>)}
          {houses.map((h) => <option key={h} value={'house:' + h}>House: {h}</option>)}
        </select>
        <label className="check small"><input type="checkbox" checked={f.favorites} onChange={(e) => set({ ...f, favorites: e.target.checked })} /> ★ only</label>
        <span className="grow" />
        <span className="hint">{shown === total ? `${total} pet${total === 1 ? '' : 's'}` : `Showing ${shown} of ${total}`}</span>
        {n > 0 && <button className="small ghost" onClick={() => set(emptyFilter())}>Clear filters</button>}
      </div>
      {f.character && <p className="hint filter-note">Includes their account’s Shared Bank.</p>}
    </div>
  );
}

function Bulk({ ids, done, view }: { ids: string[]; done: () => void; view: FolderView }) {
  const { pets, dispatch } = usePets();
  const [place, setPlace] = useState<Place>('bank');
  const [detail, setDetail] = useState('');
  const [account, setAccount] = useState('');
  /** '' keeps each pet's character. */
  const [who, setWho] = useState('');
  const folders = sortFolders(pets.folders);
  const [folder, setFolder] = useState(() => folders.find((f) => f.id !== view)?.id ?? folders[0]?.id ?? '');
  const houses = houseNames(pets.pets);
  const current = folders.find((f) => f.id === view);
  const tag = (f: string | null, on: boolean) => { dispatch({ type: 'folderPets', ids, folder: f, on }); done(); };
  const move = () => {
    for (const p of pets.pets) {
      if (!ids.includes(p.id)) continue;
      const character = who === 'none' ? undefined : who || p.location.character;
      dispatch({ type: 'savePet', pet: { ...p, location: { ...p.location, place, character, detail: place === 'house' || place === 'other' ? detail : place === 'shared' ? account : undefined } } });
    }
    done();
  };
  return (
    <div className="row gap wrap bulk-bar">
      <b>{ids.length} selected</b>
      {folders.length > 0 && (
        <>
          <select value={folder} aria-label="Folder" onChange={(e) => setFolder(e.target.value)}>
            {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <button className="small primary" onClick={() => tag(folder, true)} disabled={!folder}>Add to folder</button>
          <button className="small" onClick={() => tag(folder, false)} disabled={!folder}>Remove from folder</button>
          {current && current.id !== folder && <button className="small" onClick={() => tag(current.id, false)}>Remove from {current.name}</button>}
          <button className="small ghost" onClick={() => tag(null, false)} title="Take them out of every folder">No folders</button>
          <span className="sep" />
        </>
      )}
      <span>Put in</span>
      <select value={place} onChange={(e) => setPlace(e.target.value as Place)}>{PLACES.map((p) => <option key={p} value={p}>{PLACE_LABEL[p]}</option>)}</select>
      {(place === 'house' || place === 'other') && (
        <>
          <input list="bulk-houses" value={detail} placeholder={place === 'house' ? 'Which house' : 'Where'} onChange={(e) => setDetail(e.target.value)} />
          <datalist id="bulk-houses">{houses.map((h) => <option key={h} value={h} />)}</datalist>
        </>
      )}
      {place === 'shared'
        ? <AccountSelect value={account} onChange={setAccount} />
        : <CharacterSelect value={who} onChange={(v) => setWho(v ?? '')} none="Keep their character" label="On character" extra={[['none', 'No character']]} />}
      <button className="small primary" onClick={move}>Move</button>
      <span className="sep" />
      <button className="small danger" onClick={() => { if (confirm(`Delete ${ids.length} pet${ids.length === 1 ? '' : 's'}?`)) { dispatch({ type: 'deletePets', ids }); done(); } }}>Delete</button>
      <button className="small ghost" onClick={done}>Clear selection</button>
    </div>
  );
}

function PetTable({ list, filter, onEdit, sort, setSort, selected, setSelected, showFolder, showFolderExcept }: {
  list: Pet[]; filter: PetFilter; onEdit: (p: Pet) => void;
  /** Show every folder tag (all pets), or all but the open folder's. */
  showFolder: boolean; showFolderExcept?: string;
  sort: { by: PetSort; dir: 1 | -1 }; setSort: (s: { by: PetSort; dir: 1 | -1 }) => void;
  selected: Set<string>; setSelected: (s: Set<string>) => void;
}) {
  const { pets, dispatch } = usePets();
  const { state: { characters } } = useStore();
  const hit = new Set(filter.talents);
  const head = (by: PetSort, label: string) => (
    <th><button className="th-sort" onClick={() => setSort({ by, dir: sort.by === by ? (-sort.dir as 1 | -1) : 1 })}>{label}{sort.by === by ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</button></th>
  );
  const all = list.length > 0 && list.every((p) => selected.has(p.id));
  const toggle = (id: string) => { const s = new Set(selected); if (s.has(id)) s.delete(id); else s.add(id); setSelected(s); };
  const cardHit = new Set(filter.cards);
  return (
    <div className="table-scroll">
      <table className="stats-table pet-table">
        <thead>
          <tr>
            <th><input type="checkbox" checked={all} aria-label="Select all shown" onChange={() => setSelected(all ? new Set() : new Set(list.map((p) => p.id)))} /></th>
            <th />
            {head('name', 'Name')}
            {head('type', 'Type')}
            {head('age', 'Age')}
            <th>Talents</th>
            <th>Item cards</th>
            {head('place', 'Where')}
            <th>Notes</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id} className={selected.has(p.id) ? 'sel' : ''} onDoubleClick={() => onEdit(p)} draggable
              onDragStart={(e) => {
                // Dragging a selected pet takes the whole selection along.
                const ids = selected.has(p.id) ? [...selected] : [p.id];
                e.dataTransfer.setData(PET_DRAG, JSON.stringify(ids));
                e.dataTransfer.setData('text/plain', `${ids.length} pet${ids.length === 1 ? '' : 's'}`);
                e.dataTransfer.effectAllowed = 'move';
              }}>
              <td><input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Select ${p.name || p.type}`} /></td>
              <td><button className={'star mini ghost' + (p.favorite ? ' on' : '')} onClick={() => dispatch({ type: 'savePet', pet: { ...p, favorite: !p.favorite } })} title="Favourite">{p.favorite ? '★' : '☆'}</button></td>
              <td className="pet-name">
                <button className="link" onClick={() => onEdit(p)}>{p.name || <i>Unnamed</i>}</button>
                {foldersOf(p, pets.folders).filter((f) => showFolder || f.id !== showFolderExcept).map((f) => <span key={f.id} className="folder-tag" style={{ ['--c' as string]: f.color }}>{f.name}</span>)}
              </td>
              <td className="pet-type">{p.school && <SchoolIcon school={p.school} size={15} />} {p.type || <span className="hint">–</span>}</td>
              <td>{AGE_LABEL[p.age]}</td>
              <td className="pet-talents">
                <div className="chips">
                  {p.talents.map((id) => <TalentChip key={id} t={talentOf(id, pets)} stats={p.stats} hit={hit.has(id)} />)}
                  {p.jewel && <TalentChip t={talentOf(p.jewel, pets)} stats={p.stats} hit={hit.has(p.jewel)} tag="Jewel" />}
                  {p.derby.map((id) => <TalentChip key={id} t={talentOf(id, pets)} hit={hit.has(id)} tag="Derby" />)}
                  {filter.includePool && (p.pool ?? []).map((id) => <TalentChip key={id} t={talentOf(id, pets)} hit={hit.has(id)} tag="Pool" />)}
                  {!p.talents.length && !p.jewel && !p.derby.length && <span className="hint">none yet</span>}
                </div>
              </td>
              <td className="pet-cards-cell">
                {p.cards.length ? p.cards.map((c) => <span key={c.name} className={'card-chip' + (cardHit.has(c.name.toLowerCase()) ? ' hit' : '')}>{c.name}{c.count > 1 ? ` ×${c.count}` : ''}</span>) : <span className="hint">–</span>}
              </td>
              <td className="pet-where">{locationLabel(p.location, characters)}</td>
              <td className="pet-notes" title={p.notes}>{p.notes}</td>
              <td className="row-actions">
                <button className="mini ghost" onClick={() => onEdit(p)}>Edit</button>
                <button className="mini ghost" title="Make a copy" onClick={() => dispatch({ type: 'savePet', pet: { ...p, id: newPet().id, name: p.name ? `${p.name} (copy)` : '', created: Date.now() } })}>Copy</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PetsInner() {
  const { pets } = usePets();
  const [editing, setEditing] = useState<{ pet: Pet; isNew: boolean } | null>(null);
  const [filter, setFilter] = useState<PetFilter>(emptyFilter);
  const [sort, setSort] = useState<{ by: PetSort; dir: 1 | -1 }>({ by: 'name', dir: 1 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [backup, setBackup] = useState(false);
  const [viewRaw, setViewRaw] = useState<FolderView>(() => localStorage.getItem('w101-pet-folder') || ALL);
  const top = useRef<HTMLDivElement>(null);
  // A folder that's gone (deleted, or not in a loaded backup) falls back to all pets.
  const view = viewRaw === ALL || viewRaw === NO_FOLDER || pets.folders.some((f) => f.id === viewRaw) ? viewRaw : ALL;
  const setView = (v: FolderView) => { setViewRaw(v); setSelected(new Set()); localStorage.setItem('w101-pet-folder', v); };

  const inView = useMemo(() => pets.pets.filter((p) => inFolder(p, view, pets.folders)), [pets, view]);
  const { state: { characters } } = useStore();
  const lookup = useMemo(() => ({ ...pets, characters }), [pets, characters]);
  const list = useMemo(() => sortPets(inView.filter((p) => matchPet(p, filter, lookup)), sort.by, sort.dir, characters), [inView, lookup, filter, sort, characters]);
  const folderName = pets.folders.find((f) => f.id === view)?.name;
  const sel = [...selected].filter((id) => pets.pets.some((p) => p.id === id));
  const filterBy = (id: string) => { setView(ALL); setFilter({ ...emptyFilter(), talents: [id] }); top.current?.scrollIntoView({ behavior: 'smooth' }); };

  return (
    <div className="page pets-page" ref={top}>
      <section className="card">
        <div className="card-head">
          <h2>My pets</h2>
          <div className="row gap wrap">
            <button className="ghost small" onClick={() => setBackup(!backup)}>Backup &amp; export</button>
            <button className="primary" onClick={() => setEditing({ pet: newPet(folderName ? { folders: [view] } : {}), isNew: true })}>+ Add a pet{folderName ? ` to ${folderName}` : ''}</button>
          </div>
        </div>
        {backup && <Backup onClose={() => setBackup(false)} />}
        {pets.pets.length === 0 ? (
          <div className="pets-empty">
            <p>Keep track of the pets in your backpack, bank and houses: their talents, item cards and where you left them.</p>
            <ul className="hint">
              <li>Pick the pet type from about 1,390 types, or type your own.</li>
              <li>Search for talents from the list of 565, or add your own and describe what it does.</li>
              <li>Enter the pet's stats to see each talent's value, e.g. Pain-Giver 6%.</li>
              <li>Then search and filter your pets by talent, item card, type, school or where they are.</li>
            </ul>
          </div>
        ) : (
          <>
            <FolderBar view={view} setView={setView} />
            <Filters f={filter} set={setFilter} shown={list.length} total={inView.length} />
            {sel.length > 0 && <Bulk ids={sel} view={view} done={() => setSelected(new Set())} />}
            {list.length ? <PetTable list={list} filter={filter} onEdit={(p) => setEditing({ pet: p, isNew: false })} sort={sort} setSort={setSort} selected={selected} setSelected={setSelected} showFolder={view === ALL} showFolderExcept={view} />
              : <p className="empty">{inView.length ? 'No pets match these filters.' : view === NO_FOLDER ? 'Every pet is in a folder.' : 'No pets in this folder yet. Drag pets onto its tab, select them and use Add to folder, or add one here.'}</p>}
          </>
        )}
      </section>
      <TalentGuide onFilter={filterBy} />
      <p className="hint credits">
        Talent names and rarities come from a community catalog of Wizard101 Central's pet ability pages. Pet types come from the wiz-hatch project's list. Stat formulas follow Ravenwood Academy and the Gamma bot.
        There's no open list of the item cards each pet type gives, so you add them yourself and they're remembered for the next pet of that type.
      </p>
      {editing && <PetEditor key={editing.pet.id} pet={editing.pet} isNew={editing.isNew} onClose={() => setEditing(null)} />}
    </div>
  );
}

export default function PetsPage() {
  return <PetStoreProvider><PetsInner /></PetStoreProvider>;
}
