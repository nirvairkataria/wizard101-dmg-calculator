import { useMemo, useState } from 'react';
import { TREASURE_CARDS } from '../../data/treasureCards';
import { SPELLS } from '../../data/spells';
import { BUFFS } from '../../data/buffs';
import {
  TC_SCHOOLS, TC_SCHOOL_LABEL, buildCatalog, newCustomTc, parseCardList, tcKey, variantLabel,
  type TcDef, type TcHolding, type TcSchool,
} from '../../engine/treasureCards';
import { charName, sortCharacters } from '../../engine/characters';
import { useStore } from '../../state/store';
import { SCHOOL_INFO, CAST_SCHOOL_COLOR } from '../../data/schools';
import { Icon } from '../Icon';
import { Num } from '../common';
import { SearchSelect, type Option } from '../SearchSelect';

const COLOR: Record<TcSchool, string> = {
  ...Object.fromEntries(Object.entries(SCHOOL_INFO).map(([k, v]) => [k, v.color])) as Record<string, string>,
  sun: '#f2b233', moon: '#9fb3d9', star: CAST_SCHOOL_COLOR.astral, shadow: CAST_SCHOOL_COLOR.shadow, cantrip: '#c58be0', gardening: '#6fbf5a', other: '#8a8a8a',
} as Record<TcSchool, string>;

function TcIcon({ school, size = 18 }: { school: TcSchool; size?: number }) {
  return <Icon name={school === 'other' || school === 'cantrip' || school === 'gardening' ? 'universal' : school} size={size} color={COLOR[school]} title={TC_SCHOOL_LABEL[school]} />;
}

const KIND_LABEL: Record<TcDef['kind'], string> = { dropped: 'Treasure Card', spell: 'Spell list', custom: 'Yours' };

const pipText = (c: TcDef) => (c.pips !== undefined ? `${c.pips} pip${c.pips === 1 ? '' : 's'}` : '');

function meta(c: TcDef): string {
  return [
    TC_SCHOOL_LABEL[c.school],
    pipText(c),
    c.variant && c.variant !== TC_SCHOOL_LABEL[c.school] ? variantLabel(c.variant) : '',
    c.kind === 'dropped' ? (c.drops ? `dropped by ${c.drops}` : '') : c.kind === 'spell' ? 'from the spell list' : 'your card',
  ].filter(Boolean).join(' · ');
}

function CardOption({ c }: { c: TcDef }) {
  return (
    <span className="opt-row" title={c.text}>
      <TcIcon school={c.school} size={20} />
      <span className="opt-name">{c.name}{c.variant && <span className="tag">{c.variant}</span>}{c.kind === 'custom' && <span className="tag">yours</span>}</span>
      <span className="opt-meta">{meta(c)}</span>
    </span>
  );
}

