import { describe, expect, it } from 'vitest';
import { TC_RECIPES } from '../data/tcRecipes';
import { craftingSummary, fixRecipeUses, keepAdvice, newRecipeUse, parseRecipes, recipeIndex } from './tcRecipes';
import { load, reducer } from '../state/store';

const uses = parseRecipes(TC_RECIPES);
const idx = recipeIndex(uses);

describe('Treasure Card crafting recipes', () => {
  it('knows which recipes take a card and how many', () => {
    // Wizard404's game data: every recipe in the game
    expect(uses.length).toBeGreaterThan(3000);
    expect(new Set(uses.map((u) => u.card.toLowerCase())).size).toBeGreaterThan(300);
    const sunbird = idx.get('sunbird')!;
    expect(sunbird.find((u) => u.recipe === 'Phoenix')).toMatchObject({ count: 1, kind: 'Treasure Card' });
    expect(sunbird.find((u) => u.recipe === 'Embermuse Robe')).toMatchObject({ count: 6, kind: 'Gear (Robe)' });
    expect(sunbird.find((u) => u.recipe === 'Embermuse Robe')!.source).toMatch(/^https:\/\/wizard404\.com\/recipes\/\d+$/);
    expect(idx.get('brimstone revenant')!.find((u) => u.recipe === 'Brimstone Revenant')).toMatchObject({ count: 10, kind: 'Spell' });
    expect(idx.get('frost giant')!.find((u) => u.recipe === "Tarrak's Frostome")).toMatchObject({ count: 10, kind: 'Gear (Wand)' });
    expect(idx.get('vampire')!.find((u) => u.recipe === 'Versatile Hat of the Haze')!.count).toBe(5);
    // no internal recipe codes
    expect(uses.some((u) => /-Craft-/.test(u.recipe))).toBe(false);
    // biggest first
    expect(idx.get('sunbird')![0]).toMatchObject({ recipe: 'Ring of Desert Blazes', count: 20 });
    expect(idx.get('made up card')).toBeUndefined();
    // every row has a source
    expect(uses.every((u) => u.source?.startsWith('http'))).toBe(true);
  });

  it('says what holding some means', () => {
    const l = [newRecipeUse('X', 'A', 10, 'Spell'), newRecipeUse('X', 'B', 4, 'Gear')];
    expect(craftingSummary(l)).toEqual({ recipes: 2, most: 10, eachOnce: 14, unknown: false });
    expect(keepAdvice(l, 3)).toMatch(/takes 10: you have 3, 7 short/);
    expect(keepAdvice(l, 10)).toMatch(/exactly/);
    expect(keepAdvice(l, 12)).toMatch(/^2 more than the biggest/);
    expect(keepAdvice(l, 20)).toMatch(/^6 more than it takes to craft every recipe once/);
    expect(keepAdvice([], 5)).toMatch(/No recipe/);
    expect(keepAdvice([newRecipeUse('X', 'A', undefined, 'Housing')], 5)).toMatch(/amount not known/);
  });

  it('saves your own recipes', () => {
    let s = load();
    const u = newRecipeUse('Feint', 'My Hat', 3, 'Gear');
    s = reducer(s, { type: 'addTcRecipe', use: u });
    expect(s.customTcRecipes).toEqual([u]);
    // what loading saved data keeps
    expect(fixRecipeUses(JSON.parse(JSON.stringify(s.customTcRecipes)))).toEqual([u]);
    expect(fixRecipeUses([{ card: 'A' }, null, { card: 'B', recipe: 'C', count: -2 }])).toMatchObject([{ card: 'B', recipe: 'C', kind: 'Other' }]);
    s = reducer(s, { type: 'deleteTcRecipe', id: u.id! });
    expect(s.customTcRecipes).toEqual([]);
  });
});
