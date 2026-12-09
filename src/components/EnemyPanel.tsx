import { useMemo, useState } from 'react';
import { SCHOOLS, type EnemyStats, type School } from '../engine/types';
import { SCHOOL_INFO } from '../data/schools';
import { ctxOf, focusedFoe, useStore } from '../state/store';
import { FoeTabs } from './Foes';
import { EffectSection } from './Effects';
import { Num, SchoolIcon } from './common';
import { Icon } from './Icon';
import { defaultEnemy } from '../engine/defaults';
import { critInfo } from '../engine/crit';
import { SearchSelect, type Option } from './SearchSelect';
import type { SavedEnemy } from '../engine/types';
import { EnemyAuraSlot } from './BuffBoard';
import { EnemyNameField } from './CentralPaste';

const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'enemy';
const WIKI_SEARCH = 'https://wiki.wizard101central.com/wiki/index.php?search=';

function ManualToggle({ label, value, onChange, auto, suffix, step }: {
  label: string; value: number | null; onChange: (v: number | null) => void; auto: number; suffix: string; step?: number;
}) {
  const manual = value !== null && value !== undefined;
  return (
    <span className="manual-toggle">
      <span className="t-label">{label}</span>
      <select value={manual ? 'manual' : 'auto'} onChange={(e) => onChange(e.target.value === 'manual' ? Number(auto.toFixed(3)) : null)}>
        <option value="auto">From ratings</option>
        <option value="manual">Manual</option>
      </select>
      {manual && <Num value={value as number} step={step} width={64} suffix={suffix} onChange={(v) => onChange(v)} />}
    </span>
  );
}

