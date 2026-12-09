import { describe, expect, it } from 'vitest';
import { damageOn, emptyBattle, resolveTargets, setCastDamage, type Ctx } from '../engine/calc';
import { defaultEnemy, defaultPlayer, defaultSettings } from '../engine/defaults';
import type { Foe, SpellDef } from '../engine/types';
import type { AppState } from '../state/store';
import { confirmRows } from './ConfirmDamage';
import { draftFromSpell, draftToInput, draftToSpell, isRanged } from './SpellPanel';

const foe = (uid: string, maxHealth = 0): Foe => ({ ...defaultEnemy(), uid, name: uid.toUpperCase(), maxHealth });
const A = foe('a', 5000);
const B = foe('b');
const ctx: Ctx = { player: defaultPlayer(), enemy: A, settings: defaultSettings(), foes: [A, B] };
const custom: SpellDef = { id: 'custom-x', name: 'Spark', school: 'fire', pips: 3, kind: 'damage', hits: [{ school: 'fire', min: 400, max: 500 }], aoe: true, custom: true };
const state = (): AppState => ({ foes: [A, B], battle: { ...emptyBattle(), focus: 'a', foeDamage: { a: 1000 } } }) as unknown as AppState;

describe('custom spells with a damage range', () => {
  it('keeps the range when saved and aims at its middle', () => {
    const d = draftFromSpell(custom);
    expect(isRanged(d)).toBe(true);
    expect(d.hits[0].base).toBe(450);
    expect(draftToSpell(d, 'custom-x').hits[0]).toMatchObject({ min: 400, max: 500 });
    expect(draftToInput(d, 'min').hits[0].base).toBe(400);
    expect(draftToInput(d, 'max').hits[0].base).toBe(500);
    expect(draftToInput({ ...d, hits: [{ ...d.hits[0], base: 500 }] }, 'avg').hits[0].base).toBe(450);
  });

  it('a fixed hit saves as its value', () => {
    const d = { ...draftFromSpell(custom), hits: [{ school: 'fire' as const, min: 500, max: 500, base: 620 }] };
    expect(isRanged(d)).toBe(false);
    expect(draftToSpell(d, 'x').hits[0]).toMatchObject({ min: 620, max: 620 });
  });

  it('X-pip ranges are per pip', () => {
    const d = { ...draftFromSpell({ ...custom, pips: 'X' }), pips: 4 };
    expect(draftToInput(d, 'max').hits[0].base).toBe(2000);
  });
});

describe('confirming the damage after a cast', () => {
  const d = draftFromSpell(custom);
  const cast = (pick?: 'min' | 'max') => resolveTargets(state().battle, draftToInput(d, pick), ctx, false, [A, B], 'a');

  it('lists each enemy hit with its possible range and health', () => {
    const rows = confirmRows(state(), cast(), cast('min'), cast('max'));
    expect(rows.map((r) => [r.name, r.calc, r.lo, r.hi, r.hpBefore])).toEqual([['A', 450, 400, 500, 4000], ['B', 450, 400, 500, null]]);
  });

  it('sets the damage seen in game on that enemy only', () => {
    const r = cast();
    const [ra, rb] = confirmRows(state(), r, cast('min'), cast('max'));
    let b = setCastDamage(r.newState, ra.castId, 480);
    b = setCastDamage(b, rb.castId, 410);
    expect(damageOn(b, 'a')).toBe(1480);
    expect(damageOn(b, 'b')).toBe(410);
    expect(b.damageDealt).toBe(890);
    expect(b.casts.find((c) => c.id === ra.castId)!.damage).toBe(480);
    expect(b.log.at(-1)!.text).toMatch(/^Confirmed/);
  });

  it('the same damage changes nothing', () => {
    const r = cast();
    const [ra] = confirmRows(state(), r, cast('min'), cast('max'));
    expect(setCastDamage(r.newState, ra.castId, 450)).toBe(r.newState);
  });
});
