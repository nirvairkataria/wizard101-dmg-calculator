import { useEffect, useMemo, useState } from 'react';
import { cardCatalog, type CardInfo } from '../../data/cards';
import { MAX_STATS, PET_STATS, STAT_LABEL, describeTalent, statMax, type PetStats, type PetTalent } from '../../data/petTalents';
import { SCHOOL_INFO } from '../../data/schools';
import {
  AGE_LABEL, FOLDER_COLORS, PET_AGES, PLACES, PLACE_LABEL, cardsForType, customTalentId, houseNames, newFolder, schoolOfType, sortFolders, talentOf, talentSlots, withFolder,
  type CustomTalent, type Pet, type PetItemCard,
} from '../../engine/pets';
import { SCHOOLS, type School } from '../../engine/types';
import { useStore } from '../../state/store';
import { AccountSelect, CharacterSelect } from '../Characters';
import { charName } from '../../engine/characters';
import { usePets } from '../../state/pets';
import { SearchSelect, type Option } from '../SearchSelect';
import { Num, SchoolIcon } from '../common';
import { RarityTag, TalentChip, talentOptions, typeOptions } from './petBits';

type TalentList = 'talents' | 'derby' | 'pool' | 'jewel';
const LIST_KIND: Record<TalentList, 'combat' | 'derby'> = { talents: 'combat', pool: 'combat', jewel: 'combat', derby: 'derby' };

function SchoolPick({ value, onChange, anyLabel = 'Unknown' }: { value: School | null; onChange: (s: School | null) => void; anyLabel?: string }) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange((e.target.value || null) as School | null)}>
      <option value="">{anyLabel}</option>
      {SCHOOLS.map((s) => <option key={s} value={s}>{SCHOOL_INFO[s].label}</option>)}
    </select>
  );
}

/** Form for a talent that isn't in the list. */
function NewTalentForm({ name, kind, onSave, onCancel }: { name: string; kind: 'combat' | 'derby'; onSave: (t: CustomTalent) => void; onCancel: () => void }) {
  const [t, setT] = useState<CustomTalent>({ id: customTalentId(), name, desc: '', kind, school: null });
  return (
    <div className="new-talent">
      <h4>New {kind === 'derby' ? 'derby ' : ''}talent</h4>
      <div className="row gap wrap">
        <label className="field"><span>Name</span><input value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></label>
        <label className="field"><span>School</span><SchoolPick value={t.school} onChange={(school) => setT({ ...t, school })} anyLabel="Any school" /></label>
      </div>
      <label className="field"><span>What it does</span>
        <textarea rows={2} value={t.desc} placeholder="e.g. +5% Fire damage, or gives the Fire Elf item card" onChange={(e) => setT({ ...t, desc: e.target.value })} autoFocus />
      </label>
      <div className="row gap modal-actions">
        <button className="ghost" onClick={onCancel}>Cancel</button>
        <button className="primary" disabled={!t.name.trim()} onClick={() => onSave({ ...t, name: t.name.trim(), desc: t.desc.trim() })}>Add talent</button>
      </div>
    </div>
  );
}

