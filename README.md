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
* **Spell picker**: searchable list that pre-fills base damage, DoT, heal, HoT and drain.
  Everything is editable, X-pip spells and enchantments are supported, and you can save your own
  spells.
* **Target**: per-school resist and boost, block rating, health bar, and a searchable library of saved
  enemies. Crit chance and crit multiplier are worked out from your crit rating against the target's block
  (PvE formula), or you can enter them manually. Shields go on the enemy bubble, where pierce
  eats through them before reducing resist.
* **Gambits, ramps and spellement paths**: give a spell a gambit (count HoTs, shields, charms … on you
  or the enemy, with a threshold or a per-item scale, and set the payout), and save it as a path/variant.
  Thundering Jinn is included. Gambits clear what they count before buffs apply.
* **Result**: normal, crit and expected damage, with a full step-by-step breakdown.
* **Round flow**: **Cast** uses up buffs and starts DoTs/HoTs. **Next round** ticks them through
  the target's wards and counts down auras. You can add teammates' HoTs and DoTs by hand, and turn on
  *Advanced* to also track enemy HoTs and DoTs on you. There is also **Undo** and a combat log.
* **Reconcile**: correct an earlier cast if you went second (for example, add the shield the enemy put up first)
  or type in the number the game showed. Totals and DoT ticks still to come update.

See [`docs/MECHANICS.md`](docs/MECHANICS.md) for the rules the calculator uses and how confident we are in each.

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

`src/data/icons.ts` loads each icon from a bundled file in `public/icons/` first, then from the
Wizard101 Central wiki, and falls back to a built-in glyph if the image fails to load. The wiki
file names there have not all been verified yet.

## Disclaimer

Not affiliated with or endorsed by KingsIsle Entertainment. Wizard101, its spell names and icons
are property of KingsIsle Entertainment.
