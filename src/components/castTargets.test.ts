import { describe, expect, it } from 'vitest';
import { emptyBattle, type CastInput } from '../engine/calc';
import { defaultEnemy } from '../engine/defaults';
import type { Foe } from '../engine/types';
import type { AppState } from '../state/store';
import { castTargets } from './Foes';

const foe = (uid: string, maxHealth = 0): Foe => ({ ...defaultEnemy(), uid, name: uid, maxHealth });
const state = (over: Partial<AppState> = {}) => ({ foes: [foe('a'), foe('b', 1000), foe('c')], aoeSkip: [], battle: { ...emptyBattle(), focus: 'b', foeDamage: {} }, ...over }) as unknown as AppState;
const hit = (extra: Partial<CastInput> = {}): CastInput => ({ name: 'x', school: 'fire', hits: [{ school: 'fire', base: 100 }], enchantFlat: 0, ...extra });

describe('which enemies a cast hits', () => {
  it('single target: only the enemy in focus', () => {
    expect(castTargets(state(), hit())).toEqual({ targets: [foe('b', 1000)], primary: 'b' });
  });
  it('AoE: everyone except the ones left out', () => {
    const r = castTargets(state({ aoeSkip: ['c'] }), hit({ aoe: true }));
    expect(r.targets.map((f) => f.uid)).toEqual(['a', 'b']);
  });
  it('AoE skips enemies at 0 health', () => {
    const s = state();
    s.battle = { ...s.battle, foeDamage: { b: 1000 } };
    const r = castTargets(s, hit({ aoe: true }));
    expect(r.targets.map((f) => f.uid)).toEqual(['a', 'c']);
    expect(r.primary).toBe('a');
  });
  it('mixed: the main target always, plus the others', () => {
    const r = castTargets(state({ aoeSkip: ['b', 'c'] }), hit({ hits: [{ school: 'fire', base: 800 }, { school: 'fire', base: 330, all: true }] }));
    expect(r.targets.map((f) => f.uid)).toEqual(['b', 'a']);
    expect(r.primary).toBe('b');
  });
});
