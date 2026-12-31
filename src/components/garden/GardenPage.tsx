import { Fragment, useEffect, useMemo, useState } from 'react';
import { PLANTS } from '../../data/plants';
import {
  ALL_LIKES_SPEED, MIDWAY_AFTER_HOURS, SIZES, SIZE_LABEL, STAGES, STAGE_INFO, buildPlantCatalog, formatDuration, gardenSummary, likesFactor, nextStage,
  parseDuration, plantMeta, plantTimer, sinceText, visitPlan,
  type GardenPlant, type HouseVisit, type PlantDef, type PlantSize, type PlantTimer, type Stage,
} from '../../engine/garden';
import { charName, sortCharacters } from '../../engine/characters';
import { useStore } from '../../state/store';
import { Num } from '../common';
import { SearchSelect, type Option } from '../SearchSelect';

/** Search Wizard101 Central for a plant (its own page has growth times, likes and rewards). */
const centralSearch = (name: string) => `https://wiki.wizard101central.com/wiki/index.php?search=${encodeURIComponent(name)}`;

type Pick = { plant: PlantDef } | { newName: string };

/** "today 9:40 PM", "tomorrow 7:05 AM", "Sat 2:10 PM". */
function when(ms: number, now = Date.now()): string {
  const d = new Date(ms), today = new Date(now);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000);
  if (days === 0) return `today ${time}`;
  if (days === 1) return `tomorrow ${time}`;
  if (days === -1) return `yesterday ${time}`;
  return `${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} ${time}`;
}
const inHours = (ms: number, now = Date.now()) => formatDuration((ms - now) / 3_600_000);
const STAGE_TIME_LABEL = ['Seedling → Young', 'Young → Mature', 'Mature → Elder'];

/** One line on a plant's timer. */
function timerText(p: GardenPlant, t: PlantTimer, now: number): { text: string; cls: string } {
  const next = nextStage(p.stage);
  switch (t.status) {
    case 'ready': return { text: `Ready: visit to grow to ${next ? STAGE_INFO[next].label : 'the next stage'} (since ${inHours(now, t.readyAt!)} ago)`, cls: 'due' };
    case 'midway': return { text: `Half way: visit to keep it growing (Elder ${when(t.readyAt!, now)})`, cls: 'due' };
    case 'tend': return { text: p.stage === 'dead' ? 'Dead: visit and revive it' : 'Wilting: visit and tend it', cls: 'due bad' };
    case 'growing': return t.midAt && t.nextVisit === t.midAt
      ? { text: `Visit half way, ${when(t.midAt, now)}, then Elder ${when(t.readyAt!, now)}`, cls: '' }
      : { text: `${next ? STAGE_INFO[next].label : 'Next stage'} ${when(t.readyAt!, now)} (in ${inHours(t.readyAt!, now)})`, cls: '' };
    case 'unknown': return { text: 'No stage time known: add it in the plant’s details', cls: 'muted' };
    default: return { text: '', cls: '' };
  }
}

