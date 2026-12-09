import { SCHOOLS, type Affects, type School } from '../engine/types';
import { SCHOOL_INFO } from '../data/schools';
import { Icon } from './Icon';

export function Num({ value, onChange, step = 1, min, max, width = 64, title, suffix }: {
  value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; width?: number; title?: string; suffix?: string;
}) {
  return (
    <span className="num">
      <input
        type="number"
        value={Number.isFinite(value) ? value : 0}
        step={step}
        min={min}
        max={max}
        title={title}
        style={{ width }}
        onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
        onFocus={(e) => e.target.select()}
      />
      {suffix && <span className="suffix">{suffix}</span>}
    </span>
  );
}

export function SchoolIcon({ school, size = 18 }: { school: School | 'astral' | 'shadow' | 'star' | 'sun' | 'moon'; size?: number }) {
  const label = school in SCHOOL_INFO ? SCHOOL_INFO[school as School].label : school;
  return <Icon name={school} size={size} title={label} />;
}

export function SchoolSelect({ value, onChange }: { value: School; onChange: (s: School) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as School)}>
      {SCHOOLS.map((s) => <option key={s} value={s}>{SCHOOL_INFO[s].label}</option>)}
    </select>
  );
}

/** Toggle chips choosing which schools a buff affects. */
export function AffectsPicker({ value, onChange }: { value: Affects; onChange: (a: Affects) => void }) {
  const all = value === 'all';
  const toggle = (s: School) => {
    const cur = all ? [] : value;
    const next = cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s];
    onChange(next.length === 0 || next.length === SCHOOLS.length ? 'all' : next);
  };
  return (
    <span className="affects">
      <button type="button" className={'chip' + (all ? ' on' : '')} onClick={() => onChange('all')} title="Affects every school"><Icon name="universal" size={14} /> All</button>
      {SCHOOLS.map((s) => (
        <button
          key={s}
          type="button"
          className={'chip school-chip' + (!all && value.includes(s) ? ' on' : '')}
          style={{ ['--c' as string]: SCHOOL_INFO[s].color }}
          onClick={() => toggle(s)}
          title={SCHOOL_INFO[s].label}
        >
          {SCHOOL_INFO[s].label.slice(0, 2)}
        </button>
      ))}
    </span>
  );
}

export function affectsLabel(a: Affects) {
  return a === 'all' ? 'All schools' : a.map((s) => SCHOOL_INFO[s].label).join(', ');
}