function CustomForm({ start, onDone }: { start?: TcDef; onDone: (saved?: TcDef, count?: number) => void }) {
  const { dispatch } = useStore();
  const [name, setName] = useState(start?.name ?? '');
  const [variant, setVariant] = useState(start?.variant ?? '');
  const [school, setSchool] = useState<TcSchool>(start?.school ?? 'other');
  const [pips, setPips] = useState<string>(start?.pips !== undefined ? String(start.pips) : '');
  const [text, setText] = useState(start?.text ?? '');
  const [count, setCountN] = useState(1);
  const save = () => {
    if (!name.trim()) return;
    const tc = newCustomTc(name, variant, school, pips === '' ? undefined : Number(pips), text);
    dispatch({ type: 'saveCustomTc', tc, replaces: start?.key });
    onDone(tc, start ? 0 : count);
  };
  return (
    <div className="tc-custom">
      <b>{start ? `Edit “${start.name}”` : 'Your own Treasure Card'}</b>
      <span className="hint"> for a card that isn’t in the list</span>
      <div className="row gap wrap">
        <label className="field">Name<input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Fire Elf" /></label>
        <label className="field">Variant <span className="hint">optional</span><input value={variant} onChange={(e) => setVariant(e.target.value)} placeholder="e.g. Tier 2b, 2 pip, pack name" /></label>
        <label className="field">School
          <select value={school} onChange={(e) => setSchool(e.target.value as TcSchool)}>
            {TC_SCHOOLS.map((s) => <option key={s} value={s}>{TC_SCHOOL_LABEL[s]}</option>)}
          </select>
        </label>
        <label className="field">Pips<input value={pips} onChange={(e) => setPips(e.target.value.replace(/[^0-9xX]/g, ''))} style={{ width: 60 }} placeholder="–" /></label>
        {!start && <label className="field">How many<Num value={count} min={1} width={60} onChange={(v) => setCountN(Math.max(1, v))} /></label>}
      </div>
      <label className="field">What it does <span className="hint">optional</span><input value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. 520 Fire damage, then 300 over 3 rounds" /></label>
      <div className="row gap">
        <button className="small primary" disabled={!name.trim()} onClick={save}>{start ? 'Save' : 'Add card'}</button>
        <button className="small ghost" onClick={() => onDone()}>Cancel</button>
        {start && <button className="small ghost danger" onClick={() => { if (confirm(`Delete your card “${start.name}”? It comes off every character.`)) { dispatch({ type: 'deleteCustomTc', key: start.key }); onDone(); } }}>Delete card</button>}
      </div>
    </div>
  );
}

