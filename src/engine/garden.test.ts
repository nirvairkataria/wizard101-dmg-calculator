import { describe, expect, it } from 'vitest';
import { PLANTS } from '../data/plants';
import {
  addPlants, buildPlantCatalog, fixGarden, fixPlantDefs, formatDuration, gardenSummary, likesFactor, movePlants, nextStage, parseDuration, plantTimer, sinceText,
  stageHours, updatePlant, visitHouse, visitPlan, type GardenPlant,
} from './garden';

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
      { name: 'Fern', size: undefined, rank: 3, likes: ['Pixie'], note: undefined, source: undefined, times: undefined, harvest: undefined, timesSource: undefined, kind: 'custom' },
    ]);
    expect(fixPlantDefs([{ name: 'Fern', times: [5, 'x', 30], harvest: 7 }])[0]).toMatchObject({ times: [5, undefined, 30], harvest: 7 });
    expect(fixGarden([{ type: 'A', count: 1, likes: 3, midVisited: true }])[0]).toMatchObject({ likes: 3, midVisited: true });
  });
});

describe('stage times and visits', () => {
  const H = 3_600_000;
  const catalog = buildPlantCatalog(PLANTS);
  const defOf = (t: string) => catalog.find((p) => p.name.toLowerCase() === t.toLowerCase());
  const cp = defOf('Couch Potatoes')!;
  it('reads and writes durations', () => {
    expect(['5h', '11.5h', '3.5d', '2d 21h', '4h20m', '45m', '7', '', 'soon'].map(parseDuration)).toEqual([5, 11.5, 84, 69, 4 + 20 / 60, 0.75, 7, undefined, undefined]);
    expect([84, 69, 4 + 20 / 60, 0.75, 5].map(formatDuration)).toEqual(['3d 12h', '2d 21h', '4h 20m', '45m', '5h']);
  });
  it('has the players’ stage times, slower with fewer likes', () => {
    expect(cp.times).toEqual([5, 11.5, 84]);
    expect(cp.harvest).toBe(14.5);
    expect(defOf('Evil Magma Peas')!.times![2]).toBe(69);
    expect(defOf('King Parsley')!.times).toEqual([undefined, undefined, 189]);
    expect(stageHours(cp, 'seedling')).toBe(5);
    expect(stageHours(cp, 'seedling', 6)).toBe(5);
    // no likes: 80% slower than with all of them
    expect(stageHours(cp, 'seedling', 0)).toBeCloseTo(9);
    expect(likesFactor(cp, 3)).toBeCloseTo(1.8 / 1.4);
    expect(stageHours(cp, 'elder')).toBeUndefined();
    expect(stageHours(defOf('King Parsley'), 'young')).toBeUndefined();
  });
  it('says when plants are ready and when to visit', () => {
    const t0 = 1_000_000_000_000;
    const [p] = addPlants([], { type: 'Couch Potatoes', count: 4, stage: 'seedling', house: 'Barn' }, t0);
    expect(plantTimer(p, cp, t0 + H)).toMatchObject({ status: 'growing', readyAt: t0 + 5 * H });
    expect(plantTimer(p, cp, t0 + 5 * H).status).toBe('ready');
    expect(plantTimer({ ...p, stage: 'elder' }, cp).status).toBe('done');
    expect(plantTimer({ ...p, stage: 'wilting' }, cp).status).toBe('tend');
    expect(plantTimer({ ...p, type: 'Angel Oak' }, defOf('Angel Oak')).status).toBe('unknown');
    // King Parsley's 7d 21h mature stage needs a visit half way
    const kp: GardenPlant = { ...p, type: 'King Parsley', stage: 'mature' };
    expect(plantTimer(kp, defOf('King Parsley'), t0 + 24 * H)).toMatchObject({ status: 'growing', nextVisit: t0 + 94.5 * H });
    expect(plantTimer(kp, defOf('King Parsley'), t0 + 100 * H).status).toBe('midway');
    expect(plantTimer({ ...kp, midVisited: true }, defOf('King Parsley'), t0 + 100 * H)).toMatchObject({ status: 'growing', nextVisit: t0 + 189 * H });
  });
  it('plans visits per house, and a visit grows what’s ready', () => {
    const t0 = 1_000_000_000_000;
    let g = addPlants([], { type: 'Couch Potatoes', count: 4, stage: 'seedling', house: 'Barn' }, t0);
    g = addPlants(g, { type: 'Couch Potatoes', count: 2, stage: 'young', house: 'Barn' }, t0);
    g = addPlants(g, { type: 'Evil Magma Peas', count: 3, stage: 'seedling', house: 'Dorm' }, t0);
    g = addPlants(g, { type: 'Angel Oak', count: 1, stage: 'young', house: 'Dorm' }, t0);
    const plan = visitPlan(g, defOf, t0 + 2 * H);
    expect(plan.map((h) => [h.house, h.due.length, h.next])).toEqual([['Dorm', 0, t0 + 4.3333 * H], ['Barn', 0, t0 + 5 * H]]);
    expect(plan[0].unknown).toBe(1);
    const later = visitPlan(g, defOf, t0 + 6 * H);
    expect(later.map((h) => [h.house, h.due.length])).toEqual([['Barn', 1], ['Dorm', 1]]);
    // visiting the barn: the seedlings become young (joining the young row), their timer starts now
    g = visitHouse(g, 'barn', defOf, t0 + 6 * H);
    const barn = g.filter((p) => p.house === 'Barn');
    expect(barn.map((p) => [p.stage, p.count, p.since])).toEqual([['young', 6, t0 + 6 * H]]);
    expect(g.find((p) => p.type === 'Evil Magma Peas')!.stage).toBe('seedling');
  });
});
