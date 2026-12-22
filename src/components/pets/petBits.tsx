import { PET_TALENTS, RARITY_COLOR, RARITY_LABEL, describeTalent, type PetStats, type PetTalent } from '../../data/petTalents';
import { PET_TYPE_LIST, petTypeTags } from '../../data/petTypes';
import { SCHOOL_INFO } from '../../data/schools';
import { talentOf, type PetData } from '../../engine/pets';
import type { School } from '../../engine/types';
import { Icon } from '../Icon';
import type { Option } from '../SearchSelect';
import { SchoolIcon } from '../common';

export const schoolName = (s: School | null) => (s ? SCHOOL_INFO[s].label : 'Any school');

/** A talent as a small coloured chip, with its value when the pet's stats are known. */
export function TalentChip({ t, stats, hit, onRemove, tag }: { t: PetTalent; stats?: PetStats | null; hit?: boolean; onRemove?: () => void; tag?: string }) {
  const color = t.rarity ? RARITY_COLOR[t.rarity] : t.custom ? '#e8c46a' : '#8a84a6';
  const text = describeTalent(t, stats);
  const value = stats && t.formula ? text.match(/[+-]?\d+%?/)?.[0] : undefined;
  const title = [t.name, t.rarity && RARITY_LABEL[t.rarity], text || (t.custom ? 'Your talent' : 'No description yet'), tag].filter(Boolean).join(' · ');
  return (
    <span className={'t-chip' + (hit ? ' hit' : '') + (t.custom ? ' custom' : '')} style={{ ['--c' as string]: color }} title={title}>
      {t.icon && <Icon name={t.icon} size={12} />}
      {tag && <span className="t-chip-tag">{tag}</span>}
      <span>{t.name}</span>
      {value && <b>{value}</b>}
      {onRemove && <button type="button" className="t-chip-x" onClick={onRemove} title={`Remove ${t.name}`}>✕</button>}
    </span>
  );
}

export function RarityTag({ t }: { t: PetTalent }) {
  if (!t.rarity) return t.custom ? <span className="rarity-tag" style={{ ['--c' as string]: '#e8c46a' }}>Yours</span> : null;
  return <span className="rarity-tag" style={{ ['--c' as string]: RARITY_COLOR[t.rarity] }}>{RARITY_LABEL[t.rarity]}</span>;
}

/** Search options for talents of one kind (listed plus your own). */
export function talentOptions(data: PetData, kind: 'combat' | 'derby', stats?: PetStats | null): Option<PetTalent>[] {
  const mine = data.customTalents.filter((c) => c.kind === kind).map((c) => talentOf(c.id, data));
  const listed = PET_TALENTS.filter((t) => t.kind === kind).map((t) => talentOf(t.id, data));
  return [...mine, ...listed].map((t) => ({
    key: t.id,
    label: t.name,
    group: t.custom ? 'My talents' : undefined,
    search: `${t.family ?? ''} ${t.school ?? ''} ${t.rarity ? RARITY_LABEL[t.rarity] : ''} ${t.desc ?? ''}`,
    value: t,
    render: (
      <span className="opt-row">
        <span className="rarity-dot" style={{ background: t.rarity ? RARITY_COLOR[t.rarity] : t.custom ? '#e8c46a' : '#555' }} />
        {t.school ? <SchoolIcon school={t.school} size={14} /> : t.icon ? <Icon name={t.icon} size={14} /> : null}
        <span className="opt-name">{t.name}</span>
        <span className="opt-meta">{describeTalent(t, stats) || (t.custom ? 'Your talent' : t.family ?? '')}{t.rarity ? ` · ${RARITY_LABEL[t.rarity]}` : ''}</span>
      </span>
    ),
  }));
}

/** Pet types from the list plus the ones you added. */
export function typeOptions(data: PetData): Option<{ name: string; school: School | null }>[] {
  const mine = data.customTypes.map((t) => ({ ...t, mine: true, tags: ['yours'] }));
  const listed = PET_TYPE_LIST.map((t) => ({ name: t.name, school: t.school, mine: false, tags: petTypeTags(t) }));
  return [...mine, ...listed].map((t) => ({
    key: (t.mine ? 'my:' : 'pt:') + t.name,
    label: t.name,
    group: t.mine ? 'My pet types' : undefined,
    search: `${t.school ?? ''} ${t.tags.join(' ')}`,
    value: { name: t.name, school: t.school },
    render: (
      <span className="opt-row">
        {t.school ? <SchoolIcon school={t.school} size={16} /> : <span className="icon-gap" />}
        <span className="opt-name">{t.name}</span>
        <span className="opt-meta">{[t.school ? SCHOOL_INFO[t.school].label : 'School unknown', ...t.tags].join(' · ')}</span>
      </span>
    ),
  }));
}

export const todayStamp = () => new Date().toISOString().slice(0, 10);

/** Save text as a file. */
export function download(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
