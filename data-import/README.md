# Central wiki exports

Put Wizard101 Central wiki `Special:Export` files (`.xml`) here to build their crafting recipes into the
app for everyone:

1. Get a `Special:Export` file of recipe pages. Central's own export page is blocked by its firewall,
   so don't try it there.
2. Upload the `.xml` file(s) to this folder (on GitHub: Add file > Upload files).
3. Run `npx tsx scripts/central_recipes.ts data-import/*.xml`, then
   `python3 scripts/gen_tc_recipes.py --fetch <cache.json>` (or a cache made earlier).