export function PetEditor({ pet: start, isNew, onClose }: { pet: Pet; isNew: boolean; onClose: () => void }) {
  const { pets: data, dispatch } = usePets();
  const { state } = useStore();
  // A wizard name typed in before characters existed becomes that character.
  const [pet, setPet] = useState<Pet>(() => {
    const w = start.location.wizard?.trim().toLowerCase();
    const c = w && !start.location.character ? state.characters.find((x) => charName(x).toLowerCase() === w) : undefined;
    return c ? { ...start, location: { ...start.location, character: c.id, wizard: undefined } } : start;
  });
  const myAccount = state.characters.find((c) => c.id === state.activeCharacter)?.account ?? '';
  const [remember, setRemember] = useState(true);
  const [creating, setCreating] = useState<{ list: TalentList; name: string } | null>(null);
  const [cardsFilled, setCardsFilled] = useState(false);
  const [showPool, setShowPool] = useState(!!start.pool?.length);
  const [showDerby, setShowDerby] = useState(start.derby.length > 0);
  const [newFolderName, setNewFolderName] = useState<string | null>(null);
  const folders = sortFolders(data.folders);
  const addFolder = () => {
    const name = newFolderName?.trim();
    if (!name) return setNewFolderName(null);
    const existing = data.folders.find((f) => f.name.toLowerCase() === name.toLowerCase());
    const f = existing ?? newFolder(name, FOLDER_COLORS[data.folders.length % FOLDER_COLORS.length]);
    if (!existing) dispatch({ type: 'saveFolder', folder: f });
    setPet((cur) => withFolder(cur, f.id, true));
    setNewFolderName(null);
  };
  const set = (p: Partial<Pet>) => setPet((cur) => ({ ...cur, ...p }));

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !creating) onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose, creating]);

  const stats = pet.stats ?? null;
  const talentsOf = (ids: string[]) => ids.map((id) => talentOf(id, data));
  const max = statMax(talentsOf([...pet.talents, ...(pet.jewel ? [pet.jewel] : [])]));
  const combatOpts = useMemo(() => talentOptions(data, 'combat', stats), [data, stats]);
  const derbyOpts = useMemo(() => talentOptions(data, 'derby'), [data]);
  const types = useMemo(() => typeOptions(data), [data]);
  const houses = useMemo(() => houseNames(data.pets), [data.pets]);

  const catalog = useMemo(() => cardCatalog(state.customSpells), [state.customSpells]);
  const seenCards = useMemo(() => {
    const m = new Map<string, PetItemCard>();
    for (const p of data.pets) for (const c of p.cards) if (!m.has(c.name.toLowerCase())) m.set(c.name.toLowerCase(), c);
    for (const list of Object.values(data.typeCards)) for (const c of list) if (!m.has(c.name.toLowerCase())) m.set(c.name.toLowerCase(), c);
    return [...m.values()];
  }, [data]);
  const cardOpts: Option<PetItemCard>[] = useMemo(() => {
    const known = new Set(catalog.map((c) => c.name.toLowerCase()));
    return [
      ...seenCards.filter((c) => !known.has(c.name.toLowerCase())).map((c) => ({ key: 'seen:' + c.name, label: c.name, group: 'On your pets', value: { name: c.name, count: 1 } })),
      ...catalog.map((c: CardInfo) => ({
        key: c.key, label: c.name, search: `${c.school} ${c.type}`,
        value: { name: c.name, key: c.key, count: 1 },
        render: <span className="opt-row"><SchoolIcon school={c.school} size={14} /><span className="opt-name">{c.name}</span><span className="opt-meta">{c.type} · {c.lines[0] ?? ''}</span></span>,
      })),
    ];
  }, [catalog, seenCards]);

  const addTalent = (list: TalentList, t: PetTalent) => {
    if (list === 'jewel') return set({ jewel: t.id });
    const cur = (pet[list] ?? []) as string[];
    if (cur.includes(t.id)) return;
    set({ [list]: [...cur, t.id] } as Partial<Pet>);
  };
  const removeTalent = (list: TalentList, id: string) => {
    if (list === 'jewel') return set({ jewel: undefined });
    set({ [list]: ((pet[list] ?? []) as string[]).filter((x) => x !== id) } as Partial<Pet>);
  };
  const moveTalent = (i: number, d: -1 | 1) => {
    const l = [...pet.talents];
    const j = i + d;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    set({ talents: l });
  };
  const newOption = (list: TalentList) => (q: string): Option<PetTalent>[] => (q.trim().length < 2 ? [] : [{
    key: 'new-talent', label: `Add “${q.trim()}” as a new talent`, group: 'Not in the list', pinnedGroup: true,
    value: { id: '__new__', name: q.trim(), kind: LIST_KIND[list], school: null, rarity: null },
    render: <span className="opt-row custom-opt"><span className="opt-name">Add “{q.trim()}” as a new talent and describe it</span></span>,
  }]);
  const pickTalent = (list: TalentList) => (t: PetTalent) => (t.id === '__new__' ? setCreating({ list, name: t.name }) : addTalent(list, t));

  const chooseType = (name: string, school: School | null | undefined) => {
    const next: Partial<Pet> = { type: name };
    if (school !== undefined && (school || !pet.school)) next.school = school;
    const known = cardsForType(name, data);
    if (!pet.cards.length && known.length) { next.cards = known.map((c) => ({ ...c })); setCardsFilled(true); } else setCardsFilled(false);
    set(next);
  };
  const addCard = (c: PetItemCard) => {
    const i = pet.cards.findIndex((x) => x.name.toLowerCase() === c.name.toLowerCase());
    set({ cards: i < 0 ? [...pet.cards, { ...c }] : pet.cards.map((x, j) => (j === i ? { ...x, count: x.count + 1 } : x)) });
  };
  const setStat = (k: keyof PetStats, v: number) => set({ stats: { ...(pet.stats ?? { str: 0, int: 0, agi: 0, will: 0, power: 0 }), [k]: Math.max(0, Math.round(v)) } });

  const slots = talentSlots(pet.age);
  // Card talents (e.g. "Balanceblade (Card)") give a card: offer to list it.
  const talentCards = talentsOf([...pet.talents, ...(pet.jewel ? [pet.jewel] : [])]).map((t) => t.card).filter((c): c is string => !!c && !pet.cards.some((x) => x.name.toLowerCase() === c.toLowerCase()));
  const save = () => {
    // A type you typed in yourself goes into "My pet types" for next time.
    if (pet.type.trim() && schoolOfType(pet.type, data) === undefined) dispatch({ type: 'addType', name: pet.type, school: pet.school });
    dispatch({ type: 'savePet', pet: { ...pet, name: pet.name.trim(), type: pet.type.trim() }, remember: remember && !!pet.type.trim() });
    onClose();
  };
  const saveNewTalent = (t: CustomTalent) => {
    dispatch({ type: 'saveTalent', talent: t });
    if (creating) {
      const tal = { id: t.id, name: t.name, kind: t.kind, school: t.school, rarity: null, custom: true } as PetTalent;
      addTalent(creating.list, tal);
    }
    setCreating(null);
  };

  const talentRow = (list: TalentList, ids: string[], opts: Option<PetTalent>[], placeholder: string, ordered = false) => (
    <div className="talent-edit">
      {ids.length > 0 && (
        <ol className={'talent-list' + (ordered ? '' : ' plain')}>
          {ids.map((id, i) => {
            const t = talentOf(id, data);
            const text = describeTalent(t, stats);
            return (
              <li key={id}>
                <div className="talent-line">
                  <TalentChip t={t} stats={stats} />
                  <RarityTag t={t} />
                  <span className="talent-desc">{text || <i>{t.custom ? 'No description' : 'No description yet: add a note in the talent list below'}</i>}</span>
                  <span className="row-actions">
                    {ordered && <button className="mini ghost" onClick={() => moveTalent(i, -1)} disabled={i === 0} title="Move up">↑</button>}
                    {ordered && <button className="mini ghost" onClick={() => moveTalent(i, 1)} disabled={i === ids.length - 1} title="Move down">↓</button>}
                    <button className="mini ghost danger" onClick={() => removeTalent(list, id)} title="Remove">✕</button>
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {creating?.list === list
        ? <NewTalentForm name={creating.name} kind={LIST_KIND[list]} onSave={saveNewTalent} onCancel={() => setCreating(null)} />
        : <SearchSelect options={opts} onSelect={pickTalent(list)} extraOptions={newOption(list)} placeholder={placeholder} />}
    </div>
  );

  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card modal pet-editor" role="dialog" aria-label={isNew ? 'Add a pet' : 'Edit pet'}>
        <div className="card-head">
          <h2>{isNew ? 'Add a pet' : `Edit ${pet.name || pet.type || 'pet'}`}</h2>
          <button className={'star' + (pet.favorite ? ' on' : '')} onClick={() => set({ favorite: !pet.favorite })} title="Favourite">{pet.favorite ? '★' : '☆'}</button>
        </div>

        <div className="pet-form">
          <div className="row gap wrap">
            <label className="field grow"><span>Name</span><input value={pet.name} placeholder="e.g. Sparky" onChange={(e) => set({ name: e.target.value })} autoFocus={isNew} /></label>
            <label className="field"><span>Age</span>
              <select value={pet.age} onChange={(e) => set({ age: e.target.value as Pet['age'] })}>{PET_AGES.map((a) => <option key={a} value={a}>{AGE_LABEL[a]}</option>)}</select>
            </label>
          </div>

          <div className="field">
            <span>Folders <span className="hint">click to put it in or take it out; a pet can be in several</span></span>
            <div className="folder-picks">
              {folders.map((f) => {
                const on = !!pet.folders?.includes(f.id);
                return (
                  <button key={f.id} type="button" className={'folder-tab' + (on ? ' on' : '')} style={{ ['--c' as string]: f.color }} aria-pressed={on}
                    onClick={() => setPet((cur) => withFolder(cur, f.id, !on))}>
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

          <div className="row gap wrap">
            <div className="field grow">
              <span>Pet type</span>
              <div className="type-pick">
                {pet.type
                  ? <span className="picked">{pet.school && <SchoolIcon school={pet.school} size={16} />}<b>{pet.type}</b><button className="mini ghost" onClick={() => set({ type: '' })}>Change</button></span>
                  : <SearchSelect options={types} onSelect={(t) => chooseType(t.name, t.school)} placeholder="Search 1,390 pet types…"
                      extraOptions={(q) => (q.trim().length < 2 ? [] : [{
                        key: 'new-type', label: `Use “${q.trim()}”`, group: 'Not in the list', pinnedGroup: true, value: { name: q.trim(), school: null },
                        render: <span className="opt-row custom-opt"><span className="opt-name">Use “{q.trim()}” as a new pet type</span></span>,
                      }])} />}
              </div>
            </div>
            <label className="field"><span>School</span><SchoolPick value={pet.school} onChange={(school) => set({ school })} /></label>
          </div>

          <fieldset className="pet-section">
            <legend>Where it is</legend>
            <div className="seg place-seg">
              {PLACES.map((p) => <button key={p} className={pet.location.place === p ? 'on' : ''} onClick={() => set({ location: { ...pet.location, place: p, detail: p === 'shared' ? myAccount : pet.location.place === 'shared' ? undefined : pet.location.detail } })}>{PLACE_LABEL[p]}</button>)}
            </div>
            <div className="row gap wrap">
              {pet.location.place === 'house' && (
                <label className="field grow"><span>Which house</span>
                  <input list="pet-houses" value={pet.location.detail ?? ''} placeholder="e.g. Sultan's Palace" onChange={(e) => set({ location: { ...pet.location, detail: e.target.value } })} />
                  <datalist id="pet-houses">{houses.map((h) => <option key={h} value={h} />)}</datalist>
                </label>
              )}
              {pet.location.place === 'other' && (
                <label className="field grow"><span>Where</span><input value={pet.location.detail ?? ''} placeholder="e.g. Attic, Gift box" onChange={(e) => set({ location: { ...pet.location, detail: e.target.value } })} /></label>
              )}
              {pet.location.place === 'shared'
                ? <label className="field"><span>Shared Bank of</span><AccountSelect value={pet.location.detail} onChange={(detail) => set({ location: { ...pet.location, detail } })} /></label>
                : (
                  <label className="field"><span>Character</span>
                    <CharacterSelect value={pet.location.character} none={pet.location.wizard?.trim() ? `Not set (you typed “${pet.location.wizard.trim()}”)` : 'Not set'}
                      onChange={(character) => set({ location: { ...pet.location, character, wizard: character ? undefined : pet.location.wizard } })} />
                  </label>
                )}
            </div>
          </fieldset>

          <fieldset className="pet-section">
            <legend>Talents <span className="hint">{pet.talents.length} of {slots} for a{/^[aeiou]/i.test(AGE_LABEL[pet.age]) ? 'n' : ''} {AGE_LABEL[pet.age]}</span></legend>
            {pet.talents.length > slots && <p className="warn-text">A{/^[aeiou]/i.test(AGE_LABEL[pet.age]) ? 'n' : ''} {AGE_LABEL[pet.age]} pet only has {slots} talent{slots === 1 ? '' : 's'}: check the age.</p>}
            {talentRow('talents', pet.talents, combatOpts, 'Search talents (e.g. Spell-Proof, dealer, resist)…', true)}
            <h4>Jewel talent</h4>
            {talentRow('jewel', pet.jewel ? [pet.jewel] : [], combatOpts, 'Socketed jewel talent (optional)…')}
            <div className="row gap wrap toggles">
              <label className="check"><input type="checkbox" checked={showPool} onChange={(e) => setShowPool(e.target.checked)} /> Talents in the pool (not manifested)</label>
              <label className="check"><input type="checkbox" checked={showDerby} onChange={(e) => setShowDerby(e.target.checked)} /> Derby talents</label>
            </div>
            {showPool && <><h4>In the pool <span className="hint">known but not manifested, for hatching</span></h4>{talentRow('pool', pet.pool ?? [], combatOpts, 'Add a pool talent…')}</>}
            {showDerby && <><h4>Derby talents</h4>{talentRow('derby', pet.derby, derbyOpts, 'Search derby talents…')}</>}
          </fieldset>

          <fieldset className="pet-section">
            <legend>Item cards</legend>
            {cardsFilled && <p className="hint">Filled in from your other {pet.type}s.</p>}
            {pet.cards.length > 0 && (
              <ul className="pet-cards">
                {pet.cards.map((c, i) => (
                  <li key={c.name + i}>
                    <span className="card-name">{c.name}</span>
                    <Num value={c.count} min={1} width={48} onChange={(v) => set({ cards: pet.cards.map((x, j) => (j === i ? { ...x, count: Math.max(1, v) } : x)) })} suffix="×" />
                    <button className="mini ghost danger" onClick={() => set({ cards: pet.cards.filter((_, j) => j !== i) })} title="Remove">✕</button>
                  </li>
                ))}
              </ul>
            )}
            {talentCards.map((c) => (
              <p key={c} className="hint">A talent gives the {c} card. <button className="mini" onClick={() => addCard({ name: c, count: 1 })}>Add {c}</button></p>
            ))}
            <SearchSelect options={cardOpts} onSelect={addCard} placeholder="Add an item card (search spells, or type its name)…"
              extraOptions={(q) => (q.trim().length < 2 ? [] : [{
                key: 'new-card', label: `Add “${q.trim()}”`, group: 'Not in the list', pinnedGroup: true, value: { name: q.trim(), count: 1 },
                render: <span className="opt-row custom-opt"><span className="opt-name">Add “{q.trim()}” as an item card</span></span>,
              }])} />
            {pet.type.trim() && (
              <label className="check small"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember these cards for every {pet.type.trim()} (filled in next time)</label>
            )}
          </fieldset>

          <fieldset className="pet-section">
            <legend>Stats <span className="hint">optional: fills in each talent's value</span></legend>
            <div className="row gap wrap">
              {PET_STATS.map((k) => (
                <label key={k} className="field"><span>{STAT_LABEL[k]} <span className="hint">/ {max[k]}</span></span>
                  <Num value={pet.stats?.[k] ?? 0} min={0} max={max[k]} width={64} onChange={(v) => setStat(k, v)} />
                </label>
              ))}
            </div>
            <div className="row gap">
              <button className="small" onClick={() => set({ stats: { ...max } })}>Max stats</button>
              <button className="small ghost" onClick={() => set({ stats: { ...MAX_STATS } })} title="255 / 250 / 260 / 260 / 250">2.0 stats</button>
              {pet.stats && <button className="small ghost" onClick={() => set({ stats: undefined })}>Clear stats</button>}
            </div>
            <p className="hint">Values use the community formulas, e.g. Pain-Giver = (2 × Strength + 2 × Will + Power) ÷ 200. The game rounds to the nearest whole number, so check against the talent in game.</p>
          </fieldset>

          <label className="field"><span>Notes</span><textarea rows={2} value={pet.notes} placeholder="Anything else: what it's for, hatching plans…" onChange={(e) => set({ notes: e.target.value })} /></label>
        </div>

        <div className="row gap modal-actions">
          {!isNew && <button className="ghost danger" onClick={() => { if (confirm(`Delete ${pet.name || pet.type || 'this pet'}?`)) { dispatch({ type: 'deletePet', id: pet.id }); onClose(); } }}>Delete</button>}
          <span className="grow" />
          <button className="ghost" onClick={onClose}>Cancel</button>
          <button className="primary" onClick={save}>{isNew ? 'Add pet' : 'Save'}</button>
        </div>
      </div>
    </div>
  );
}
