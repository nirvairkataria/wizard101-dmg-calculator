# Handoff: Wizard101 Damage Calculator

This file is for the next coding agent (or person) working on this repo. It covers what the app is, how
it's built, where every piece of data comes from, how to deploy it, what the owner expects, and what's
unfinished. Read it before changing anything. Then read `README.md` (user-facing features) and
`docs/MECHANICS.md` (the combat rules the engine uses).

Last updated: 2026-12-30, at commit `92ccbf0` ("Phone layout across the app").

---

## 1. TL;DR

* **What it is.** An unofficial, fan-made web app for Wizard101 players.
  * It started as a damage/healing calculator.
  * It grew into a toolkit: player stats per character, a deck builder with draw odds, a pet tracker, a
    gear tracker with a 46,000-piece gear database, a Treasure Card tracker that shows which crafting
    recipes take each card, and backup with Google Drive sync.
* **Stack.**
  * Vite 8, React 19, TypeScript 7 (strict, `noUnusedLocals`, `noUnusedParameters`), Vitest 5.
  * No UI library, no router and no CSS framework; one hand-written stylesheet (`src/styles.css`).
* **Where data lives.** Everything stays in the user's browser (`localStorage`). There is no backend.
  Optional sync writes one JSON file to the user's own Google Drive app-data folder.
* **Live site:** https://nirvairkataria.github.io/wizard101-dmg-calculator/
* **Repo:** https://github.com/nirvairkataria/wizard101-dmg-calculator (public).
  * The **default branch is `claude/damage-calculator-mvp`**, and all work goes there. There is no `main`.
  * The `gh-pages` branch holds the built site only. Each deploy force-pushes it (section 9).
* **State of things.** 157 tests pass, `tsc -b` is clean, and the site is deployed and current. There are
  no uncommitted changes.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # vitest run (157 tests)
npm run build      # tsc -b && vite build -> dist/
```

---

## 2. Working with the owner

The owner is a Wizard101 player who uses the app themselves. They communicate casually, often from a
phone, and they test on the live site, not locally. Things that have worked well:

* **Push and deploy every visible change.**
  * Commit, push to `claude/damage-calculator-mvp`, rebuild and redeploy `gh-pages`, and tell them it's live.
  * Their local clone is on Windows (PowerShell), so tell them to `git pull` after you push.
* **Plain language in the UI.**
  * Interface text is written for players, not developers.
  * Short sentences and game vocabulary: "Treasure Card", "Shared Bank", "Backpack", "school", "pips", "blade", "trap".
  * No jargon like "persisted", "hydrate", "payload".
  * Look at existing hint text (`className="hint"`) and copy its tone.
* **Explain what you changed and what you couldn't verify.** Be explicit about assumptions. The owner
  appreciates being told when something is a guess (for example, the Wizard404 recipe URL pattern, section 8.4).
* **Credit sources.**
  * Every dataset is credited in the README and in the footer of its tab.
  * The owner has said they'll take a dataset down if its author asks. Keep that stance.
* **Mobile matters.** The owner uses the site on a phone. Check a 390 px wide viewport (iPhone 13) as well
  as desktop after layout changes (section 10.3).
* **Don't break saved data.** Users have real data in `localStorage`. Every persisted shape goes through
  a sanitizing loader. Never rename a key or field without a migration (section 5.4).
* **Boundaries the owner agreed to** (section 11):
  * Don't scrape the Wizard101 Central wiki. It's behind Cloudflare, and its export page is blocked even
    for the owner's own browser.
  * Don't datamine game files yourself.
  * Don't use bot or cheat projects as sources.

Open question to the owner, not yet answered: after the phone layout fix, does searching "sunbird" in the
Treasure Cards tab work on their phone? Before that fix, the search box collapsed to an empty square on
phones, so they couldn't see it.

---

## 3. Repository map

```
.
├── HANDOFF.md                 ← this file
├── README.md                  ← user-facing feature list, data credits, dev commands
├── docs/MECHANICS.md          ← every combat rule the engine uses, with confidence levels
├── .env                       ← VITE_GOOGLE_CLIENT_ID (public OAuth client ID; committed on purpose)
├── index.html                 ← Vite entry; has the mobile viewport meta tag
├── vite.config.ts             ← base: './', vitest environment: 'node'
├── tsconfig.json              ← strict, noUnusedLocals, noUnusedParameters
├── public/icons/              ← 30 bundled PNG icons (schools, stat icons, buff types)
├── data-import/
│   ├── README.md              ← how to refresh the Wizard404 recipe download
│   └── w404_recipes.jsonl     ← 13,388 crafting recipes with ingredients (5 MB), source of tcRecipes.ts
├── scripts/                   ← data generators (Python 3, run with `python3 -I`), plus their hand-made inputs
│   ├── gen_tc_db.py           ← builds src/data/treasureCards.ts
│   ├── gen_tc_recipes.py      ← builds src/data/tcRecipes.ts
│   ├── gen_gear_db.py         ← builds src/data/gearDb.ts
│   ├── central_recipes.ts     ← optional: Central wiki XML export → scripts/tc_recipes_central.json
│   ├── tc_extra.json          ← hand-added Treasure Cards that no creature drops (pack/vendor/old cards)
│   ├── tc_schools.json        ← school of each card the spell list doesn't know (indent=0, sorted keys!)
│   ├── tc_recipes_extra.json  ← hand-checked guide recipes (only kept if Wizard404 lacks the recipe)
│   └── w404/
│       ├── browser-download.js   ← paste into a wizard404.com tab's console: downloads all recipes
│       └── Get-W404Recipes.ps1   ← same download from PowerShell (needs a Wizard404 API key)
└── src/
    ├── main.tsx               ← <StrictMode><StoreProvider><App/>
    ├── App.tsx                ← header, tab bar, lazy-loaded tabs (Pets, Gear, Treasure Cards)
    ├── styles.css             ← the only stylesheet (~700 lines); phone rules at the bottom
    ├── engine/                ← pure logic, no React. Almost everything here has a *.test.ts
    ├── data/                  ← static data (hand-written and generated)
    ├── state/                 ← three reducers + React context providers
    ├── sync/                  ← full backup, Google Drive sync
    ├── components/            ← UI, one folder per big tab (pets/, gear/, tc/)
    └── util/files.ts          ← download/upload helpers
