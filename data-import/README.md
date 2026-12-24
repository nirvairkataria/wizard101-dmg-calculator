# Central wiki exports

Put Wizard101 Central wiki `Special:Export` files (`.xml`) here to build their crafting recipes into the
app for everyone:

1. On https://wiki.wizard101central.com/wiki/Special:Export, add the category `Recipes` (or smaller recipe
   categories one at a time), untick "Include templates", tick "Save as file", and export.
2. Upload the `.xml` file(s) to this folder (on GitHub: Add file > Upload files).
3. Run `npx tsx scripts/central_recipes.ts data-import/*.xml`, then
   `python3 scripts/gen_tc_recipes.py --fetch <cache.json>` (or a cache made earlier).
