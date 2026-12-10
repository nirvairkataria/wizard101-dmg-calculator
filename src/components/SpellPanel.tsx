import { useMemo } from 'react';
import { SPELLS, blankSpell } from '../data/spells';
import { SCHOOL_INFO } from '../data/schools';
import type { School, SpellDef } from '../engine/types';
import type { CastInput } from '../engine/calc';
import { useStore, type SpellDraft } from '../state/store';
import { SearchSelect, type Option } from './SearchSelect';
import { Num, SchoolIcon, SchoolSelect } from './common';
import { Icon } from './Icon';
import { useDeckLead } from './DeckInUse';
import { GambitEditor } from './GambitEditor';
import { describeGambit } from '../engine/gambit';

export const ENCHANTS: { label: string; value: number }[] = [
  { label: 'None', value: 0 },
  { label: 'Strong (+100)', value: 100 },
  { label: 'Giant (+125)', value: 125 },
  { label: 'Monstrous (+175)', value: 175 },
  { label: 'Gargantuan (+225)', value: 225 },
  { label: 'Colossal (+275)', value: 275 },
  { label: 'Epic (+300)', value: 300 },
];

export function draftFromSpell(sp: SpellDef): SpellDraft {
  return {
    spellId: sp.id,
    name: sp.name,
    variant: sp.variant,
    gambit: sp.gambit ? { ...sp.gambit } : undefined,
    gambitOn: true,
    school: sp.school,
    isX: sp.pips === 'X',
    pips: sp.pips === 'X' ? 5 : sp.pips,
    hits: sp.hits.map((h) => ({ ...h, base: Math.round((h.min + h.max) / 2) })),
    dotTotal: sp.dot?.total ?? 0,
    dotRounds: sp.dot?.rounds ?? 3,
    dotAll: sp.dot?.all,
    aoe: sp.aoe,
    heal: sp.heal ? Math.round((sp.heal.min + sp.heal.max) / 2) : 0,
    hotTotal: sp.hot?.total ?? 0,
    hotRounds: sp.hot?.rounds ?? 3,
    drainPct: sp.drainPct ?? 0,
    enchantFlat: 0,
  };
}

export function draftToSpell(d: SpellDraft, id: string): SpellDef {
  return {
    id, name: d.name, variant: d.variant || undefined, gambit: d.gambit, school: d.school, pips: d.isX ? 'X' : d.pips, kind: d.hits.length || d.dotTotal ? 'damage' : 'heal',
    hits: d.hits.map(({ school, base, min, max, all }) => ({ school, ...(max > min ? { min, max } : { min: base, max: base }), ...(all && !d.aoe ? { all: true } : {}) })),
    dot: d.dotTotal ? { total: d.dotTotal, rounds: d.dotRounds, ...(d.dotAll && !d.aoe ? { all: true } : {}) } : undefined,
    heal: d.heal ? { min: d.heal, max: d.heal } : undefined,
    hot: d.hotTotal ? { total: d.hotTotal, rounds: d.hotRounds } : undefined,
    drainPct: d.drainPct || undefined,
    aoe: d.aoe || undefined,
    custom: true,
  };
}

/** Does any hit have a damage range (so the real hit can differ from the calculated one)? */
export const isRanged = (d: SpellDraft | null) => !!d?.hits.some((h) => h.max > h.min);

