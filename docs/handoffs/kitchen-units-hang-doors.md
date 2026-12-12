# Handoff: Kitchen units hang doors (one door system for every piece)

## Context

The owner decided on 2026-12-12: "Do the right design… including contextual actions! I want consistency all over the app".

Today a kitchen unit has no doors of its own:
- `KITCHEN_MODULE.wholeDoors: false`, and every kitchen unit has `doors: 'none'`.
- Its fronts are fittings that are door and inside in one item. The `cupboard` fitting ("Cupboard door") is a hinged door with shelves.
- So taking a wall cabinet's door off deletes its shelves.
- A plain Base, Wall or Tall cabinet starts with no door at all, because its preset has `parts: []`.

Kitchen units must hang doors from the same door system as wardrobes and storage pieces:
- the door is separate from what is inside;
- doors are laid out, drawn, joined, separated, taken off and put back exactly as on a wardrobe;
- the same leaf toolbar applies.

Fittings that show their own front stay as they are: drawers, appliances, pull-outs, the flap and the blind corner.

This work is based on **`develop`**. `feature/business-studios` is already merged into it. The PR targets `develop`.

## Read first

Read in this order:
1. `CLAUDE.md`.
2. `docs/doors.md` in full.
3. `docs/furniture.md`:
   - the module table;
   - "Fronts close the unit";
   - the kitchen front tools paragraph;
   - Known limits.
4. On develop, the newest door and interior work, which this task builds on. Read the commits and their code:
   - `d1718449` "Doors: a door closes a compartment, never drawers alone":
     - `src/domain/wardrobe/door-contents.ts`: `doorContents`, `coverProblem`, `frontsBehindDoors`;
     - `scripts/check-door-cover.cjs`.
   - `e2f4e98c` "Interior: a piece read as boards, products and the openings between them": `src/domain/interior/interior.ts`, `interiorOf`, the `opening` trait.
   - `0af2edd3` "Shelves: a shelf board is chosen, dragged and removed as a board".
   - `59c1154c` "Kitchen units: a cupboard or an appliance over another fitting stands on a fixed shelf": `kitchen-seats.ts`, the `seated` trait.
   - `1455c5a6` "Kitchen fronts: doors open and close…", which gave kitchen fittings item-level tools:
     - `itemFrontTools`, `kitchenFrontSwings` and `itemDoorLeaves` in `src/domain/drawings/fronts.ts`;
     - `src/presentation/viewport/front-swing.ts`;
     - the `item-hinge` action;
     - `scripts/check-fitting-tools.cjs`;
     - `tests/architecture/item-front-tools.test.ts`.

     This task replaces its cupboard, sink and corner door handling: those doors become door-system leaves.
5. The files under "What exists today".

## Branch

- Work on `claude/kitchen-units-hang-doors`, made from the branch you were started on (develop plus this handoff).
- Before you open the PR, merge `origin/develop` into your branch; never rebase.
- One PR into `develop`, titled "Kitchen units hang doors". If it grows past one review, stop at a green commit boundary below and say so in the PR.

## What must not change

- **Wardrobes and storage pieces:**
  - golden output (`tests/architecture/golden.test.ts`);
  - buildability;
  - `door-contents.test.ts`;
  - every wardrobe door opening, leaf and Make step;
  - `check-door-cover.cjs`, `check-door-shaping.cjs`, `check-leaf-toolbar.cjs` and `check-open-doors.cjs` stay green.
- **Fittings that show their own front keep it:**
  - drawers: `cutlery`, `pan`, and the hob's drawer;
  - the `flap`, and the appliances (oven, microwave, washer, dryer, hood);
  - the integrated `fridge` and `dishwasher` door panels;
  - `cargo`, `pantry`, `corner`, `cover`, the kitchen `basket`;
  - `niche` (open shelf).
