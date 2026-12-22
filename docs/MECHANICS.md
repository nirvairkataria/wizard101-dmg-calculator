# How the calculator models Wizard101 combat

This file explains every rule the engine (`src/engine/calc.ts`) uses, how sure we are of it, and
which setting changes it. Wizard101 has no official formula document. These rules come from
community testing (mostly the official Wizard101 forums), so treat anything marked
*unverified* as a best guess and correct it if your in-game testing disagrees.

## Damage pipeline (one hit)

| Step | What happens | Confidence |
|---|---|---|
| 1. Base | Spell base damage (min/avg/max, editable) + enchantment flat bonus + your flat damage stat | High |
| 2. Charms on you | Blades (+%) and weaknesses (−%) that affect the hit's school, multiplied one at a time | High |
| 3. Aura | Your aura, if it affects the school. Pierce auras (Cosmic Charge, Flawless, Infallible) add to your pierce for step 8 instead | High |
| 4. Global | The battlefield bubble, if it affects the school | High |
| 5. Damage stat | Your damage % for that school | High |
| 6. Critical | × crit multiplier from your crit rating vs the target's block (see below) | High for the formula; placement only affects rounding |
| 7. Wards on target | Traps (+%) and shields (−%). **Pierce is used up shield by shield** | Medium |
| 7b. Enemy aura | A "damage taken" aura on the target (Attenuate +20%). Not used up | Medium for its place in the order |
| 8. Resist | Target resist (universal + school) minus *leftover* pierce (never below 0) | Medium-high |
| 9. Boost | Target boost / weakness to the school (pierce doesn't apply) | High |
| 10. Absorbs | Flat absorbs soak damage, then are removed | Medium |

Every step multiplies, so the order mostly changes only rounding. Two places where order does matter:

* **Pierce.** It goes into shields first, one shield at a time in ward read order. Whatever is left reduces
  resist. Example: 30% pierce against Tower Shield (−50%) and 40% resist gives a −20% shield and 40% resist.
* **Rounding.** By default the engine rounds down after every multiplier, which matches older forum
  reverse-engineering. You can turn this off in Settings.

## Critical hits (PvE, since the Fall 2020 update)

Crit is a **rating** compared against the defender's **block rating**:

```
L          = min(level / 100, 1)
chance     = 3 · L · crit / (3 · crit + block)
multiplier = 2 − 3 · block / (crit + 3 · block)
```

These match the developers' published examples: equal ratings give 75% and ×1.25, double crit gives 86% and
×1.40, and double block gives 60% and ×1.14. Source: Ravenwood Academy, *Critical Changes Explained*
(Dec 2020), which summarises Ratbeard's dev diary.

* **Heals** use your crit against the block of whoever you heal (yourself in this app), and they can't be blocked.
* **Vengeance** (an aura) adds +20 percentage points to crit chance only. **Conviction** on the enemy
  adds +20 points of block chance. Add it under "Aura on the enemy" in the Target panel.
* The developers describe crit and block as one roll (they add up to 100%). Some third-party calculators
  assume a second block roll instead, so a crit lands chance² of the time. That's a setting.
* **PvP** uses different, unpublished rules. Use the manual chance and multiplier on the target.
* **Enemy data:** the Wizard101 Central wiki blocks automated requests (HTTP 403 on both pages and its API),
  so this app can't import creature stats. Instead, the target panel has a **saved enemies** library you can
  search, plus a link that opens the wiki search for the enemy in your browser.

## Stacking: which copies of a buff trigger

* Two buffs are the **same spell** when they share **name, value and source group**. Only the first
  copy (in read order) triggers on a hit. The others stay on the bubble, are marked
  "duplicate, waits" in the UI, and are used by the next hit.
* Anything that differs **stacks**. That includes a different % (you asked for that rule), a different school
  blade, or the same blade from a different source.
* Source groups (`src/data/sources.ts`):
  * **Deck**: learned spell. A teammate's deck Stormblade on you is the same spell as yours.
  * **Treasure Card**: counts as Deck by default. Forum reports disagree on this, so it is a setting.
  * **Item Card**: gear, wand, jewel and mount cards. All item-card copies of one spell are one group,
    per forum reports that jewel and gear item cards don't stack with each other.
  * **Pet Card** and **Pet May Cast**: their own groups (*unverified*).
  * **Enchanted (Deck/TC)** and **Enchanted Item Card**: Sharpened Blade / Potent Trap versions. These
    are separate spells and get the enchant bonus added: **+10%** for both Sharpened Blade and Potent Trap (adjustable).
  * **Custom #**: the fallback you asked for. Same name + same number means same group; different
    numbers stack.
* Auras and globals: only one of each at a time. Adding a new one replaces the old one. You and the enemy
  each have an aura slot. Auras last 4 rounds and count down on **Next round**.
* Aura effects the calculator doesn't count are listed in each aura's note: accuracy, power pip chance,
  "you take +10% more Ice damage" drawbacks, defensive auras (Fortify, Brace, Stabilize), and an enemy's
  own damage or healing auras (Starfall, Pathogen). They still fill the aura slot, so adding one replaces
  the aura that was there.

## Several enemies and AoE spells

* An AoE uses your blades, charms and aura once for the whole cast, and each enemy's traps, shields, absorbs
  and aura on its own hit. Each enemy's resist, boost and block rating apply to its hit, so crit chance is
  worked out per enemy (shown in the per-enemy table).
* Spells with one part on a single target and another on everyone (Sun Serpent, Avenging Fossil) give the
  main target the whole spell and every other enemy only the "all enemies" parts.
* DoTs are tracked per enemy and tick through that enemy's wards.
* Enemies at 0 health are left out of AoEs automatically.

## Read order

**Default: everything newest first (LIFO), for both charms and wards.**

* **Wards (traps, shields, absorbs):** forum testers report that the most recently placed ward triggers first.
  For example, a prism cast before a trap fires after it. This matters, because it decides which shield
  eats your pierce first.
* **Charms (blades, weaknesses):** one old (2009) forum write-up described charms as read in cast order.
  Players generally treat them as LIFO like wards, and that is the default. For charms the order barely
  matters, because they multiply together. It only changes rounding and which duplicate copy stays behind.

Both orders can be switched in **Rules & settings** if your testing shows otherwise.

## Over time

* **DoTs.** Charms, aura, global, damage stat and crit are locked in at cast and used up once for the whole
  spell, so a blade boosts both the initial hit and the DoT. Each tick then goes through the target's
  traps, shields, resist and boost *at that moment*, and uses up the wards it triggers. Forum players agree
  that "blades affect the whole spell, traps affect one tick". You can turn off ward consumption by ticks
  in Settings.
* **HoTs.** Same idea: your outgoing healing, heal charms and global are applied at cast, and incoming
  healing plus heal wards apply per tick.
* Ticks happen when you press **Next round**. Auras count down there too.

## Healing

Base → heal charms (Guiding Light) → global (Sanctuary, Doom and Gloom) → outgoing heal → crit →
incoming heal → heal wards on the target (Infection). Heals in the calculator target you. Drains heal
for `drain%` of the damage dealt, adjusted by outgoing and incoming healing.

## Gambits, ramps and spellement paths

A spell can carry a **gambit** (it removes what it counts) or a **ramp** (it only counts). Each one is defined by:

* **what it counts:** HoTs, DoTs, blades, traps, shields, weaknesses, absorbs, positive/negative charms or
  wards, any buff, or anything whose name contains some text. You can also limit it to one school.
* **where it counts:** on you (the caster) or on the enemy.
* **its type:** *needs at least N*, or *scales per item, up to a max*.
* **its payout:** base damage becomes X, + flat damage, + % damage, or × damage (per item when it scales).

A gambit is checked against the board **before anything else**. Per Final Bastion, "gambit will clear
condition before buffs and debuffs are activated", so a shield removed by a gambit does not reduce that
hit. Removed DoTs and HoTs come off the tracker when you press Cast. Over-time effects are taken oldest
first, and buffs in the bubble's read order.

**Thundering Jinn** ships with its Wizard101 Central text: 830 Storm damage, or remove 3 heal over time
effects from the caster to deal 2,320. There is also a "PvP (older text)" variant: 855, ×2 with 2 HoTs on you.
Spellement paths are saved as spell variants ("Path / variant" field → *Save to my spells*).

To count HoTs that teammates put on you, add them with **+ Add by hand** under **Over time on you**
(in Buffs & debuffs). DoTs and HoTs on an enemy are added the same way under **Over time on …** in Target.
Effects added by hand tick for exactly the number you enter. The form can add several at once (**+ Another**,
and a **copies** count for identical ones): every DoT and HoT ticks each round, so two copies tick twice.
**+ Add several** next to the buff search does the same for buffs and debuffs (pick each one, set how many
copies and their source, then add them all). Copies of the same spell from the same source still don't stack
in one hit: one is used and the rest wait. Either way the whole batch is one **Undo** step.
**Spell presets** do the same for a whole spell (built-in ones are listed in `src/data/spellPresets.ts`, with
numbers from each card's description; "up to N" spells such as Blizzotaur and Delusion start at the maximum, so
set the copies to what was removed). Each copy is named after its spell, which is what makes them one spell for
stacking. Pierce charms (Dark Trickster) are tracked but not counted.
Turn on *Advanced* (Buffs & debuffs) to choose which bubble a buff goes on.

## Reconciling a cast

Every cast keeps a snapshot of the buffs that were on the board when it resolved. **Reconcile casts**
lets you change that cast after the fact:

* untick buffs that weren't really there
* add ones that were (for example, the enemy went first and put up a shield; added buffs count as newest)
* flip whether it crit
* or type the number the game actually showed

The engine then recalculates that cast, adjusts the totals and enemy HP by the difference, and updates the
cast's DoT/HoT ticks that haven't happened yet. It does not change the current board, and ticks that already
happened stay as logged.

## Damage ranges

Many cards deal a range (for example 405–465), and the game rolls a value in it. The calculator uses the
value you pick (the middle by default) and shows the possible spread for each enemy by resolving the spell
once with every ranged hit at its low end and once at its high end, with the same buffs and crit.

The Result shows the total hit at the low end, middle and high end (Min / Avg / Max), for normal and crit.

After a cast with a range, or from the **Reconcile** button next to Cast (any spell), **Confirm** sets each enemy's instant damage to the number you type, or to
health before minus the health you type. Only that cast's instant damage changes: the buffs it used, the
crit, and any DoT stay as calculated. The cast and the correction are one **Undo** step. A number outside
the possible spread usually means a buff was missing or extra; fix that with Reconcile.

## Multi-hit spells

Hits like Hydra's three heads are resolved one after another. Each hit uses up the buffs it triggers,
so a universal blade is spent on the first head.

## Things not modeled yet

* PvP crit/block formulas and the PvP resist curve. Use the manual crit values on the target for PvP.
* Accuracy, shadow pips, and spells with side effects (self-damage, convert, steal charm).
* Gambit payouts other than damage (e.g. "−60% weakness per charm removed"). Add the resulting buff by hand.
* Per-target AoE differences: enter each target separately.

## Data

`src/data/spells.ts` and `src/data/buffs.ts` hold ranks 1–7 for all seven schools, X-pip spells, and
the common blades, traps, shields, weaknesses and globals with current rebalanced values. We cross-checked
them against public community data but **could not reach the Wizard101 Central wiki from the build
environment**, so please correct any drifted numbers. You can also edit any value in the UI and save
custom spells. Contributions welcome: Shadow and Mastery spells, and any auras outside the Star school.
