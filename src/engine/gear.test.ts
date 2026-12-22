import { describe, expect, it } from 'vitest';
import { emptyGearFilter, emptyGearData, fixGearData, gearHouses, gearLocationLabel, matchGear, mergeGearData, newGear, sortGear, statText } from './gear';
import { ALL, NO_FOLDER, inFolder, newFolder } from './folders';
import { newCharacter } from './characters';
import { defaultPlayer } from './defaults';
import { gearReducer } from '../state/gear';

const ann = newCharacter({ stats: { ...defaultPlayer(), name: 'Ann' }, account: 'Main' });
const bo = newCharacter({ stats: { ...defaultPlayer(), name: 'Bo' }, account: 'Main' });
const chars = [ann, bo];

const hat = newGear({ id: 'h', name: 'Hat of Fog', slot: 'hat', school: 'fire', level: 160, stats: [{ stat: 'damage', school: 'fire', value: 18 }, { stat: 'critical', value: 90 }], location: { place: 'vault', detail: 'Castle', character: ann.id } });
const ring = newGear({ id: 'r', name: 'Ring of Ice', slot: 'ring', school: 'ice', stats: [{ stat: 'resist', value: 5 }], cards: [{ name: 'Tower Shield', count: 2 }], location: { place: 'shared', detail: 'Main' } });
const wand = newGear({ id: 'w', name: 'Old Wand', slot: 'wand', location: { place: 'house', detail: 'Castle', character: bo.id } });

describe('gear', () => {
  it('labels places and stats', () => {
    expect(gearLocationLabel(hat.location, chars)).toBe('Gear Vault: Castle (Ann)');
    expect(gearLocationLabel(wand.location, chars)).toBe('On House: Castle (Bo)');
    expect(gearLocationLabel(ring.location, chars)).toBe('Shared Bank: Main');
    expect(gearLocationLabel({ place: 'other', detail: 'Gift box' })).toBe('Gift box');
    expect(statText(hat.stats[0])).toBe('+18% Fire damage');
    expect(statText(hat.stats[1])).toBe('+90 Critical rating');
  });

  it('filters by slot, place, house, character (with the Shared Bank), stats and text', () => {
    const items = [hat, ring, wand];
    const m = (f: Partial<ReturnType<typeof emptyGearFilter>>) => items.filter((g) => matchGear(g, { ...emptyGearFilter(), ...f }, { characters: chars })).map((g) => g.id);
    expect(m({ slot: 'ring' })).toEqual(['r']);
    expect(m({ place: 'vault', house: 'castle' })).toEqual(['h']);
    expect(m({ place: 'house' })).toEqual(['w']);
    expect(m({ character: ann.id })).toEqual(['h', 'r']);
    expect(m({ character: bo.id })).toEqual(['r', 'w']);
    expect(m({ stats: ['damage', 'resist'] })).toEqual([]);
    expect(m({ stats: ['damage', 'resist'], statMode: 'any' })).toEqual(['h', 'r']);
    expect(m({ cards: ['tower shield'] })).toEqual(['r']);
    expect(m({ text: 'fire damage' })).toEqual(['h']);
    expect(m({ text: 'ann' })).toEqual(['h']);
    expect(m({ school: 'none' })).toEqual(['w']);
    expect(sortGear(items, 'slot', 1).map((g) => g.id)).toEqual(['h', 'w', 'r']);
    expect(sortGear(items, 'level', -1).map((g) => g.id)[0]).toBe('h');
    expect(gearHouses(items, ['Palace'])).toEqual(['Castle', 'Palace']);
  });

  it('folders work like tags', () => {
    let d = { ...emptyGearData(), items: [hat, ring] };
    const f = newFolder('Fire set', '#e8572a');
    d = gearReducer(d, { type: 'saveFolder', folder: f });
    d = gearReducer(d, { type: 'folderGear', ids: ['h', 'r'], folder: f.id, on: true });
    expect(d.items.filter((g) => inFolder(g, f.id, d.folders)).length).toBe(2);
    d = gearReducer(d, { type: 'folderGear', ids: ['r'], folder: f.id, on: false });
    expect(d.items.filter((g) => inFolder(g, NO_FOLDER, d.folders)).map((g) => g.id)).toEqual(['r']);
    d = gearReducer(d, { type: 'deleteFolder', id: f.id });
    expect(d.items.every((g) => inFolder(g, NO_FOLDER, d.folders) && inFolder(g, ALL, d.folders))).toBe(true);
    d = gearReducer(d, { type: 'deleteGear', ids: ['h'] });
    expect(d.items.map((g) => g.id)).toEqual(['r']);
  });

  it('tidies backups and merges by id', () => {
    const back = fixGearData(JSON.parse(JSON.stringify({ items: [hat, { name: 'Odd', slot: 'cape', stats: [{ stat: 'nope', value: 1 }], location: { place: 'moon' } }], folders: [{ id: 'f', name: 'X' }] })));
    expect(back.items[1].slot).toBe('other');
    expect(back.items[1].stats).toEqual([]);
    expect(back.items[1].location.place).toBe('other');
    expect(back.folders[0].color).toBeTruthy();
    expect(mergeGearData({ items: [ring], folders: [] }, back).items.map((g) => g.name)).toEqual(['Ring of Ice', 'Hat of Fog', 'Odd']);
  });
});