function VisitPlanner({ plan, now, onVisit }: { plan: HouseVisit[]; now: number; onVisit: (house: string) => void }) {
  if (!plan.length) return null;
  const name = (h: string) => h || 'No house set';
  const list = (rows: { plant: GardenPlant }[]) => rows.map(({ plant }) => `${plant.count} ${plant.type}`).join(', ');
  return (
    <div className="garden-visits">
      <h3>When to visit</h3>
      <ul>
        {plan.map((h) => (
          <li key={h.house} className={h.due.length ? 'due' : ''}>
            <b>{name(h.house)}</b>{' '}
            {h.due.length > 0 ? (
              <>
                <span className="garden-due">Visit now</span> {list(h.due)}{' '}
                <button className="mini primary" onClick={() => onVisit(h.house)} title="You went there: plants whose time is up grow to their next stage, and their next timer starts now">I visited</button>
              </>
            ) : h.next !== undefined ? (
              <>next visit <b>{when(h.next, now)}</b> <span className="hint">(in {inHours(h.next, now)}: {list(h.upcoming)})</span></>
            ) : null}
            {h.unknown > 0 && <span className="hint"> · {h.unknown} row{h.unknown === 1 ? '' : 's'} with no stage time</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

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
        <li><b>Plants only grow when you visit.</b> When a stage’s time is up, a plant waits until you go to the house (inside and outside
          count separately), and the next stage’s timer starts at that visit. The times are when to go back, not before.</li>
        <li>A Mature → Elder stage longer than 4 days needs a visit about half way, or it goes back to the start of the stage.</li>
        <li>Plants only wilt if you leave them with needs. Tend them before you leave, and they can wait days.</li>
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
  const [times, setTimes] = useState<string[]>([0, 1, 2].map((i) => (p.times?.[i] ? formatDuration(p.times[i]!) : '')));
  const [harvest, setHarvest] = useState(p.harvest ? formatDuration(p.harvest) : '');
  const fromList = p.kind === 'list' || p.kind === 'edited';
  const parsedTimes = times.map(parseDuration);
  const timesChanged = times.join('|') !== [0, 1, 2].map((i) => (p.times?.[i] ? formatDuration(p.times[i]!) : '')).join('|');
  const save = () => {
    if (!name.trim()) return;
    dispatch({
      type: 'savePlant',
      plant: {
        name: name.trim(), size: size || undefined, rank: Number(rank) > 0 ? Math.floor(Number(rank)) : undefined, likes: likes.split(/[\n;,]/).map((l) => l.trim()).filter(Boolean),
        note: note.trim() || undefined, kind: 'custom',
        ...(parsedTimes.some(Boolean) ? { times: parsedTimes, timesSource: timesChanged ? undefined : p.timesSource } : {}),
        harvest: parseDuration(harvest),
      },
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
      <div className="row gap wrap">
        {STAGE_TIME_LABEL.map((l, i) => (
          <label key={l} className="field"><span>{l}</span>
            <input value={times[i]} onChange={(e) => setTimes((t) => t.map((x, j) => (j === i ? e.target.value : x)))} placeholder="e.g. 5h, 3.5d" style={{ width: 110 }}
              className={times[i].trim() && !parsedTimes[i] ? 'bad' : ''} />
          </label>
        ))}
        <label className="field"><span>Harvest every</span><input value={harvest} onChange={(e) => setHarvest(e.target.value)} placeholder="e.g. 14.5h" style={{ width: 110 }} /></label>
      </div>
      <p className="hint">Stage times are with <b>all</b> the plant’s likes in place, like players usually share them (Central lists them on each plant’s page).
        Write them like 5h, 11.5h, 3.5d or 2d 21h.</p>
      <label className="field"><span>Note</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. rewards, where to get the seed" /></label>
      <div className="row gap">
        <button className="primary small" onClick={save} disabled={!name.trim()}>Save</button>
        <button className="ghost small" onClick={onDone}>Cancel</button>
        {p.kind === 'edited' && <button className="ghost small" onClick={() => { dispatch({ type: 'deletePlant', name: p.name }); onDone(); }}>Go back to the list’s details</button>}
      </div>
    </div>
  );
}

function PlantDetails({ plant, name, row, onEdit, onUpdate }: { plant?: PlantDef; name: string; row: GardenPlant; onEdit: () => void; onUpdate: (patch: { since?: number; midVisited?: boolean }) => void }) {
  const f = likesFactor(plant, row.likes);
  const local = (ms: number) => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000); return d.toISOString().slice(0, 16); };
  const long = plant?.times?.[2] && plant.times[2] * f > MIDWAY_AFTER_HOURS && row.stage === 'mature';
  return (
    <div className="garden-details">
      {plant?.times?.some(Boolean) && (
        <p>
          <b>Stage times:</b>{' '}
          {STAGE_TIME_LABEL.map((l, i) => `${l} ${plant.times![i] ? formatDuration(plant.times![i]! * f) : '?'}`).join(' · ')}
          {plant.harvest ? ` · harvest every ${formatDuration(plant.harvest)}` : ''}
          <span className="hint"> ({f === 1 ? 'with all its likes' : `with ${row.likes} of its ${plant.likes.length} likes: about ${Math.round((f - 1) * 100)}% slower than with all of them`}
            {plant.timesSource && <> · <a href={plant.timesSource} target="_blank" rel="noreferrer">measured by players ↗</a></>})</span>
        </p>
      )}
      <p className="row gap wrap">
        <label className="field inline small"><span>Reached {STAGE_INFO[row.stage].label} (the visit that started its timer)</span>
          <input type="datetime-local" value={local(row.since)} onChange={(e) => { const t = new Date(e.target.value).getTime(); if (Number.isFinite(t)) onUpdate({ since: t }); }} />
        </label>
        {long && <label className="field inline small"><input type="checkbox" checked={!!row.midVisited} onChange={(e) => onUpdate({ midVisited: e.target.checked })} /> <span>Visited half way</span></label>}
      </p>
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

type Sort = 'name' | 'stage' | 'count' | 'house' | 'since' | 'next';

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
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const defOf = (t: string) => byName.get(t.trim().toLowerCase());
  const plan = useMemo(() => visitPlan(garden, (t) => byName.get(t.trim().toLowerCase()), now), [garden, byName, now]);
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
  const update = (p: GardenPlant, patch: { count?: number; house?: string; note?: string; likes?: number; since?: number; midVisited?: boolean }) => dispatch({ type: 'gardenUpdate', character, id: p.id, patch });

  const ql = q.trim().toLowerCase();
  const shown = garden
    .filter((p) => (!stages.length || stages.includes(p.stage)) && (!houseFilter || (p.house ?? '').toLowerCase() === houseFilter.toLowerCase())
      && (!ql || `${p.type} ${p.house ?? ''} ${p.note ?? ''} ${STAGE_INFO[p.stage].label}`.toLowerCase().includes(ql)))
    .sort((a, b) => (sort === 'stage' ? STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) : sort === 'count' ? b.count - a.count
      : sort === 'house' ? (a.house ?? '~').localeCompare(b.house ?? '~') : sort === 'since' ? a.since - b.since
      : sort === 'next' ? (plantTimer(a, defOf(a.type), now).nextVisit ?? Infinity) - (plantTimer(b, defOf(b.type), now).nextVisit ?? Infinity) : 0) || a.type.localeCompare(b.type));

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
          Type any name to add a plant that isn’t listed. Plants only grow when you visit, so <b>When to visit</b> works out when each house is
          ready from the plant’s stage times and how many of its likes are in place, and <b>I visited</b> grows what was ready.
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
            <VisitPlanner plan={plan} now={now} onVisit={(h) => dispatch({ type: 'gardenVisit', character, house: h })} />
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
                  <option value="next">Next visit</option>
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
                  const timer = plantTimer(p, def, now);
                  const tt = timerText(p, timer, now);
                  const isOpen = open.has(p.id);
                  return (
                    <Fragment key={p.id}>
                      <tr className={'stage-' + p.stage}>
                        <td className="garden-stage-icon" title={STAGE_INFO[p.stage].what}>{STAGE_INFO[p.stage].icon}</td>
                        <td>
                          <button className="link-button" onClick={() => toggle(p.id)} title="Likes and details"><b>{p.type}</b> {isOpen ? '▴' : '▾'}</button>
                          <div className="hint small">{plantMeta(def)}</div>
                          {def && def.likes.length > 0 && (
                            <label className="hint small garden-likes" title={`How many of its likes are near it. Fewer likes, slower growth: all of them together make it about ${ALL_LIKES_SPEED * 100}% faster`}>
                              Likes in place{' '}
                              <select value={p.likes ?? def.likes.length} onChange={(e) => update(p, { likes: Number(e.target.value) })}>
                                {Array.from({ length: def.likes.length + 1 }, (_, i) => <option key={i} value={i}>{i} of {def.likes.length}</option>)}
                              </select>
                            </label>
                          )}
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
                          <div className="hint small" title="Since the visit that started this stage">{STAGE_INFO[p.stage].label} for {sinceText(p.since, now)}</div>
                          {tt.text && <div className={'small garden-timer ' + tt.cls}>{tt.text}</div>}
                        </td>
                        <td><input className="garden-house" list="garden-houses" value={p.house ?? ''} placeholder="House" onChange={(e) => update(p, { house: e.target.value })} /></td>
                        <td><input className="tc-note" value={p.note ?? ''} placeholder="e.g. needs music" onChange={(e) => update(p, { note: e.target.value })} /></td>
                        <td className="tc-actions"><button className="mini danger" onClick={() => update(p, { count: 0 })} title="Remove">✕</button></td>
                      </tr>
                      {isOpen && (
                        <tr className="tc-recipe-row"><td /><td colSpan={6}>
                          <PlantDetails plant={def} name={p.type} row={p} onUpdate={(patch) => update(p, patch)} onEdit={() => { setEditing(def ?? { name: p.type }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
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
        the <a href="https://ravenwoodacademy.com/gardening-101/" target="_blank" rel="noreferrer">Ravenwood Academy</a> gardening guides; the visit rules and the stage
        times of Couch Potatoes, Evil Magma Peas and King Parsley (with all likes) from players on the <a href="https://www.wizard101.com/forum/housing-gardening/plant-growth-while-offline-8ad6a42462d7cf7501631257e5442a7b" target="_blank" rel="noreferrer">official
        Wizard101 forums</a>. With fewer likes the app assumes all of a plant’s likes together make it {ALL_LIKES_SPEED * 100}% faster, split evenly between them (Central’s figure;
        the exact sum isn’t published), so treat those times as estimates. Crowns-only and vendor seeds
        may be missing, and most plants have no details yet: add your own, or look a plant up on Central.
      </p>
    </div>
  );
}
