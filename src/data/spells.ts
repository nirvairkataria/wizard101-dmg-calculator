import type { School, SpellDef } from '../engine/types';

/*
 * Spell library (ranks 1-7 + X-pip spells for the seven schools). Every number pre-fills the
 * calculator and can be edited there, and you can save your own spells. Values follow the
 * current rebalanced numbers as best we could cross-check them; please correct drifted values.
 * For 'X' spells the numbers are PER PIP.
 */

const id = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

type Opts = Partial<Omit<SpellDef, 'id' | 'name' | 'school' | 'pips' | 'kind' | 'hits'>>;

function atk(name: string, school: School, pips: number | 'X', min: number, max = min, opts: Opts = {}): SpellDef {
  return { id: id(name + (opts.variant ? ' ' + opts.variant : '')), name, school, pips, kind: 'damage', hits: min || max ? [{ school, min, max }] : [], ...opts };
}
function dotOnly(name: string, school: School, pips: number | 'X', total: number, rounds: number, opts: Opts = {}): SpellDef {
  return { id: id(name), name, school, pips, kind: 'damage', hits: [], dot: { total, rounds }, ...opts };
}
function heal(name: string, school: School, pips: number | 'X', amount: number, opts: Opts = {}): SpellDef {
  return { id: id(name), name, school, pips, kind: 'heal', hits: [], heal: amount ? { min: amount, max: amount } : undefined, ...opts };
}

