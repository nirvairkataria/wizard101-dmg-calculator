import type { Affects, BuffDef, School, SpellPreset, SpellPresetBuff } from '../engine/types';
import { BUFF_BY_ID } from './buffs';

/*
 * Spells that put several charms or wards on at once. Numbers are from each card's description
 * (Wizard101 Central / Final Bastion) and can be changed after loading. Every copy is named after the
 * spell, so copies from one cast count as the same spell: one is used per hit and the rest wait.
 */

type Kind = 'blade' | 'trap' | 'shield' | 'weakness' | 'heal-debuff' | 'pierce';
const BASE: Record<Kind, string> = { blade: 'balanceblade', trap: 'hex', shield: 'tower-shield', weakness: 'weakness', 'heal-debuff': 'infection', pierce: 'balanceblade' };

function part(spell: string, castSchool: BuffDef['castSchool'], kind: Kind, value: number, count: number, affects: Affects = 'all', side?: 'you' | 'enemy'): SpellPresetBuff {
  const base = BUFF_BY_ID[BASE[kind]];
  const def: BuffDef = {
    ...base,
    id: 'spell-' + spell.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + kind,
    name: spell,
    castSchool,
    value,
    affects,
    note: undefined,
    aliases: undefined,
    ...(kind === 'pierce' ? { stat: 'pierce' as const } : {}),
  };
  // Shields and weaknesses from these spells land on the caster / the enemy respectively.
  const where = side ?? (kind === 'shield' ? 'you' : kind === 'weakness' || kind === 'heal-debuff' ? 'enemy' : undefined);
  return { def, count, source: 'deck', ...(where ? { side: where } : {}) };
}

const one = (s: School): Affects => [s];

