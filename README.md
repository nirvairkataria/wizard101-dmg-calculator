# Wizard101 Damage Calculator

An unofficial, fan-made damage and healing calculator for Wizard101. It runs in the browser, so it can be
published as a website, or wrapped as a desktop app later (Tauri or Electron).

## Features

* **Player stats**: level, plus per-school damage, flat damage, critical rating, block rating and pierce, and
  outgoing and incoming healing. Saved in your browser.
* **Buff board**: searchable library of blades, traps, shields, weaknesses, globals, auras and
  heal modifiers, with an editable % on each.
  * List buffs **in cast order** and reorder them with ▲▼.
  * Each buff has a **source button** (Deck, Treasure Card, Item Card, Pet Card, Pet May Cast,
    Enchanted, Enchanted Item Card, Custom #). It decides what stacks.
  * Live badges show which buffs the next spell **uses** and which are **duplicates that wait**.
  * Type any name to add a buff that isn't in the list; it's pre-filled as the closest buff type.
  * **Auras**: all the Star school auras (Magnify, Frenzy, Furnace, Galvanic Field, Cosmic Charge, Flawless,
    Vengeance, Fortify…), plus an **aura on the enemy** slot in the Target panel for Attenuate, or an enemy's Conviction.
  * **Presets**: save the buffs on you (and your aura) under a name, then load them in one click,
    either after what's already on you or in place of it.
* **Spell picker**: searchable list that pre-fills base damage, DoT, heal, HoT and drain.
  Everything is editable, X-pip spells and enchantments are supported, and you can save your own
  spells.
* **Target**: per-school resist and boost, block rating, health bar, and a searchable library of saved
  enemies. **Paste a creature's infobox from Wizard101 Central** into the name box (or pick "Paste from
  Wizard101 Central" from its dropdown) to fill in health, block rating, resist and boost, and save it;
  rank, location, minions and the rest go in the notes, so you can search saved bosses by area. Crit chance and crit multiplier are worked out from your crit rating against the target's block
  (PvE formula), or you can enter them manually. Shields go on the enemy bubble, where pierce
  eats through them before reducing resist.
* **Several enemies**: **+ Add enemy** (or **Copy** for a second identical minion) at the bottom of Target,
  tabs to switch between them, and **Remove all enemies** to clear between battles. Each enemy has its own
  stats, traps and shields, aura, DoTs and health bar.
* **AoE and target picking**: spells know whether they hit one enemy or all of them ("Hits" on the spell),
  and mixed spells such as Sun Serpent mark the part that hits everyone. On the Result, pick the target of
  a single-target spell or tick which enemies an AoE hits (defeated enemies are left out). Your blades are
  used once per cast; each enemy's traps and shields apply to its own hit, and you see the damage on each.
* **Gambits, ramps and spellement paths**: give a spell a gambit (count HoTs, shields, charms … on you
  or the enemy, with a threshold or a per-item scale, and set the payout), and save it as a path/variant.
  Thundering Jinn is included. Gambits clear what they count before buffs apply.
* **Result**: normal and crit damage (Min / Avg / Max for a card with a damage range), with a full
  step-by-step breakdown.
* **Round flow**: **Cast** uses up buffs and starts DoTs/HoTs. **Next round** ticks them through
  the target's wards and counts down auras. HoTs and DoTs on you are listed under your buffs, and those on
  an enemy in Target, each with a big rounds-left counter. Add teammates' (or the enemy's) by hand there. Spells that put several on at once can be
  added in one go: the form takes several rows and a copies count, and they all tick each round.
  **+ Add several** (next to the buff search) adds a list of buffs and debuffs with copies in one step; copies of
  the same spell from the same source still don't stack in one hit.
* **Spell presets** (the box next to the buff search) add everything a spell puts on in one click, e.g.
  Threefold Fever puts three -65% healing debuffs on the enemy. About 30 come built in (spells with ×2/×3 blades,
  traps, weaknesses, shields, or a HoT: Anubis' Bite, Ammut's Rage, Mark of Shu, Woe of Shu, Nested Darkness,
  Sprite Swarm, ...). In **+ Add several** you can load one, change the copies, sources and schools, add DoTs and
  HoTs, and **Save as spell** to keep your own. Copies from one cast are named after the spell, so only one is
  used per hit; every DoT/HoT copy ticks each round.
  There is also **Undo** and a combat log.
