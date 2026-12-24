import { describe, expect, it } from 'vitest';
import { parseCentralExport, recipeCards } from './centralImport';

const known = (n: string) => ['ninja pigs', 'vampire', 'fire elf', 'colossus'].includes(n.toLowerCase());
const page = (title: string, text: string) =>
  `<page><title>${title}</title><ns>0</ns><revision><text xml:space="preserve" bytes="1">${text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</text></revision></page>`;

describe('Central wiki recipe export', () => {
  it('reads name / count / type fields', () => {
    expect(recipeCards(`{{RecipeInfobox
|station = Card Crafting Station
|reagent1 = Ninja Pigs |reagent1num = 10 |reagent1type = Treasure Card
|reagent2 = Perfect Peridot |reagent2num = 100 |reagent2type = Reagent
}}`, known)).toEqual([{ card: 'Ninja Pigs', count: 10 }]);
  });

  it('reads count-first fields, TreasureCard links and Treasure Card families', () => {
    expect(recipeCards('{{RecipeInfobox\n|reagent1 = [[TreasureCard:Vampire|Vampire]]\n|reagentnum1 = 1\n|reagent2 = Shadow Oil\n|reagentnum2 = 4\n}}', known))
      .toEqual([{ card: 'Vampire', count: 1 }]);
    expect(recipeCards('{{RecipeInfobox|tc1 = Colossus|tc1num = 4|reagent1 = Mist Wood|reagent1num = 40}}', known))
      .toEqual([{ card: 'Colossus', count: 4 }]);
    expect(recipeCards('{{RecipeInfobox|treasurecard1 = Fire Elf|treasurecard1amount = 2}}', known))
      .toEqual([{ card: 'Fire Elf', count: 2 }]);
  });

  it('reads all-in-one values and per-ingredient templates', () => {
    expect(recipeCards('{{RecipeInfobox|ingredient1 = 10 Ninja Pigs Treasure Card|ingredient2 = 5 Amber}}', known))
      .toEqual([{ card: 'Ninja Pigs', count: 10 }]);
    expect(recipeCards('{{RecipeInfobox|ingredient1 = Vampire (TC) x3}}', known)).toEqual([{ card: 'Vampire', count: 3 }]);
    expect(recipeCards('{{RecipeInfobox|name=X}}\n{{Reagent|Fire Elf|6|TreasureCard}}\n{{Reagent|Ore|10|Reagent}}', known))
      .toEqual([{ card: 'Fire Elf', count: 6 }]);
  });

  it('guesses from a known card name only when no ingredient has a type', () => {
    expect(recipeCards('{{RecipeInfobox|reagent1 = Fire Elf|reagent1num = 2|reagent2 = Ore|reagent2num = 5}}', known))
      .toEqual([{ card: 'Fire Elf', count: 2, guess: true }]);
    expect(recipeCards('{{RecipeInfobox|reagent1 = Ninja Pigs|reagent1num = 3|reagent1type = Reagent}}', known)).toEqual([]);
  });

  it('reads a whole export file', () => {
    const xml = `<mediawiki>${page('Recipe:Ninja Pigs', '{{RecipeInfobox|station=[[Card Crafting Station]]|reagent1 = Ninja Pigs |reagent1num = 10 |reagent1type = Treasure Card}}')}
${page('Recipe:Bank Box', '{{RecipeInfobox|reagent1 = Mist Wood|reagent1num = 10|reagent1type = Reagent}}')}
${page('TreasureCard:Vampire', '{{TreasureCardInfobox|school=Death}}')}</mediawiki>`;
    const r = parseCentralExport(xml, known);
    expect(r).toMatchObject({ pages: 3, recipePages: 2, parsed: 2 });
    expect(r.uses).toEqual([{
      card: 'Ninja Pigs', recipe: 'Ninja Pigs', count: 10, kind: 'Treasure Card / Spell',
      source: 'https://wiki.wizard101central.com/wiki/Recipe:Ninja_Pigs',
    }]);
  });
});
