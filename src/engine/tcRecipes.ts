/** One crafting recipe that takes a Treasure Card. */
export interface TcRecipeUse {
  /** Card name, without variant ("Fire Elf"). */
  card: string;
  /** What the recipe makes. */
  recipe: string;
  /** How many of the card one craft takes; undefined = not known. */
  count?: number;
  /** "Spell", "Treasure Card", "Gear (Robe)", "Housing", "Snack", "Jewel" ... */
  kind: string;
  world?: string;
  /** Link to where it comes from. */
  source?: string;
  note?: string;
  /** Set on recipes you added yourself. */
  id?: string;
}

/** Rows "card|recipe|count|kind|world|source|note" (src/data/tcRecipes.ts) to recipe uses. */
/** A Wizard404 recipe's page. The data stores Wizard404 sources as "w404:<recipe id>". */
export const W404_RECIPE_URL = (id: string) => `https://wizard404.com/recipes/${id}`;
const expandSource = (s: string) => (s.startsWith('w404:') ? W404_RECIPE_URL(s.slice(5)) : s);

export function parseRecipes(rows: string): TcRecipeUse[] {
  const out: TcRecipeUse[] = [];
  for (const line of rows.split('\n')) {
    const [card, recipe, count, kind, world, source, note] = line.split('|');
    if (!card || !recipe) continue;
    out.push({
      card, recipe, kind: kind || 'Other',
      ...(count ? { count: Number(count) } : {}),
      ...(world ? { world } : {}),
      ...(source ? { source: expandSource(source) } : {}),
      ...(note ? { note } : {}),
    });
  }
  return out;
}

const norm = (s: string) => s.trim().toLowerCase();

/** Recipe uses by card name (lowercase). Every variant of a card shares its name's recipes. */
export function recipeIndex(uses: TcRecipeUse[]): Map<string, TcRecipeUse[]> {
  const m = new Map<string, TcRecipeUse[]>();
  for (const u of uses) {
    const k = norm(u.card);
    m.set(k, [...(m.get(k) ?? []), u]);
  }
  for (const l of m.values()) l.sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.recipe.localeCompare(b.recipe));
  return m;
}

export interface CraftingSummary {
  recipes: number;
  /** Most one recipe takes (known counts only). */
  most: number;
  /** Cards to craft each recipe once (known counts only). */
  eachOnce: number;
  /** Some recipe's count isn't known. */
  unknown: boolean;
}

export function craftingSummary(uses: TcRecipeUse[]): CraftingSummary {
  const known = uses.filter((u) => u.count !== undefined).map((u) => u.count!);
  return {
    recipes: uses.length,
    most: known.length ? Math.max(...known) : 0,
    eachOnce: known.reduce((a, b) => a + b, 0),
    unknown: known.length < uses.length,
  };
}

/** Plain-English keep/sell note for holding `have` of a card with these recipe uses. */
export function keepAdvice(uses: TcRecipeUse[], have: number): string {
  if (!uses.length) return 'No recipe we know of takes this card. Check its Recipe Usage on Central before selling.';
  const s = craftingSummary(uses);
  if (!s.most) return `Used in ${s.recipes} recipe${s.recipes === 1 ? '' : 's'} (amount not known).`;
  if (have < s.most) return `A recipe takes ${s.most}: you have ${have}, ${s.most - have} short.`;
  if (have === s.most) return `You have exactly what the biggest recipe takes (${s.most}).`;
  if (have < s.eachOnce) return `${have - s.most} more than the biggest recipe takes (${s.most}); ${s.eachOnce} would craft each recipe once.`;
  return `${have - s.eachOnce} more than it takes to craft every recipe once (${s.eachOnce}).`;
}

export function newRecipeUse(card: string, recipe: string, count: number | undefined, kind: string): TcRecipeUse {
  return {
    id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    card: card.trim(), recipe: recipe.trim(), kind: kind || 'Other',
    ...(count !== undefined && count > 0 ? { count } : {}),
  };
}

export const fixRecipeUses = (list: unknown): TcRecipeUse[] =>
  Array.isArray(list)
    ? list.filter((u): u is TcRecipeUse => !!u && typeof (u as TcRecipeUse).card === 'string' && typeof (u as TcRecipeUse).recipe === 'string')
      .map((u) => ({
        id: String(u.id ?? 'r' + Math.random().toString(36).slice(2, 8)),
        card: u.card, recipe: u.recipe, kind: typeof u.kind === 'string' ? u.kind : 'Other',
        ...(Number(u.count) > 0 ? { count: Math.floor(Number(u.count)) } : {}),
        ...(typeof u.note === 'string' && u.note ? { note: u.note } : {}),
      }))
    : [];

/** Recipes read from a Central wiki export: keeps their links, no id (they aren't "yours"). */
export const fixImportedRecipes = (list: unknown): TcRecipeUse[] =>
  Array.isArray(list)
    ? list.filter((u): u is TcRecipeUse => !!u && typeof (u as TcRecipeUse).card === 'string' && typeof (u as TcRecipeUse).recipe === 'string')
      .map((u) => ({
        card: u.card, recipe: u.recipe, kind: typeof u.kind === 'string' ? u.kind : 'Recipe',
        ...(Number(u.count) > 0 ? { count: Math.floor(Number(u.count)) } : {}),
        ...(typeof u.source === 'string' && /^https:\/\//.test(u.source) ? { source: u.source } : {}),
        ...(typeof u.note === 'string' && u.note ? { note: u.note } : {}),
      }))
    : [];

/** Merge recipe lists; a later list replaces an earlier one's entry for the same card and recipe. */
export function mergeRecipes(...lists: TcRecipeUse[][]): TcRecipeUse[] {
  const m = new Map<string, TcRecipeUse>();
  for (const l of lists) for (const u of l) m.set(norm(u.card) + '|' + norm(u.recipe), u);
  return [...m.values()];
}
