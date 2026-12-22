import { describe, expect, it } from 'vitest';
import { MAX_STATS, PET_TALENTS, TALENT_BY_ID, describeTalent, statMax, talentId, talentValue, type PetStats } from '../data/petTalents';
import { PET_TYPE_LIST, petTypeByName } from '../data/petTypes';
import { ALL, NO_FOLDER, emptyFilter, emptyPetData, fixPetData, foldersOf, houseNames, inFolder, locationLabel, matchPet, mergePetData, newFolder, newPet, schoolOfType, sortFolders, sortPets, talentOf, talentSlots, withFolder, type PetData } from './pets';
import { petReducer } from '../state/pets';

const T = (name: string) => {
  const t = TALENT_BY_ID[talentId('combat', name)];
  if (!t) throw new Error('missing talent ' + name);
  return t;
};
const value = (name: string, s: PetStats = MAX_STATS) => talentValue(T(name).formula!, s);

describe('pet talent list', () => {
  it('has the combat and derby talents with unique ids', () => {
    expect(PET_TALENTS.filter((t) => t.kind === 'combat').length).toBe(458);
    expect(PET_TALENTS.filter((t) => t.kind === 'derby').length).toBe(107);
    expect(new Set(PET_TALENTS.map((t) => t.id)).size).toBe(PET_TALENTS.length);
  });

  it('reads school and rarity', () => {
    expect(T('Fire-Dealer')).toMatchObject({ school: 'fire', rarity: 'ultra', family: 'Damage' });
    expect(T('Spell-Proof')).toMatchObject({ school: null, rarity: 'epic', family: 'Resist' });
    expect(T('Pain-Giver').rarity).toBe('ultra');
  });

  it('describes school talents, card talents and selfish talents', () => {
    expect(describeTalent(T('Storm-Giver'), MAX_STATS)).toBe('+6% Storm damage');
    expect(describeTalent(T('Myth-Ward'))).toBe('+X% Myth resistance');
    expect(T('Balanceblade (Card)')).toMatchObject({ family: 'Item card', card: 'Balanceblade' });
    expect(T('Mighty').selfish).toBe('str');
    expect(T("Thinkin' Cap").selfish).toBe('will');
    expect(describeTalent(T('Life-Bringer'), MAX_STATS)).toBe("+10% Life damage (Life's Dealer)");
    expect(describeTalent(T('Balance-It'), MAX_STATS)).toBe("+10% Balance resistance (Balance's -Proof)");
  });
});

describe('talent values from stats (max-stat 2.0 pet)', () => {
  it('matches the well-known numbers', () => {
    expect(value('Pain-Giver').shown).toBe(6); // (2×255 + 2×260 + 250) ÷ 200 = 6.4
    expect(value('Fire-Dealer').shown).toBe(10); // × 3/400 = 9.6
    expect(value('Pain-Bringer').shown).toBe(3);
    expect(value('Spell-Proof').shown).toBe(10);
    expect(value('Spell-Defying').shown).toBe(5);
    expect(value('Ice-Ward').shown).toBe(15);
    expect(value('Health Bounty').shown).toBe(155);
    expect(value('Mana Bounty').shown).toBe(127);
    expect(value("Pip O'Plenty").shown).toBe(5);
  });

  it('rounds pierce down in battle', () => {
    // Ravenwood Academy's example: 3.5 shows as 4% but counts as 3%.
    const s: PetStats = { str: 230, int: 0, agi: 230, will: 0, power: 480 };
    const v = value('Armor Breaker', s);
    expect(v.raw).toBeCloseTo(3.5);
    expect(v).toMatchObject({ shown: 4, used: 3 });
    expect(describeTalent(T('Armor Breaker'), s)).toBe('+4% armor piercing (counts as 3% in battle)');
  });

  it('never shows less than 1', () => {
    expect(value('Pain-Giver', { str: 0, int: 0, agi: 0, will: 0, power: 10 }).shown).toBe(1);
  });

  it('selfish talents raise the max', () => {
    expect(statMax([T('Relentless')]).agi).toBe(325);
    expect(statMax([]).str).toBe(255);
  });
});

