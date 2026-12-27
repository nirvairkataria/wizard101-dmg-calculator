# Data imports

## Wizard404 recipes (every crafting recipe's ingredients)

[Wizard404](https://wizard404.com) reads Wizard101's game files and has a public API. Its bot check blocks
requests from cloud servers, so the download runs on your own PC:

0. Get an API key from Wizard404 (look for an API key page on wizard404.com, or the Authorize button on
   https://wizard404.com/api/v1/docs). Wizard404 blocks plain scripts without one.
1. Open PowerShell in the repo folder (in File Explorer, click the address bar, type `powershell`, press Enter).
2. Run these in that window. The first asks for your key; it's kept only in that window and sent only
   to wizard404.com:

   ```
   $env:W404_API_KEY = Read-Host 'Wizard404 API key'
   powershell -ExecutionPolicy Bypass -File .\scripts\w404\Get-W404Recipes.ps1
   ```

   It takes about 4 and a half hours (50 requests a minute, under Wizard404's limit), so leave it running,
   e.g. overnight. You can stop it any time and run it again: it carries on where it stopped.
3. It writes `data-import/w404_recipes.jsonl` (a few MB). Commit and push it, or upload it here on GitHub
   (Add file > Upload files).
4. `python3 scripts/gen_tc_recipes.py <fandom cache.json>` builds it into `src/data/tcRecipes.ts`.

### Or in your browser (no key needed)

`scripts/w404/browser-download.js` does the same download from a wizard404.com tab, which passes the bot
check: open https://wizard404.com, press F12, open Console, paste the whole file, press Enter. A box in the
corner shows progress (same pace, about 4.5 hours). Leave the tab open; if it stops, paste it again and it
carries on. It saves `w404_recipes.jsonl` to your Downloads when done: move it here and push or upload it.

## Central wiki exports

`scripts/central_recipes.ts` reads MediaWiki `Special:Export` files of Wizard101 Central recipe pages put
here. Central's own export page is blocked by its firewall, so this is only for an export you got some
other way.
