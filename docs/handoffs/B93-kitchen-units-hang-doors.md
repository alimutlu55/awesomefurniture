# B93 handoff: Kitchen units hang doors

## Context

The owner decided on 2026-12-12 that kitchen units use the wardrobe door system. A door is separate from what is inside:
- taking a wall cabinet's door off leaves its shelves;
- a plain Base, Wall or Tall cabinet starts with a door;
- doors are laid out, drawn, joined, separated, taken off and put back exactly as on a wardrobe.

B92 made the shared door code ready (`doorOpenings`, `behindDoor`, kitchen door fit, `doorHandleHeight`,
`clipToFaceWidths`). B93 is the switch. It must be one PR, so that 3D, Make, the drawings and saving never disagree.

## Read first

Read in this order:
1. `CLAUDE.md`.
2. `docs/doors.md`.
3. `docs/furniture.md` (:17-40, :73-91, Known limits).
4. `docs/handoffs/B92-door-openings-for-fitting-fronts.md` and its As built in `docs/multi-tenant-tasks.md` (B92).
5. `docs/business-studios.md`: "The profile" and "Stamping". Presets and fittings are collections; read how a renamed
   label reaches the resolved catalogs.
6. The files in "What exists today".

## Branch

- Branch: `claude/biz-B93-kitchen-units-hang-doors`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check: `git log --oneline origin/feature/business-studios | grep "Mark B92 done"` prints one line, and that
  commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B93 runs alone. When the base moves, merge it into your branch; never rebase. Never merge or cherry-pick `develop`.

## What must not change

