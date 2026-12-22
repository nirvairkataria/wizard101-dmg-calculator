import { describe, expect, it } from 'vitest';
import { collectBackup, fingerprint, isBlank, isFullBackup, planSync, restoreBackup, summarize, STORE_KEYS } from './backup';

function mem(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

describe('full backup', () => {
  it('collects every store and restores them', () => {
    const a = mem({ [STORE_KEYS.main]: JSON.stringify({ characters: [{ id: 'c1' }, { id: 'c2' }], decks: [{}] }), [STORE_KEYS.pets]: JSON.stringify({ pets: [{}, {}, {}] }), 'w101-tab': 'pets' });
    const b = collectBackup(a, 123);
    expect(isFullBackup(b)).toBe(true);
    expect(b.saved).toBe(123);
    expect(summarize(b)).toEqual({ characters: 2, decks: 1, pets: 3, gear: 0 });
    const c = mem({ [STORE_KEYS.gear]: '{"items":[{}]}' });
    restoreBackup(JSON.parse(JSON.stringify(b)), c);
    expect(c.getItem(STORE_KEYS.pets)).toBe(a.getItem(STORE_KEYS.pets));
    expect(c.getItem(STORE_KEYS.gear)).toBeNull();
    expect(fingerprint(c)).toBe(fingerprint(a));
    expect(fingerprint(mem())).not.toBe(fingerprint(a));
    expect(isFullBackup({ pets: [] })).toBe(false);
  });

  it('knows a browser with nothing in it yet', () => {
    expect(isBlank(collectBackup(mem()))).toBe(true);
    expect(isBlank(collectBackup(mem({ [STORE_KEYS.main]: JSON.stringify({ player: { maxHealth: 0, schools: { fire: { damage: 0 } } } }) })))).toBe(true);
    expect(isBlank(collectBackup(mem({ [STORE_KEYS.main]: JSON.stringify({ player: { schools: { fire: { damage: 120 } } } }) })))).toBe(false);
    expect(isBlank(collectBackup(mem({ [STORE_KEYS.pets]: JSON.stringify({ pets: [{}] }) })))).toBe(false);
  });

  it('plans a sync from what changed', () => {
    const remote = { id: 'f', modifiedTime: 't1' };
    const memo = { hash: 'h1', fileId: 'f', remoteTime: 't1', at: 0 };
    expect(planSync(null, 'h1', null, true)).toBe('nothing');
    expect(planSync(null, 'h1', null, false)).toBe('upload');
    expect(planSync(null, 'h1', remote, true)).toBe('download');
    expect(planSync(null, 'h1', remote, false)).toBe('conflict');
    expect(planSync(memo, 'h1', remote, false)).toBe('nothing');
    expect(planSync(memo, 'h2', remote, false)).toBe('upload');
    expect(planSync(memo, 'h1', { ...remote, modifiedTime: 't2' }, false)).toBe('download');
    expect(planSync(memo, 'h2', { ...remote, modifiedTime: 't2' }, false)).toBe('conflict');
    expect(planSync(memo, 'h1', null, false)).toBe('upload');
  });
});
