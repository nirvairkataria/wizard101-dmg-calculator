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
import { ConfirmDamage, type CastSet } from './ConfirmDamage';

const totals = (r: CastSet): [number, number, number] => [r.lo.instantDamage, r.avg.instantDamage, r.hi.instantDamage];
import { CombatLog, RoundBar } from './Tracker';
import { Reconcile } from './Reconcile';
import { DeckInUsePanel } from './DeckInUse';

export function CalculatorPage({ onDecks }: { onDecks?: () => void }) {
  const { state, dispatch } = useStore();
  const ctx = ctxOf(state);
  const input = state.draft ? draftToInput(state.draft) : null;
  const [confirming, setConfirming] = useState<null | { crit: boolean; ask: 'ranged' | 'reconcile' }>(null);
  const ranged = isRanged(state.draft);

  const preview = useMemo(() => {
    if (!input || !state.draft) return null;
    const { targets, primary } = castTargets(state, input);
    // A card with a damage range is also worked out at its low end, middle and high end.
    const run = (crit: boolean): CastSet => {
      const cast = resolveTargets(state.battle, input, ctx, crit, targets, primary);
      if (!ranged) return { cast, lo: cast, avg: cast, hi: cast };
      const at = (pick: 'min' | 'avg' | 'max') => resolveTargets(state.battle, draftToInput(state.draft!, pick), ctx, crit, targets, primary);
      return { cast, lo: at('min'), avg: at('avg'), hi: at('max') };
    };
    const n = run(false);
    const c = run(true);
    return { normal: n.cast, crit: c.cast, sets: { normal: n, crit: c } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.battle, state.draft, state.player, state.foes, state.aoeSkip, state.settings]);

  // Each target's own crit chance (block rating, Conviction), for the expected damage.
  const span = (r: CastSet, uid: string): [number, number] => [r.lo, r.hi].map((x) => x.targets.find((t) => t.foe.uid === uid)?.damage ?? 0) as [number, number];
  const perTarget = preview && input ? preview.normal.targets.map((t, i) => ({
    foe: t.foe,
    normal: t.damage,
    crit: preview.crit.targets[i]?.damage ?? t.damage,
    range: ranged ? span(preview.sets.normal, t.foe.uid) : undefined,
    critRange: ranged ? span(preview.sets.crit, t.foe.uid) : undefined,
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
              range={ranged ? { normal: totals(preview.sets.normal), crit: totals(preview.sets.crit) } : undefined}
              onCast={(crit) => (state.settings.confirmRanged && ranged
                ? setConfirming({ crit, ask: 'ranged' })
                : dispatch({ type: 'battle', battle: (crit ? preview.crit : preview.normal).newState }))}
              onReconcile={() => setConfirming({ crit: false, ask: 'reconcile' })}
            />
          )}
          {confirming && preview && (
            <ConfirmDamage sets={preview.sets} crit={confirming.crit} ask={confirming.ask} onClose={() => setConfirming(null)} />
          )}
          <Reconcile />
          <CombatLog />
        </div>
      </div>
      <DeckInUsePanel onEdit={onDecks} />
    </div>
  );
}
