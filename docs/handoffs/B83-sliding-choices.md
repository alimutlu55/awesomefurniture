# B83 handoff: sliding-door choices become collections

## Context

A business that does not sell aluminium sliding frames should not show them, and one that only fits top-hung gear
should not offer bottom-running tracks. Today the leaf builds (Plain, Aluminium frame), the split-panel layouts and
the carriages are constant lists in `sliding-doors.ts`. The Doors & handles panel and the sliding commands read them
directly, and the panel's glass swatches list every glass in the platform catalogue. B83 makes the leaf builds and
panel layouts collections, narrows carriages and tracks through the existing `sliding-systems` collection, and makes
the panel, the commands and the spec build read the business's offer. Saved designs keep opening and drawing as they
were.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/adding-a-collection.md` (own items, `list` fields, `allow`).
3. `docs/doors.md` (the sliding-door part).
4. `docs/multi-tenant-tasks.md`: the sections B68 (one `offeredItem` rule), B20 and B82 (each with its As-built
   note and "B83 inherits"), and B83.
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B83-sliding-choices`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B82 done"` prints one
  line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B83 runs alone. If `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- The public app. The platform catalog offers both leaf builds, the four panel layouts and the four track systems.
  The panel shows the same cards, in the same order, with the same names. A piece turns sliding on the 2-track
  bottom-running gear with board leaves, as today.
- Saved designs. `fronts.sliding.build`, `carriage`, `tracks` and `panels` keep their saved form (`fronts-schema.ts`).
  A design saved with a build, carriage or split the business no longer offers opens, draws, and goes through Make and
  the drawings exactly as before. Only a *new choice* is refused.
- Golden tests, baseline hashes, buildability.
- The sliding geometry: `slidingSetup`, `slidingLeaves`, `leafPanels`, `slidingProblem`, `leafKg` compute the same
  results for the same saved design.

## What exists today (traced by the orchestrator at `1a3cead9`, "Mark B82 done")

**Domain, `src/domain/wardrobe/sliding-doors.ts`:**
- `:87-92` `SlidingCarriage` and `SLIDING_CARRIAGES`: `bottom` "Bottom-running" and `top` "Top-hung", each with `use`.
- `:93-98` `SlidingLeafBuild = 'aluminium' | 'board'` and `SLIDING_LEAF_BUILDS`: `board` "Plain" and `aluminium`
  "Aluminium frame", each with `use`.
- `:100-123` `SlidingSystem` and `SLIDING_SYSTEMS`, built from `SLIDING_TRACK_ENTRY.variants`
  (`hardware/sliding-hardware.ts:29-36`): `double-track` (bottom, 2), `triple-track` (bottom, 3), `top-hung-double`
  (top, 2), `top-hung-triple` (top, 3).
- `:124-125` `slidingSystem(carriage, tracks)` finds the system by carriage and track count, else `SLIDING_SYSTEMS[0]`.
- `:160-164` `slidingSetup` fills the defaults: `build ?? 'board'`, `carriage ?? 'bottom'`, 2 tracks unless 3 tracks
  and 3 leaves.
- `:201` `slidingHeights(design, setup)` gives the leaves' `y0`, `y1` (cm).
- `:240-246` `leafPanels` splits an aluminium leaf at its saved `panels[i].at` heights (cm from the leaf's bottom).
- `:249-256` `PANEL_LAYOUTS` (`one []`, `two [.5]`, `three [1/3, 2/3]`, `five [.2, .4, .6, .8]`) and
  `PanelLayout`, a union of those four keys.
- `:274` `slidingProblem(design, change)`: whether the piece can take the doors (no offer check: that is the command's).

**Collections, `src/domain/wardrobe/front-collections.ts:66-71`:** `SLIDING_SYSTEMS_COLLECTION` (`sliding-systems`),
no slot, with the comment "Chosen by carriage and track count today (`slidingSystem`), not by key: no slot until B21
decides." Nothing reads what a business offers of it. `collections.ts:18-24` lists the collections.

**Commands, `src/application/commands/sliding-commands.ts`:**
- Ports carry `items: ItemOffer` (B68); `offersDecor` refuses a decor through `offeredItem(items, 'materials', id)`.
- `setSlidingDoors(change)` (`:58-73`) checks only `slidingProblem`. It sets any build, carriage or track count.
- `setSlidingPanels(index, layout: PanelLayout, every)` (`:87-100`) reads `PANEL_LAYOUTS.find(l => l.key === layout)`
  and saves `at = shares.map(s => round1((y1 - y0) * s))`.

**Panel, `src/presentation/editor/sliding-doors-panel.ts`** (mounted by `decor-picker.ts:79`, which has the business's
`catalog: CatalogPort` and passes it to `appendDoorStyle` but not to `appendSlidingDoors`):
- `:66` one build card per `SLIDING_LEAF_BUILDS` entry, named by `b.key === 'aluminium' ? 'Aluminium frame' : 'Plain'`.
- `:68` one layout card per `PANEL_LAYOUTS` entry.
- `:73` the carriage segment from `SLIDING_CARRIAGES`, named by `c.key === 'bottom' ? … : …`. `:72` the tracks segment
  from `SLIDING_TRACKS`.
- `:84-95` the swatches: "Front", then every `glassDecors` entry (`materials/decor-library.ts`), offered or not.
- `:142` the 3-track button is disabled only when the front cannot take 3 leaves.
- `:155-156` `layoutOf(k)` matches a leaf's split to a layout **by the number of transoms only**.
- `:158` the gear line names the carriage with `setup.system.carriage === 'top' ? …`.

**Spec, `src/application/spec/build-from-spec.ts`:** `frontItems` (`:202-221`) checks the sliding leaf and panel decors
through `offeredItem`, not the build, carriage or tracks. `savedFronts` (`:188`) writes the fronts.

**Saving, `src/infrastructure/serialization/fronts-schema.ts:20-31`:** `carriage: z.enum(['bottom','top'])`,
`build: z.enum(['aluminium','board'])`, `tracks` 2 or 3, `panels` as `at` heights. `scripts/closed-lists.json:302-309`
classifies `build` and `carriage` as `{ "collection": "sliding-systems", "opens": "B83" }`; `tracks` is platform.

**Tests:** `tests/architecture/sliding-doors.test.ts`; `item-setting-commands.test.ts:82-86` turns aluminium on and
splits a leaf with `'two'` under the `minimal` catalog (it rows `setSlidingLeafDecor` and `setSlidingPanelDecor`).

**Fixtures:** `minimal.json` offers two materials, neither glass, and has no sliding entries; `joinery.json` offers
`agc-glass-planibel-grey-float` among others.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **Leaf builds are a collection, platform items only.** `SLIDING_LEAF_BUILDS_COLLECTION` (`sliding-leaf-builds`,
   label "Sliding leaf builds") in `front-collections.ts`, items `SLIDING_LEAF_BUILDS`, `idOf` key, `labelOf` name. No
   own items and no slot: a build is a geometry in code (frame depth, infill, mass), and a piece starts on board leaves
   (decision 4). A business narrows it with `allow`.

2. **Panel layouts are a collection with own items.** `PANEL_LAYOUTS_COLLECTION` (`panel-layouts`, "Sliding panel
   layouts"), items `PANEL_LAYOUTS`, in `front-collections.ts`.
   - The item type is `PanelLayoutDef { key: string; name: string; shares: readonly number[] }` (shares of the leaf's
     height, ascending, from the bottom). `PanelLayout` becomes `string`. The four platform entries keep their keys,
     names and shares.
   - Own item fields: `name` (text, 40) and `transoms` (a `list` field, `minRows: 1`, `unique: 'heightPercent'`, rows
     `{ heightPercent }`: a number field, unit `%`, 10 to 90, step 1, "Transom height, as a share of the leaf's height
     from its bottom edge"). `build` sorts the rows and gives `shares = heightPercent / 100`.
   - `check`: one domain rule `panelLayoutProblems(layout)` in `sliding-doors.ts`: at most 9 transoms, each share in
     [0.1, 0.9], neighbours at least 0.1 apart. Every platform entry passes it (test).
   - A spec or saved design keeps its `at` heights: a layout is how the panel picks heights, not a saved value. The
     spec does not check `panels.at` against the layouts (a split is geometry, like a shelf's height).

3. **Carriages and track counts are narrowed through `sliding-systems`, not a new collection.** A carriage and a
   track count name one system (`slidingSystem`), so a business that offers only `top-hung-double` and
   `top-hung-triple` offers top-hung only. One domain helper in `sliding-doors.ts`:
   `offeredSlidingGear(systems: readonly SlidingSystem[])` → `{ carriages: SlidingCarriage[]; tracks(carriage):
   SlidingTracks[] }`, carriages in `SLIDING_CARRIAGES` order. Update the collection's comment: "Chosen by carriage and
   track count (`slidingSystem`); a business narrows both through this collection (B83)." `SLIDING_CARRIAGES` stays a
   constant: it only names the two carriages.

4. **Where a piece starts sliding.** One domain rule, `slidingStart(builds: readonly string[], systems: readonly
   SlidingSystem[]): SlidingFronts | undefined`, in `sliding-doors.ts`:
   - `{}` when `board` and `double-track` are offered (the platform, unchanged);
   - else `build` = the first offered build if `board` is not offered, and `carriage` = the carriage of the first
     offered 2-track system if `double-track` is not offered;
   - `undefined` when no build or no 2-track system is offered: the business offers no sliding doors.
   The command (decision 5) and the spec build (decision 7) call it. No other place decides a default.

5. **Commands refuse what is not offered (B68's `offeredItem`), only for a new choice.** In
   `createSlidingCommands`:
   - `setSlidingDoors(change)`: when the piece does not slide yet and `change !== null`, the change is applied over
     `slidingStart(offered builds, offered systems)`; `undefined` refuses with "Sliding doors are not offered here."
     Then, before `slidingProblem`: if `change.build` is set and differs from the current build, `offeredItem(items,
     'sliding-leaf-builds', build)`; if the system after the change (`slidingSetup(target).system.key`) differs from the
     one before (or the piece did not slide), `offeredItem(items, 'sliding-systems', key)`. A refusal reports the
     message and returns false. A change of decors, leaves on the same gear, soft close or panels on a saved retired
     build or gear is not refused.
   - `setSlidingPanels(index, layout: string, every)`: the layout through `offeredItem(items, 'panel-layouts',
     layout)`; its `entry.item.shares` replace the `PANEL_LAYOUTS` lookup. The heights come from one domain function
     `panelHeights(design, shares)` (decision 6).
   - Both join `item-setting-commands.test.ts`'s table (`setSlidingDoors (build)`, `setSlidingDoors (carriage)`,
     `setSlidingPanels`). Its `panels` setup needs a catalog that offers aluminium: use the `on`/`takenOn` the table
     already has, or a fixture that offers it.

6. **One rule for a layout's heights and for telling a split's layout.** In `sliding-doors.ts`:
   - `panelHeights(design, shares)`: `shares.map(s => Math.round((y1 - y0) * s * 10) / 10)` with `slidingHeights`
     (moved from the command, same numbers);
   - `panelLayoutOf(design, index, layouts)`: the first layout whose `panelHeights` equal the leaf's saved `at`
     (within 0.05 cm), `one` for a leaf with no split; else undefined.
   The panel's `layoutOf` uses it, so two layouts with the same number of transoms are told apart.

7. **The spec build checks the same choices.** In `build-from-spec.ts`, where `fronts.sliding` is given: apply it over
   `slidingStart(…)` from `offer.known` (refused at `.fronts.sliding` with "Sliding doors are not offered here." when
   undefined), and add `frontItems` entries `.fronts.sliding.build` → `sliding-leaf-builds` (when `build` is given) and
   `.fronts.sliding.carriage` → `sliding-systems` with the key of `slidingSystem(carriage ?? start, tracks === 3 ? 3 :
   2)` (when `carriage` or `tracks` is given). `notOffered` names what is offered, as today. The schema's enums stay
   (saved designs keep every build).

8. **The panel shows only what is offered, and keeps what the piece has.** `appendSlidingDoors(root, commands,
   catalog: CatalogPort)`; `decor-picker.ts` passes its `catalog`.
   - Build cards from `catalog.offered('sliding-leaf-builds')`, named by the entry's label; the panel rows for panels
     from `catalog.offered('panel-layouts')` (art from each item's shares, name from the label; an own layout without a
     " panel(s)" suffix shows its name as is).
   - The carriage segment from `offeredSlidingGear(offered systems).carriages`, named from `SLIDING_CARRIAGES`; the
     3-track button is disabled also when the current carriage has no offered 3-track system. The gear line names the
     carriage from `SLIDING_CARRIAGES`, not by comparing keys.
   - The glass swatches: "Front", then the offered materials whose category is `glass_mirror`, in offer order.
   - A piece's current build, carriage or glass that is no longer offered still shows, first and marked, as B82's
     handles panel keeps a finish (`withCurrent`-style); choosing another one works, choosing it back is refused by the
     command. The Sliding card is hidden when `slidingStart` gives `undefined`.
   - Since the cards now depend on the design (a kept item), build the build, carriage and swatch rows in
     `syncSlidingDoors` when their key changes, as the leaves row already does (`dataset.counts`).

9. **Closed lists.** `fronts-schema.ts` `build` → `{ "platform": "A leaf build selects a built-in leaf geometry; a
   business narrows the builds through sliding-leaf-builds (B83)." }`; `carriage` → `{ "platform": "A carriage is a
   property of the track system; a business narrows carriages through sliding-systems (B83)." }`. No entry opens B83
   afterwards (`git grep '"B83"' scripts` prints nothing).

10. **Catalog check.** `offeredSlidingCanStart` in `catalog/catalog-checks.ts`, added to `CATALOG_CHECKS`: a profile
    that offers any sliding system must offer a 2-track one and a leaf build. Refused with "Offer a 2-track sliding
    system: a piece starts sliding on two tracks." or "Offer a sliding leaf build." A profile that offers none of either
    passes: it offers no sliding doors. (If `allow: []` is refused by the profile schema, say so in the PR and leave
    "no sliding doors" out of scope.)

11. **Fixtures.**
    - `minimal.json`: `"sliding-leaf-builds": { "allow": ["board"] }`.
    - `joinery.json`: an own panel layout `low-rail`, "Low rail", one transom at 30 %.
    - Update `tests/fixtures/businesses/README.md`.

## Ordered commits

1. **Collections.** `SLIDING_LEAF_BUILDS_COLLECTION` and `PANEL_LAYOUTS_COLLECTION` (with own items and
   `panelLayoutProblems`), appended to the end of the list in `collections.ts`; `PanelLayoutDef`, `PanelLayout = string`; the `sliding-systems` comment. Collection and registry tests
   pass with the new entries.
2. **Domain rules.** `offeredSlidingGear`, `slidingStart`, `panelHeights`, `panelLayoutOf` in `sliding-doors.ts`, with
   unit tests in `sliding-doors.test.ts`.
3. **Commands.** `setSlidingDoors` and `setSlidingPanels` as decision 5; the item-setting walk rows.
4. **Spec.** Decision 7, with tests for a refused build and carriage and the filled start under `minimal`.
5. **Panel.** Decision 8; `decor-picker.ts` passes `catalog`.
6. **Catalog check and closed lists.** Decisions 9 and 10.
7. **Fixtures and tests.** Decision 11; `business-sliding-doors-minimal.test.ts` and
   `business-sliding-doors-joinery.test.ts` (one catalog per file).
8. **Docs.** `docs/doors.md` (sliding: what a business offers), `docs/business-studios.md` (the two collections, the
   gear through `sliding-systems`), `CLAUDE.md` "Where a change goes" (the Doors row names the sliding collections),
   and the B83 As-built note in `docs/multi-tenant-tasks.md` (what B83 added, what later tasks inherit).

## Acceptance criteria

- [ ] **Platform unchanged.** Under `platformCatalog()`: `offered('sliding-leaf-builds')` is `board, aluminium`;
      `offered('panel-layouts')` is `one, two, three, five`; `slidingStart` gives `{}`; the panel's build cards are
      "Plain", "Aluminium frame", its layout cards "One", "Two", "Three", "Five", its carriages "Bottom-running",
      "Top-hung", its swatches "Front" then the same glasses as `glassDecors` today (the same set; say in the PR if the order
      changed).
      Golden tests, baseline hashes and buildability pass unchanged.
- [ ] **Minimal retires aluminium.** Under `minimal`: the panel shows one build card, "Plain", and no layout card is
      visible; the swatches are "Front" only (it offers no glass). `setSlidingDoors({ build: 'aluminium' })` on a
      sliding board piece returns false and reports "Aluminium frame is not offered here."
- [ ] **A saved aluminium leaf still opens.** Under `minimal`, a design saved with `fronts.sliding = { leaves: 2,
      build: 'aluminium', panels: { '0': { at: [100] } } }` loads through the design codec, `slidingLeaves(design)[0]`
      has `build: 'aluminium'` and two panels, the panel shows "Aluminium frame" marked, and `setSlidingDoors({
      softClose: false })` and `setSlidingLeafDecor(1, <an offered decor>)` on it return true.
- [ ] **Own layout.** Under `joinery`: five layout cards, the last "Low rail"; `setSlidingPanels(0, 'low-rail', true)`
      on an aluminium piece saves `at = [panelHeights(design, [0.3])[0]]` on every leaf, and the panel marks "Low rail",
      not "Two". A `low-rail` with transoms 30 and 35 is refused by the profile check (neighbours under 10 apart).
- [ ] **Gear narrowed.** A test profile offering only `top-hung-double`: turning sliding on saves `carriage: 'top'`
      and `slidingSetup(...).system.key === 'top-hung-double'`; the carriage segment shows "Top-hung" only; the
      3-track button is disabled; `setSlidingDoors({ carriage: 'bottom' })` is refused. A profile offering only
      `triple-track` is refused by `offeredSlidingCanStart`.
- [ ] **Spec.** Under `minimal`, a spec with `fronts.sliding.build: 'aluminium'` is refused at `.fronts.sliding.build`
      naming `board`; under the top-hung test profile a spec with `fronts.sliding: {}` builds a top-hung piece.
- [ ] **Closed lists.** `fronts-schema.ts` `build` and `carriage` are platform; `npm run check:architecture` passes and
      no closed-list entry names B83.
- [ ] `item-setting-commands.test.ts` covers the build, the carriage and the layout.

## Tests to run

- `sliding-doors.test.ts`, `fronts-saving.test.ts`, `item-setting-commands.test.ts`, `offered-item.test.ts`, the new
  `business-sliding-doors-*.test.ts`, and the spec tests (`git grep -l "buildFromSpec" tests`).
- The `resolve-collection`, `collection-registry`, `catalog-checks` and `business-profile*` tests, `catalog-codec.test.ts`,
  and every `business-*joinery*` and `business-*minimal*` test.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Not the whole suite: CI runs it.

In the PR, report each acceptance criterion with its evidence (test name or command output), and what was not verified
(for example the panel in a real browser, if you did not run it).