export function EnemyPanel({ focus, enemyAuraActive = false, removing = new Set() }: { focus: School[]; enemyAuraActive?: boolean; removing?: Set<string> }) {
  const { state, dispatch } = useStore();
  const e = focusedFoe(state);
  const set = (patch: Partial<EnemyStats>) => dispatch({ type: 'enemy', enemy: { ...e, ...patch } });
  const savedId = slug(e.name);
  const isSaved = state.savedEnemies.some((x) => x.id === savedId);
  const [imported, setImported] = useState<string | null>(null);

  const options: Option<SavedEnemy>[] = useMemo(
    () => state.savedEnemies.map((x) => ({ key: x.id, label: x.name, search: x.notes, value: x,
      render: <span className="opt-row"><Icon name="health" size={16} /><span className="opt-name">{x.name}</span><span className="opt-meta">{x.maxHealth ? `${x.maxHealth.toLocaleString()} HP · ` : ''}block {x.blockRating}</span></span> })),
    [state.savedEnemies],
  );

  const ctx = ctxOf(state);
  const shownSchools = focus.length ? focus : (['fire'] as School[]);

  return (
    <section className="card">
      <div className="card-head">
        <h2>{state.foes.length > 1 ? `Targets (${state.foes.length})` : 'Target'}</h2>
        <div className="row gap">
          <button className="ghost" onClick={() => dispatch({ type: 'saveEnemy', enemy: { ...e, id: savedId } })}>{isSaved ? 'Update saved' : 'Save enemy'}</button>
          {isSaved && <button className="ghost danger" onClick={() => dispatch({ type: 'deleteEnemy', id: savedId })}>Delete saved</button>}
          <button className="ghost" onClick={() => dispatch({ type: 'enemy', enemy: defaultEnemy() })}>Reset</button>
        </div>
      </div>
      {state.foes.length > 1 && <FoeTabs removable />}
      <div className="row gap wrap enemy-search">
        <div className="grow">
          {state.savedEnemies.length ? (
            <SearchSelect options={options} placeholder="Load a saved enemy or boss…" onSelect={(x) => { const { id: _i, ...rest } = x; void _i; dispatch({ type: 'enemy', enemy: { ...defaultEnemy(), ...rest } }); }} />
          ) : <p className="hint">Saved enemies show up here as a searchable list. Fill in a boss once, press <b>Save enemy</b>, and load it next time.</p>}
        </div>
        <a className="button-link" href={WIKI_SEARCH + encodeURIComponent(e.name === 'Enemy' ? '' : e.name)} target="_blank" rel="noreferrer" title="Open Wizard101 Central in a new tab to look up this enemy's stats">Find on Wizard101 Central ↗</a>
      </div>

      <div className="row gap wrap">
        <div className="field inline"><span>Name</span>
          <EnemyNameField
            value={e.name}
            onChange={(name) => set({ name })}
            onImport={(en, r) => {
              dispatch({ type: 'enemy', enemy: en });
              dispatch({ type: 'saveEnemy', enemy: { ...en, id: slug(en.name) } });
              setImported(`Filled in ${en.name} from Wizard101 Central (${r.filled.join(', ') || 'name only'}) and saved it to your enemies.`);
            }}
          />
        </div>
        <label className="field inline"><span><Icon name="health" size={16} /> Health</span><Num value={e.maxHealth} width={90} onChange={(maxHealth) => set({ maxHealth })} /></label>
        <label className="field inline" title="The enemy's block rating. Compared with your critical rating."><span><Icon name="block" size={16} /> Block rating</span><Num value={e.blockRating} width={70} onChange={(blockRating) => set({ blockRating })} /></label>
        <label className="field inline" title="Extra block chance in percentage points from anything not listed as the enemy's aura below."><span>Block chance bonus</span><Num value={e.blockChanceBonus} width={52} suffix="%" onChange={(blockChanceBonus) => set({ blockChanceBonus })} /></label>
      </div>

      {imported && <p className="hint ok import-note">✓ {imported} <button className="mini ghost" onClick={() => setImported(null)}>✕</button></p>}

      <EnemyAuraSlot active={enemyAuraActive} />
      <EffectSection on="enemy" removing={removing} />

      <div className="crit-box">
        <div className="row gap wrap">
          {shownSchools.map((s) => {
            const ci = critInfo(ctx, s, 'damage', state.battle);
            return (
              <span key={s} className="crit-chip" style={{ ['--c' as string]: SCHOOL_INFO[s].color }}>
                <SchoolIcon school={s} size={16} /> <Icon name="critical" size={14} /> {(ci.chance * 100).toFixed(1)}% crit · ×{ci.multiplier.toFixed(2)}
                <span className="hint"> ({ci.manualChance || ci.manualMultiplier ? 'manual' : `crit ${ci.crit} vs block ${ci.block}`}{ci.bonus ? `, ${ci.bonus > 0 ? '+' : ''}${ci.bonus}% bonus` : ''})</span>
              </span>
            );
          })}
        </div>
        <div className="row gap wrap">
          <ManualToggle label="Crit chance" value={e.critChanceOverride} suffix="%" auto={critInfo(ctx, shownSchools[0], 'damage').rollChance * 100} onChange={(critChanceOverride) => set({ critChanceOverride })} />
          <ManualToggle label="Crit multiplier" value={e.critMultiplierOverride} suffix="×" step={0.01} auto={critInfo(ctx, shownSchools[0], 'damage').multiplier} onChange={(critMultiplierOverride) => set({ critMultiplierOverride })} />
        </div>
        <p className="hint">PvE: chance = 3·L·crit ÷ (3·crit + block), multiplier = 2 − 3·block ÷ (crit + 3·block), where L = your level ÷ 100 (max 1). Use manual values for PvP or when you know the real numbers.</p>
      </div>

      <p className="hint">Resist is reduced by your leftover pierce. Boost is extra damage taken (weakness to a school), and pierce doesn&apos;t affect it. Shields go on the enemy bubble above.</p>
      <table className="stats-table compact">
        <thead><tr><th /><th className="universal" title="Universal: applies to every school, on top of the school's own value"><Icon name="universal" size={18} title="All schools" /> All</th>{SCHOOLS.map((s) => <th key={s} className={focus.includes(s) ? 'focus' : ''}><SchoolIcon school={s} /></th>)}</tr></thead>
        <tbody>
          <tr>
            <td><Icon name="resist" size={16} /> Resist</td>
            <td className="universal"><Num value={e.universalResist ?? 0} width={52} suffix="%" onChange={(universalResist) => set({ universalResist })} /></td>
            {SCHOOLS.map((s) => <td key={s} className={focus.includes(s) ? 'focus' : ''}><Num value={e.resist[s]} width={52} suffix="%" onChange={(v) => set({ resist: { ...e.resist, [s]: v } })} /></td>)}
          </tr>
          <tr>
            <td><Icon name="damage" size={16} /> Boost</td>
            <td className="universal"><Num value={e.universalBoost ?? 0} width={52} suffix="%" onChange={(universalBoost) => set({ universalBoost })} /></td>
            {SCHOOLS.map((s) => <td key={s} className={focus.includes(s) ? 'focus' : ''}><Num value={e.boost[s]} width={52} suffix="%" onChange={(v) => set({ boost: { ...e.boost, [s]: v } })} /></td>)}
          </tr>
        </tbody>
      </table>
      <div className="row gap wrap small">
        {focus.map((s) => {
          const r = (e.universalResist ?? 0) + e.resist[s];
          const bo = (e.universalBoost ?? 0) + e.boost[s];
          return <span key={s} className="tag" style={{ ['--c' as string]: SCHOOL_INFO[s].color }}><SchoolIcon school={s} size={14} /> {SCHOOL_INFO[s].label}: {r}% resist{bo ? `, ${bo}% boost` : ''}</span>;
        })}
        <span className="hint">The "All schools" column adds to each school&apos;s own value.</span>
        <button className="mini" onClick={() => set({ resist: Object.fromEntries(SCHOOLS.map((s) => [s, 0])) as typeof e.resist, boost: Object.fromEntries(SCHOOLS.map((s) => [s, 0])) as typeof e.boost })}>clear school values</button>
      </div>
      <label className="field notes"><span>Notes</span><input value={e.notes ?? ''} placeholder="e.g. source of these stats, cheats to watch for" onChange={(ev) => set({ notes: ev.target.value })} /></label>

      <div className="row gap wrap foe-actions">
        <button className="add-foe" onClick={() => dispatch({ type: 'addFoe' })} title="Add another enemy to this fight">+ Add enemy</button>
        <button className="ghost" onClick={() => dispatch({ type: 'addFoe', copy: true })} title="Add another enemy with the same stats, e.g. a second minion">Copy {e.name || 'enemy'}</button>
        {(state.foes.length > 1 || e.name !== 'Enemy' || e.maxHealth > 0) && (
          <button className="ghost danger" onClick={() => confirm(`Remove ${state.foes.length > 1 ? `all ${state.foes.length} enemies` : e.name} from this fight? Their traps, shields, auras and DoTs go too. Saved enemies are kept.`) && dispatch({ type: 'clearFoes' })}>
            Remove all enemies
          </button>
        )}
      </div>
    </section>
  );
}