/** The cast input; `pick` uses the low end, middle or high end of every ranged hit instead of its chosen value. */
export function draftToInput(d: SpellDraft, pick?: 'min' | 'avg' | 'max'): CastInput {
  const m = d.isX ? Math.max(0, d.pips) : 1;
  const baseOf = (h: SpellDraft['hits'][number]) => (!pick || h.max <= h.min ? h.base : pick === 'avg' ? Math.round((h.min + h.max) / 2) : h[pick]);
  return {
    name: d.name,
    school: d.school,
    hits: d.hits.map((h) => ({ school: h.school, base: baseOf(h) * m, ...(h.all && !d.aoe ? { all: true } : {}) })),
    dot: d.dotTotal ? { total: d.dotTotal * m, rounds: d.dotRounds, ...(d.dotAll && !d.aoe ? { all: true } : {}) } : undefined,
    aoe: d.aoe || undefined,
    heal: d.heal ? d.heal * m : undefined,
    hot: d.hotTotal ? { total: d.hotTotal * m, rounds: d.hotRounds } : undefined,
    drainPct: d.drainPct || undefined,
    enchantFlat: d.enchantFlat,
    gambit: d.gambit && d.gambitOn !== false ? d.gambit : undefined,
  };
}

function SpellOption({ sp }: { sp: SpellDef }) {
  const dmg = sp.hits.map((h) => (h.min === h.max ? `${h.min}` : `${h.min}-${h.max}`)).join(' + ');
  const parts = [dmg, sp.dot && `${sp.dot.total} over ${sp.dot.rounds}`, sp.heal && `heal ${sp.heal.min}`, sp.hot && `${sp.hot.total} heal over ${sp.hot.rounds}`].filter(Boolean);
  return (
    <span className="opt-row">
      <SchoolIcon school={sp.school} />
      <span className="opt-name">{sp.name}{sp.variant && <span className="variant"> · {sp.variant}</span>}</span>
      {sp.gambit && <span className="badge badge-gambit" title={describeGambit(sp.gambit)}>gambit</span>}
      <span className="pips"><Icon name="pip" size={12} /> {sp.pips}</span>
      <span className="opt-meta">{parts.join(' · ')}{sp.pips === 'X' ? ' per pip' : ''}{sp.aoe ? ' · AoE' : sp.hits.some((h) => h.all) || sp.dot?.all ? ' · part AoE' : ''}{sp.level ? ` · lvl ${sp.level}` : ''}{sp.noPvp ? ' · PvE' : ''}</span>
    </span>
  );
}

