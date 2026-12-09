import { describe, expect, it } from 'vitest';
import { customBuffDefs, guessCategory, guessSchool } from './customBuff';

describe('custom buffs', () => {
  it('guesses the type and school from the name', () => {
    expect(guessCategory('Deathblade of Ages')).toBe('blade');
    expect(guessCategory('Ice Trap')).toBe('trap');
    expect(guessCategory('Glacial Shield')).toBe('shield');
    expect(guessCategory('Infection III')).toBe('heal-debuff');
    expect(guessCategory('Zzz')).toBeNull();
    expect(guessSchool('Stormblade+')).toBe('storm');
  });

  it('puts the best guess first and prefills its values', () => {
    const [first, ...rest] = customBuffDefs('  Firetrap of Doom ');
    expect(first).toMatchObject({ name: 'Firetrap of Doom', category: 'trap', layer: 'ward', value: 40, affects: ['fire'], castSchool: 'fire' });
    expect(rest.map((d) => d.category)).not.toContain('trap');
    expect(rest).toHaveLength(8);
  });

  it('defaults an unknown name to a blade that affects every school', () => {
    expect(customBuffDefs('Mystery')[0]).toMatchObject({ category: 'blade', value: 35, affects: 'all' });
    expect(customBuffDefs('   ')).toEqual([]);
  });
});