describe('pet types', () => {
  it('parses the list', () => {
    expect(PET_TYPE_LIST.length).toBeGreaterThan(1300);
    expect(PET_TYPE_LIST.every((t) => t.name && !t.name.startsWith('['))).toBe(true);
    const any = PET_TYPE_LIST.find((t) => t.school === 'storm')!;
    expect(petTypeByName(any.name.toUpperCase())?.school).toBe('storm');
  });

  it('knows your own types', () => {
    const d = { ...emptyPetData(), customTypes: [{ name: 'Glitter Yeti', school: 'ice' as const }] };
    expect(schoolOfType('glitter yeti', d)).toBe('ice');
    expect(schoolOfType('Nothing Like This', d)).toBeUndefined();
  });
});

describe('pets', () => {
  const data = (): PetData => ({ ...emptyPetData() });
  const spellProof = talentId('combat', 'Spell-Proof');
  const painGiver = talentId('combat', 'Pain-Giver');
  const fireDealer = talentId('combat', 'Fire-Dealer');

  it('a pet gets one talent per age from Teen to Mega', () => {
    expect(talentSlots('baby')).toBe(0);
    expect(talentSlots('adult')).toBe(2);
    expect(talentSlots('mega')).toBe(5);
    expect(talentSlots('ultra')).toBe(5);
  });

  it('labels locations', () => {
    expect(locationLabel({ place: 'house', detail: 'Sultan’s Palace' })).toBe('House: Sultan’s Palace');
    expect(locationLabel({ place: 'house' })).toBe('House');
    expect(locationLabel({ place: 'bank', wizard: 'Alex' })).toBe('Bank (Alex)');
    // The Shared Bank belongs to an account, not one wizard.
    expect(locationLabel({ place: 'shared', wizard: 'Alex' })).toBe('Shared Bank');
    expect(locationLabel({ place: 'shared', detail: 'Main' })).toBe('Shared Bank: Main');
  });

  it('filters by talents, cards, place, house and text', () => {
    const d = data();
    const a = newPet({ name: 'Sparky', type: 'Storm Owl', school: 'storm', talents: [spellProof, painGiver], cards: [{ name: 'Storm Shark', count: 1 }], location: { place: 'house', detail: 'Castle' } });
    const b = newPet({ name: 'Ember', type: 'Fire Cat', school: 'fire', talents: [fireDealer], pool: [spellProof], location: { place: 'bank' } });
    const f = emptyFilter();
    expect(matchPet(a, { ...f, talents: [spellProof, painGiver] }, d)).toBe(true);
    expect(matchPet(b, { ...f, talents: [spellProof] }, d)).toBe(false);
    expect(matchPet(b, { ...f, talents: [spellProof], includePool: true }, d)).toBe(true);
    expect(matchPet(a, { ...f, cards: ['storm shark'] }, d)).toBe(true);
    expect(matchPet(b, { ...f, cards: ['storm shark'] }, d)).toBe(false);
    expect(matchPet(a, { ...f, place: 'house', house: 'castle' }, d)).toBe(true);
    expect(matchPet(a, { ...f, place: 'house', house: 'Other House' }, d)).toBe(false);
    expect(matchPet(b, { ...f, school: 'fire' }, d)).toBe(true);
    expect(matchPet(a, { ...f, text: 'spell-proof castle' }, d)).toBe(true);
    expect(matchPet(a, { ...f, text: 'resist' }, d)).toBe(true); // talent family
    expect(matchPet(b, { ...f, text: 'castle' }, d)).toBe(false);
    expect(houseNames([a, b])).toEqual(['Castle']);
  });

  it('sorts by age and name', () => {
    const p = [newPet({ name: 'b', age: 'mega' }), newPet({ name: 'a', age: 'teen' }), newPet({ name: 'c', age: 'adult' })];
    expect(sortPets(p, 'age', 1).map((x) => x.name)).toEqual(['a', 'c', 'b']);
    expect(sortPets(p, 'name', -1).map((x) => x.name)).toEqual(['c', 'b', 'a']);
  });

  it('custom talents and notes', () => {
    let d = data();
    d = petReducer(d, { type: 'saveTalent', talent: { id: 'ct:1', name: 'Sparkle Shield', desc: 'Absorbs 100', kind: 'combat', school: null } });
    d = petReducer(d, { type: 'talentNote', id: talentId('combat', 'Calm'), text: 'Seen as +3 something' });
    expect(talentOf('ct:1', d)).toMatchObject({ name: 'Sparkle Shield', desc: 'Absorbs 100', custom: true });
    expect(talentOf(talentId('combat', 'Calm'), d).desc).toBe('Seen as +3 something');
    // A listed talent that already has a description keeps it.
    d = petReducer(d, { type: 'talentNote', id: spellProof, text: 'mine' });
    expect(talentOf(spellProof, d).desc).toContain('resistance');
    // Deleting your talent takes it off your pets.
    d = petReducer(d, { type: 'savePet', pet: newPet({ id: 'p1', talents: ['ct:1', spellProof], jewel: 'ct:1' }) });
    d = petReducer(d, { type: 'deleteTalent', id: 'ct:1' });
    expect(d.pets[0].talents).toEqual([spellProof]);
    expect(d.pets[0].jewel).toBeUndefined();
  });

  it('remembers item cards for a pet type', () => {
    let d = data();
    d = petReducer(d, { type: 'savePet', pet: newPet({ id: 'p1', type: 'Storm Owl', cards: [{ name: 'Storm Owl', count: 2 }] }), remember: true });
    expect(d.typeCards['storm owl']).toEqual([{ name: 'Storm Owl', count: 2 }]);
    d = petReducer(d, { type: 'savePet', pet: newPet({ id: 'p2', type: 'Fire Cat', cards: [{ name: 'Fire Cat', count: 1 }] }), remember: false });
    expect(d.typeCards['fire cat']).toBeUndefined();
  });

  it('backs up and loads', () => {
    let d = data();
    d = petReducer(d, { type: 'savePet', pet: newPet({ id: 'p1', name: 'One' }) });
    const backup = JSON.parse(JSON.stringify(d));
    const other = petReducer(data(), { type: 'savePet', pet: newPet({ id: 'p2', name: 'Two' }) });
    expect(petReducer(other, { type: 'import', data: backup, replace: false }).pets.map((p) => p.name).sort()).toEqual(['One', 'Two']);
    expect(petReducer(other, { type: 'import', data: backup, replace: true }).pets.map((p) => p.name)).toEqual(['One']);
    expect(mergePetData(d, d).pets).toHaveLength(1);
  });

  it('tidies bad or old data', () => {
    const d = fixPetData({ pets: [{ id: 'x', name: 'Old', talents: ['a', 3], cards: [{ name: 'Card', count: 0 }, {}], age: 'nope' }], junk: 1 });
    expect(d.pets[0]).toMatchObject({ name: 'Old', talents: ['a'], cards: [{ name: 'Card', count: 1 }], age: 'mega', derby: [], location: { place: 'backpack' } });
    expect(fixPetData(null)).toEqual(emptyPetData());
  });

  it('folders work like tags: a pet can be in several', () => {
    let d = data();
    const dmg = newFolder('Damage', '#e8572a');
    const fire = newFolder('fire', '#4fbf5b');
    d = petReducer(d, { type: 'saveFolder', folder: dmg });
    d = petReducer(d, { type: 'saveFolder', folder: fire });
    d = petReducer(d, { type: 'saveFolder', folder: newFolder('   ', '#fff') }); // no name: ignored
    expect(sortFolders(d.folders).map((f) => f.name)).toEqual(['Damage', 'fire']);
    d = petReducer(d, { type: 'savePet', pet: newPet({ id: 'a', name: 'A' }) });
    d = petReducer(d, { type: 'savePet', pet: newPet({ id: 'b', name: 'B' }) });
    d = petReducer(d, { type: 'savePet', pet: newPet({ id: 'c', name: 'C', folders: [fire.id] }) });
    const names = (v: string) => d.pets.filter((p) => inFolder(p, v, d.folders)).map((p) => p.name);
    d = petReducer(d, { type: 'folderPets', ids: ['a', 'b'], folder: dmg.id, on: true });
    d = petReducer(d, { type: 'folderPets', ids: ['a'], folder: fire.id, on: true });
    d = petReducer(d, { type: 'folderPets', ids: ['a'], folder: fire.id, on: true }); // already in it
    expect(names(dmg.id)).toEqual(['A', 'B']);
    expect(names(fire.id)).toEqual(['A', 'C']);
    expect(foldersOf(d.pets[0], d.folders).map((f) => f.name)).toEqual(['Damage', 'fire']);
    expect(names(ALL)).toEqual(['A', 'B', 'C']);
    expect(names(NO_FOLDER)).toEqual([]);
    // Taking A out of Damage leaves it in fire.
    d = petReducer(d, { type: 'folderPets', ids: ['a'], folder: dmg.id, on: false });
    expect(names(dmg.id)).toEqual(['B']);
    expect(names(fire.id)).toEqual(['A', 'C']);
    // Out of every folder.
    d = petReducer(d, { type: 'folderPets', ids: ['c'], folder: null, on: false });
    expect(names(NO_FOLDER)).toEqual(['C']);
    expect(d.pets.find((p) => p.id === 'c')).not.toHaveProperty('folders');
    // The search finds pets by any of their folders.
    expect(matchPet(d.pets[0], { ...emptyFilter(), text: 'fire' }, d)).toBe(true);
    d = petReducer(d, { type: 'saveFolder', folder: { ...dmg, name: 'Hitters' } });
    expect(d.folders.find((f) => f.id === dmg.id)?.name).toBe('Hitters');
    // Deleting a folder keeps its pets in their other folders.
    d = petReducer(d, { type: 'folderPets', ids: ['a'], folder: dmg.id, on: true });
    d = petReducer(d, { type: 'deleteFolder', id: dmg.id });
    expect(d.folders.map((f) => f.name)).toEqual(['fire']);
    expect(d.pets.find((p) => p.id === 'a')?.folders).toEqual([fire.id]);
    expect(names(NO_FOLDER)).toEqual(['B', 'C']);
  });

  it('a removed folder does not count', () => {
    const p = newPet({ folders: ['folder-gone'] });
    expect(inFolder(p, NO_FOLDER, [])).toBe(true);
    expect(foldersOf(p, [])).toEqual([]);
    expect(withFolder(p, 'x', true).folders).toEqual(['folder-gone', 'x']);
    expect(withFolder(p, 'folder-gone', true)).toBe(p); // unchanged
  });

  it('keeps folders in backups, and an older save with one folder per pet converts', () => {
    const f = newFolder('Resist', '#56b6e8');
    let d = petReducer(data(), { type: 'saveFolder', folder: f });
    d = petReducer(d, { type: 'savePet', pet: newPet({ id: 'p', folders: [f.id] }) });
    const back = fixPetData(JSON.parse(JSON.stringify(d)));
    expect(back.folders).toEqual([f]);
    expect(back.pets[0].folders).toEqual([f.id]);
    const old = fixPetData({ folders: [f], pets: [{ id: 'q', name: 'Old', folder: f.id }, { id: 'r', name: 'None' }] });
    expect(old.pets[0].folders).toEqual([f.id]);
    expect(old.pets[0]).not.toHaveProperty('folder');
    expect(old.pets[1]).not.toHaveProperty('folders');
    expect(fixPetData({ pets: [] }).folders).toEqual([]);
    expect(mergePetData(emptyPetData(), back).folders).toEqual([f]);
  });

  it('filters talents with all (AND) or any (OR), and by character', async () => {
    const { newCharacter } = await import('./characters');
    const { defaultPlayer } = await import('./defaults');
    const ann = newCharacter({ stats: { ...defaultPlayer(), name: 'Ann' }, account: 'Main' });
    const bo = newCharacter({ stats: { ...defaultPlayer(), name: 'Bo' }, account: 'Main' });
    const d = { ...data(), characters: [ann, bo] };
    const sp = T('Spell-Proof').id, pg = T('Pain-Giver').id, dl = T('Fire-Dealer').id;
    const a = newPet({ id: 'a', talents: [sp, pg], location: { place: 'bank', character: ann.id } });
    const b = newPet({ id: 'b', talents: [dl], location: { place: 'shared', detail: 'Main' } });
    const c = newPet({ id: 'c', talents: [pg], location: { place: 'backpack', character: bo.id } });
    const m = (f: Partial<ReturnType<typeof emptyFilter>>) => [a, b, c].filter((p) => matchPet(p, { ...emptyFilter(), ...f }, d)).map((p) => p.id);
    expect(m({ talents: [sp, pg] })).toEqual(['a']);
    expect(m({ talents: [sp, pg], talentMode: 'any' })).toEqual(['a', 'c']);
    expect(m({ talents: [dl, sp], talentMode: 'any' })).toEqual(['a', 'b']);
    expect(m({ character: ann.id })).toEqual(['a', 'b']);
    expect(m({ character: bo.id })).toEqual(['b', 'c']);
    expect(locationLabel(a.location, d.characters)).toBe('Bank (Ann)');
    expect(m({ text: 'ann' })).toEqual(['a']);
  });
});
