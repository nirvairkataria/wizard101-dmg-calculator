import { useMemo, useState } from 'react';
import { bubbleOf, resolveTargets } from '../engine/calc';
import { affectsSchool } from '../engine/stacking';
import { critInfo } from '../engine/crit';
import type { School } from '../engine/types';
import { ctxOf, useStore } from '../state/store';
import { TargetPicker, castTargets } from './Foes';
import { BuffBoard } from './BuffBoard';
import { EnemyPanel } from './EnemyPanel';
import { Results } from './Results';
import { SpellPanel, draftToInput, isRanged } from './SpellPanel';
import { ConfirmDamage } from './ConfirmDamage';
import { CombatLog, RoundBar } from './Tracker';
import { Reconcile } from './Reconcile';

export function CalculatorPage() {
  const { state, dispatch } = useStore();
  const ctx = ctxOf(state);
  const input = state.draft ? draftToInput(state.draft) : null;
  const [confirming, setConfirming] = useState<null | { crit: boolean }>(null);

  const preview = useMemo(() => {
    if (!input) return null;
    const { targets, primary } = castTargets(state, input);
    return { normal: resolveTargets(state.battle, input, ctx, false, targets, primary), crit: resolveTargets(state.battle, input, ctx, true, targets, primary) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.battle, state.draft, state.player, state.foes, state.aoeSkip, state.settings]);

  // Each target's own crit chance (block rating, Conviction), for the expected damage.
  const perTarget = preview && input ? preview.normal.targets.map((t, i) => ({
    foe: t.foe,
    normal: t.damage,
    crit: preview.crit.targets[i]?.damage ?? t.damage,
    dot: t.dotEstimate,
    chance: critInfo({ ...ctx, enemy: t.foe }, input.school, 'damage', { ...state.battle, ...bubbleOf(state.battle, t.foe.uid) }).chance,
  })) : [];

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
          <EnemyPanel focus={schools} enemyAuraActive={!!b.enemyAura && active.has(b.enemyAura.uid)} removing={preview?.normal.gambitRemoved ?? new Set()} />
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
              perTarget={perTarget}
              picker={<TargetPicker input={input} />}
              onCast={(crit) => (state.settings.confirmRanged && isRanged(state.draft)
                ? setConfirming({ crit })
                : dispatch({ type: 'battle', battle: (crit ? preview.crit : preview.normal).newState }))}
            />
          )}
          {confirming && preview && state.draft && (() => {
            const { targets, primary } = castTargets(state, input!);
            const at = (pick: 'min' | 'max') => resolveTargets(state.battle, draftToInput(state.draft!, pick), ctx, confirming.crit, targets, primary);
            return <ConfirmDamage cast={confirming.crit ? preview.crit : preview.normal} lo={at('min')} hi={at('max')} crit={confirming.crit} onClose={() => setConfirming(null)} />;
          })()}
          <Reconcile />
          <CombatLog />
        </div>
      </div>
    </div>
  );
}
