import { useMemo } from 'react';
import { resolveCast } from '../engine/calc';
import { affectsSchool } from '../engine/stacking';
import { critInfo } from '../engine/crit';
import type { School } from '../engine/types';
import { ctxOf, useStore } from '../state/store';
import { BuffBoard } from './BuffBoard';
import { EnemyPanel } from './EnemyPanel';
import { Results } from './Results';
import { SpellPanel, draftToInput } from './SpellPanel';
import { CombatLog, RoundBar, Tracker } from './Tracker';
import { Reconcile } from './Reconcile';

export function CalculatorPage() {
  const { state, dispatch } = useStore();
  const ctx = ctxOf(state);
  const input = state.draft ? draftToInput(state.draft) : null;

  const preview = useMemo(() => {
    if (!input) return null;
    return { normal: resolveCast(state.battle, input, ctx, false), crit: resolveCast(state.battle, input, ctx, true) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.battle, state.draft, state.player, state.enemy, state.settings]);

  const schools: School[] = input ? [...new Set([input.school, ...input.hits.map((h) => h.school)])] : [];
  const active = new Set<string>();
  const b = state.battle;
  if (input) {
    const dmg = !!(input.hits.length || input.dot);
    const stats = new Set([dmg ? 'damage' : '', dmg ? 'pierce' : '', input.hits.length || input.dot || input.heal || input.hot ? 'crit' : '', input.heal || input.hot || input.drainPct ? 'healing' : '']);
    for (const slot of [b.aura, b.global]) {
      if (slot && stats.has(slot.stat) && schools.some((s) => affectsSchool(slot.affects, s))) active.add(slot.uid);
    }
    // On the enemy, only "damage taken" and block-chance auras change your hit.
    const ea = b.enemyAura;
    if (ea && dmg && (ea.stat === 'incoming' || ea.stat === 'block') && schools.some((s) => affectsSchool(ea.affects, s))) active.add(ea.uid);
  }

  return (
    <div className="page calc-page">
      <RoundBar />
      <div className="calc-grid">
        <div className="col">
          <BuffBoard gambit={preview?.normal.gambitRemoved ?? new Set()} used={new Set([...(preview?.normal.usedYou ?? []), ...(preview?.normal.usedEnemy ?? [])])} dups={preview?.normal.duplicates ?? new Set()} active={active} />
          <EnemyPanel focus={schools} enemyAuraActive={!!b.enemyAura && active.has(b.enemyAura.uid)} />
        </div>
        <div className="col">
          <SpellPanel />
          {preview && input && (
            <Results
              normal={preview.normal}
              crit={preview.crit}
              school={input.school}
              dmgCrit={critInfo(ctx, input.school, 'damage', b)}
              healCrit={critInfo(ctx, input.school, 'healing', b)}
              onCast={(crit) => dispatch({ type: 'battle', battle: (crit ? preview.crit : preview.normal).newState })}
            />
          )}
          <Tracker removing={preview?.normal.gambitRemoved ?? new Set()} />
          <Reconcile />
          <CombatLog />
        </div>
      </div>
    </div>
  );
}