export const SPELLS: SpellDef[] = [
  // ---- Fire ----
  atk('Fire Cat', 'fire', 1, 80, 120),
  atk('Fire Elf', 'fire', 2, 100, 100, { dot: { total: 210, rounds: 3 } }),
  atk('Link', 'fire', 2, 30, 30, { dot: { total: 150, rounds: 3 }, heal: { min: 15, max: 15 }, hot: { total: 105, rounds: 3 } }),
  atk('Magma Scarab', 'fire', 2, 170),
  atk('Sunbird', 'fire', 3, 295, 355),
  atk('Glacial Golem', 'fire', 4, 275, 375, { note: 'Also gives the caster a Glacial Shield.' }),
  atk('Meteor Strike', 'fire', 4, 305, 345, { aoe: true }),
  atk('Immolate', 'fire', 4, 600, 600, { note: 'Also deals 200 to the caster.' }),
  atk('Phoenix', 'fire', 5, 515, 595),
  dotOnly('Scald', 'fire', 5, 525, 3, { aoe: true }),
  atk('Helephant', 'fire', 6, 625, 705),
  atk('Fire Dragon', 'fire', 7, 540, 540, { dot: { total: 435, rounds: 3 }, aoe: true }),
  dotOnly('Heck Hound', 'fire', 'X', 130, 3, { note: 'X pips: value is per pip.' }),

  // ---- Ice ----
  atk('Frost Beetle', 'ice', 1, 65, 105),
  atk('Snow Serpent', 'ice', 2, 155, 195),
  atk('Evil Snowman', 'ice', 3, 240, 300),
  atk('Volcanic Golem', 'ice', 4, 255, 285, { note: 'Also gives the caster a Volcanic Shield.' }),
  atk('Ice Wyvern', 'ice', 4, 335, 395),
  atk('Blizzard', 'ice', 4, 250, 290, { aoe: true }),
  atk('Thieving Dragon', 'ice', 4, 120, 150),
  atk('Frost Feather', 'ice', 5, 230, 230, { note: 'Also places a Balefrost-style global.' }),
  atk('Frostbite', 'ice', 5, 80, 80, { dot: { total: 495, rounds: 3 } }),
  atk('Colossus', 'ice', 6, 515, 595),
  atk('Frost Giant', 'ice', 7, 570, 570, { aoe: true }),

  // ---- Storm ----
  atk('Thunder Snake', 'storm', 1, 105, 145),
  atk('Lightning Bats', 'storm', 2, 245, 285),
  atk('Wild Bolt', 'storm', 2, 10, 1000, { note: 'Random 10, 500 or 1000.' }),
  atk('Storm Shark', 'storm', 3, 375, 435),
  atk('Thermic Golem', 'storm', 4, 325, 485, { note: 'Also gives the caster a Thermic Shield.' }),
  atk('Kraken', 'storm', 4, 520, 580),
  atk('Stormzilla', 'storm', 5, 650, 730),
  atk('Stormwing', 'storm', 5, 515, 515),
  atk('Thunderman', 'storm', 5, 345, 345),
  atk('Triton', 'storm', 6, 795, 875),
  atk('Storm Lord', 'storm', 7, 690, 690, { aoe: true }),
  atk('Tempest', 'storm', 'X', 80, 80, { aoe: true, note: 'X pips: value is per pip.' }),
  atk('Thundering Jinn', 'storm', 7, 830, 830, {
    note: 'Wizard101 Central: "830 Storm damage, or remove 3 Heal over Time effects from caster to deal 2,320 Storm damage." Check against your in-game card.',
    gambit: { side: 'you', counts: 'hot', mode: 'threshold', min: 3, max: 3, consumes: true, payout: 'setBase', amount: 2320, text: 'Remove 3 Heal over Time effects from caster: 2,320 Storm damage' },
  }),
  atk('Thundering Jinn', 'storm', 7, 855, 855, {
    variant: 'PvP (older text)',
    note: 'Final Bastion PvP list: "855 Storm damage; ×2 damage if 2 HoTs on self". Does not remove the HoTs.',
    gambit: { side: 'you', counts: 'hot', mode: 'threshold', min: 2, max: 2, consumes: false, payout: 'multiply', amount: 2, text: '×2 damage if 2 HoTs on self' },
  }),

  // ---- Myth ----
  atk('Blood Bat', 'myth', 1, 70, 110),
  atk('Troll', 'myth', 2, 170, 220),
  atk('Cyclops', 'myth', 3, 265, 325),
  atk('Ether Golem', 'myth', 4, 250, 340, { note: 'Also gives the caster an Ether Shield.' }),
  atk('Humongofrog', 'myth', 4, 275, 315, { aoe: true }),
  atk('Minotaur', 'myth', 5, 445, 445),
  atk('Vermin Virtuoso', 'myth', 5, 250, 250),
  atk('Stone Colossus', 'myth', 6, 560, 640),
  atk('Earthquake', 'myth', 6, 370, 370, { aoe: true }),
  atk('Orthrus', 'myth', 7, 700, 700, { aoe: true }),

  // ---- Life ----
  atk('Imp', 'life', 1, 65, 105),
  atk('Leprechaun', 'life', 2, 155, 195),
  atk("Nature's Wrath", 'life', 3, 240, 300),
  atk('Legend Golem', 'life', 4, 255, 285, { note: 'Also gives the caster a Legend Shield.' }),
  atk('Seraph', 'life', 4, 335, 395),
  atk('Hunting Wyrm', 'life', 5, 75, 75, { dot: { total: 300, rounds: 3 }, hot: { total: 420, rounds: 3 } }),
  atk('Earth Walker', 'life', 5, 420, 500),
  atk('Infestation', 'life', 5, 230, 230),
  atk('Centaur', 'life', 6, 515, 595),
  atk('Forest Lord', 'life', 7, 620, 680, { aoe: true }),
  heal('Minor Blessing', 'life', 0, 120),
  heal('Sprite', 'life', 1, 30, { hot: { total: 280, rounds: 4 } }),
  heal('Fairy', 'life', 2, 420),
  heal('Unicorn', 'life', 3, 465),
  heal('Sprite Swarm', 'life', 3, 55, { hot: { total: 525, rounds: 3 } }),
  heal('Satyr', 'life', 4, 860),
  heal('Regenerate', 'life', 5, 420, { hot: { total: 1150, rounds: 3 } }),
  heal('Dryad', 'life', 'X', 200, { note: 'X pips: value is per pip.' }),

  // ---- Death ----
  atk('Dark Sprite', 'death', 1, 65, 105),
  atk('Ghoul', 'death', 2, 160, 160, { drainPct: 50 }),
  atk('Banshee', 'death', 3, 245, 305),
  atk('Vampire', 'death', 4, 335, 335, { drainPct: 50 }),
  atk('Dream Golem', 'death', 4, 245, 305, { note: 'Also gives the caster a Dream Shield.' }),
  atk('Poison', 'death', 4, 35, 35, { dot: { total: 435, rounds: 3 } }),
  atk('Skeletal Pirate', 'death', 5, 430, 510),
  atk('Crimson Phantom', 'death', 5, 235, 235),
  atk('Wraith', 'death', 6, 500, 500, { drainPct: 50 }),
  atk('Monster Mash', 'death', 6, 475, 475),
  atk('Scarecrow', 'death', 7, 590, 590, { drainPct: 50, aoe: true }),

  // ---- Balance ----
  atk('Scarab', 'balance', 1, 65, 105),
  atk('Scorpion', 'balance', 2, 160, 200),
  atk('Locust Swarm', 'balance', 3, 245, 305),
  atk('Sandstorm', 'balance', 4, 255, 295, { aoe: true }),
  atk('Elemental Golem', 'balance', 4, 300, 300),
  atk('Gearhead Destroyer', 'balance', 4, 345, 405),
  atk('Iron Curse', 'balance', 4, 55, 55, { dot: { total: 300, rounds: 3 }, aoe: true }),
  {
    id: 'hydra', name: 'Hydra', school: 'balance', pips: 6, kind: 'damage', note: 'Three heads: one Fire, one Ice, one Storm hit.',
    hits: [ { school: 'fire', min: 230, max: 230 }, { school: 'ice', min: 230, max: 230 }, { school: 'storm', min: 230, max: 230 } ],
  },
  atk('Obsidian Colossus', 'balance', 6, 445, 445),
  atk('Power Nova', 'balance', 7, 665, 665, { aoe: true }),
  atk('Judgement', 'balance', 'X', 100, 100, { note: 'X pips: value is per pip.' }),
  heal('Helping Hands', 'balance', 3, 125, { hot: { total: 465, rounds: 3 } }),
];

export function blankSpell(school: School = 'fire'): SpellDef {
  return { id: 'custom-' + Math.random().toString(36).slice(2, 8), name: 'Custom spell', school, pips: 0, kind: 'damage', hits: [{ school, min: 500, max: 500 }], custom: true };
}