* **Damage ranges**: give any hit of a custom spell a min–max range (**± range**). The calculator aims at
  the middle, or pick min/avg/max. When you **Cast** a spell with a range, a popup asks what each enemy
  actually took, or its health now, so the health bars match the game (turn this off in Rules & settings).
  The **Reconcile** button next to Cast opens the same popup for any spell, with an "It crit" toggle.
* **Reconcile**: correct an earlier cast if you went second (for example, add the shield the enemy put up first)
  or type in the number the game showed. Totals and DoT ticks still to come update.
* **Deck builder**: save deck loadouts (main deck, item cards from your gear, and Treasure Cards) checked against your deck's limits
  (deck size, max copies, max school copies, Treasure Card slots). Cards are drawn from the spell and buff
  lists (no card art is bundled), each with its school and card-type icon, plus a school, pip and type summary.
  A **share code** sends a loadout to a friend.
* **Deck in use**: pick the loadout you're fighting with under the calculator (or "Use in calculator" in the
  Deck builder). Its cards are listed first in the spell and buff searches while the box is empty.
  **Live** shows the copies left this fight: casting one of its spells, or adding one of its buffs from the
  deck, uses a copy (main deck first, then Treasure Cards). Undo gives it back, New fight refills it, and
  − / + corrects a count. The saved loadout itself never changes.
* **Draw odds** (hideable, in the Deck builder and under the calculator): the chance of each card, or each
  card type, in the opening hand (7 random cards from the main deck and your item cards, which are shuffled in
  with it and don't count toward the deck's size or copy limits), expected copies, and each Treasure
  Card Draw (one random card from the side deck; it needs a free hand slot). In Live mode, mark cards
  drawn into your hand and then cast, discarded or fizzled (a fizzled Treasure Card goes back to the side
  deck), and the odds for the next refill follow the cards you haven't seen. These draw rules come from
  player research, not from KingsIsle.
* **Characters** (Player stats tab): save each of your wizards with their own stats page, school and account.
  Switch between them on the Player stats tab or with **Playing as** at the top; the calculator uses the
  active character's stats. Characters on the same account share a Shared Bank, which the Pets and Gear tabs
  use.