function PasteList({ catalog, character, onDone }: { catalog: TcDef[]; character: string; onDone: () => void }) {
  const { dispatch } = useStore();
  const [text, setText] = useState('');
  const [asCustom, setAsCustom] = useState(true);
  const parsed = useMemo(() => parseCardList(text, catalog), [text, catalog]);
  const n = parsed.found.reduce((k, x) => k + x.count, 0);
  const add = () => {
    const items = [...parsed.found];
    if (asCustom) {
      for (const m of parsed.missing) {
        const tc = newCustomTc(m.name, '', 'other');
        dispatch({ type: 'saveCustomTc', tc });
        items.push({ key: tc.key, count: m.count });
      }
    }
    dispatch({ type: 'tcAdd', character, items });
    onDone();
  };
  return (
    <div className="tc-paste">
      <b>Paste a list</b> <span className="hint">one card per line, e.g. “Colossal x5”, “3 Feint”, “Fire Elf (Tier 2b) 2”</span>
      <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Colossal x5\nFeint 3\nTower Shield'} />
      {text.trim() && (
        <p className="hint">
          Found {parsed.found.length} card{parsed.found.length === 1 ? '' : 's'} ({n} in all).
          {parsed.missing.length > 0 && <> Not in the list: {parsed.missing.map((m) => `${m.name}${m.count > 1 ? ` ×${m.count}` : ''}`).join(', ')}.{' '}
            <label className="check"><input type="checkbox" checked={asCustom} onChange={(e) => setAsCustom(e.target.checked)} /> add those as your own cards</label></>}
        </p>
      )}
      <div className="row gap">
        <button className="small primary" disabled={!parsed.found.length && !(asCustom && parsed.missing.length)} onClick={add}>Add them</button>
        <button className="small ghost" onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}

type Sort = 'name' | 'count' | 'school';

export default function TreasureCardsPage() {
  const { state, dispatch } = useStore();
  const character = state.activeCharacter;
  const holdings = state.tcInventory[character] ?? [];
  const catalog = useMemo(() => buildCatalog(TREASURE_CARDS, SPELLS, BUFFS, state.customTcs), [state.customTcs]);
  const byKey = useMemo(() => new Map(catalog.map((c) => [c.key, c])), [catalog]);
  const [addN, setAddN] = useState(1);
  const [panel, setPanel] = useState<null | 'custom' | 'paste' | TcDef>(null);
  const [q, setQ] = useState('');
  const [schools, setSchools] = useState<TcSchool[]>([]);
  const [sort, setSort] = useState<Sort>('name');

  const options: Option<TcDef>[] = useMemo(() => catalog.map((c) => ({
    key: c.key,
    label: tcKey(c.name, c.variant),
    group: c.kind === 'custom' ? 'Your cards' : c.kind === 'dropped' ? 'Treasure Cards' : 'More spells (if you have a TC of one)',
    search: `${TC_SCHOOL_LABEL[c.school]} ${c.variant ? variantLabel(c.variant) : ''} ${c.text ?? ''}`,
    value: c,
  })), [catalog]);

  const info = (h: TcHolding): TcDef => byKey.get(h.key) ?? { key: h.key, name: h.key.replace(/^custom:/, ''), school: 'other', kind: 'custom' };
  const rows = holdings.map((h) => ({ h, c: info(h) }));
  const ql = q.trim().toLowerCase();
  const shown = rows
    .filter(({ c, h }) => (!schools.length || schools.includes(c.school)) && (!ql || `${tcKey(c.name, c.variant)} ${c.text ?? ''} ${h.note ?? ''}`.toLowerCase().includes(ql)))
    .sort((a, b) => (sort === 'count' ? b.h.count - a.h.count : sort === 'school' ? TC_SCHOOLS.indexOf(a.c.school) - TC_SCHOOLS.indexOf(b.c.school) : 0)
      || a.c.name.localeCompare(b.c.name) || (a.c.variant ?? '').localeCompare(b.c.variant ?? ''));
  const total = holdings.reduce((n, h) => n + h.count, 0);
  const perSchool = new Map<TcSchool, number>();
  for (const { c, h } of rows) perSchool.set(c.school, (perSchool.get(c.school) ?? 0) + h.count);
  const set = (key: string, count: number, note?: string) => dispatch({ type: 'tcSet', character, key, count, note });
  const chars = sortCharacters(state.characters);

  return (
    <div className="tc-page">
      <section className="card">
        <div className="card-head">
          <h2>Treasure Cards</h2>
          <label className="field inline">
            <span>Showing</span>
            <select value={character} onChange={(e) => dispatch({ type: 'selectCharacter', id: e.target.value })} aria-label="Character">
              {chars.map((c) => <option key={c.id} value={c.id}>{charName(c)}</option>)}
            </select>
          </label>
        </div>
        <p className="hint">
          Keep count of the Treasure Cards in each character’s Treasure Card bag. This shows the character you’re playing as;
          switching here switches it everywhere. The list has {catalog.filter((c) => c.kind === 'dropped').length} Treasure Cards and their variants
          (spellement tiers, damage versions, pack versions) from the Wizard101 Central wiki’s drop lists, plus the app’s spell list.
          Add your own for anything missing.
        </p>
        <div className="row gap wrap tc-add">
          <div className="grow">
            <SearchSelect
              options={options}
              limit={60}
              placeholder="Add a Treasure Card… (name, school, tier, e.g. colossal, fire elf tier, sun)"
              renderOption={(o) => <CardOption c={o.value} />}
              emptyText="Not in the list: use + Your own card"
              onSelect={(c) => dispatch({ type: 'tcAdd', character, items: [{ key: c.key, count: addN }] })}
            />
          </div>
          <span className="nowrap"><span className="hint">adds</span> <Num value={addN} min={1} width={56} onChange={(v) => setAddN(Math.max(1, v))} title="How many each pick adds" /></span>
          <button className="small" onClick={() => setPanel(panel === 'custom' ? null : 'custom')}>+ Your own card</button>
          <button className="small" onClick={() => setPanel(panel === 'paste' ? null : 'paste')}>Paste a list</button>
        </div>
        {panel === 'custom' && <CustomForm onDone={(tc, n) => { if (tc && n) dispatch({ type: 'tcAdd', character, items: [{ key: tc.key, count: n }] }); setPanel(null); }} />}
        {panel === 'paste' && <PasteList catalog={catalog} character={character} onDone={() => setPanel(null)} />}
        {panel && typeof panel === 'object' && <CustomForm start={panel} onDone={() => setPanel(null)} />}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>{chars.find((c) => c.id === character) ? charName(chars.find((c) => c.id === character)!) : 'Your'}’s cards <span className="hint">{total} card{total === 1 ? '' : 's'}, {holdings.length} kind{holdings.length === 1 ? '' : 's'}</span></h2>
          {holdings.length > 0 && <button className="ghost small" onClick={() => { if (confirm('Clear every Treasure Card for this character?')) dispatch({ type: 'tcClear', character }); }}>Clear all</button>}
        </div>
        {holdings.length === 0 ? <p className="empty">No Treasure Cards yet. Search above to add some, or paste a list.</p> : (
          <>
            <div className="row gap wrap tc-filters">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter…" style={{ width: 180 }} />
              {TC_SCHOOLS.filter((s) => perSchool.has(s)).map((s) => (
                <button key={s} className={'chip' + (schools.includes(s) ? ' on' : '')} onClick={() => setSchools((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s]))}>
                  <TcIcon school={s} size={14} /> {TC_SCHOOL_LABEL[s]} <span className="count">{perSchool.get(s)}</span>
                </button>
              ))}
              <label className="field inline small">Sort
                <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                  <option value="name">Name</option>
                  <option value="count">Most first</option>
                  <option value="school">School</option>
                </select>
              </label>
            </div>
            <table className="tc-table">
              <thead><tr><th /><th>Card</th><th>Count</th><th>Note</th><th /></tr></thead>
              <tbody>
                {shown.map(({ h, c }) => (
                  <tr key={h.key}>
                    <td><TcIcon school={c.school} /></td>
                    <td>
                      <b>{c.name}</b>{c.variant && <span className="tag" title={variantLabel(c.variant)}>{c.variant}</span>}
                      {c.kind !== 'dropped' && <span className="tag">{KIND_LABEL[c.kind]}</span>}
                      <div className="hint small">{[TC_SCHOOL_LABEL[c.school], pipText(c), c.text && c.variant && c.kind !== 'custom' ? `base spell: ${c.text}` : c.text].filter(Boolean).join(' · ')}</div>
                    </td>
                    <td className="tc-count">
                      <button className="mini" onClick={() => set(h.key, h.count - 1)} title="Use one">−</button>
                      <Num value={h.count} min={0} width={56} onChange={(v) => set(h.key, v)} />
                      <button className="mini" onClick={() => set(h.key, h.count + 1)} title="Add one">+</button>
                    </td>
                    <td><input className="tc-note" value={h.note ?? ''} placeholder="e.g. for Darkmoor" onChange={(e) => set(h.key, h.count, e.target.value)} /></td>
                    <td className="tc-actions">
                      {c.kind === 'custom' && <button className="mini ghost" onClick={() => setPanel(c)}>Edit</button>}
                      <button className="mini danger" onClick={() => set(h.key, 0)} title="Remove">✕</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length < rows.length && <p className="hint">{rows.length - shown.length} hidden by the filter.</p>}
          </>
        )}
      </section>
      <p className="hint credits">
        The Treasure Card list comes from the drop lists on the <a href="https://wiki.wizard101central.com/" target="_blank" rel="noreferrer">Wizard101 Central wiki</a>,
        as cached by <a href="https://github.com/Cochonnes/wizard101-companion" target="_blank" rel="noreferrer">wizard101-companion</a>, with schools and older cards
        from the <a href="https://wizard101.fandom.com/" target="_blank" rel="noreferrer">Wizard101 Fandom wiki</a>. Some cards sold only by vendors or in packs may be missing: add them as your own.
      </p>
    </div>
  );
}
