import { useMemo, useState } from 'react';
import { MAX_STATS, PET_TALENTS, RARITY_LABEL, STAT_LABEL, centralUrl, describeTalent, type PetTalent } from '../../data/petTalents';
import { customTalentId, talentCounts, talentOf, userNote, type CustomTalent } from '../../engine/pets';
import { SCHOOLS, type School } from '../../engine/types';
import { SCHOOL_INFO } from '../../data/schools';
import { usePets } from '../../state/pets';
import { SchoolIcon } from '../common';
import { Icon } from '../Icon';
import { RarityTag } from './petBits';

type Kind = 'combat' | 'derby' | 'mine';
const PAGE = 120;

function formulaText(t: PetTalent): string {
  const f = t.formula;
  if (!f) return '';
  const k = (x: number) => {
    for (const d of [1, 2, 3, 4, 5, 8, 10, 25, 40, 50, 75, 125, 150, 200, 250, 400, 500, 1000, 2000]) {
      const n = x * d;
      if (Math.abs(n - Math.round(n)) < 1e-9) return Math.round(n) === 1 ? `÷ ${d}` : `× ${Math.round(n)} ÷ ${d}`;
    }
    return `× ${x}`;
  };
  return `(2 × ${STAT_LABEL[f.a]} + 2 × ${STAT_LABEL[f.b]} + Power) ${k(f.mult)}${f.floor ? ', rounded down in battle' : ''}`;
}

/** Edit your own talent or your note on a listed one. */
function NoteEditor({ t, mine, onDone }: { t: PetTalent; mine?: CustomTalent; onDone: () => void }) {
  const { pets, dispatch } = usePets();
  const [text, setText] = useState(mine ? mine.desc : userNote(t.id, pets));
  const [name, setName] = useState(mine?.name ?? t.name);
  const [school, setSchool] = useState<School | null>(mine?.school ?? null);
  const save = () => {
    if (mine) dispatch({ type: 'saveTalent', talent: { ...mine, name: name.trim() || mine.name, desc: text.trim(), school } });
    else dispatch({ type: 'talentNote', id: t.id, text: text.trim() });
    onDone();
  };
  return (
    <div className="note-edit">
      {mine && (
        <div className="row gap wrap">
          <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Talent name" />
          <select value={school ?? ''} onChange={(e) => setSchool((e.target.value || null) as School | null)}>
            <option value="">Any school</option>
            {SCHOOLS.map((s) => <option key={s} value={s}>{SCHOOL_INFO[s].label}</option>)}
          </select>
        </div>
      )}
      <textarea rows={2} value={text} autoFocus placeholder={mine ? 'What it does' : 'Your note on this talent'} onChange={(e) => setText(e.target.value)} />
      <div className="row gap"><button className="small primary" onClick={save}>Save</button><button className="small ghost" onClick={onDone}>Cancel</button></div>
    </div>
  );
}

