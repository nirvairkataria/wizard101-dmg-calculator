import { damageOn, fmt, hitsSeveral, type CastInput } from '../engine/calc';
import type { Foe } from '../engine/types';
import { focusedFoe, useStore, type AppState } from '../state/store';

/** Health left on an enemy, or null when its health isn't set. */
export function hpLeft(state: Pick<AppState, 'battle'>, foe: Foe): number | null {
  if (!foe.maxHealth) return null;
  return Math.max(0, foe.maxHealth - damageOn(state.battle, foe.uid));
}

function HpTag({ foe }: { foe: Foe }) {
  const { state } = useStore();
  const left = hpLeft(state, foe);
  if (left === null) return null;
  return <span className={'foe-hp' + (left === 0 ? ' dead' : '')}>{fmt(Math.floor(left))}</span>;
}

/** One chip per enemy: click to switch the Target panel (and single-target spells) to it. */
export function FoeTabs({ removable = false }: { removable?: boolean }) {
  const { state, dispatch } = useStore();
  const focus = focusedFoe(state).uid;
  return (
    <div className="foe-tabs" role="tablist">
      {state.foes.map((f) => (
        <span key={f.uid} className={'foe-tab' + (f.uid === focus ? ' on' : '')}>
          <button role="tab" aria-selected={f.uid === focus} onClick={() => dispatch({ type: 'focusFoe', uid: f.uid })} title="Edit this enemy; single-target spells hit it">
            {f.name || 'Enemy'} <HpTag foe={f} />
          </button>
          {removable && state.foes.length > 1 && (
            <button className="foe-del" title={`Remove ${f.name}`} onClick={() => dispatch({ type: 'removeFoe', uid: f.uid })}>✕</button>
          )}
        </span>
      ))}
    </div>
  );
}

/**
 * Which enemies the spell is worked out against. Single target: pick one. AoE: tick the enemies it
 * hits. Mixed (e.g. Sun Serpent): pick the main target, and tick who the "all enemies" parts hit.
 */
export function TargetPicker({ input }: { input: CastInput }) {
  const { state, dispatch } = useStore();
  if (state.foes.length < 2) return null;
  const focus = focusedFoe(state).uid;
  const several = hitsSeveral(input);
  const aoe = !!input.aoe;
  const hitsAnything = input.hits.length > 0 || !!input.dot;
  if (!hitsAnything) return null;
  const pickOne = (
    <div className="target-row">
      <span className="t-label">{several ? 'Main target' : 'Target'}</span>
      {state.foes.map((f) => (
        <button key={f.uid} className={'chip target' + (f.uid === focus ? ' on' : '')} onClick={() => dispatch({ type: 'focusFoe', uid: f.uid })}>
          {f.uid === focus ? '◉' : '○'} {f.name} <HpTag foe={f} />
        </button>
      ))}
    </div>
  );
  const tickMany = (
    <div className="target-row">
      <span className="t-label">{aoe ? 'Hits' : 'All-enemy parts hit'}</span>
      {state.foes.map((f) => {
        const locked = !aoe && f.uid === focus;
        const dead = !locked && hpLeft(state, f) === 0;
        const on = locked || (!dead && !state.aoeSkip.includes(f.uid));
        return (
          <button key={f.uid} className={'chip target' + (on ? ' on' : '')} disabled={locked || dead}
            title={locked ? 'The main target is always hit' : dead ? 'Defeated: left out' : on ? 'Click to leave this enemy out' : 'Click to include this enemy'}
            onClick={() => dispatch({ type: 'toggleAoeSkip', uid: f.uid })}>
            {on ? '☑' : '☐'} {f.name} <HpTag foe={f} />
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="target-picker">
      {(!aoe) && pickOne}
      {several && tickMany}
    </div>
  );
}

/** The enemies a cast hits and its main target, from the spell and the picker's choices. */
export function castTargets(state: AppState, input: CastInput): { targets: Foe[]; primary: string } {
  const focus = focusedFoe(state);
  if (state.foes.length < 2 || !hitsSeveral(input)) return { targets: [focus], primary: focus.uid };
  // Enemies you left out, and ones already at 0 health, aren't hit.
  const included = state.foes.filter((f) => !state.aoeSkip.includes(f.uid) && hpLeft(state, f) !== 0);
  if (input.aoe) {
    const primary = included.some((f) => f.uid === focus.uid) ? focus.uid : included[0]?.uid ?? focus.uid;
    return { targets: included, primary };
  }
  // Mixed: the main target always, plus the others that are ticked.
  return { targets: [focus, ...included.filter((f) => f.uid !== focus.uid)], primary: focus.uid };
}