```

### 3.1 `src/engine/` (pure functions, unit tested)

| File | What it does |
|---|---|
| `types.ts` | Core types: `School`, `BuffDef`, `BuffInstance`, `SpellDef`, `Hit`, `OverTime`, `GambitDef`, `PlayerStats`, `EnemyStats`, `Foe`, `Settings`, `TrackedEffect`, `SpellPreset`, `BuffPreset` … |
| `calc.ts` | The damage engine. `resolveCast` (one target), `resolveTargets` (AoE/multi-target), `nextRound` (DoT/HoT ticks, aura countdown), reconcile helpers (`applyReconcile`, `previewReconcile`, `setCastDamage`), `BattleState`, `emptyBattle`, `fmt` |
| `stacking.ts` | Which copies of a buff stack (source groups, `tcSameAsDeck`), school matching, FIFO/LIFO read order |
| `crit.ts` | PvE crit chance/multiplier from crit rating vs block rating (formulas in MECHANICS.md) |
| `gambit.ts` | Gambits: count HoTs/shields/charms on a side, threshold or per-item scaling, apply the payout |
| `defaults.ts` | `defaultSettings`, `defaultEnemy`, default player stats |
| `deck.ts` | Deck loadouts (main / item / tc piles), limits check, share codes, live copy tracking (`spend`, `copiesLeft`) |
| `draws.ts` | Hypergeometric draw odds: opening hand of 7, refills, Treasure Card draws |
| `characters.ts` | Saved wizards, accounts, Shared Bank reachability (`reachableBy`) |
| `pets.ts` | Pet model, ages/talent slots, places, filters (talents all/any), sorting, `fixPetData`, `mergePetData` |
| `gear.ts` | Gear model, slots, places (incl. Gear Vault, On House), stats, filters, `fixGearData`, `mergeGearData` |
| `gearDb.ts` | Decodes the compact `GEAR_DB` string into searchable gear |
| `folders.ts` | Tag-like folders shared by Pets and Gear (an item can be in several) |
| `treasureCards.ts` | Treasure Card catalog (`buildCatalog` merges generated rows + spell list + custom cards), holdings, paste-list parser |
| `garden.ts` | Gardening: stages (`STAGE_INFO`, `nextStage`), plant catalog (`buildPlantCatalog` lays the user's plants and details over the generated list), `addPlants` (joins same plant + stage + house), `movePlants` (all or some to another stage), `fixGarden`, `fixPlantDefs` |
| `tcRecipes.ts` | Recipe rows → `TcRecipeUse[]`, `recipeIndex`, `craftingSummary`, `keepAdvice`, `mergeRecipes`; expands `w404:<id>` sources to `https://wizard404.com/recipes/<id>` |
| `centralImport.ts` | Parses a MediaWiki export (XML) of Central recipe pages into recipe uses |

### 3.2 `src/data/`