export function TalentGuide({ onFilter }: { onFilter: (id: string) => void }) {
  const { pets, dispatch } = usePets();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>('combat');
  const [q, setQ] = useState('');
  const [family, setFamily] = useState('');
  const [school, setSchool] = useState<School | '' | 'none'>('');
  const [owned, setOwned] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const counts = useMemo(() => talentCounts(pets.pets), [pets.pets]);

  const all = useMemo(() => {
    if (kind === 'mine') return pets.customTalents.map((c) => talentOf(c.id, pets));
    return PET_TALENTS.filter((t) => t.kind === kind).map((t) => talentOf(t.id, pets));
  }, [kind, pets]);
  const families = useMemo(() => [...new Set(all.map((t) => t.family).filter(Boolean) as string[])].sort(), [all]);
  const list = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((t) => {
      if (family && t.family !== family) return false;
      if (school === 'none' ? t.school !== null : school && t.school !== school) return false;
      if (owned && !counts.get(t.id)) return false;
      const hay = `${t.name} ${t.family ?? ''} ${t.desc ?? ''} ${t.rarity ? RARITY_LABEL[t.rarity] : ''} ${userNote(t.id, pets)}`.toLowerCase();
      return terms.every((x) => hay.includes(x));
    });
  }, [all, q, family, school, owned, counts, pets]);

  const described = PET_TALENTS.filter((t) => t.kind === 'combat' && t.desc).length;
  const addMine = () => {
    const t: CustomTalent = { id: customTalentId(), name: q.trim() || 'New talent', desc: '', kind: 'combat', school: null };
    dispatch({ type: 'saveTalent', talent: t });
    setKind('mine');
    setEditing(t.id);
  };

  return (
    <section className="card talent-guide">
      <div className="card-head">
        <h2><button className="ghost fold" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? '▾' : '▸'} Talent list</button></h2>
        <span className="hint">{PET_TALENTS.filter((t) => t.kind === 'combat').length} combat and {PET_TALENTS.filter((t) => t.kind === 'derby').length} derby talents, plus {pets.customTalents.length} of your own</span>
      </div>
      {open && (
        <>
          <p className="hint">
            Names, schools and rarities come from a community catalog built from Wizard101 Central. {described} of the combat talents have a description, and the stat-based ones show their value for a max-stat (2.0) pet.
            For the rest, follow the Central link and add your own note. Click a pet count to show those pets in the table.
          </p>
          <div className="row gap wrap filters">
            <div className="seg small-seg">
              {(['combat', 'derby', 'mine'] as Kind[]).map((k) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setFamily(''); setShown(PAGE); }}>{k === 'combat' ? 'Combat' : k === 'derby' ? 'Derby' : 'My talents'}</button>)}
            </div>
            <input type="search" value={q} placeholder="Search talents or effects (e.g. resist, Storm, card)…" onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} className="grow" />
            {families.length > 1 && (
              <select value={family} onChange={(e) => setFamily(e.target.value)}>
                <option value="">Every kind</option>
                {families.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            )}
            <select value={school} onChange={(e) => setSchool(e.target.value as School | '' | 'none')}>
              <option value="">Any school</option>
              <option value="none">All-school talents</option>
              {SCHOOLS.map((s) => <option key={s} value={s}>{SCHOOL_INFO[s].label}</option>)}
            </select>
            <label className="check small"><input type="checkbox" checked={owned} onChange={(e) => setOwned(e.target.checked)} /> On my pets</label>
            <button className="small" onClick={addMine}>+ My own talent</button>
          </div>
          <div className="table-scroll">
            <table className="stats-table talent-table">
              <thead><tr><th>Talent</th><th>Rarity</th><th>What it does</th><th>My pets</th><th /></tr></thead>
              <tbody>
                {list.slice(0, shown).map((t) => {
                  const mine = pets.customTalents.find((c) => c.id === t.id);
                  const note = mine ? '' : userNote(t.id, pets);
                  const url = centralUrl(t);
                  const n = counts.get(t.id) ?? 0;
                  return (
                    <tr key={t.id}>
                      <td className="t-name">
                        {t.school ? <SchoolIcon school={t.school} size={14} /> : t.icon ? <Icon name={t.icon} size={14} /> : <span className="icon-gap" />}
                        <span>{t.name}</span>
                      </td>
                      <td><RarityTag t={t} /></td>
                      <td className="t-what">
                        {editing === t.id
                          ? <NoteEditor t={t} mine={mine} onDone={() => setEditing(null)} />
                          : (
                            <>
                              {t.desc && <div>{t.formula ? <>{describeTalent(t, MAX_STATS)} <span className="hint">at max stats</span></> : t.desc}</div>}
                              {t.formula && <div className="hint">{formulaText(t)}</div>}
                              {note && <div className="user-note">📝 {note}</div>}
                              {!t.desc && !note && <span className="hint">No description yet</span>}
                            </>
                          )}
                      </td>
                      <td>{n ? <button className="mini" onClick={() => onFilter(t.id)} title="Show these pets">{n} pet{n === 1 ? '' : 's'}</button> : <span className="hint">–</span>}</td>
                      <td className="t-links">
                        {editing !== t.id && <button className="mini ghost" onClick={() => setEditing(t.id)}>{mine ? 'Edit' : note ? 'Edit note' : 'Add note'}</button>}
                        {mine && <button className="mini ghost danger" onClick={() => { if (confirm(`Delete ${t.name}? It comes off ${n} pet${n === 1 ? '' : 's'} too.`)) dispatch({ type: 'deleteTalent', id: t.id }); }}>Delete</button>}
                        {url && <a href={url} target="_blank" rel="noreferrer" className="mini-link">Central ↗</a>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {list.length === 0 && <p className="empty">{kind === 'mine' ? 'No talents of your own yet. Add one from a pet, or with “+ My own talent”.' : 'No talents match.'}</p>}
          {list.length > shown && <button className="small" onClick={() => setShown(shown + PAGE)}>Show more ({list.length - shown} left)</button>}
        </>
      )}
    </section>
  );
}