- **No profile, parameter, limit or collection key changes.**
  - `cupboard` keeps its key, heights and the profiles' `cupboardMin/MaxHeight`; only its label changes.
  - Never move a limit (`min`/`max`, a profile's ranges) to make something fit.
- **Saved kitchens open looking as they did.**

## What exists today (develop at `d1718449`; re-check each line)

**Door spaces:**
- `cabinetDoorAreas` (`src/domain/wardrobe/door-layout.ts:135`): door openings split by structural boards only.
- `cabinetDoors`/`cabinetDoorLeaves` (`:212`) group them by `join`.
- `door-contents.ts` decides what a door closes and refuses a door over drawers alone.
- `frontsBehindDoors` returns nothing for a kitchen (`isKitchen`).

**Kitchen:**
- `kitchen-module.ts:18`: `wholeDoors: false`.
- `kitchen-design.ts`: `KITCHEN_PRESETS`. Plain Base, Wall, Tall and Laundry sink have `parts: []`; `createKitchenDesign` sets `doors: 'none'`.
- `STARTING_KITCHEN_PRESET` finds the plain preset by `parts.length === 0`.
- A unit with no preset starts with `unit.storage = [['cupboard', h]]` (`kitchen-units.ts`).
- `fittings.ts:201`: `cupboard` has `opens: 'side'`, traits `front`, `sideHandle`, `seated`.
- The `sink` has `front`, `sideHandle` and `appliance`, so `piecefronts` labels its door 'Sink'. Make then fits an appliance kit with no hinges (a bug this task removes).

**Fronts and boards:**
- `src/domain/drawings/fronts.ts` builds one front per kitchen item:
  - side fronts split by `fridgeSplit`, so a cupboard over 140 cm is two doors in Make and one in 3D;
  - `covered` is `!kitchen && doors !== 'none'` (`:171`);
  - the corner `faceWidths` clipping is done there.
- `cabinet-boards.ts` cuts kitchen fronts in its kitchen branch (stock `front`) and cupboard shelves from `opens === 'side'`.

**3D:**
- `kitchen-fitting-renderer.ts` draws cupboard and sink doors with `doors(...)` on `front-swing.ts` pivots, plus shelves.
- `door-renderer.ts` returns early on `doors === 'none'`.
- `front-animation.ts` and `scene-picking.js` special-case kitchens.

**Handles:**
- 3D puts a kitchen door's handle by `HANDLE_REACH` against the unit's elevation.
- Make uses `handlePlacement(..., handleHeightOf(design))`: 1000 mm in piece-local y.
- So a 70 cm wall unit's handle is at the bottom in 3D and near the top in Make. Check this on develop; fix it with one rule.

**Editor:**
- Draw doors, layouts and the panel's door grid are gated by `wholeDoors` (`door-mode.ts`, `door-spaces.ts`, `furniture.css`, `mount-editor-bindings.js`, `inspector-presenter.js`).
- `scene-selection.js` picks a leaf only when `doors !== 'none'`.
- `door-style-picker.ts` hides the style picker for kitchens.
- `kitchen-storage.ts` counts doors from fitting traits.
- `kitchen-art.ts` draws card art.

**Saving:**
- The codec already accepts `doors` and `fronts.leaves`/`join`/`openByDefault` on any cabinet.
- The only load path is `projectToScene` (`application/projects/editor-mapper.ts`), beside `reconcileInstallation`.

## Decisions

1. **A door space leaves out the fronts a fitting shows itself.**
   - Add `ownsFront(kind)` to the registry: the `front` trait, or `kitchenFrontOpening(kind)` of `'pull'` or `'open'`. Never a list of kinds.
   - Door spaces are `cabinetDoorAreas` less those fronts' rectangles:
     1. cut into bands at each owned front's `y0` and `y1`;
     2. take the owned x-ranges out;
     3. merge equal-width neighbours vertically;
     4. number rows bottom to top, then left to right.
   - Take the rectangles from the one function `piecefronts` uses (move `kitchenFrontRect`'s use there), so the two never disagree.
   - Read the interior model (`interiorOf`) where it already gives products and openings. Do not build a second interior reader.
   - Wardrobes are unchanged: no wardrobe fitting owns a front. A test proves every wardrobe's door spaces equal `cabinetDoorAreas`.
   - `door-contents.ts` keeps working for kitchens. A kitchen space with shelves or free room takes a door. A kitchen drawer owns its front, so it is never in a door space.
2. **`KITCHEN_MODULE.wholeDoors: true`.** Rewrite its comment: kitchen units hang doors over their open spaces; fittings that show their own front stay theirs.
3. **`cupboard` becomes the inside only.**
   - Name "Shelves", `itemName` "Cupboard shelves", why "Adjustable shelves, behind a door or open", menu group `shelves`.
   - Drop `front`, `opens` and `sideHandle`. Keep `seated`, the heights and `shelfSupports`.
   - Its shelves come from the fitting itself in 3D, boards and `piecefronts`'s `inside`, keeping `kitchenShelfSpan` and `shelfHeights`.
   - If it fits the interior model's `opening` trait (a use of open room), give it that trait and follow the `opening` rules from `0af2edd3`. Say which in the PR.
4. **`sink` becomes the inside only.**
   - It keeps `whole: ['base']`, `worktop` and `appliance`, and drops `front`, `opens` and `sideHandle`.
   - Its unit's door is an ordinary door: hinges, swing, leaf-size rules. No appliance kit.
5. **A kitchen door fits as a kitchen front does today.**
   - A module states its door fit in `FurnitureModule`, read by `doorFit`, never by `product ===`.
   - Kitchen edge reveal: half a reveal at the plinth and top, reaching over the bottom and top boards as `kitchenFrontRect` does.
   - Standoff: the front sits on the carcass edge (middle at half the thickness), as `cabinet-boards.ts` cuts kitchen fronts.
   - A plain 60 × 72 base unit's door rectangle equals today's full-height cupboard front exactly. A test proves it.
6. **One handle height for every door.** `doorHandleHeight(design)` in `front-values.ts`:
   - the kitchen rule (the edge nearest `HANDLE_REACH` against the unit's elevation; move the constant into the domain and classify it in `scripts/fixed-constants.json`);
   - else `handleHeightOf`.
   - Used by `door-renderer.ts`, `make-hardware.ts`, `door-facts.ts`, `make-sliding.ts`.
7. **Corner returns, shared.** `clipToFaceWidths(fronts, faceWidths)`, used by `piecefronts` and `renderCabinetDoors` (pass `faceWidths` from `cabinet-layout-renderer.js`). A covered part is the fixed "Corner return panel".
8. **Fronts, boards and 3D:**
   - `covered = doors !== 'none'` for every product.
   - The kitchen branch emits only fitting-owned fronts; door leaves come from `cabinetDoorLeaves` and `clipToFaceWidths`.
   - `fridgeSplit` applies to fridges only.
   - `frontsBehindDoors` no longer returns early for kitchens. A kitchen front never stands behind a door, because door spaces leave owned fronts out.
   - Kitchen door boards take the door branch of `cabinetBoards`, cut at `frontThicknessOf`.
   - `renderCabinetDoors` draws kitchen doors with the wardrobe leaf code (style, hinges, handle, swing); `kitchen-fitting-renderer.ts` draws no doors. Reuse it; never keep a second door drawing.
   - `front-animation.ts` and `scene-picking.js` lose their kitchen special cases.
   - Check that a vertical divider in a kitchen unit is cut in `cabinetBoards`. If not, cut it: hinges need a board.
9. **Presets start closed.**
   - Base, Wall and Tall cabinet become `parts: [['cupboard', 1]]`. The Laundry sink keeps no parts and gets a door over its space.
   - `createKitchenDesign` writes `doors: doorsHung(design)` and never `openByDefault`, so every space with something to close starts with a door.
   - `STARTING_KITCHEN_PRESET` is found by key, not `parts.length === 0`. `reset` keeps working. Card art draws the doors as created.
10. **Saved kitchens.** Add `src/domain/kitchen/kitchen-door-migration.ts`, called in `projectToScene` beside `reconcileInstallation`. It is idempotent.
    - **Legacy:** `product === 'kitchen' && doors === 'none' && !fronts?.openByDefault && no fronts.leaves entry sets leaves`.
    - **Then:**
      - `doors = doorsHung(design)`;
      - a space that held a `cupboard` or `sink` keeps a door (default leaf count; the item's `hinge` moves to the space's `fronts.leaves[...].hinge` for a single leaf);
      - every other space gets `leaves: 0`.
    - Stacked cupboards with no board between them become one door; say so in the PR.
11. **One toolbar for every front.**
    - A tap on any door (wardrobe, storage piece or kitchen) chooses the leaf, with the wardrobe leaf toolbar: Doors menu, Style, Handle, Material, Open.
    - `itemFrontTools` (from `1455c5a6`) now covers only fittings that own their front:
      - Material where the front is cut;
      - Hinge side on a pull-out with `sideHandle`;
      - Open where a moving front is registered.
    - Shelves gets no front tools. Remove what no longer applies (the cupboard and corner item-door code, and `item-hinge` for doors) and keep one way.
    - Show the style picker for kitchens if the style is set there for wardrobes. Keep one way for both modules.
    - `kitchen-storage.ts` counts doors from `cabinetDoors`.
12. **Add item in a kitchen space with Shelves.** Adding a drawer below the shelves shrinks Shelves to make room, or removes it below its minimum, instead of refusing. Use the existing `opening`/`kitchen-fit` rules; never move a limit.
13. **Re-recorded fixtures** (resolved catalogs for the label, `public-surfaces.json` only for an intended toolbar change, creation snapshots): name each in the PR with its reason.
14. **Docs:**
    - `docs/doors.md`: kitchen units hang doors; a door space leaves out owned fronts; a wardrobe or storage piece starts open, a kitchen unit starts closed.
    - `docs/furniture.md`: the module table, "Fronts close the unit", the fitting list, the front tools, Known limits.
    - `docs/adding-a-fitting.md` (what `front` means).
    - The `CLAUDE.md` doors and kitchen rows: change only those lines.

## Ordered commits

1. **Move only:** the owned-front rectangles and `clipToFaceWidths` into their own module. No behaviour change.
2. `ownsFront` and the door spaces less owned fronts, with the wardrobe-equality test.
3. Module door fit and `doorHandleHeight` (the wall-unit handle fix), with Make-versus-3D tests.
4. `cupboard` and `sink` inside-only; `wholeDoors: true`; fronts, boards, 3D, animation and picking.
5. Presets and the starting preset; card art.
6. Load migration and its tests.
7. Toolbar: leaf for every door, `itemFrontTools` narrowed, Add item shrinks Shelves.
8. Fixtures re-recorded, with the reasons in the commit body.
9. Browser checks:
   - kitchen cases in `check-fitting-tools.cjs`, `check-leaf-toolbar.cjs`, `check-door-shaping.cjs`, `check-door-cover.cjs`;
   - a wall unit door taken off and put back.
10. Docs.

## Acceptance criteria

1. **Wall cabinet** (`createKitchenDesign('upper')`, 60 × 70): one door with 1 leaf, and a Shelves item with its shelves.
   - `takeDoorOff` leaves the Shelves item and the same shelf boards in `cabinetBoards`, and no door board.
   - `putDoorOn` restores the door.
   - Removing Shelves keeps the door.
2. **Base cabinet**, 60 wide: 1 door. 100 wide: a pair. **Tall cabinet**: split as the door limits say, the same in Make and 3D.
3. **Drawers preset:** no door, and its drawers keep their handles. **Oven tower:** exactly 2 doors over its two Shelves spaces. **Sink:** a door with hinges and a swing in Make, no appliance kit.
4. **Corner unit:** the covered part is the fixed return panel in Make and 3D.
5. **Make versus 3D:** for every kitchen preset, the front rectangles, leaf counts, hinge sides and handle positions agree (`front-style-agreement.test.ts`). A 60 × 70 wall unit's handle is within 10 cm of its bottom edge in both.
6. **Migration:** a saved kitchen with a `cupboard` hinged right, a drawer unit and an empty base unit opens with the door hinged right, the drawers unchanged and the empty unit open. Save and reload gives the same; twice is a no-op.
7. **Wardrobes:** every wardrobe's door spaces equal `cabinetDoorAreas`. Golden, buildability and `door-contents.test.ts` are unchanged.
8. **Browser:** `check-fitting-tools.cjs` passes at 1440 for every fitting and door kind, and at 375 for a kitchen wall unit door, a drawer and a wardrobe door. `check-door-cover`, `check-door-shaping`, `check-leaf-toolbar`, `check-open-doors` and `check-door-selection` pass at both sizes. Attach the output.
9. **Build:** `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture` and `npm run build` pass. The architecture ratchet does not grow.

## Tests to run

- `node --import tsx --test tests/architecture/{kitchen*,door-*,front-*,item-front-tools,buildability,golden,corner-fronts,laundry,fridge-housing,rule-*,parameter-fitting-heights,parameter-starting-sizes,resolved-catalogs,furniture-offer,features,interior*}.test.ts`,
  plus the new tests, and `node --test tests/contextual-actions.test.cjs`.
- The browser scripts above, with Vite running. In a cloud session use `/opt/node-tools/node_modules/playwright` and `CHROME_PATH=/opt/pw-browsers/chromium`.
- Do not run the whole suite locally: CI runs it on every push.

**Report in the PR:**
- each criterion with its evidence;
- the re-recorded fixtures;
- differences from this handoff, with reasons;
- what you did not run.