- **Wardrobes and storage pieces:** golden output, buildability and every wardrobe test stay as they are.
- **Fittings that show their own front** keep it: drawers (`cutlery`, `pan`, the hob's drawer), the flap, appliances,
  the integrated fridge and dishwasher doors, `cargo`, `pantry`, `corner`, `cover`, the kitchen `basket`, and `niche`
  (open).
- **No profile, parameter, limit or collection key changes.** `cupboard` keeps its key, its heights and the profiles'
  `cupboardMin/MaxHeight` (`tests/fixtures/businesses/*/profile.json`). Only its label changes. Never move a limit.
- **Saved kitchens** open looking as they did: the same doors where there was a door, and open where it was open.

**The owner's decision covers furnidraw.com** (2026-12-12, "I want consistency all over the app"). For this change only,
it overrides B91's "nothing changes on furnidraw.com". Every changed fixture is re-recorded on purpose and named in the PR.

## What exists today (at the B92 merge; re-check each line on your base)

**Kitchen presets** (`src/domain/kitchen/kitchen-design.ts`):
- `KITCHEN_PRESETS` (:20-50). Plain Base, Wall, Tall and Laundry sink have `parts: []`. `createKitchenDesign` sets
  `doors: 'none'` (:122).
- `STARTING_KITCHEN_PRESET` finds the plain preset by `parts.length === 0` (:65).
- `reset` relies on preset key = unit key (`kitchen-module.ts:39`).
- A unit with no preset (`newDesign`/`newDesigns`, a business's own unit type) already starts with
  `unit.storage = [['cupboard', h]]` (`kitchen-units.ts:36,38,40`).

**The `cupboard` and `sink` fittings** (`fittings.ts:194-196`, `:203-206`) carry `front`, `opens: 'side'` and
`sideHandle`. The sink also has the `appliance` trait, so `piecefronts` labels its door 'Sink'. Make then fits an
appliance kit with no hinges and no swing (`fronts.ts:105` → `make-hardware.ts:104,323,370`). That is a bug this task
removes.

**The kitchen branch of `piecefronts`** (`fronts.ts:102-154`):
- It builds one front per item.
- For `opens 'side'` it splits rows by `fridgeSplit` for any side front. So a cupboard taller than 140 cm becomes two
  doors in Make but one in 3D: the KNOWN entry in `front-style-agreement.test.ts:24-28`, and the doors.md known limit
  (:212-214).
- It adds shelves for side fronts (:143-152).
- `covered` is `!kitchen && doors !== 'none'` (:166).

**`cabinetBoards`** sends kitchen fronts to the kitchen branch (`cabinet-boards.ts:242-246`, stock `front`) and
cupboard shelves from `opens === 'side'` (:191-194).

**3D:**
- `kitchen-fitting-renderer.ts` draws cupboard and sink doors as plain meshes (`doors(...)`, :107-112), with shelves
  (:111).
- `door-renderer.ts` returns early on `doors === 'none'` (:44).
- `front-animation.ts:101-102` treats kitchen swing fronts as fixed.
- `scene-picking.js:67-71` special-cases kitchens.

**Editor:**
- `scene-selection.js:30-38` picks a leaf only when `doors !== 'none'`.
- Draw doors, the door layouts and the panel's door grid are gated by `wholeDoors` (`door-mode.ts:58,82`,
  `door-spaces.ts:39`, `furniture.css:46`, `mount-editor-bindings.js:257`, `inspector-presenter.js:73`).
- `door-style-picker.ts:67` hides the style picker for kitchens.
- `kitchen-storage.ts:15-16,27` counts doors from fitting traits.
- `kitchen-art.ts:41-42,59` draws an empty unit open, and a pair line for a cupboard or sink.
- `kitchen-suggestions.ts:38` has the copy "Drawers, doors and shelves".

**Saving:**
- The codec already accepts `doors` and `fronts.leaves`/`join`/`openByDefault` on any cabinet
  (`project-codec.ts:182-183,271`).
- The only load path is `projectToScene` (`application/projects/editor-mapper.ts:89-130`), beside
  `reconcileInstallation` (:127-128).
- `schemaVersion` stays 1.

## Decisions (decided by the orchestrator, 2026-12-12)

1. **`KITCHEN_MODULE.wholeDoors: true`.** Rewrite its comment: kitchen units hang doors over their open spaces, and
   fittings that show their own front stay theirs.

2. **`cupboard` becomes the inside only.**
   - Name: "Shelves". `itemName`: "Cupboard shelves".
   - `why`: "Adjustable shelves, behind a door or open".
   - Drop `front`, `opens` and `sideHandle`; menu group `shelves`.
   - Keep the key, the heights and `shelfSupports`.
   - Its shelves come from the fitting itself in 3D, boards and `piecefronts`'s `inside`, not from `opens === 'side'`.
     Keep the `kitchenShelfSpan` insets and `shelfHeights`.
   - `smallestFront` (`kitchen-fit.ts:27-28`) keeps reading the fitting minimums. "Fronts close the unit" now means:
     a kitchen space starts closed by a door, and no fitting leaves a strip lower than the smallest fitting.

3. **`sink` becomes the inside only.** It keeps `whole: ['base']`, `worktop` and `appliance`, and drops `front`,
   `opens` and `sideHandle`. Its unit's door is an ordinary door: hinges, a swing and the leaf-size and swing rules.
   This fixes the appliance-kit bug. 3D draws nothing inside the unit for it; the worktop sink stays in the run
   renderer.

4. **Plain presets start closed.**
   - Base, Wall and Tall cabinet become `parts: [['cupboard', 1]]`. The Laundry sink is a `sink-top` unit with no
     parts: it gets a door over its empty space.
   - `createKitchenDesign` writes `doors: doorsHung(design)` (glass when the front decor is glass) and never
     `openByDefault`, so every open space starts with a door.
   - `STARTING_KITCHEN_PRESET` is found by key (`'base'`, the kitchen module's starting unit), not by
     `parts.length === 0`. `reset` keeps working.
   - Every preset with fittings gets doors over its remaining spaces. Examples: the oven tower's two cupboards, the
     tall cargo's cupboard, the larder's cupboard, the laundry wall cupboard and the cleaning cupboard.

5. **`piecefronts` and `cabinetBoards`:**
   - `covered = doors !== 'none'` for every product.
   - The kitchen branch emits only fitting-owned fronts (`ownedFrontRects`).
   - Door leaves come from `cabinetDoorLeaves` and `clipToFaceWidths`.
   - `fridgeSplit` applies to fridges only.
   - `innerFrontBehindDoor` is per space (B92).
   - Kitchen door boards take the door branch (stock `door`) before the kitchen-front branch, with the kitchen fit
     from B92. They are cut at `frontThicknessOf`, as today.
   - Remove the `front-style-agreement` KNOWN entry and the doors.md tall-cupboard limit.

6. **3D:**
   - `renderCabinetDoors` draws kitchen doors with the same leaf code as wardrobes: style, hinges, handle by
     `doorHandleHeight`, swing registered.
   - Pass `faceWidths` so a corner-covered part is the fixed return panel.
   - The kitchen renderer draws shelves for `cupboard` and nothing for `sink`.
   - `front-animation.ts`: the kitchen special case goes; what is still is boards with no registered motion.
   - `scene-picking.js`: the kitchen special case goes.
   - Reuse the wardrobe leaf builders; do not keep a second door drawing in `kitchen-fitting-renderer.ts`.

7. **Editor:**
   - Draw doors, the layout cards and the panel's door grid show for kitchen units.
   - A tap on a kitchen door chooses the leaf. The leaf toolbar is the wardrobe's own: Doors menu (1 or 2 leaves,
     Separate, Take door off, Draw doors), Style, Handle, Material, Open.
   - A tap on the shelves behind an open door, or in an open space, chooses the Shelves item. Its toolbar is the item
     toolbar.
   - Show the style picker for kitchens (`door-style-picker.ts:67`) if the kitchen's front style is chosen there, as
     for wardrobes. If it would be a second way to set the same thing, keep one, say which in the PR, and do the same
     for both modules.
   - `kitchen-storage.ts` counts doors from `cabinetDoors`. Kitchen card art draws a unit's doors from its preset as the
     created design has them.

8. **Saved kitchens (load migration).** Add `src/domain/kitchen/kitchen-door-migration.ts`, called in
   `projectToScene` beside `reconcileInstallation`. It is idempotent.
   - **Legacy:** `product === 'kitchen' && doors === 'none' && !fronts?.openByDefault && no fronts.leaves entry has
     leaves`.
   - **Then:**
     - `doors = doorsHung(design)`;
     - every opening (`doorOpenings`) that held a `cupboard` or a `sink` keeps a door, with its default leaf count;
     - every other opening gets `leaves: 0` (stays open, as it looked);
     - a cupboard or sink item's `hinge` moves to its opening's `fronts.leaves["b.r"].hinge` (a single leaf only).
   - Two stacked cupboards with no board between them become one door. A cupboard over 140 cm is one door. Kitchen
     partitions become flush (`partitionSetbackFor`). Say all of these in the PR.
   - New designs never look legacy: creation writes `doors: 'hinged'`, and taking the last door off writes `leaves: 0`
     or `openByDefault`.

9. **Fixtures.** Re-record `tests/fixtures/resolved-catalogs/*.json` for the label change, and any new-piece or
   creation-path snapshot the kitchen presets feed. Name each re-recorded file in the PR with its reason.
   `public-surfaces.json` should not change; if it does, explain why.

10. **Docs:**
    - `docs/doors.md`: kitchen units hang doors. The opening rule from B92. "Nothing hangs doors on its own" now reads:
      a wardrobe or storage piece starts open; a kitchen unit starts with a door on each open space.
    - `docs/furniture.md`: the module table's `wholeDoors` row, "Fronts close the unit", the fitting list (Shelves),
      and Known limits.
    - `docs/adding-a-fitting.md:37-40`: what the `front` trait now means for kitchens.
    - `CLAUDE.md`: the kitchen row of "Where a change goes". Only add or change those lines.

## Ordered commits

1. **Registry:** `cupboard` and `sink` inside-only; `ownsFront` follows. Renderer, boards and fronts shelves from the
   fitting. Tests updated.
2. **`wholeDoors: true`**, plus `piecefronts`, `cabinetBoards`, door renderer, animation and picking, so kitchen doors
   are door-system leaves.
3. **Presets, `createKitchenDesign`, starting preset, reset and card art.**
4. **The load migration** and its tests: legacy kitchens, idempotence, save and reload.
5. **Editor:** Draw doors and layouts for kitchens, the leaf toolbar, style picker, storage panel and suggestions copy.
6. **Fixtures re-recorded**, with the reason in the commit body.
7. **Docs.**

## Acceptance criteria

1. **Wall cabinet.** `createKitchenDesign('upper')`, 60 × 70: one door with 1 leaf, and a Shelves item with its shelves
   (`shelfHeights`).
   - Taking the door off (`takeDoorOff`) leaves the Shelves item and the same shelf boards in `cabinetBoards`, and no
     door board.
   - Putting it back (`putDoorOn`) restores the door.
   - Removing the Shelves item with the door on keeps the door, and the space is empty behind it.
2. **Base cabinet** (60 × 72): one door. A 100-wide base cabinet: a pair. **Tall cabinet** (60 × 200 or the registry
   height): split as the door limits say, the same in Make and 3D.
3. **Drawers preset:** no door. **Oven tower:** exactly 2 doors, over its two shelves spaces. **Sink:** one door, or a
   pair at 90+ wide. Make gives it hinges and a swing, and no appliance kit.
4. **Corner unit:** its door's covered part is the fixed "Corner return panel" in both Make and 3D. `corner-fronts.test.ts`
   stays green or is updated with a reason.
5. **Make versus 3D:** for every kitchen preset, the front rectangles, leaf counts, hinge sides and handle positions of
   `piecefronts` match the 3D scene's door leaves (extend `front-style-agreement.test.ts`). The KNOWN entry is gone.
6. **Migration:**
   - A saved kitchen of today with a `cupboard` (hinge `'right'`), a drawer unit and an empty base unit opens with the
     cupboard's door hinged right, the drawers unchanged, and the empty unit open.
   - Saving and reloading gives the same design. Running the migration twice is a no-op.
7. **Buildability** over every kitchen unit and preset in every joint system has no new defect.
8. **Guards:** golden unchanged, `npm run check:boundaries` and `npm run check:architecture` pass, and the ratchet does
   not grow.

## Tests to run

- `node --import tsx --test tests/architecture/{kitchen*,door-*,front-*,buildability,corner-fronts,laundry,fridge-housing,rule-*,parameter-fitting-heights,parameter-starting-sizes,resolved-catalogs,furniture-offer,golden}.test.ts`,
  plus the new `kitchen-door-migration.test.ts`.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Browser: `scripts/check-door-shaping.cjs`, `check-leaf-toolbar.cjs` and `check-open-doors.cjs` (the wardrobe cases
  stay green), and a short kitchen run of the same scripts if they take a design. B94 adds the full kitchen cases.
- **Report:** each criterion with its evidence, the re-recorded fixtures, and what you did not run.

## Size and risks

L. Risks:
- a missed reader of the old kitchen fronts (grep `opens === 'side'`, `isKitchen`, `product === 'kitchen'` in
  `drawings/`, `make/`, `viewport/` and `editor/`);
- row keys moving when a drawer is added beside a door (accepted; the same happens on a wardrobe when a fixed shelf is
  added);
- corner units.

If the PR grows past what one review can hold, stop after commit 4 and say so in the PR. The orchestrator may split it.
