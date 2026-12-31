import { describe, expect, it } from 'vitest';
import { PLANTS } from '../data/plants';
import { addPlants, buildPlantCatalog, fixGarden, fixPlantDefs, gardenSummary, movePlants, nextStage, sinceText, updatePlant, type GardenPlant } from './garden';

describe('plant list', () => {
  const catalog = buildPlantCatalog(PLANTS);
  const find = (n: string) => catalog.find((p) => p.name === n)!;
  it('has the dropped and crafted seeds, with guide details', () => {
    expect(catalog.length).toBeGreaterThanOrEqual(100);
    expect(find('Couch Potatoes')).toMatchObject({ size: 'large', kind: 'list' });
    expect(find('Couch Potatoes').likes).toContain('King Parsley');
    expect(find('Couch Potatoes').drops).toBeGreaterThan(50);
    expect(find('Key Limes').rank).toBe(1);
    expect(find('Trumpet Vine').size).toBe('medium');
    expect(find('Beastmoon Seed').note).toMatch(/crafting/);
    // "Tiger Lily (Seed)" on the wiki is the plant Tiger Lily; double spaces are cleaned up
    expect(find('Tiger Lily')).toBeTruthy();
    expect(catalog.filter((p) => p.name.toLowerCase() === 'white desparagus')).toHaveLength(1);
  });
  it('lays your details and plants over the list', () => {
    const mine = buildPlantCatalog(PLANTS, [
      { name: 'couch potatoes', size: 'large', likes: ['Litter'], rank: 5, kind: 'custom' },
      { name: 'Moonlight Fern', likes: [], kind: 'custom' },
    ]);
    const cp = mine.find((p) => p.name === 'Couch Potatoes')!;
    expect(cp).toMatchObject({ kind: 'edited', rank: 5, likes: ['Litter'] });
    expect(cp.drops).toBeGreaterThan(50);
    expect(mine.find((p) => p.name === 'Moonlight Fern')!.kind).toBe('custom');
  });
});

describe('a garden', () => {
  const t0 = 1_000_000;
  it('adds plants, joining the same plant, stage and house', () => {
    let g: GardenPlant[] = [];
    g = addPlants(g, { type: 'Couch Potatoes', count: 10, stage: 'seedling', house: 'Red Barn Farm' }, t0);
    g = addPlants(g, { type: 'couch potatoes', count: 6, stage: 'seedling', house: 'red barn farm' }, t0);
    g = addPlants(g, { type: 'Couch Potatoes', count: 4, stage: 'seedling', house: 'Dorm' }, t0);
    g = addPlants(g, { type: 'Couch Potatoes', count: 0, stage: 'young' }, t0);
    expect(g.map((p) => [p.count, p.house])).toEqual([[16, 'Red Barn Farm'], [4, 'Dorm']]);
  });
  it('grows plants to the next stage, all or some of them', () => {
    expect(['seedling', 'young', 'mature', 'elder', 'wilting', 'dead'].map((s) => nextStage(s as never))).toEqual(['young', 'mature', 'elder', null, 'young', null]);
    let g = addPlants([], { type: 'Key Limes', count: 10, stage: 'young' }, t0);
    const id = g[0].id;
    g = movePlants(g, id, 4, 'mature', t0 + 5);
    expect(g.map((p) => [p.stage, p.count])).toEqual([['young', 6], ['mature', 4]]);
    expect(g[1].since).toBe(t0 + 5);
    g = movePlants(g, id, 99, 'mature', t0 + 9);
    expect(g.map((p) => [p.stage, p.count])).toEqual([['mature', 10]]);
    // all of a row moving keeps its place and id
    const h = movePlants(addPlants(addPlants([], { type: 'A', count: 2, stage: 'young' }), { type: 'B', count: 1, stage: 'young' }), 'nope', 1, 'mature');
    expect(h.length).toBe(2);
    const k = addPlants(addPlants([], { type: 'A', count: 2, stage: 'young' }), { type: 'B', count: 1, stage: 'young' });
    const moved = movePlants(k, k[0].id, 2, 'mature');
    expect(moved.map((p) => p.type)).toEqual(['A', 'B']);
    expect(moved[0].id).toBe(k[0].id);
  });
  it('updates counts, houses and notes, and drops empty rows', () => {
    let g = addPlants([], { type: 'Key Limes', count: 3, stage: 'elder' });
    g = updatePlant(g, g[0].id, { house: '  Botanical Gardens ', note: 'by the gnome' });
    expect(g[0]).toMatchObject({ house: 'Botanical Gardens', note: 'by the gnome' });
    expect(updatePlant(g, g[0].id, { count: 0 })).toEqual([]);
  });
  it('sums up by stage and house', () => {
    let g = addPlants([], { type: 'A', count: 3, stage: 'elder', house: 'Dorm' });
    g = addPlants(g, { type: 'B', count: 2, stage: 'wilting', house: 'Castle' });
    const s = gardenSummary(g);
    expect(s).toMatchObject({ total: 5, houses: ['Castle', 'Dorm'] });
    expect(s.byStage.elder).toBe(3);
    expect(s.byStage.wilting).toBe(2);
  });
  it('says how long plants have been at their stage', () => {
    expect(sinceText(t0, t0 + 1000)).toBe('just now');
    expect(sinceText(t0, t0 + 3 * 3_600_000)).toBe('3 hours');
    expect(sinceText(t0, t0 + 86_400_000)).toBe('1 day');
    expect(sinceText(t0, t0 + 5 * 86_400_000)).toBe('5 days');
  });
  it('cleans up saved data', () => {
    const g = fixGarden([{ type: 'Key Limes', count: '4', stage: 'bogus', since: 5 }, { type: '', count: 2 }, { type: 'X', count: 0 }, null, 'x']);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ type: 'Key Limes', count: 4, stage: 'seedling', since: 5 });
    expect(fixGarden('nope')).toEqual([]);
    expect(fixPlantDefs([{ name: ' Fern ', size: 'huge', rank: '3', likes: ['Pixie', 4, ' '] }, { name: '' }])).toEqual([
      { name: 'Fern', size: undefined, rank: 3, likes: ['Pixie'], note: undefined, source: undefined, kind: 'custom' },
    ]);
  });
});