function spell(name: string, school: BuffDef['castSchool'], pips: number, buffs: SpellPresetBuff[], note?: string): SpellPreset {
  return { id: 'builtin-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, school, pips, note, buffs, effects: [], builtIn: true };
}

export const BUILT_IN_SPELL_PRESETS: SpellPreset[] = [
  // Healing debuffs
  spell('Threefold Fever', 'death', 2, [part('Threefold Fever', 'death', 'heal-debuff', -65, 3)], 'Three -65% healing debuffs on the enemy. A heal uses one at a time.'),
  // Blades on you
  spell("Anubis' Bite", 'death', 5, [part("Anubis' Bite", 'death', 'blade', 30, 2, one('death'))], '455 Death damage, then two +30% Death blades on you.'),
  spell("Heqet's Strike", 'storm', 7, [part("Heqet's Strike", 'storm', 'blade', 30, 3, one('storm'))], '860 Storm damage, then three +30% Storm blades on you.'),
  spell('Lord of the Wilds', 'life', 6, [part('Lord of the Wilds', 'life', 'blade', 65, 2, one('life'))], 'Shadow spell. Two +65% Life blades on you.'),
  spell('Shade of Musicology', 'storm', 5, [part('Shade of Musicology', 'storm', 'blade', 65, 2, one('storm'))], 'Shadow spell. Two +65% Storm blades on you.'),
  spell('King of Order', 'balance', 4, [part('King of Order', 'balance', 'blade', 45, 2, one('storm'))], 'Two +45% Storm blades on you, only if the target has a DoT.'),
  spell('Swamp-Clops', 'life', 3, [part('Swamp-Clops', 'life', 'blade', 50, 2, one('myth'))], 'Removes a DoT from the target for two +50% Myth blades on you.'),
  // Traps on the enemy
  spell("Ammut's Rage", 'fire', 7, [part("Ammut's Rage", 'fire', 'trap', 35, 3, one('fire'))], '690 Fire damage, then three +35% Fire traps.'),
  spell('Fire from Above', 'fire', 5, [part('Fire from Above', 'fire', 'trap', 30, 3, one('fire'))], '415 Fire damage, then three +30% Fire traps.'),
  spell('Night Raid', 'fire', 5, [part('Night Raid', 'fire', 'trap', 40, 4, one('fire'))], 'Shadow spell. 1620 Fire damage, then four +40% Fire traps.'),
  spell('Mark of Shu', 'ice', 6, [part('Mark of Shu', 'ice', 'trap', 35, 3, one('ice'))], '480 Ice damage, then three +35% Ice traps.'),
  spell('Thothic Twist', 'myth', 6, [part('Thothic Twist', 'myth', 'trap', 35, 3, one('myth'))], 'Three +35% Myth traps.'),
  spell('Hex House', 'myth', 6, [part('Hex House', 'myth', 'trap', 70, 2)], 'Shadow spell. Two +70% traps.'),
  spell('Reverse-Emperor', 'myth', 2, [part('Reverse-Emperor', 'myth', 'trap', 45, 2)], 'Shadow spell. Two +45% traps.'),
  spell('Delusion', 'myth', 2, [part('Delusion', 'myth', 'trap', 35, 2, one('myth'))], 'Removes up to two harmful charms from you: one +35% Myth trap per charm removed. Set the copies to match.'),
  spell('Blizzotaur', 'ice', 6, [part('Blizzotaur', 'ice', 'trap', 35, 5)], '595 Ice damage. Removes up to five of your blades: one +35% trap per blade removed. Set the copies to match.'),
  spell('Dark Trickster', 'shadow', 0, [part('Dark Trickster', 'shadow', 'trap', 35, 2), part('Dark Trickster', 'shadow', 'pierce', 35, 2)],
    'Two +35% traps of your weaving school on the target (set the school), and two +35% pierce charms on you (tracked, not counted).'),
  // Weaknesses on the enemy
  spell('Grim Reader', 'death', 6, [part('Grim Reader', 'death', 'weakness', -25, 2)], '405 Death damage, then two -25% weaknesses on the enemy.'),
  spell('Grim Irredeemer', 'death', 6, [part('Grim Irredeemer', 'death', 'weakness', -25, 2)], 'Shadow spell. Two -25% weaknesses on the enemy.'),
  spell('Woe of Shu', 'ice', 7, [part('Woe of Shu', 'ice', 'weakness', -25, 3)], '510 Ice damage, then three -25% weaknesses on the enemy.'),
  spell('Obsidian Colossus', 'balance', 6, [part('Obsidian Colossus', 'balance', 'weakness', -20, 2)], '445 Balance damage, then two -20% weaknesses on the enemy.'),
  spell('Shadow Sultan', 'storm', 4, [part('Shadow Sultan', 'storm', 'weakness', -45, 2)], 'Shadow spell. Two -45% weaknesses on the enemy.'),
  spell('Sun Vulture', 'death', 3, [part('Sun Vulture', 'death', 'weakness', -45, 2)], 'Gambit: removes a DoT from the target for two -45% weaknesses on it.'),
  // Shields on you
  spell('Nested Darkness', 'balance', 6, [part('Nested Darkness', 'balance', 'shield', -75, 2)], 'Shadow spell. Two -75% shields on you.'),
  spell("Qismah's Wrath", 'death', 4, [part("Qismah's Wrath", 'death', 'shield', -75, 2)], 'Shadow spell. Two -75% shields on you.'),
  spell('Reverse-Mortality', 'death', 2, [part('Reverse-Mortality', 'death', 'shield', -45, 2)], 'Shadow spell. Two -45% shields on you.'),
  spell('Reverse-Hierophant', 'ice', 2, [part('Reverse-Hierophant', 'ice', 'shield', -65, 2)], 'Shadow spell. Two -65% shields on you.'),
  spell('Wall of Blades', 'ice', 0, [part('Wall of Blades', 'ice', 'shield', -40, 2)], 'Removes up to two blades from the target: one -40% shield on you per blade removed. Set the copies to match.'),
  // Heals over time
  { ...spell('Sprite Swarm', 'life', 0, [], 'Heals 55 now and 525 over 3 rounds (175 a round) to all allies.'),
    effects: [{ kind: 'hot', on: 'you', name: 'Sprite Swarm', school: 'life', perTick: 175, rounds: 3, copies: 1 }] },
];

/** A short list of what a preset puts on, e.g. "-65% Healing debuff ×3 on the enemy". */
export function spellPresetSummary(p: Pick<SpellPreset, 'buffs' | 'effects'>): string {
  const b = p.buffs.map((x) => {
    const v = x.def.flat ? `${x.def.value}` : `${x.def.value > 0 ? '+' : ''}${x.def.value}%`;
    const what = x.def.stat === 'pierce' ? 'pierce' : x.def.category === 'heal-debuff' ? 'healing debuff' : x.def.category;
    const school = x.def.affects === 'all' ? '' : x.def.affects.map((s) => s[0].toUpperCase() + s.slice(1)).join('/') + ' ';
    return `${v} ${school}${what}${x.count > 1 ? ` ×${x.count}` : ''}`;
  });
  const e = p.effects.map((x) => `${x.kind.toUpperCase()} ${x.perTick}×${x.rounds}${x.copies > 1 ? ` ×${x.copies}` : ''}`);
  return [...b, ...e].join(', ') || 'empty';
}