* **Pets**: keep track of the pets in your backpack, bank, Shared Bank and houses. Each pet has a name, a pet
  type (searchable from about 1,390 types, or one you type in), school, age, manifested talents, a jewel talent,
  optional pool and derby talents, item cards, where it is (Backpack, Bank, Shared Bank, a named House,
  Equipped or Other, plus which character, or which account for the Shared Bank) and notes.
  * Talents are searchable from 458 combat and 107 derby talents, with rarity. Stat-based talents (Dealer,
    Giver, Boon, Ward, Proof, Sniper, Critical, Block, Pierce, Health, Mana and more) show their value from the pet's stats
    using the community formulas, e.g. Pain-Giver = (2 × Strength + 2 × Will + Power) ÷ 200 = 6% on a max-stat pet.
    A talent that isn't listed can be added with your own description, and you can write a note on any listed one.
  * Item cards are picked from the spell list or typed in. There's no open list of which cards each pet type
    gives, so the app remembers your cards per type and fills them in for your next pet of that type.
  * **Folders**: make your own folders (e.g. Damage, Resist, Hatching) with any name and colour. They work like
    tags: a pet can be in several at once. Add pets from the folder chips in the pet's editor, by dragging rows
    onto a folder tab, or by selecting pets and using Add to folder or Remove from folder. Click a folder tab to
    see only its pets. Deleting a folder keeps its pets (in their other folders, if any).
  * The table searches and filters by text, talents (pets with **all** of the talents picked, or **any** of
    them), item card, character (their own pets plus their account's Shared Bank), school, type, age and place,
    including one house. It sorts by column, and you can select pets to move or delete them in bulk.
  * The **Talent list** shows every talent with what it does, the formula, and how many of your pets have it.
  * Pets are saved in the browser, separately from the calculator. **Backup & export** downloads a .json backup
    (load it to restore or move them) or a .csv of the table for spreadsheets.
  * Sources: talent names and rarities from a community catalog of Wizard101 Central's pet ability pages
    ([aerubi/Wizard101_Pet_Genetics_Research](https://github.com/aerubi/Wizard101_Pet_Genetics_Research)),
    pet types from [wiz-hatch](https://github.com/pwnedByJT/wiz-hatch) (MIT), stat formulas from
    [Ravenwood Academy](https://ravenwoodacademy.com/petmaking-101/) and the
    [Gamma bot](https://github.com/AdamElaoud/Gamma) (MIT). Check values against your pet in game.
* **Gear**: the same for gear you aren't wearing. Each piece has a name, slot, school, level, stats (damage,
  resist, critical, pierce, health and more, for one school or all of them), jewel sockets, item cards, notes and
  where it is: a character's Backpack or Bank, Equipped, a **Gear Vault** or **On House** (with the house's
  name), the **Shared Bank** of an account (shared by all its characters), or Other. Folders, search, filters
  (slot, school, stats with all/any, item card, character, place and house), bulk moves and backups work as on
  the Pets tab. **Find it in the gear list** searches about 46,000 pieces of gear by name, slot or school, and
  picking one fills in its slot, school, level, stats and sockets. Level-scaling gear has a version per tier, so
  pick the one whose stats match yours.
  * The gear list comes from [wisewiz101](https://github.com/MarsGetsGitty/wisewiz101), which extracts gear
    from Wizard101's game files. Its stats are converted to in-game values with the formula documented there
    (percentages: raw − 99, flat stats: raw + 1). `scripts/gen_gear_db.py` rebuilds `src/data/gearDb.ts` from
    its `gear_database.json`. The project has no license yet; the list will be removed if its author asks.
* **Treasure Cards**: count the Treasure Cards each character holds. The tab shows the character you're playing
  as. Search about 710 Treasure Cards and their variants (spellement tiers such as "Fire Elf (Tier 2b)", damage
  versions, pack versions, school versions such as "Mutate Kraken (Sun)"), plus the app's spell list. Each card
  shows its school, pips and, where the app knows the spell, what it does. Use **−/+** to count cards used and
  found, add a note, filter by school, or **Paste a list** ("Colossal x5", "3 Feint"). Add **your own card** for
  anything missing; your cards can be edited and are saved with your data.
  * The list is every Treasure Card on the creature drop lists of the
    [Wizard101 Central wiki](https://wiki.wizard101central.com/), as cached by
    [wizard101-companion](https://github.com/Cochonnes/wizard101-companion). `scripts/gen_tc_db.py` rebuilds
    `src/data/treasureCards.ts`; `scripts/tc_schools.json` holds the schools of cards the app's spell list
    doesn't have (checked against the Central wiki and the [Wizard101 Fandom wiki](https://wizard101.fandom.com/)).
    Schools include Cantrip and Gardening; teleport cards are under Other.
  * `scripts/tc_extra.json` adds cards no creature drops: older cards from the Fandom wiki (minion cards,
    dispels, Mutates) and pack/Bazaar cards such as Aegis, Indemnity, Epic and Mass Feint. Add a card there and
    run the script to put it in the list for everyone. Other vendor or pack cards may still be missing: add
    them as your own.
  * **Crafting**: each card shows which crafting recipes take it and how many (e.g. Sunbird: 41 recipes, up to
    20 in one), with a keep/sell note against how many you hold ("A recipe takes 10: you have 3, 7 short").
    Every card also links to its **Recipe Usage** section on the Wizard101 Central wiki (**Central ↗**),
    which lists every recipe that takes it. Click the button for the list with links to the sources, add recipes you know that are missing, filter to
    **Used in crafting**, or sort by **Most needed for crafting**. About 3,300 recipe uses of 323 cards:
    every one of the game's 13,388 recipes, read from its files by [Wizard404](https://wizard404.com) and
    downloaded through its public API (`data-import/w404_recipes.jsonl`; see `data-import/README.md`).
    Several versions of a recipe that take the same card the same number of times show as one line
    ("2 versions"). `python3 scripts/gen_tc_recipes.py` rebuilds `src/data/tcRecipes.ts`; hand-checked guide
    recipes in `scripts/tc_recipes_extra.json` are kept only where Wizard404 has no such recipe, and without
    the Wizard404 file it falls back to the Fandom wiki. A game update can change a recipe, so check one in
    game before selling cards for it.
  * **Refreshing the Wizard404 recipes** after a game update: `scripts/w404/browser-download.js` (in a
    wizard404.com tab) or `scripts/w404/Get-W404Recipes.ps1` (needs a Wizard404 API key) downloads every
    recipe's ingredients from [Wizard404](https://wizard404.com)'s public API on your own PC, and `gen_tc_recipes.py`
    builds the Treasure Card ones into the app; see `data-import/README.md`.
  * **Import a recipe file** reads a MediaWiki export (`.xml`) of
    [Wizard101 Central wiki](https://wiki.wizard101central.com/) recipe pages and finds every recipe that takes a
    Treasure Card. Central's Special:Export page is blocked by the site's firewall, so this is only for an export
    you got some other way. Imported recipes are saved with your data; **Remove imported recipes** clears them.
  * To build an export into the app for everyone, put the file in `data-import/` (see its README) and run
    `scripts/central_recipes.ts`.
* **Gardening**: what each character is growing. Pick how many plants, their stage (Seedling, Young, Mature, Elder,
  or Wilting and Dead) and which house, then search for the plant. Plants of the same type, stage and house join one
  row. **Grew ▶** moves a row to the next stage (**Some** moves only part of it), and each row shows how long it's been
  at its stage. Filter by stage or house, add notes, and open a plant for its likes and a link to look it up on Central.
  The tab shows the character you're playing as, and is saved with your data and backups.
  * **When to visit**: plants only move to the next stage when you visit the house they're in (inside and outside count
    separately), and the next stage's timer starts at that visit. From each plant's stage times and how many of its likes
    are in place, the tab lists each house as **Visit now** or its next visit time, and **I visited** grows everything
    that was ready there. A Mature → Elder stage longer than 4 days gets a reminder to visit half way (players report the
    plant goes back to the start of the stage otherwise). Wilting and dead plants are flagged to tend.
  * Stage times measured by players with all likes (official Wizard101 forums) are built in for Couch Potatoes
    (5h, 11.5h, 3.5d), Evil Magma Peas (4h 20m, 9h 20m, 2d 21h) and King Parsley (Mature → Elder 7d 21h); add any
    other plant's times in its details. With fewer likes, the app takes Central's figure that all of a plant's likes
    together make it about 80% faster and splits it evenly between them (time = all-likes time × 1.8 ÷ (1 + 0.8 × likes in
    place ÷ likes)). How likes really add up isn't published, so those times are estimates.
  * The list is 100 plants: every seed on the creature drop lists of the
    [Wizard101 Central wiki](https://wiki.wizard101central.com/) (as cached by
    [wizard101-companion](https://github.com/Cochonnes/wizard101-companion)), plus the Moon seeds made by crafting
    recipes (from Wizard404). The stages and tips come from [Ravenwood Academy](https://ravenwoodacademy.com/gardening-101/),
    which also gives the soil size, rank or likes of a few plants (`scripts/plants_extra.json`). No open source lists
    every plant's details, so **Add details** lets you fill in a plant's soil size, rank, likes and a note, kept for
    all your characters; any name not in the list can be added as your own plant.
    `python3 scripts/gen_plants.py <wizard101-companion checkout>` rebuilds `src/data/plants.ts`.
* **Backup & sync** (Settings & backup tab): one backup file with everything (characters, decks, spells,
  enemies, presets, pets and gear), or **Google Drive sync** to use the same data on several PCs. Sync keeps a
  file in the app's own hidden folder in your Drive (it can't see your other files), saves a few seconds after
  you change something, and loads newer data when you come back to the page. If both PCs changed, it asks
  which copy to keep. Google signs the page out when you close it, so click **Sync with Drive** once per visit.
  * Setting it up needs a free Google client ID, once: create a Google Cloud project, enable the Google Drive
    API, set up the Google Auth Platform (External, with you as a test user), and create a **Web application**
    client with the site's address (e.g. `https://nirvairkataria.github.io`) as an authorized JavaScript origin.
    Paste the client ID into the app, or build with `VITE_GOOGLE_CLIENT_ID` set so nobody has to. The live
    site's ID is in `.env`. To sync from `npm run dev`, add `http://localhost:5173` as another authorized
    origin.

See [`docs/MECHANICS.md`](docs/MECHANICS.md) for the rules the calculator uses and how confident we are in each.
Developers and coding agents: start with [`HANDOFF.md`](HANDOFF.md).

## Development

```bash
npm install
npm run dev      # local dev server
npm test         # engine unit tests
npm run build    # static site in dist/
```

The build is a static site (`base: './'`). You can host `dist/` on GitHub Pages, Netlify, Vercel or
any static host.

## Icons

Icons are bundled PNGs in `public/icons/`, listed in `src/data/icons.ts`. Keys without a picture of
their own borrow the closest one (for example, shields use the resist icon). A built-in glyph shows
only if an image fails to load.

## Disclaimer

Not affiliated with or endorsed by KingsIsle Entertainment. Wizard101, its spell names and icons
are property of KingsIsle Entertainment.
