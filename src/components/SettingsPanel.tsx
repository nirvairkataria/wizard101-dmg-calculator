import { useStore } from '../state/store';
import { defaultSettings } from '../engine/defaults';
import { SOURCES } from '../data/sources';
import { Num } from './common';
import { BackupPanel } from './BackupPanel';

export function SettingsPanel() {
  const { state, dispatch } = useStore();
  const s = state.settings;
  const set = (patch: Partial<typeof s>) => dispatch({ type: 'settings', settings: { ...s, ...patch } });
  return (
    <div className="page">
      <BackupPanel />
      <section className="card">
        <h2>Calculation rules</h2>
        <p className="hint">The defaults follow the best community research we found (see <code>docs/MECHANICS.md</code>). Change them if you test something different in-game.</p>

        <div className="setting">
          <div><strong>Charm read order</strong> (blades and weaknesses on you)<p className="hint">Charms multiply together, so the order only changes rounding and which duplicate copy is used.</p></div>
          <select value={s.charmOrder} onChange={(e) => set({ charmOrder: e.target.value as 'fifo' | 'lifo' })}>
            <option value="lifo">Newest first (LIFO)</option>
            <option value="fifo">Oldest first (FIFO)</option>
          </select>
        </div>
        <div className="setting">
          <div><strong>Ward read order</strong> (traps, shields and absorbs on the target)<p className="hint">This matters for pierce: each shield eats pierce in this order, and whatever pierce is left goes into resist.</p></div>
          <select value={s.wardOrder} onChange={(e) => set({ wardOrder: e.target.value as 'fifo' | 'lifo' })}>
            <option value="lifo">Newest first (LIFO)</option>
            <option value="fifo">Oldest first (FIFO)</option>
          </select>
        </div>
        <div className="setting">
          <div><strong>Round down after each step</strong><p className="hint">The game truncates to a whole number after each multiplier.</p></div>
          <input type="checkbox" checked={s.truncateEachStep} onChange={(e) => set({ truncateEachStep: e.target.checked })} />
        </div>
        <div className="setting">
          <div><strong>Critical formula constant</strong><p className="hint">PvE: chance = 3·L·crit ÷ (3·crit + block), multiplier = 2 − 3·block ÷ (crit + 3·block), where L = level ÷ 100 (max 1). Only change the 3 if KingsIsle retunes it. PvP uses different rules: use the manual multiplier in the Target section.</p></div>
          <Num value={s.critConstant} step={0.1} onChange={(v) => set({ critConstant: v })} />
        </div>
        <div className="setting">
          <div><strong>Block is a second roll</strong><p className="hint">Off: crit and block share one roll (chance + block = 100%), as the developers described it. On: a rolled crit can still be blocked, so a crit lands chance² of the time (some calculators assume this).</p></div>
          <input type="checkbox" checked={s.blockIsSecondRoll} onChange={(e) => set({ blockIsSecondRoll: e.target.checked })} />
        </div>
        <div className="setting">
          <div><strong>Enchant bonus</strong> (Sharpened Blade / Potent Trap)<p className="hint">Added to a blade or trap when you choose an Enchanted source.</p></div>
          <Num value={s.enchantBonus} onChange={(v) => set({ enchantBonus: v })} suffix="%" />
        </div>
        <div className="setting">
          <div><strong>Treasure Cards count as the deck spell</strong><p className="hint">Turn this off if a TC copy stacks with the deck copy in your testing.</p></div>
          <input type="checkbox" checked={s.tcSameAsDeck} onChange={(e) => set({ tcSameAsDeck: e.target.checked })} />
        </div>
        <div className="setting">
          <div><strong>DoT/HoT ticks use wards</strong><p className="hint">Each tick goes through, and uses up, traps and shields on the target (and heal wards on you).</p></div>
          <input type="checkbox" checked={s.dotTicksUseWards} onChange={(e) => set({ dotTicksUseWards: e.target.checked })} />
        </div>
        <div className="setting">
          <div><strong>Confirm damage for ranged spells</strong><p className="hint">After you cast a spell whose damage is a range (e.g. 405–465), ask what it actually did, or the enemy's health now, so the health bars stay right.</p></div>
          <input type="checkbox" checked={s.confirmRanged} onChange={(e) => set({ confirmRanged: e.target.checked })} />
        </div>
        <button onClick={() => dispatch({ type: 'settings', settings: defaultSettings() })}>Reset to defaults</button>
      </section>

      <section className="card">
        <h2>Buff sources & stacking</h2>
        <p className="hint">Two buffs with the <b>same name, same %, and same source group</b> are the same spell: only one triggers per hit, and the other waits for the next hit. A buff with any difference stacks.</p>
        <ul className="source-list">
          {SOURCES.map((src) => <li key={src.id}><b>{src.label}</b> — {src.description}</li>)}
        </ul>
      </section>
    </div>
  );
}