| File | Kind | Notes |
|---|---|---|
| `spells.ts` | hand-written | ~388 spells through rank 11 with variants; base damage, DoT, heal, HoT, drain, AoE flags, gambits (e.g. Thundering Jinn) |
| `buffs.ts` | hand-written | Blades, traps, shields, weaknesses, globals, Star school auras, heal modifiers |
| `sources.ts` | hand-written | Buff sources (Deck, Treasure Card, Item Card, Pet Card, Pet May Cast, Enchanted …), which decide stacking |
| `spellPresets.ts` | hand-written | ~30 built-in "spell puts on several buffs at once" presets (Threefold Fever, Anubis' Bite …) |
| `cards.ts` | hand-written | Card-type helpers for the deck builder (type icons, card faces) |
| `customBuff.ts` | logic | Guesses the buff type from a typed name ("… blade" → blade) |
| `centralParser.ts` | logic | Parses a creature infobox pasted from Wizard101 Central into enemy stats |
| `icons.ts`, `schools.ts` | hand-written | Icon keys → `public/icons/*.png`; school colours/labels |
| `petTalents.ts`, `petTalentList.ts` | hand-written from a dataset | 458 combat + 107 derby talents with rarity; stat-based talent formulas |
| `petTypes.ts`, `petTypeList.ts` | from wiz-hatch | ~1,390 pet types |
| `treasureCards.ts` | **generated** by `scripts/gen_tc_db.py` | 709 cards/variants, pipe-separated rows in one string |
| `tcRecipes.ts` | **generated** by `scripts/gen_tc_recipes.py` | 3,319 recipe uses across 323 cards, ~240 KB |
| `plants.ts` | **generated** by `scripts/gen_plants.py` | 100 plants: name, drop count, soil size, rank, likes, note, source |
| `gearDb.ts` | **generated** by `scripts/gen_gear_db.py` | ~46,000 gear pieces, ~2.5 MB, compact encoding |

**Never edit the generated files by hand.** Change the script or its JSON inputs, then rerun it.

The big data files are imported only by lazily loaded tabs (`React.lazy` in `App.tsx`), so they don't
weigh down the calculator's first load.

### 3.3 `src/state/`

| File | localStorage key | Holds |
|---|---|---|
| `store.tsx` | `w101-dmg-calc:v1` | `AppState`: player stats, characters, foes, battle, settings, custom spells, saved enemies, buff/spell presets, decks, Treasure Card inventory/custom cards/custom and imported recipes, gardens (per character) and your own plant details |
| `pets.tsx` | `w101-pets:v1` | `PetData`: pets, folders, custom talents, talent notes, custom types, remembered item cards per type |
| `gear.tsx` | `w101-gear:v1` | `GearData`: gear items, folders |

Other keys: `w101-tab` (open tab), `w101-pet-folder` and `w101-gear-folder` (open folder view), and
`w101-sync` (Drive sync settings: client ID override, sync memo, auto flag). `src/sync/backup.ts` has
`STORE_KEYS`, which lists the three data stores.

### 3.4 `src/components/`

* **Calculator tab:**
  * `CalculatorPage` lays the tab out.
  * `Tracker` is the round bar: Round N, damage dealt, healing, HP bars, and the Next round / Undo / New fight buttons. It is sticky.
  * `BuffBoard` holds buffs on you and on the enemy, presets, **+ Add several** (mass add) and the spell-preset search.
  * `Effects` lists DoTs/HoTs. `EnemyPanel` and `Foes` handle the target and multiple enemies. `CentralPaste` reads a pasted infobox.
  * `SpellPanel` is the spell picker and draft editor, with `GambitEditor` for gambits.
  * `Results` shows the result and breakdown. `ConfirmDamage` is the popup for ranged spells. `Reconcile` corrects past casts.
  * `DeckInUse` shows the deck in use under the calculator, and `DeckStats` the draw odds.
* **Player stats tab:** `PlayerStatsPanel` and `Characters` (the character list plus the `CharacterSwitch` "Playing as" control in the header).
* **Settings & backup tab:** `SettingsPanel` (rules toggles) and `BackupPanel` (full backup file, Google Drive sync, and the `SyncBadge` in the header).
* **Deck builder tab:** `DeckPage` and `CardFace`.
* **Pets tab:** `pets/PetsPage` (table, filters, bulk actions), `pets/PetEditor` (modal), `pets/TalentGuide`, `pets/Folders`, `pets/petBits`.
* **Gear tab:** `gear/GearPage` and `gear/GearEditor` (modal). The editor's search runs over `GEAR_DB`.
* **Treasure Cards tab:** `tc/TreasureCardsPage`, a single file containing the search/add box, custom card form, paste list, recipe import, table, recipe panel and keep/sell advice.
* **Gardening tab:** `garden/GardenPage`: add row (count, stage, house, plant search), stage guide, table, plant details and the details form.
* **Shared pieces:**
  * `SearchSelect` is the searchable dropdown used everywhere. It closes on a mousedown outside itself, and takes `leadOptions`, `extraOptions`, `renderOption` and `limit`.
  * `Icon` renders a bundled PNG, with a glyph fallback.
  * `FolderBar` is the folder tabs strip, shared by Pets and Gear.
  * `common.tsx` holds small inputs (number fields etc.).

---

## 4. The calculator engine (short version)

`docs/MECHANICS.md` is the authoritative description. The short version:

* **Damage pipeline, per hit:**
  1. Base damage + enchant + flat damage
  2. Blades and weaknesses on you, one at a time, for the hit's school
  3. Aura (pierce auras add pierce instead)
  4. Global
  5. Your damage %
  6. Crit
  7. Traps and shields on the target. **Pierce is used up shield by shield**, and leftover pierce reduces resist.
  8. Enemy "damage taken" aura (Attenuate)
  9. Resist minus leftover pierce
  10. Boost
  11. Absorbs

  By default it truncates after each multiplier; a setting turns this off.
* **Stacking.**
  * Copies of the same buff from the same *source* don't stack in one hit. The extra copy waits for the next hit.
  * The source (Deck, TC, Item Card, Pet …) is chosen per buff. `tcSameAsDeck` makes Treasure Cards count as Deck.
* **Read order.** Charms and wards are read FIFO or LIFO (settings). The UI lists them "newest first".
* **Crit (PvE):**

  ```
  chance     = 3·L·crit / (3·crit + block),  L = min(level/100, 1)
  multiplier = 2 − 3·block / (crit + 3·block)
  ```

  The constant 3 is a setting. Manual values can override it (for PvP).
* **Battle state** (`BattleState` in `calc.ts`):
  * the round, buffs on your bubble, each foe's bubble (keyed by foe uid), aura, global and enemy aura;
  * tracked DoTs/HoTs, the log, cast records (used by Reconcile), and damage dealt and healing done;
  * deck live tracking (`deckUsed`, `deckHand`).
* **Undo.** `AppState.history` is a stack of `BattleState` snapshots. `withSnapshot` in `store.tsx` pushes
  one. History isn't persisted.
* **Several enemies.** `foes[]` plus `battle.focus`. AoE spells hit every foe not in `aoeSkip`. Blades are
  used once per cast, and each foe's own traps and shields apply to its own hit.
* **Not modeled** (MECHANICS.md lists them): PvP curves, accuracy, shadow pips, side effects (self-damage,
  steal charm), gambit payouts other than damage, and per-target AoE differences.

When you change engine behaviour:

* update `docs/MECHANICS.md` (including the confidence column);
* add a test in `src/engine/*.test.ts`;
* if a default changes in a way saved settings should pick up, bump `DATA_VERSION` in `store.tsx` and
  handle it in `load()`.

---

## 5. State, persistence and data safety

### 5.1 Main store (`src/state/store.tsx`)

* **Mechanics.**
  * `useReducer(reducer, undefined, load)`.
  * A `useEffect` writes everything except `history` to `localStorage['w101-dmg-calc:v1']` with `version: DATA_VERSION` (currently 2).
* **`load()` is defensive.**
  * It starts from a full default `AppState`, then copies in saved fields one by one.
  * Each field is sanitized (`fixFoe`, `fixLoadout`, `fixHoldings`, `fixRecipeUses`, `fixImportedRecipes` …).
  * It migrates old shapes. For example, old saves had a single `enemy` and no `foes`.
* **Active character.** `player` is a working copy of the active character's stats. `selectCharacter` swaps it.
* **Actions.** The full `Action` union is in `store.tsx`. Notable ones:
  * `addBuffs` and `addEffects` add many things as one Undo step.
  * `castConfirmed` applies a cast plus the damage seen in game.
  * `spendCard`, `deckDraw`, `deckPlay` and `refillDeck` do live deck tracking.
  * `tcAdd`, `tcSet`, `saveCustomTc`, `addTcRecipe`, `importTcRecipes` and `clearImportedTcRecipes` belong to the Treasure Cards tab.

### 5.2 Pets and Gear stores

* **Shape.** Same pattern as the main store: `loadPets()`/`loadGear()` → `fixPetData`/`fixGearData` → reducer →
  `useEffect` save.
* **Backups.** Each tab has its own "Backup & export" (.json backup, .csv table) with merge-on-load
  (`mergePetData`, `mergeGearData`).
* **Providers.** Each store mounts with its tab (`PetStoreProvider`, `GearStoreProvider`), but the data is plain
  localStorage, so the full backup can read it without the providers.

### 5.3 Full backup and Google Drive sync (`src/sync/`)

* **Full backup.**
  * `collectBackup()` reads the three `STORE_KEYS` into one `FullBackup` JSON.
  * `restoreBackup()` writes them back. The page reloads after a restore.
* **Drive sync.**
  * `drive.ts` loads Google Identity Services and uses the `drive.appdata` scope (a hidden app folder).
  * It reads and writes one file, `w101-calculator-backup.json`.
* **Sync loop.**
  * `SyncProvider.tsx` uploads a few seconds after a change and checks for newer data when the page regains focus.
  * `planSync()` decides between nothing, upload, download and conflict.
  * A conflict asks the user which copy to keep.
* **Blank-browser check.** `isBlank()` stops a fresh, empty browser from overwriting a real backup.
  **If you add a new persisted list to `AppState`, add its key to the list in `isBlank()`.**
* **Client ID.**
  * It comes from `VITE_GOOGLE_CLIENT_ID` (in `.env`, built into the site) or a user-pasted override.
  * It only works from origins authorized in the owner's Google Cloud project: `https://nirvairkataria.github.io`.
    Ask the owner to add `http://localhost:5173` if you need sync in dev.
  * Google signs the page out on close, so users click "Sync with Drive" once per visit.

### 5.4 Checklist: adding a new persisted field

1. Add it to the state interface (`AppState`, `PetData` or `GearData`).
2. Give it a default in `load()`'s `base` (or `emptyPetData` / `emptyGearData`).
3. Sanitize it when loading (`fixX` function). Assume old saves don't have it and that a hand-edited backup may hold garbage.
4. Add reducer actions.
5. If it's user content, add it to `isBlank()` in `src/sync/backup.ts` and, if useful, to `summarize()`.
6. Add tests. The vitest environment is `node` with **no localStorage**, so test pure functions (`fixX`, the
   reducer) rather than the providers.

---

## 6. The tabs, feature by feature

`README.md` describes each feature from the user's side in detail. These notes are for developers.

* **Damage calculator.**
  * Search buffs, add them in cast order with a source, and pick a spell (or a custom one).
  * The result shows min/avg/max and crit, with a step-by-step breakdown.
  * **Cast** uses up buffs and starts DoTs/HoTs. **Next round** ticks them. **Reconcile** fixes past casts.
  * Ranged spells can ask what the game actually showed (`ConfirmDamage`). The **Deck in use** box counts copies.
* **Player stats.**
  * Per-school damage, flat damage, crit, block and pierce, plus healing in/out and max health.
  * Each character has its own stats, school and account. Characters on the same account share a Shared Bank.
* **Settings & backup.** Rules toggles (`Settings` in `types.ts`), the full backup file and Drive sync.
* **Deck builder.**
  * Loadouts with limits (size 64, max copies 4, max school copies 6, Treasure Card slots 40 by default).
  * Three piles: main deck, item cards and Treasure Cards.
  * Share codes (`toShareCode`/`fromShareCode`) and draw odds.
* **Pets.**
  * Pet tracker: talents (all/any filter), item cards remembered per pet type, locations, folders as tags,
    bulk moves and CSV export.
  * Talent values come from community formulas: for example, Pain-Giver = (2·Str + 2·Will + Power) / 200.
* **Gear.**
  * The same structure as Pets for gear.
  * "Find it in the gear list" searches `GEAR_DB` and fills in slot, school, level, stats and sockets.
  * Level-scaling gear has one entry per tier.
* **Treasure Cards.**
  * Per-character card counts and paste-a-list ("Colossal x5", "3 Feint").
  * Custom cards, a school filter, and a "Used in crafting" filter.
  * A crafting panel per card shows the 25 biggest recipes, then "Show all", with keep/sell advice such as
    "A recipe takes 20: you have 3, 17 short."
  * Each card has a "Central ↗" link to its Recipe Usage section on the Central wiki, and each recipe has a
    "source" link (Wizard404, or a guide page).
  * Exact variant matching: "Fire Elf (Tier 2b)" doesn't count recipes that take plain "Fire Elf". See `usesOf` in `TreasureCardsPage.tsx`.
  * Users can add recipes they know (`customTcRecipes`) or import a Central XML export (`importedTcRecipes`).

* **Gardening.**
  * Per character: `gardens[characterId]` is a list of rows `{ type, count, stage, house, note, since }`. `since` is when the row reached its stage.
  * Stages: Seedling → Young → Mature → Elder, plus Wilting (tended → Young) and Dead (no automatic next stage).
  * `customPlants` holds the user's own plants and details added to listed plants (matched by name, case-insensitive).
  * Growth times and full likes aren't known for most plants (section 7.8), so the UI links each plant to a Central search.
  * **Visits.** Plants only advance when the owner visits the area they're planted in, and the next stage's timer starts at that
    visit (official forum threads; one poster disagreed). So `since` is "the visit that started this stage", and `plantTimer`
    gives ready / growing / midway / tend / unknown / done. `visitPlan` groups rows by house (soonest first), and `visitHouse`
    (the **I visited** button, action `gardenVisit`) moves ready rows to the next stage with `since = now` and marks halfway visits.
  * **Times.** `PlantDef.times` are hours per stage *with all likes*. `likesFactor` = 1.8 / (1 + 0.8 × likesInPlace / totalLikes),
    from Central's "all likes ≈ 80% faster" (quoted on the forums). The even split per like is an assumption. Stages over 96 h
    (`MIDWAY_AFTER_HOURS`) get a halfway visit (the exact cutoff isn't known).

---

## 7. Data pipelines (how to regenerate each dataset)

Run Python scripts with `python3 -I` (isolated mode). Downloaded inputs are untrusted data: keep them in
their own folder outside the repo, and pass their paths as arguments.

### 7.1 Treasure Card list: `src/data/treasureCards.ts`

* **Source.**
  * Every Treasure Card on creature drop lists of the Wizard101 Central wiki, as cached in
    https://github.com/Cochonnes/wizard101-companion (`templates/boss_wiki.db` and `wikitext_cache/*.txt`).
  * Plus `scripts/tc_extra.json`: cards no creature drops, i.e. older Fandom-wiki cards, pack/Bazaar cards, and 41 cards
    found in Wizard404 recipes, marked `from: "Wizard404 recipes"`.
* **Schools.**
  * Taken from the app's spell/buff data at run time, else from `scripts/tc_schools.json`.
  * `tc_schools.json` is saved with `indent=0, sort_keys=True` to keep diffs small. Keep that format.
  * About 10 cards have no confirmed school and show as "Other", for example the Monstrology summons. There's a test
    cap (`< 40` cards with school `other`) in `treasureCards.test.ts`.
* **Run:**

  ```bash
  git clone --depth 1 https://github.com/Cochonnes/wizard101-companion /some/scratch/dir/comp
  python3 -I scripts/gen_tc_db.py /some/scratch/dir/comp
  ```

* **Row format:** `name|variant|school (blank = from spell list)|drop count|pips|text`.

### 7.2 Crafting recipes: `src/data/tcRecipes.ts`

* **Source:** `data-import/w404_recipes.jsonl`. These are all 13,388 recipes from
  [Wizard404](https://wizard404.com), which reads the game files, downloaded through its public API.
* **JSONL line format:**

  ```json
  {"id":"4611686…","name":"Recipe name","makes":"…","makes_type":"gear","makes_sub":"robe","makes_obj":"…",
   "stations":["Equipment Crafting Station"],"ing":[{"n":"Sunbird","q":6,"t":"spell","o":"Sunbird TC"}, …]}
  ```

  A Treasure Card ingredient has `t: "spell"`, and its `o` (object name) ends in `TC`.
* **What `gen_tc_recipes.py` does:**
  * Groups uses by (card, made item, count) and notes "N versions" when several recipes collapse into one line.
  * Classifies each recipe as Jewel, Treasure Card, Spell, `Gear (Robe|Hat|Boots|Wand|Ring|…)`, Housing, Snack, Reagent or Other.
  * Uses the recipe's own name when "makes" is an internal code such as `Robe-Craft-T10-KR-022`, and gets the gear slot from the code.
  * Keeps a hand-checked guide recipe from `scripts/tc_recipes_extra.json` only if Wizard404 has no recipe with that (loosely normalized) name.
    Only one survives today: Life Trap → Rose Piper.
  * Without the W404 file, it falls back to the Fandom wiki (`--fetch cache.json`).
* **Run:** `python3 -I scripts/gen_tc_recipes.py` (no arguments needed).
* **Row format:** `card|recipe|count|kind|world|source|note`. A source `w404:<id>` is expanded at run time by
  `src/engine/tcRecipes.ts` to `https://wizard404.com/recipes/<id>`.
* **Headline numbers:**
  * 3,370 Treasure Card uses, 3,318 lines after grouping, plus 1 guide recipe = 3,319 uses across 323 cards.
  * Azoth is in 409 recipes (up to 625 in one). Sunbird is in 41 recipes (up to 20, Ring of Desert Blazes).
* **Refreshing after a game update.** Follow `data-import/README.md`.
  * The owner runs `scripts/w404/browser-download.js` in a wizard404.com tab: F12, Console, paste.
  * It paces at 50 requests a minute, takes about 4.5 hours, and resumes after a reload or shutdown (IndexedDB `w101calc-recipes`).
  * It ends by downloading `w404_recipes.jsonl`. Before a fresh run, click "Delete saved progress" in its box.
  * Then commit the new JSONL and rerun the generator.

### 7.3 Gear database: `src/data/gearDb.ts`

* **Source:** https://github.com/MarsGetsGitty/wisewiz101 (`web/public/data/gear_database.json`), which
  extracts gear from the game files.
* **Conversion:** percentage stats shown = raw − 99; flat stats shown = raw + 1. This is documented in that repo.
* **License:** that repo has **no license**. The owner chose to include it and will remove it if the author asks.
  Keep the credit in the README and the Gear tab.
* **Run:** `python3 -I scripts/gen_gear_db.py path/to/gear_database.json`.

### 7.4 Pets

* **Talents:** names and rarities from https://github.com/aerubi/Wizard101_Pet_Genetics_Research, a catalog of
  Central's pet ability pages.
* **Pet types:** from https://github.com/pwnedByJT/wiz-hatch (MIT).
* **Stat formulas:** from Ravenwood Academy's Petmaking 101 and https://github.com/AdamElaoud/Gamma (MIT).
* **Item cards:** there is no open dataset of the item cards each pet type gives. The app remembers what users enter, per type.

### 7.5 Spells and buffs

* `src/data/spells.ts` and `src/data/buffs.ts` are hand-maintained.
* Values were cross-checked against public community data, but **not** against Central, which can't be reached.
* Users can edit any value in the UI. Fixes are welcome: Shadow and Mastery spells, and non-Star auras are thin.

### 7.6 Central wiki imports (mostly dormant)

* `scripts/central_recipes.ts` and `src/engine/centralImport.ts` read MediaWiki `Special:Export` XML.
* Central's export page is blocked by its firewall, even for the owner's own browser, so this only exists for an export
  obtained some other way.
* The in-app "Import a recipe file" button uses the same parser.

### 7.8 Plants: `src/data/plants.ts`

* **Source.**
  * Every seed in the `| seeds =` field of creature infoboxes in the wizard101-companion Central cache (90 seeds, with drop counts).
  * Seeds made by crafting recipes in `data-import/w404_recipes.jsonl` (the 10 Moon seeds).
  * `scripts/plants_extra.json`: hand-checked details from Ravenwood guides. Only 3 plants so far: Couch Potatoes (large, 6 likes),
    Trumpet Vine (medium, 8 likes), Key Limes (rank 1, 2 likes).
* **Stage times** in `plants_extra.json` (`times`, `harvest`, `timesSource`) come from Victoria FireHeart's posts on the official
  forums (plant-growth-while-offline and when-do-plants-wilt threads), measured with all likes. The forums open through the
  web-fetch tool, not from the sandbox shell.
* **Gaps.** No reachable source lists every plant's soil size, rank, growth times or likes. Central has them but blocks scripts;
  Fandom has no plant pages; Wizard404 likely has seeds (recipes show `makes_sub: "seed"`) but blocks cloud requests. A browser
  download like the recipe one could fill this in, once the item type and fields for seeds are known.
* **Run:** `python3 -I scripts/gen_plants.py /path/to/wizard101-companion`.

---

## 8. External services: what works and what doesn't

### 8.1 Wizard101 Central wiki (wiki.wizard101central.com)

* **Access.** It's behind Cloudflare. Scripts get challenged, and `Special:Export` is WAF-blocked even in the
  owner's browser.
* **Rule.** **Don't scrape it.** Linking to it is fine, and the app does link to card pages:
  `https://wiki.wizard101central.com/wiki/TreasureCard:<Name>#Recipe_Usage`.
* **Pasting.** Users can paste a creature infobox into the Target panel; `centralParser.ts` parses it.

### 8.2 Wizard101 Fandom wiki (wizard101.fandom.com)

* **Access.**
  * The MediaWiki API works with a descriptive User-Agent, for example `w101-calculator-data/1.0 (fan tool)`.
  * Its search endpoint is challenged.
* **Coverage.** Mostly older worlds (Wizard City → Dragonspyre).
* **Use.** It was used for schools, older cards, and the old recipe data that Wizard404 replaced.

### 8.3 Ravenwood Academy (ravenwoodacademy.com)

* **Access.** The WordPress REST API works (pages 1–3 of the list).
* **Use.** Crafting guides were the source of `tc_recipes_extra.json`. Pet formulas also came from here.

### 8.4 Wizard404 (wizard404.com)

* **API:** `https://wizard404.com/api/v1`.
  * `/items?type=recipe&page=N&per_page=100` returns 13,389 recipes listed (one is missing a preview).
  * `/recipes/{id}/preview` returns ingredients with quantities.
  * Docs are at `/api/v1/docs`.
* **Rate limits:** 60 a minute for detail requests, 120 a minute for lists. The download scripts pace at 50 a minute.
* **robots.txt:** `search=yes, ai-train=no, use=reference`. Use it as a reference source, credit it, and don't hammer it.
* **Cloudflare.**
  * It blocks requests from cloud servers and from plain scripts on the owner's PC (403).
  * The browser script works because it runs inside a real wizard404.com tab.
* **API keys.**
  * They need a Wizard404 account that's 7 days old with a confirmed email.
  * The owner can create one from **Jan 2, 2027**. Then `Get-W404Recipes.ps1` will work (`$env:W404_API_KEY`,
    sent as both `Authorization: Bearer` and `X-API-Key`).
* **Unverified:** the app links recipes as `https://wizard404.com/recipes/<id>` (`W404_RECIPE_URL` in
  `src/engine/tcRecipes.ts`).
  * That pattern is a guess: gear pages are known to be `/gear/<id>`.
  * The owner hasn't confirmed it yet.
  * If it's wrong, change the one constant and redeploy.
* **Possible future source.** Wizard404 has other item types (gear, spells, pets …). The owner asked for
  "an almost Central-like source" for more game data, and Wizard404 is it. Any new download should follow the
  same pattern: on the owner's PC, rate-limited, resumable, saved into `data-import/`, built by a script.

### 8.5 GitHub

* The repo is public.
* Deploys are a force-push of `dist/` to `gh-pages`, which GitHub Pages serves ("Deploy from a branch").
  There is no Actions workflow in the repo; the "pages build and deployment" runs are GitHub's built-in ones.

---

## 9. Build and deploy

* **The build.** `npm run build` runs `tsc -b && vite build` into `dist/`. `base: './'` makes the build work from any sub-path.
* **Deploying.** Push the contents of `dist/` (plus an empty `.nojekyll`) as the only commit on the `gh-pages`
  branch, force-pushed. The working branch's history stays clean.

**Bash:**

```bash
npm run build
rm -rf /tmp/pages && cp -r dist /tmp/pages && touch /tmp/pages/.nojekyll
cd /tmp/pages && git init -q -b gh-pages && git add -A && git commit -q -m "Deploy" \
  && git push -f https://github.com/nirvairkataria/wizard101-dmg-calculator.git gh-pages
```

**PowerShell (the owner's machine):**

```powershell
npm run build
$d = Join-Path $env:TEMP 'w101-pages'; Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue
Copy-Item dist $d -Recurse; New-Item (Join-Path $d '.nojekyll') -ItemType File | Out-Null
Push-Location $d; git init -q -b gh-pages; git add -A; git commit -q -m "Deploy"
git push -f https://github.com/nirvairkataria/wizard101-dmg-calculator.git gh-pages; Pop-Location
```

* **After pushing:**
  * GitHub Pages takes about a minute.
  * The live site is https://nirvairkataria.github.io/wizard101-dmg-calculator/.
  * Phones may show a cached copy: close the tab and reopen it, or press Ctrl+F5 on desktop.
  * Previous deploys were committed with the same author as the repo's other commits. Keep the git identity consistent.
* **Commit style.**
  * A short imperative subject, often prefixed with the area ("Treasure Cards: …", "Pets: …").
  * Then a body of `-` bullets that explain the user-visible change.
  * No AI model names in commits or code.

---

## 10. Testing and verification

### 10.1 Unit tests

* `npm test` runs 157 tests. The vitest environment is `node`: no DOM, no localStorage.
* **Coverage:**
  * the engine: calc, auras, crit, multi-target, gambits via calc, deck, draws, pets, gear, gearDb, treasureCards, tcRecipes, centralImport;
  * data parsers: centralParser, customBuff, spells;
  * state: characters, massAdd, deckLive;
  * backup;
  * the ranged component logic.
* **Tests that pin data numbers** and will need updating when data is regenerated:
  * `src/engine/tcRecipes.test.ts`: Sunbird's biggest recipe is Ring of Desert Blazes ×20; Embermuse Robe ×6 is `Gear (Robe)`;
    Versatile Hat of the Haze takes 5 Vampire; there are more than 3,000 uses across more than 300 cards; no `-Craft-` internal names.
  * `src/engine/treasureCards.test.ts`: specific cards, variants and schools; fewer than 40 cards with school `other`.
  * `src/engine/gearDb.test.ts`: specific gear pieces.

### 10.2 Type check

`npx tsc -b`. `noUnusedLocals` and `noUnusedParameters` are on. Prefix a deliberately unused binding with `_`
and `void` it, as `store.tsx` does with `history`.

### 10.3 Browser checks

The repo has no e2e suite. Changes have been checked with ad-hoc Playwright scripts against `npx vite`:

* **Desktop:** a 1300×900 viewport.
* **Phone:** `devices['iPhone 13']` (390 px wide). Check that `document.documentElement.scrollWidth === 390`
  (nothing sticks out sideways) on every tab.
* **Mocking the tab.** Set `localStorage['w101-tab']` to `calc|stats|settings|deck|pets|gear|tc`, then reload,
  to open a tab directly.
* **Closing dropdowns.** `SearchSelect` closes on a mousedown outside it, so click an empty spot to close one.
* **Errors.** Listen for `pageerror` and console errors. There should be none.

### 10.4 Phone layout

* All phone rules are in one `@media (max-width: 640px)` block at the end of `src/styles.css`. Smaller breakpoints
  above it handle the calculator grid (1050 px) and the deck grid (800 px).
* **On phones:**
  * the tabs scroll sideways in one row, and `App.tsx` scrolls the open tab into view;
  * search boxes take a full line;
  * wide `.stats-table`s scroll inside their card with the first column pinned;
  * Treasure Card rows become small grid cards;
  * the sticky round bar is a thin strip.
* **Watch out for `.grow`.** It is defined twice in `styles.css`, and the later rule wins: `flex: 1 1 220px; min-width: 0`.
  A `min-width: 0` with `flex-basis: 0` once let the Treasure Card search box shrink to nothing on phones. If you add
  a search box next to buttons, give it a real flex-basis.

---

## 11. Boundaries, licensing and ethics

* **Unofficial.** Not affiliated with KingsIsle. The footer says so; keep it.
* **No card art.** None is bundled. Icons are small PNGs in `public/icons/`.
* **Don't datamine Wizard101's game files** (KingsIsle ToS). Data from projects that already extracted it
  (wisewiz101, Wizard404) is used with credit, and the owner will remove any of it on the author's request.
* **Don't use bot or cheat repos as sources** (for example Deimos and its bridges). Several Wizard101 GitHub projects
  are automation tools. Check before borrowing data or code.
* **Don't scrape Central** (section 8.1). Respect Wizard404's rate limits and its `ai-train=no` (section 8.4).
* **User privacy.**
  * All data is local.
  * Drive sync uses the narrow `drive.appdata` scope: it can't see the user's other files.
  * Never add analytics or send user data anywhere.

---

## 12. Known issues, open questions and ideas

### Open or unverified

1. **Wizard404 recipe link pattern** `https://wizard404.com/recipes/<id>` is unconfirmed (section 8.4).
2. **Phone search fix** isn't confirmed by the owner on a real phone yet (section 2).
3. **About 10 Treasure Cards** added from Wizard404 recipes have no confirmed school ("Other"): Brown Spider,
   Golem: Taunt, Leafstorm, Plague Ninja Pig, Red Ghost, Unbalance, and the Monstrology summons (Corrupted Earth Spirit,
   Crying Sky Revenant, Eye Robot, Gulag Guard, Zarathax). Fix them in `scripts/tc_extra.json`, then rerun `gen_tc_db.py`.
4. **Count mismatch.** The Treasure Cards intro says "3315 recipe uses", while the generator reports 3,319. The UI count
   is after `mergeRecipes` de-duplicates, so both are "right", but if the owner asks, that's why.
5. **Spell values** may have drifted from the game (section 7.5). `docs/MECHANICS.md` marks the uncertain rules.

### Ideas the owner has shown interest in, or that follow naturally

* **Pull more game data from Wizard404** the same way as recipes (owner's PC, resumable, credited):
  * spells with real values, to fix drift in `spells.ts`;
  * pet item cards per pet type (currently entered by hand);
  * which recipes make each gear piece.
* **The PowerShell download** once the owner has a Wizard404 API key (from Jan 2, 2027). It's simpler to rerun than the browser script.
* **Not modeled yet:** PvP crit and resist curves, accuracy, shadow pips, and gambit payouts other than damage.
* **A desktop app.** `base: './'` was chosen so the build can be wrapped with Tauri or Electron later.
* **More phone polish.**
  * The Pets and Gear tables still scroll sideways on phones; a card layout like the Treasure Cards tab's could help.
  * Very long hint paragraphs could collapse behind a "?" on small screens.

---

## 13. History (condensed from `git log`)

1. **The MVP calculator.** Spells, buffs, sources and stacking, crit, the result breakdown, and saved stats.
2. **The spell library.** Expanded to about 388 cards. Custom buffs by typed name, buff presets, Star auras and an enemy aura slot.
3. **Pasting from Central.** Paste a creature from Wizard101 Central into the Target panel.
4. **Battles.** Several enemies, AoE and target picking. DoTs/HoTs with round counters. Gambits (Thundering Jinn).
   Reconcile past casts. Damage ranges with a confirm popup.
5. **The deck builder.** Loadouts, limits, card faces, share codes, the deck in use under the calculator with live copies,
   draw odds, and the item cards pile.
6. **Pets.** The Pets tab with talents, formulas, item cards and folders as tags.
7. **Characters and Gear.** Characters and accounts (Shared Bank), the Gear tab, the talent AND/OR filter, the full backup,
   Google Drive sync, and the built-in client ID. Then the gear database of about 46,000 pieces from wisewiz101.
8. **Adding several at once.** "+ Add several" buffs/DoTs/HoTs, and spell presets such as Threefold Fever.
9. **Treasure Cards.**
   * The Treasure Cards tab, with schools, Cantrip/Gardening, and pack and older cards.
   * Crafting recipes, first from Fandom and Ravenwood: 344 uses across 83 cards.
   * An attempt to import from Central, abandoned because of its firewall.
   * Wizard404 download scripts: PowerShell, then the browser version.
   * Every recipe in the game from Wizard404: 3,319 uses across 323 cards, plus 41 new cards and game-accurate names
     (Icespear, Foulgaze, Winter Moon, Wyrd House …).
10. **The phone layout** across the whole app.
