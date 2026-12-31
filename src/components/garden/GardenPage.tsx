import { Fragment, useMemo, useState } from 'react';
import { PLANTS } from '../../data/plants';
import {
  SIZES, SIZE_LABEL, STAGES, STAGE_INFO, buildPlantCatalog, gardenSummary, nextStage, plantMeta, sinceText,
  type GardenPlant, type PlantDef, type PlantSize, type Stage,
} from '../../engine/garden';
import { charName, sortCharacters } from '../../engine/characters';
import { useStore } from '../../state/store';
import { Num } from '../common';
import { SearchSelect, type Option } from '../SearchSelect';

/** Search Wizard101 Central for a plant (its own page has growth times, likes and rewards). */
const centralSearch = (name: string) => `https://wiki.wizard101central.com/wiki/index.php?search=${encodeURIComponent(name)}`;

type Pick = { plant: PlantDef } | { newName: string };

function StageGuide() {
  return (
    <details className="garden-guide">
      <summary>What the stages mean, and gardening tips</summary>
      <ul className="garden-stages">
        {STAGES.map((s) => (
          <li key={s}><span className="garden-stage-icon">{STAGE_INFO[s].icon}</span> <b>{STAGE_INFO[s].label}</b>: {STAGE_INFO[s].what}</li>
        ))}
      </ul>
      <ul className="hint">
        <li>Each seed needs one soil size (small, medium or large), and some need the enchanted version.</li>
        <li>Plants ask for sunlight, water, pollination, magic or music, and pests have to be cleared. A <b>like</b> nearby (a
          housing item, another plant, or a house) makes a plant grow faster; a <b>dislike</b> slows it down.</li>
        <li>Every plant likes the Red Barn Farm, the Botanical Gardens and Everafter Village castles.</li>
        <li>A plant grown only as another plant’s like still counts when it’s dead.</li>
        <li>Big gardens use a lot of energy: wear energy gear.</li>
      </ul>
    </details>
  );
}

function PlantForm({ start, onDone }: { start: PlantDef | { name: string }; onDone: () => void }) {
  const { dispatch } = useStore();
  const p = start as Partial<PlantDef> & { name: string };
  const [name, setName] = useState(p.name);
  const [size, setSize] = useState<PlantSize | ''>(p.size ?? '');
  const [rank, setRank] = useState(p.rank ? String(p.rank) : '');
  const [likes, setLikes] = useState((p.likes ?? []).join('\n'));
  const [note, setNote] = useState(p.note ?? '');
  const fromList = p.kind === 'list' || p.kind === 'edited';
  const save = () => {
    if (!name.trim()) return;
    dispatch({
      type: 'savePlant',
      plant: { name: name.trim(), size: size || undefined, rank: Number(rank) > 0 ? Math.floor(Number(rank)) : undefined, likes: likes.split(/[\n;,]/).map((l) => l.trim()).filter(Boolean), note: note.trim() || undefined, kind: 'custom' },
    });
    onDone();
  };
  return (
    <div className="garden-form">
      <div className="row gap wrap">
        <label className="field grow"><span>Plant</span><input value={name} onChange={(e) => setName(e.target.value)} disabled={fromList} placeholder="e.g. Couch Potatoes" /></label>
        <label className="field"><span>Soil</span>
          <select value={size} onChange={(e) => setSize(e.target.value as PlantSize | '')}>
            <option value="">Not known</option>
            {SIZES.map((s) => <option key={s} value={s}>{SIZE_LABEL[s]}</option>)}
          </select>
        </label>
        <label className="field"><span>Gardening rank</span><input type="number" min={1} value={rank} onChange={(e) => setRank(e.target.value)} style={{ width: 80 }} /></label>
      </div>
      <label className="field"><span>Likes <span className="hint">one per line</span></span><textarea rows={3} value={likes} onChange={(e) => setLikes(e.target.value)} placeholder={'e.g. Tropical Garden Gnome\nKing Parsley'} /></label>
      <label className="field"><span>Note</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. rewards, growth times, where to get the seed" /></label>
      <div className="row gap">
        <button className="primary small" onClick={save} disabled={!name.trim()}>Save</button>
        <button className="ghost small" onClick={onDone}>Cancel</button>
        {p.kind === 'edited' && <button className="ghost small" onClick={() => { dispatch({ type: 'deletePlant', name: p.name }); onDone(); }}>Go back to the list’s details</button>}
      </div>
    </div>
  );
}

