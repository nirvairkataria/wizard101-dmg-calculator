/*
 * Turn Wizard101 Central wiki Special:Export files into scripts/tc_recipes_central.json, which
 * scripts/gen_tc_recipes.py builds into the app's recipe list for everyone.
 *
 * Usage: npx tsx scripts/central_recipes.ts data-import/*.xml
 *        python3 scripts/gen_tc_recipes.py <fandom cache.json>
 */
import { readFileSync, writeFileSync } from 'fs';
import { parseCentralExport } from '../src/engine/centralImport';
import { buildCatalog } from '../src/engine/treasureCards';
import { mergeRecipes } from '../src/engine/tcRecipes';
import { TREASURE_CARDS } from '../src/data/treasureCards';
import { SPELLS } from '../src/data/spells';
import { BUFFS } from '../src/data/buffs';

const names = new Set(buildCatalog(TREASURE_CARDS, SPELLS, BUFFS).flatMap((c) => [c.name.toLowerCase(), `${c.name} (${c.variant})`.toLowerCase()]));
let uses: ReturnType<typeof parseCentralExport>['uses'] = [];
for (const f of process.argv.slice(2)) {
  const r = parseCentralExport(readFileSync(f, 'utf8'), (n) => names.has(n.toLowerCase()));
  console.log(`${f}: ${r.pages} pages, ${r.recipePages} recipe pages, read ${r.parsed}, ${r.uses.length} Treasure Card uses`);
  uses = mergeRecipes(uses, r.uses) as typeof uses;
}
const out = uses.map((u) => ({ card: u.card, recipe: u.recipe, count: u.count ?? null, kind: u.kind, source: u.source, ...(u.note ? { note: u.note } : {}) }))
  .sort((a, b) => a.card.localeCompare(b.card) || a.recipe.localeCompare(b.recipe));
writeFileSync(new URL('./tc_recipes_central.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(`${out.length} uses of ${new Set(out.map((u) => u.card.toLowerCase())).size} cards -> scripts/tc_recipes_central.json`);
