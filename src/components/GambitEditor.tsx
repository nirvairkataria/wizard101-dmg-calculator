import { GAMBIT_COUNT_LABEL, describeGambit } from '../engine/gambit';
import { SCHOOLS, type GambitDef, type School } from '../engine/types';
import { SCHOOL_INFO } from '../data/schools';
import type { SpellDraft } from '../state/store';
import { Num } from './common';

const NEW_GAMBIT: GambitDef = { side: 'you', counts: 'hot', mode: 'threshold', min: 3, max: 3, consumes: true, payout: 'setBase', amount: 2000 };

/** Define a spell's gambit (consumes what it counts) or ramp (only counts). */
export function GambitEditor({ draft, set }: { draft: SpellDraft; set: (p: Partial<SpellDraft>) => void }) {
  const g = draft.gambit;
  const upd = (p: Partial<GambitDef>) => g && set({ gambit: { ...g, ...p } });
  if (!g) {
    return (
      <div className="gambit-box empty-gambit">
        <button className="ghost small" onClick={() => set({ gambit: { ...NEW_GAMBIT }, gambitOn: true })}>+ Add gambit / ramp</button>
        <span className="hint">For spellement paths and spells that get stronger when something is on you or the enemy.</span>
      </div>
    );
  }
  return (
    <div className="gambit-box">
      <div className="row gap wrap">
        <strong>Gambit / ramp</strong>
        <label className="field inline"><input type="checkbox" checked={draft.gambitOn !== false} onChange={(e) => set({ gambitOn: e.target.checked })} /><span>use it when the condition is met</span></label>
        <button className="mini danger" onClick={() => set({ gambit: undefined })}>Remove</button>
      </div>
      <div className="gambit-grid">
        <label>Count
          <select value={g.counts} onChange={(e) => upd({ counts: e.target.value as GambitDef['counts'] })}>
            {Object.entries(GAMBIT_COUNT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {g.counts === 'name' && <label>Name contains<input value={g.nameMatch ?? ''} onChange={(e) => upd({ nameMatch: e.target.value })} /></label>}
        <label>On
          <select value={g.side} onChange={(e) => upd({ side: e.target.value as GambitDef['side'] })}>
            <option value="you">You (caster)</option>
            <option value="enemy">Enemy (target)</option>
          </select>
        </label>
        <label>School
          <select value={g.school ?? ''} onChange={(e) => upd({ school: (e.target.value || undefined) as School | undefined })}>
            <option value="">Any</option>
            {SCHOOLS.map((s) => <option key={s} value={s}>{SCHOOL_INFO[s].label}</option>)}
          </select>
        </label>
        <label>Type
          <select value={g.mode} onChange={(e) => upd({ mode: e.target.value as GambitDef['mode'] })}>
            <option value="threshold">Needs at least N</option>
            <option value="perItem">Scales per item, up to max</option>
          </select>
        </label>
        <label>{g.mode === 'threshold' ? 'N' : 'Min'}<Num value={g.min} min={1} width={50} onChange={(min) => upd({ min })} /></label>
        {g.mode === 'perItem' && <label>Max<Num value={g.max} min={1} width={50} onChange={(max) => upd({ max })} /></label>}
        <label>Removes them
          <select value={g.consumes ? 'yes' : 'no'} onChange={(e) => upd({ consumes: e.target.value === 'yes' })}>
            <option value="yes">Yes (gambit)</option>
            <option value="no">No (ramp)</option>
          </select>
        </label>
        <label>Payout
          <select value={g.payout} onChange={(e) => upd({ payout: e.target.value as GambitDef['payout'] })}>
            <option value="setBase">Base damage becomes</option>
            <option value="addFlat">+ flat damage{g.mode === 'perItem' ? ' each' : ''}</option>
            <option value="addPercent">+ % damage{g.mode === 'perItem' ? ' each' : ''}</option>
            <option value="multiply">× damage{g.mode === 'perItem' ? ' each' : ''}</option>
            <option value="instead">Instant hit instead of the DoT</option>
          </select>
        </label>
        <label>Amount<Num value={g.amount} step={g.payout === 'multiply' ? 0.1 : 1} width={70} onChange={(amount) => upd({ amount })} /></label>
      </div>
      <p className="hint">{describeGambit(g)} {g.consumes ? 'Removed effects are cleared before the spell’s buffs and debuffs apply, so a removed shield won’t reduce the hit.' : ''}{g.text ? ` Card text: “${g.text}”.` : ''}</p>
    </div>
  );
}