export function SpellPanel() {
  const { state, dispatch } = useStore();
  const d = state.draft;
  const set = (patch: Partial<SpellDraft>) => d && dispatch({ type: 'draft', draft: { ...d, ...patch } });
  type DraftHit = SpellDraft['hits'][number];
  const setHit = (i: number, patch: Partial<DraftHit>) => d && set({ hits: d.hits.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  // A new range: aim at its middle (min and max are not clamped to each other while you type).
  const setRange = (i: number, min: number, max: number) => setHit(i, { min, max, range: true, ...(max >= min ? { base: Math.round((min + max) / 2) } : {}) });
  // Per-part "all enemies" switches only make sense for single-target spells with more than one part.
  const mixedParts = !!d && !d.aoe && d.hits.length + (d.dotTotal > 0 ? 1 : 0) > 1;

  const options: Option<SpellDef>[] = useMemo(() => {
    const all = [...state.customSpells.map((s) => ({ ...s, custom: true })), ...SPELLS];
    return all.map((sp) => ({
      key: sp.id,
      label: sp.name + (sp.variant ? ` (${sp.variant})` : ''),
      group: sp.custom ? 'My spells' : SCHOOL_INFO[sp.school].label,
      search: `${sp.school} ${sp.kind} ${sp.gambit ? 'gambit ramp' : ''} ${sp.variant ?? ''} ${sp.aliases?.join(' ') ?? ''} ${sp.dot ? 'dot' : ''} ${sp.hot ? 'hot heal' : ''} ${sp.aoe ? 'aoe' : ''} ${sp.drainPct ? 'drain' : ''} ${sp.note?.includes('Shadow pip') ? 'shadow' : ''}`,
      value: sp,
      render: <SpellOption sp={sp} />,
    }));
  }, [state.customSpells]);

  // The deck in use comes first while the search box is empty.
  const deckLead = useDeckLead<SpellDef>('spell', (c) => c.spell, (c) => <SpellOption sp={c.spell!} />);

  const isCustom = d?.spellId ? state.customSpells.some((s) => s.id === d.spellId) : false;
  const original = d?.spellId ? [...state.customSpells, ...SPELLS].find((s) => s.id === d.spellId) : undefined;

  return (
    <section className="card">
      <div className="card-head">
        <h2>Spell</h2>
        <div className="row gap">
          <button className="ghost" onClick={() => dispatch({ type: 'draft', draft: draftFromSpell(blankSpell(d?.school)) })}>New custom</button>
          {d && (
            <button className="ghost" onClick={() => {
              const id = isCustom && d.spellId ? d.spellId : 'custom-' + Date.now().toString(36);
              dispatch({ type: 'saveSpell', spell: draftToSpell(d, id) });
              dispatch({ type: 'draft', draft: { ...d, spellId: id } });
            }}>{isCustom ? 'Update my spell' : 'Save to my spells'}</button>
          )}
          {isCustom && d?.spellId && <button className="ghost danger" onClick={() => dispatch({ type: 'deleteSpell', id: d.spellId! })}>Delete</button>}
        </div>
      </div>
      <SearchSelect options={options} leadOptions={deckLead} placeholder="Search spells… (e.g. storm, kraken, heal, dot)" onSelect={(sp) => dispatch({ type: 'draft', draft: draftFromSpell(sp) })} />

      {!d ? <p className="empty">Pick a spell to start. Every number it fills in can be edited.</p> : (
        <div className="spell-editor" style={{ ['--c' as string]: SCHOOL_INFO[d.school].color }}>
          <div className="row gap wrap">
            <label className="field inline"><span>Name</span><input value={d.name} onChange={(e) => set({ name: e.target.value })} /></label>
            <label className="field inline" title="Spellement path or variant, e.g. 'Bottom path'. Saved spells keep it."><span>Path / variant</span><input value={d.variant ?? ''} placeholder="e.g. Bottom path" style={{ width: 120 }} onChange={(e) => set({ variant: e.target.value })} /></label>
            <label className="field inline"><span>School</span><SchoolSelect value={d.school} onChange={(school) => set({ school, hits: d.hits.length === 1 ? [{ ...d.hits[0], school }] : d.hits })} /></label>
            <label className="field inline"><span>Pips</span><Num value={d.pips} min={0} width={50} onChange={(pips) => set({ pips })} /></label>
            <label className="field inline" title="Who the spell hits. Pick which enemies on the Result.">
              <span>Hits</span>
              <select value={d.aoe ? 'all' : 'one'} onChange={(e) => set({ aoe: e.target.value === 'all' })}>
                <option value="one">One enemy</option>
                <option value="all">All enemies (AoE)</option>
              </select>
            </label>
            <label className="field inline" title="X-pip spells: the numbers below are per pip and get multiplied by the pips spent">
              <input type="checkbox" checked={d.isX} onChange={(e) => set({ isX: e.target.checked })} /> <span>X-pip (per pip)</span>
            </label>
          </div>
          {original?.note && <p className="hint">ℹ {original.note}</p>}
          {!d.aoe && (d.hits.some((h) => h.all) || (d.dotAll && d.dotTotal > 0)) && <p className="hint">Parts marked <b>all enemies</b> land on everyone; the rest only on the target you pick.</p>}

          <div className="parts">
            {d.hits.map((h, i) => (
              <div className="part" key={i}>
                <span className="part-label"><SchoolIcon school={h.school} /> {d.hits.length > 1 ? `Hit ${i + 1}` : 'Base damage'}</span>
                {d.hits.length > 1 && <SchoolSelect value={h.school} onChange={(school: School) => set({ hits: d.hits.map((x, j) => (j === i ? { ...x, school } : x)) })} />}
                <Num value={h.base} width={70} onChange={(base) => setHit(i, h.range || h.max > h.min ? { base } : { base, min: base, max: base })} />
                {h.range || h.max > h.min ? (
                  <span className="range-edit" title="The card's damage range. The calculator uses the value on the left; pick min, avg or max, or type the number you expect.">
                    <Num value={h.min} width={58} onChange={(min) => setRange(i, min, h.max)} />
                    –
                    <Num value={h.max} width={58} onChange={(max) => setRange(i, h.min, max)} />
                    {h.max > h.min && (
                      <span className="range">
                        {(['min', 'avg', 'max'] as const).map((k) => {
                          const v = k === 'min' ? h.min : k === 'max' ? h.max : Math.round((h.min + h.max) / 2);
                          return <button key={k} className={'chip' + (h.base === v ? ' on' : '')} onClick={() => setHit(i, { base: v })}>{k} {v}</button>;
                        })}
                      </span>
                    )}
                    <button className="chip" title="Make this hit fixed damage (no range)" onClick={() => setHit(i, { range: false, min: h.base, max: h.base })}>fixed</button>
                  </span>
                ) : (
                  <button className="ghost small" title="Give this hit a damage range, like 405–465 on the card" onClick={() => setHit(i, { range: true, min: h.base, max: h.base })}>± range</button>
                )}
                {mixedParts && (
                  <label className="all-toggle" title="This part lands on every enemy, the rest only on your target (e.g. Sun Serpent's 330 to all)">
                    <input type="checkbox" checked={!!h.all} onChange={(e) => set({ hits: d.hits.map((x, j) => (j === i ? { ...x, all: e.target.checked } : x)) })} /> all enemies
                  </label>
                )}
                <button className="mini danger" onClick={() => set({ hits: d.hits.filter((_, j) => j !== i) })} title="Remove hit">✕</button>
              </div>
            ))}
            <button className="ghost small" onClick={() => set({ hits: [...d.hits, { school: d.school, min: 0, max: 0, base: 0 }] })}>+ add hit</button>

            <div className="part">
              <span className="part-label"><Icon name="dot" size={18} /> Damage over time</span>
              <Num value={d.dotTotal} width={80} onChange={(dotTotal) => set({ dotTotal })} /> over
              <Num value={d.dotRounds} min={1} width={44} onChange={(dotRounds) => set({ dotRounds })} /> rounds
              {mixedParts && d.hits.length > 0 && d.dotTotal > 0 && (
                <label className="all-toggle" title="The DoT lands on every enemy, the hit only on your target (e.g. Avenging Fossil)">
                  <input type="checkbox" checked={!!d.dotAll} onChange={(e) => set({ dotAll: e.target.checked })} /> all enemies
                </label>
              )}
            </div>
            <div className="part">
              <span className="part-label"><Icon name="heal" size={18} /> Heal</span>
              <Num value={d.heal} width={80} onChange={(heal) => set({ heal })} />
              <span className="part-label"><Icon name="hot" size={18} /> Heal over time</span>
              <Num value={d.hotTotal} width={80} onChange={(hotTotal) => set({ hotTotal })} /> over
              <Num value={d.hotRounds} min={1} width={44} onChange={(hotRounds) => set({ hotRounds })} /> rounds
            </div>
            <div className="part">
              <span className="part-label">Drain</span>
              <Num value={d.drainPct} width={56} suffix="%" onChange={(drainPct) => set({ drainPct })} />
              <span className="part-label">Enchantment</span>
              <select value={ENCHANTS.some((e) => e.value === d.enchantFlat) ? d.enchantFlat : -1} onChange={(e) => Number(e.target.value) >= 0 && set({ enchantFlat: Number(e.target.value) })}>
                {ENCHANTS.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
                <option value={-1}>Custom</option>
              </select>
              <Num value={d.enchantFlat} width={60} onChange={(enchantFlat) => set({ enchantFlat })} title="Flat damage added by the enchantment" />
            </div>
          </div>
          <GambitEditor draft={d} set={set} />
        </div>
      )}
    </section>
  );
}