function PlantDetails({ plant, name, onEdit }: { plant?: PlantDef; name: string; onEdit: () => void }) {
  return (
    <div className="garden-details">
      {plant?.likes.length ? <p><b>Likes:</b> {plant.likes.join(', ')}</p> : <p className="hint">No likes known yet.</p>}
      {plant?.note && <p>{plant.note}</p>}
      <p className="hint">
        {plant?.drops ? `Dropped by ${plant.drops} creatures on Central’s drop lists. ` : ''}
        {plant?.kind === 'edited' ? 'You added details to this plant. ' : ''}
        {plant?.source && <><a href={plant.source} target="_blank" rel="noreferrer">Source ↗</a> · </>}
        <a href={centralSearch(name)} target="_blank" rel="noreferrer">Look it up on Central ↗</a> (growth times, likes and rewards)
      </p>
      <button className="mini ghost" onClick={onEdit}>{plant?.kind === 'list' ? 'Add details' : 'Edit details'}</button>
    </div>
  );
}

type Sort = 'name' | 'stage' | 'count' | 'house' | 'since';

export default function GardenPage() {
  const { state, dispatch } = useStore();
  const character = state.activeCharacter;
  const garden = state.gardens[character] ?? [];
  const catalog = useMemo(() => buildPlantCatalog(PLANTS, state.customPlants), [state.customPlants]);
  const byName = useMemo(() => new Map(catalog.map((p) => [p.name.toLowerCase(), p])), [catalog]);
  const [count, setCount] = useState(1);
  const [stage, setStage] = useState<Stage>('seedling');
  const [house, setHouse] = useState('');
  const [editing, setEditing] = useState<PlantDef | { name: string } | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [stages, setStages] = useState<Stage[]>([]);
  const [houseFilter, setHouseFilter] = useState('');
  const [sort, setSort] = useState<Sort>('stage');
  const sum = gardenSummary(garden);
  const allHouses = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of Object.values(state.gardens)) for (const p of l) if (p.house) m.set(p.house.toLowerCase(), p.house);
    return [...m.values()].sort((a, b) => a.localeCompare(b));
  }, [state.gardens]);
  const chars = sortCharacters(state.characters);
  const me = chars.find((c) => c.id === character);

  const options: Option<Pick>[] = useMemo(() => catalog.map((p) => ({
    key: p.name, label: p.name, group: p.kind === 'custom' ? 'Your plants' : 'Plants',
    search: `${p.size ?? ''} ${p.likes.join(' ')} ${p.note ?? ''}`, value: { plant: p },
  })), [catalog]);
  const typed = (query: string): Option<Pick>[] => {
    const n = query.trim();
    if (!n || byName.has(n.toLowerCase())) return [];
    return [{ key: 'new:' + n, label: `Add “${n}” as your own plant`, group: 'Not in the list', pinnedGroup: true, value: { newName: n } }];
  };
  const add = (v: Pick) => {
    const name = 'plant' in v ? v.plant.name : v.newName;
    if (!('plant' in v)) dispatch({ type: 'savePlant', plant: { name, likes: [], kind: 'custom' } });
    dispatch({ type: 'gardenAdd', character, plant: { type: name, count, stage, house } });
  };
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const move = (p: GardenPlant, to: Stage, n = p.count) => dispatch({ type: 'gardenMove', character, id: p.id, n, stage: to });
  const moveSome = (p: GardenPlant, to: Stage) => {
    const a = prompt(`How many of the ${p.count} ${p.type} move to ${STAGE_INFO[to].label}?`, String(p.count));
    const n = Math.floor(Number(a));
    if (a !== null && n > 0) move(p, to, n);
  };
  const update = (p: GardenPlant, patch: { count?: number; house?: string; note?: string }) => dispatch({ type: 'gardenUpdate', character, id: p.id, patch });

  const ql = q.trim().toLowerCase();
  const shown = garden
    .filter((p) => (!stages.length || stages.includes(p.stage)) && (!houseFilter || (p.house ?? '').toLowerCase() === houseFilter.toLowerCase())
      && (!ql || `${p.type} ${p.house ?? ''} ${p.note ?? ''} ${STAGE_INFO[p.stage].label}`.toLowerCase().includes(ql)))
    .sort((a, b) => (sort === 'stage' ? STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) : sort === 'count' ? b.count - a.count
      : sort === 'house' ? (a.house ?? '~').localeCompare(b.house ?? '~') : sort === 'since' ? a.since - b.since : 0) || a.type.localeCompare(b.type));

  return (
    <div className="garden-page">
      <section className="card">
        <div className="card-head">
          <h2>Gardening</h2>
          <label className="field inline">
            <span>Showing</span>
            <select value={character} onChange={(e) => dispatch({ type: 'selectCharacter', id: e.target.value })} aria-label="Character">
              {chars.map((c) => <option key={c.id} value={c.id}>{charName(c)}</option>)}
            </select>
          </label>
        </div>
        <p className="hint">
          Keep track of what each character is growing: which plants, how many and what stage they’re at. This shows the character you’re
          playing as; switching here switches it everywhere. The list has {catalog.filter((p) => p.kind !== 'custom').length} plants (every seed on
          Wizard101 Central’s creature drop lists, plus crafted Moon seeds). Pick how many, their stage and house, then search for the plant to add them.
          Type any name to add a plant that isn’t listed.
        </p>
        <div className="row gap wrap garden-add">
          <span className="nowrap"><span className="hint">Add</span> <Num value={count} min={1} width={60} onChange={(v) => setCount(Math.max(1, v))} title="How many plants" /></span>
          <label className="field inline small"><span>at</span>
            <select value={stage} onChange={(e) => setStage(e.target.value as Stage)} aria-label="Stage">
              {STAGES.map((s) => <option key={s} value={s}>{STAGE_INFO[s].icon} {STAGE_INFO[s].label}</option>)}
            </select>
          </label>
          <label className="field inline small"><span>in</span>
            <input list="garden-houses" value={house} onChange={(e) => setHouse(e.target.value)} placeholder="House (optional)" style={{ width: 170 }} />
          </label>
          <datalist id="garden-houses">{allHouses.map((h) => <option key={h} value={h} />)}</datalist>
          <div className="grow">
            <SearchSelect
              options={options}
              extraOptions={typed}
              limit={60}
              placeholder="Plant… (e.g. couch potatoes, key limes, large)"
              renderOption={(o) => ('plant' in o.value
                ? <span className="opt-row"><span className="opt-name">🌱 {o.label}{o.value.plant.kind === 'custom' && <span className="tag">yours</span>}</span><span className="opt-meta">{plantMeta(o.value.plant)}</span></span>
                : <span className="opt-row"><span className="opt-name">+ {o.label}</span></span>)}
              onSelect={add}
            />
          </div>
        </div>
        {editing && <PlantForm start={editing} onDone={() => setEditing(null)} />}
        <StageGuide />
      </section>

      <section className="card">
        <div className="card-head">
          <h2>{me ? charName(me) : 'Your'}’s garden <span className="hint">{sum.total} plant{sum.total === 1 ? '' : 's'}{sum.houses.length ? `, ${sum.houses.length} house${sum.houses.length === 1 ? '' : 's'}` : ''}</span></h2>
          {garden.length > 0 && <button className="ghost small" onClick={() => { if (confirm('Clear every plant for this character?')) dispatch({ type: 'gardenClear', character }); }}>Clear all</button>}
        </div>
        {garden.length === 0 ? <p className="empty">Nothing planted yet. Add plants above.</p> : (
          <>
            <div className="row gap wrap tc-filters">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter…" style={{ width: 160 }} />
              {STAGES.filter((s) => sum.byStage[s]).map((s) => (
                <button key={s} className={'chip' + (stages.includes(s) ? ' on' : '')} onClick={() => setStages((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s]))}>
                  {STAGE_INFO[s].icon} {STAGE_INFO[s].label} <span className="count">{sum.byStage[s]}</span>
                </button>
              ))}
              {sum.houses.length > 1 && (
                <select value={houseFilter} onChange={(e) => setHouseFilter(e.target.value)} aria-label="House">
                  <option value="">Every house</option>
                  {sum.houses.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              )}
              <label className="field inline small">Sort
                <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                  <option value="stage">Stage</option>
                  <option value="name">Plant</option>
                  <option value="count">Most first</option>
                  <option value="house">House</option>
                  <option value="since">Longest at its stage</option>
                </select>
              </label>
            </div>
            <table className="tc-table garden-table">
              <thead><tr><th /><th>Plant</th><th>How many</th><th>Stage</th><th>House</th><th>Note</th><th /></tr></thead>
              <tbody>
                {shown.map((p) => {
                  const def = byName.get(p.type.toLowerCase());
                  const next = nextStage(p.stage);
                  const isOpen = open.has(p.id);
                  return (
                    <Fragment key={p.id}>
                      <tr className={'stage-' + p.stage}>
                        <td className="garden-stage-icon" title={STAGE_INFO[p.stage].what}>{STAGE_INFO[p.stage].icon}</td>
                        <td>
                          <button className="link-button" onClick={() => toggle(p.id)} title="Likes and details"><b>{p.type}</b> {isOpen ? '▴' : '▾'}</button>
                          <div className="hint small">{plantMeta(def)}</div>
                        </td>
                        <td className="tc-count">
                          <button className="mini" onClick={() => update(p, { count: p.count - 1 })} title="One fewer">−</button>
                          <Num value={p.count} min={0} width={56} onChange={(v) => update(p, { count: v })} />
                          <button className="mini" onClick={() => update(p, { count: p.count + 1 })} title="One more">+</button>
                        </td>
                        <td className="garden-stage">
                          <select value={p.stage} onChange={(e) => move(p, e.target.value as Stage)} aria-label="Stage">
                            {STAGES.map((s) => <option key={s} value={s}>{STAGE_INFO[s].label}</option>)}
                          </select>
                          {next && <button className="mini" onClick={() => move(p, next)} title={`All ${p.count} grew to ${STAGE_INFO[next].label}`}>{p.stage === 'wilting' ? 'Tended' : 'Grew'} ▶ {STAGE_INFO[next].label}</button>}
                          {next && p.count > 1 && <button className="mini ghost" onClick={() => moveSome(p, next)} title="Only some of them grew">Some</button>}
                          <div className="hint small" title="Since you last changed its stage">{STAGE_INFO[p.stage].label} for {sinceText(p.since)}</div>
                        </td>
                        <td><input className="garden-house" list="garden-houses" value={p.house ?? ''} placeholder="House" onChange={(e) => update(p, { house: e.target.value })} /></td>
                        <td><input className="tc-note" value={p.note ?? ''} placeholder="e.g. needs music" onChange={(e) => update(p, { note: e.target.value })} /></td>
                        <td className="tc-actions"><button className="mini danger" onClick={() => update(p, { count: 0 })} title="Remove">✕</button></td>
                      </tr>
                      {isOpen && (
                        <tr className="tc-recipe-row"><td /><td colSpan={6}>
                          <PlantDetails plant={def} name={p.type} onEdit={() => { setEditing(def ?? { name: p.type }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
                        </td></tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            {shown.length < garden.length && <p className="hint">{garden.length - shown.length} row{garden.length - shown.length === 1 ? '' : 's'} hidden by the filter.</p>}
          </>
        )}
      </section>
      <p className="hint credits">
        The plant list is every seed on the creature drop lists of the <a href="https://wiki.wizard101central.com/" target="_blank" rel="noreferrer">Wizard101 Central wiki</a>,
        as cached by <a href="https://github.com/Cochonnes/wizard101-companion" target="_blank" rel="noreferrer">wizard101-companion</a>, plus seeds made by crafting
        recipes (from <a href="https://wizard404.com/" target="_blank" rel="noreferrer">Wizard404</a>). The stages, tips and the few plant details we have come from
        the <a href="https://ravenwoodacademy.com/gardening-101/" target="_blank" rel="noreferrer">Ravenwood Academy</a> gardening guides. Crowns-only and vendor seeds
        may be missing, and most plants have no details yet: add your own, or look a plant up on Central.
      </p>
    </div>
  );
}
