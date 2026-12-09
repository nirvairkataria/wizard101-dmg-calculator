import { describe, expect, it } from 'vitest';
import { emptyBattle } from '../engine/calc';
import { defaultSettings, makeBuff } from '../engine/defaults';
import { BUFF_BY_ID } from '../data/buffs';
import { applyPreset } from './store';

const s = defaultSettings();
const blade = makeBuff(BUFF_BY_ID['stormblade'], 'deck', s);
const sharp = makeBuff(BUFF_BY_ID['stormblade'], 'tc', s);

describe('buff presets', () => {
  const preset = { id: 'p', name: 'Storm opener', buffs: [blade, sharp], aura: null };

  it('adds the preset after what is already on you, with fresh ids', () => {
    const existing = makeBuff(BUFF_BY_ID['stormblade'], 'pet', s);
    const out = applyPreset({ ...emptyBattle(), you: [existing] }, preset, false);
    expect(out.you.map((x) => x.source)).toEqual(['pet', 'deck', 'tc']);
    expect(new Set(out.you.map((x) => x.uid)).size).toBe(3);
    expect(out.you[1].uid).not.toBe(blade.uid);
  });

  it('replaces your buffs and aura when asked', () => {
    const existing = makeBuff(BUFF_BY_ID['stormblade'], 'pet', s);
    const aura = { ...blade, uid: 'a', layer: 'aura' as const };
    const out = applyPreset({ ...emptyBattle(), you: [existing], aura }, preset, true);
    expect(out.you.map((x) => x.source)).toEqual(['deck', 'tc']);
    expect(out.aura).toBeNull();
  });

  it('applying twice makes independent copies', () => {
    const once = applyPreset(emptyBattle(), preset, false);
    const twice = applyPreset(once, preset, false);
    expect(twice.you).toHaveLength(4);
    expect(new Set(twice.you.map((x) => x.uid)).size).toBe(4);
  });
});
