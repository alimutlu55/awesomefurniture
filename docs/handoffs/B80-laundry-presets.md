# B80 handoff: laundry presets and the Laundry category

## Context

B33 added a washing machine and a tumble dryer as two fittings (`washer`, `dryer`). Under the worktop each is a base
unit's whole front; in a tall unit they stack. No preset holds them yet, and the Add sheet has no place for a laundry.
This task adds the laundry presets as data, a Laundry category and room in the furniture taxonomy, and the pull-out
laundry basket in kitchen units, which it does without taking the basket out of wardrobes. Split from B33 by the
orchestrator, 2026-12-10.

Read first, in this order:
1. `CLAUDE.md` ("Where a change goes": fittings, furniture categories and rooms, kitchen units and presets).
2. `docs/adding-a-fitting.md`, then `docs/furniture.md` (kitchen units, presets, the taxonomy, Known limits).
3. `docs/multi-tenant-tasks.md`: the sections B23, B24, B33 (with its As-built note) and B80.
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B80-laundry-presets`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: B33 is merged. `git log --oneline origin/feature/business-studios | grep "Mark B33 done"`
  prints one line, and `git merge-base --is-ancestor <that SHA> HEAD` succeeds.
- B80 runs alone. If the orchestrator tells you the base moved, merge `origin/feature/business-studios` in before your
  next push.

## What must not change

- The public app's existing output: the six wardrobe goldens (`golden.test.ts`, whose `suggestions` hold the basket),
  baseline hashes, every existing kitchen preset and its parameter baseline and limits entries, the existing fittings'
  Add item cards, 3D, drawings and Make. No existing expected output is re-recorded; new entries are appended.
- The basket stays in wardrobes: the wardrobe Add item menu, its order, its suggestions and the basket's height
  parameters on wardrobes are unchanged.
- No hand-written list of preset keys, categories or kinds in code. A preset's category is its own field; the panel's
  sections, the phone cards and the Add sheet's tiles read it.

## What exists today (verified by the orchestrator at `7c7b90ee`, "Start B33", with B33's branch)

- **Presets.** `KITCHEN_PRESETS` in `src/domain/kitchen/kitchen-design.ts:17-40`: `{ key, unit, name, parts: [kind,
  share][], size? }`. The parts share the unit's inside height in proportion, from the floor up (`shareHeight`), each
  clamped to its fitting's `min` and `max`. It is the `kitchen-presets` collection (`kitchen-collections.ts:63-67`).
  No preset has a category.
- **The Cabinets panel.** `kitchen-panel.ts:30-33` works out a preset's section from its unit and parts, and lists the
  sections by hand (`SECTIONS`). A preset holding an `appliance` fitting lands in "Sinks and appliances", which is where
  a washer preset would land today. The phone catalogue's cards all carry `data-product-category="kitchen"` (`:45`).
- **The taxonomy.** `ROOMS` and `FURNITURE_CATEGORIES` in `src/domain/furniture/furniture-taxonomy.ts:11-37`. No laundry
  or utility room or category. Items point at a category: modules by `category` (`kitchen-module.ts:12`), storage
  presets by `PIECE_PRESETS.category`. Kitchen presets are not taxonomy items. The Add sheet's tiles are the categories
  of offered kinds and storage presets (`furniture-offer.ts:89-93`); `furniture-catalog.ts:34` drops a tile that has no
  card. `furniture-taxonomy.test.ts:8-29` builds its items from `FURNITURE` and `PIECE_PRESETS`: every item in a leaf,
  every leaf with items and a room. `ROOMS` is read by `ROOMS_COLLECTION` (`furniture-collections.ts:91-96`),
  `furniture-offer.ts:26,68` and `furniture-catalog.ts:5,33`.
- **The basket.** `fittings.ts:177-179`: height 32, min 25, max 45, minWidth 30, minDepth 35, purpose `laundry`, traits
  `drawerBox`, `pullout`, `foldedStacks`, no `kitchen` field. A fitting is a kitchen fitting exactly when it has a
  `kitchen` field (`fittingProduct`, `fittings.ts:251`). Read by `WARDROBE_MODULE.allows` (`wardrobe-module.ts:21`),
  the menus (`MENU_KINDS`, `KITCHEN_MENU_KINDS`, `fittings.ts:252-257`; `ADD_ORDER`, `catalog.js:16`), the height
  parameters (`make/fitting-size-parameters.ts:39`), `keyboard-help.js:12` and `add-menu-presenter.js:7`. Giving the
  basket a `kitchen` field as things stand would take it out of wardrobes and change the goldens.
- **Parameter fixtures.** `tests/fixtures/parameter-baseline.json` (one entry per design, `kitchen-preset:<key>`) and
  `tests/fixtures/parameter-limits.json`, from `tests/fixtures/parameter-designs.ts:19`, which walks every preset; its
  comment (`:11-14`) says append only. `parameters.test.ts:106` and `parameter-limits.test.ts:13-39` check them. A
  preset with `size` adds `PRESET_SIZE_PARAMETERS` and breaks pinned counts (`parameter-starting-sizes.test.ts:41`,
  `parameters.test.ts:46,49`): give no laundry preset a `size`.
- **Offer per business.** `kitchenPresetOffered` (`kitchen-preset-offer.ts:18-22`). `joinery` has no `kitchen-presets`
  choice, so it gets every new preset; its category and room labels are French (`joinery.json`, `furniture-categories`
  and `rooms` labels). `kitchen-studio` allows four presets only. `minimal` offers wardrobes only.
  `furniture-offer.test.ts:327` counts presets with `pan` retired: hold no `pan` in a laundry preset.
- **Buildability.** `construction-cases.ts:11` maps every preset to `preset-<key>`, walked by `buildability.test.ts`.
  B33 added three stand-in cases (`laundry-washer`, `laundry-dryer`, `laundry-tower`) "until B80".
- **Fittings for the rest.** No broom-cupboard fitting; the `cleaning` purpose exists. Wall units take `cupboard`,
  `flap`, `niche`, `microwave`, `hood`, `cover`.

## Decisions (decided by the orchestrator, 2026-12-11)

**1. A fitting may go in both wardrobes and kitchen units.** Replace the single answer of `fittingProduct` with a
question: `fitsProduct(kind, product)`. A fitting goes in kitchen units when it has a `kitchen` field, and in wardrobes
when it has none or its `kitchen` field says `inWardrobes: true` (a new optional field, documented in
`docs/adding-a-fitting.md`). Every caller of `fittingProduct` asks `fitsProduct` instead. First a behaviour-preserving
commit (no entry sets `inWardrobes`; goldens unchanged), then the basket's entry.

**2. The basket in kitchen units.** `kitchen: { units: ['base', 'tall'], score, why: 'A pull-out laundry basket',
inWardrobes: true }`; not `whole`. Its menu order in the kitchen menu follows the dryer. Its height parameters keep
applying to wardrobes only (its home product, so no existing baseline entry changes); in a kitchen unit it takes its
entry's 25–45 cm. Record that in `docs/furniture.md` Known limits. Classify its `kitchen.units` list in
`scripts/closed-lists.json` as B33 did (`units@<n>`, the same platform reason).

**3. A Laundry room and category.** `ROOMS` gains `{ key: 'laundry', label: 'Laundry' }`; `FURNITURE_CATEGORIES`
gains `{ id: 'laundry', label: 'Laundry', parent: 'cabinets-storage', rooms: ['laundry'] }` (no Google path).

**4. Kitchen presets gain `category`.** An optional field on a `KITCHEN_PRESETS` entry naming a taxonomy leaf; left out,
the preset is filed under the kitchen module's category (`kitchen`). Then:
- `furniture-taxonomy.test.ts` files every kitchen preset under its category as an item (so the Laundry leaf has
  items).
- The Cabinets panel: a preset whose category is not the module's own gets that category's label as its section (from
  the taxonomy, never a literal), shown after "Tall cabinets"; the others keep today's sections. The phone cards carry
  `data-product-category` = the preset's category.
- The Add sheet's tiles (`furniture-offer.ts`) add the categories of offered kitchen presets, so the Laundry tile shows
  when a business offers a laundry preset, with its room in the room filter.

**5. The presets**, as data with `category: 'laundry'`, each in one unit (side by side is two units):
- `laundry-washer`, base, "Washer under the worktop": `[['washer', 1]]`.
- `laundry-dryer`, base, "Dryer under the worktop": `[['dryer', 1]]`.
- `laundry-tower`, tall, "Washer and dryer tower": washer, basket, dryer, with shares that give 85 / 33.4 / 85 cm in a
  215 cm unit.
- `laundry-cleaning`, tall, "Cleaning cupboard": a basket at the bottom and a cupboard above.
- `laundry-baskets`, base, "Laundry baskets": two baskets sharing the base unit.
- `laundry-sink`, the sink unit, "Laundry sink": as the kitchen sink preset.
- `laundry-wall`, upper, "Laundry wall cupboard": a cupboard.
Names in the plain style of the existing presets. Say in the PR the heights each part gets in the default unit.

**6. Parameter fixtures.** Append each new preset's `parameter-baseline.json` and `parameter-limits.json` entries,
recording only the new ones (say in the PR how: the command you ran, and that `git diff` shows only added entries).

**7. Fixtures.** `joinery` gains French labels for the new category and room ("Buanderie"), its own lines only. Update
the pinned tile and room lists in `furniture-offer.test.ts` that change (the platform's and joinery's); kitchen-studio
and minimal offer no laundry preset and stay as they are. Update the fixtures README for joinery.

**8. B33's stand-in cases go.** Remove `laundry-washer`, `laundry-dryer` and `laundry-tower` from
`construction-cases.ts`: the presets are walked as `preset-laundry-*` now.

## Work, in ordered commits

1. `fitsProduct` and `inWardrobes` (decision 1), no behaviour change.
2. The basket in kitchen units (decision 2), with its closed-lists entry.
3. The Laundry room and category, presets' `category`, the panel sections, phone cards and tiles (decisions 3 and 4).
4. The laundry presets (decision 5), their parameter entries (decision 6), and B33's stand-ins removed (decision 8).
5. The fixtures and their pinned tests (decision 7).
6. Tests (below).
7. Docs: `docs/furniture.md` (presets, the Laundry category, the basket's known limit), `docs/adding-a-fitting.md`
   (`inWardrobes`), the fixtures README, and B80's criteria ticked in `docs/multi-tenant-tasks.md`.

## Tests

In `tests/architecture/laundry.test.ts` (extend B33's file):
- Under the platform, the Add sheet offers a Laundry tile in the Laundry room, and its cards are the laundry presets.
- A laundry room with a stacked tower and a washer under a worktop can be designed from those presets: each preset
  added is a unit holding the parts decision 5 names, every part within its range.
- The tower shares its height at 200, 210 and 215 cm with each part inside its range.
- The basket: in the kitchen Add item menu for base and tall units; still in the wardrobe menu at the same place; its
  height parameters apply to wardrobes and not to kitchen units.
- A test-only kitchen preset with a test-only category lands in that category's panel section and tile with no other
  code.

## Acceptance criteria

1. **A laundry room with a stacked tower and a washer under a worktop** can be designed from the Add sheet's Laundry
   tile (`laundry.test.ts`).
2. **Every platform laundry preset passes `buildability.test.ts`**; existing kitchen presets and goldens are unchanged.
3. **The basket goes in kitchen units and stays in wardrobes**, with the six goldens unchanged.
4. **No literal list**: `grep -rn "'laundry'" src` finds only the taxonomy entries, the presets' `category`, and the
   fittings' purposes.

## Tests to run

- The new and changed tests; `furniture-taxonomy.test.ts`, `furniture-offer.test.ts`, `kitchen-registries.test.ts`,
  `fittings.test.ts`, `golden.test.ts`, `parameters.test.ts`, `parameter-limits.test.ts`,
  `parameter-starting-sizes.test.ts`, `buildability.test.ts`, `business-offered-*.test.ts`, `configurability.test.ts`.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:architecture`, `npm run check:boundaries`.
- Not the full suite: CI runs it on every push.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each preset's parts and their heights in the default unit.
- Each criterion with its evidence (test names, commands and output lines).
- Differences from the handoff, with reasons, and what was not verified.
