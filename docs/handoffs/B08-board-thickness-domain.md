# Handoff B08 · Board thickness in the domain

## Context in three sentences

B07 checks whether hardware fits a board thickness, and B19 records every available thickness as a
material stock item. B08 connects those two frameworks to saved construction and board geometry so a
19 mm cabinet is built with 19 mm boards and its shelves fit the resulting openings. B09 moves the
remaining editor, 3D and export readers onto the values B08 provides.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md) for layers, commands and guards.
2. [The plan](../multi-tenant-tasks.md) for D2–D5, D10, D13, the rules for every task, and B08–B09.
3. [B07](B07-hardware-limits.md) and [B19](B19-own-materials.md) for hardware ranges and stock grouping.
4. [Business studios](../business-studios.md) and [Adding a parameter](../adding-a-parameter.md) for the registry,
   catalog and stamp contracts.

## Branch

Start from the current plan branch. This handoff was checked against `e2209f93`, which contains B07, B19 and
the decision to defer B00. Use the existing sample studios and automated tests.

```sh
git fetch origin claude/furnidraw-multitenant-saas-kchlnn
git merge-base --is-ancestor e2209f93 FETCH_HEAD
git switch -c claude/biz-B08-board-thickness-domain FETCH_HEAD
```

Open the PR against `claude/furnidraw-multitenant-saas-kchlnn`. The implementing agent pushes only the task
branch. Run `npm ci` if the checkout has no dependencies.

## Scope and compatibility

- B08 owns the new stock-backed values, their save/load path, their use in physical boards, and the inputs
  to buildability checks. B09 owns the remaining editor controls, 3D, sketch, drawings and export readers.
- Preserve the public app's golden outputs, existing supported edits, saved material IDs and per-part
  overrides. Older designs must reopen with the geometry they had before this task.
- Keep stock in whole millimetres at the registry, material and save boundaries. Geometry and
  `Board.cut.thickness` use centimetres. Test both representations at the boundary.
- Keep front and backing dimensions independent of new carcass selections. B12 owns back construction
  settings, B13 owns front settings, and B30 owns runner methods, drawer bottoms and grooves.

## What exists today, verified at `e2209f93`

| Code | Behaviour that B08 has to account for |
|---|---|
| `src/domain/make/board-parameters.ts:13` and `:32` | Carcass and shelf parameters exist for wardrobes. Shelves inherit carcass thickness unless overridden. The existing whole-wardrobe assignment also changes the back when necessary and clears part thickness overrides. There is no drawer-box stock parameter. |
| `src/domain/wardrobe/carcass.ts:20–46` | Separate readers duplicate the board parameter fallbacks. Kitchen carcass reads fixed `PANEL`. The horizontal divider's saved ordinate uses the legacy offset to keep the underside in place. |
| `src/domain/drawings/cabinet-boards.ts:26`, `:109–137`, `:164–190` | Kitchen shelves are **16 mm** without saved materials and **18 mm** with them. Wardrobe shelf boards and horizontal dividers can use different stock, yet their broad stock category is still `carcass`. Use the board's role and explicit `decorId` to identify its material. |
| `src/domain/kitchen/kitchen-design.ts:45` | `kitchenInside` still subtracts two fixed boards. A stamped kitchen needs its fitting heights and board geometry to agree. Existing left/right end-panel settings are separate from the carcass sides. |
| `src/domain/materials/configured-materials.ts:14–34` and `:63–71` | The design saves `carcassDecorId`, `frontDecorId` and optional `drawerDecorId`, but has no shelf stock ID. Linked finishes currently use one exact ID. `materials-schema.ts:24` enforces equality when linked. |
| `src/domain/materials/material-stocks.ts:10` and `src/domain/materials/decor-catalog.ts:36` | `stocksOf` receives its item list explicitly and groups by maker, code and surface within the given zone. `findDecor` looks up already-saved IDs through installed items and the platform fallback. |
| `src/domain/catalog/stamp.ts:20–41` and `src/domain/construction/parameter-registry.ts:23–28` | B05 stamps collection slots first, then calls the parameter assignment with a design and number. The same registry wraps assignments in B07's hardware check. Offered materials are available on the catalog passed to the stamp, but the assignment currently receives none. |
| `src/domain/construction/parameter-limits.ts:25` and `:56–58` | `fixedPanelThroughMm` reads carcass geometry. A registry import from the carcass would close a dependency loop through `parameter-registry.ts` → `parameter-limits.ts` → `carcass.ts`. Kitchen parameters also import `plinthOf` from the carcass. |
| `src/domain/make/drawer-box.ts:77–118` | Kitchen box walls use fixed 18 mm stock. Wardrobe box walls use the inner front's cutting thickness, and the inner front can itself be the box front. An applied kitchen front is a separate board. The bottom has its own 6 mm stock and groove. |
| `src/domain/drawings/unit-detail.ts:69`, `src/domain/make/make-parts.ts:107`, `src/domain/engine/build-model.ts:56` | `pieceBoards` supplies the cabinet's physical boards. Make adds the drawer boxes. The engine consumes those Make boards and calculates loads and weight. Test drawer stock in Make and the engine, where the box boards exist. |
| `src/infrastructure/serialization/project-codec.ts:123–133` and `src/application/projects/editor-mapper.ts:32–44`, `:94–104` | The construction schema is strict and reads its numeric bounds from the registry. The mapper already copies the construction object on save and load. The mapper also reconstructs older divider positions. |

## Decisions

**1. One resolved value per board role.** Extend the existing `carcassThickness` and `shelfThickness` entries
to kitchen pieces and add `drawerThickness` beside them. Keep `panelThicknessMm` and `shelfThicknessMm` for
existing designs. Add an optional persisted drawer value and use `parameterSchema(parameter(...))` through
the project's existing construction helper. Check `constructionOf` and any code that drops a default
construction object so a drawer-only configuration survives. Keep existing override precedence and preserve
the 16 mm legacy kitchen shelf path.

**2. Resolve a new stock choice using the existing materials collection.** A stock-backed assignment takes
the current material, the requested finished thickness, the board role's existing material zone, and
the offered material items. Use `stocksOf` and the B07 range, updating the saved values only after the
material and hardware checks pass. Use the same rule when the input is a new material for a piece with
a saved thickness. Return a clear missing-stock or hardware reason through the existing caller boundary.
Keep B05 applying slots first and pass its offered materials explicitly. If assignment needs more context,
extend the existing registry contract once and keep it through the B07 wrapper. The normal public edit
path must keep accepting the supported choices it accepted before this change.

**3. Keep the chosen stock's ID with the piece.** Use the existing carcass and drawer material fields.
Shelves use the carcass material family and may need a different SKU when their thickness differs.
Persist that explicit shelf stock as an optional `shelfDecorId` on the existing materials object, checked
as a known material allowed for the carcass zone. Reuse `collectionId(known, 'materials', { zone: 'carcass' })`.
Keep the existing `TargetZone` values, material slots and Finish controls. Use the shared stock-family
rule to check the shelf SKU. Keep the front SKU unchanged on a carcass thickness change. If the two IDs
now differ, use the existing unlinked representation so the saved materials still agree with the codec.
A material change that affects more than one board role must validate their candidate stocks together.

**4. Keep edit choices separate from saved-design reads.** Offer only the studio's offered stocks for new
choices. Read saved IDs through the existing known and installed item lookups, including retired items.
A change to the studio's defaults must never restamp an already-saved piece. Preserve older designs with
only numeric overrides and older stock IDs that did not match every board's actual thickness. New
stock-backed assignments must retain the exact chosen ID through save and load.

**5. Resolve at the geometry boundary.** Let `pieceConstruction(design)` use the same values the
existing accessors read. Pass the resolved values to physical board builders, cabinet geometry and
the Make/engine path. Preserve the divider datum, the kitchen end-panel behaviour and the supported
legacy whole-piece stock behaviour. A new carcass SKU must leave independent front and backing stock
choices in place. Put the explicit board SKU on the existing `Board.decorId` where the default lookup
would otherwise use a different board stock. Both the cutting list and Make already prefer that field.
For a wardrobe drawer whose inner front is also its box front, preserve that board's front geometry
and verify the joint to the newly selected box stock. Drawer-bottom geometry stays on the current rule.

## Work, in ordered commits

**(a) Separate the reads and break dependency loops.** Keep this commit behaviour-preserving. Separate
the low-level board values and plinth reads from the assignment and hardware checks they depend on.
Check the entry points for `carcass.ts`, `construction/parameters.ts` and `parameter-limits.ts` in
fresh processes. Use the existing furniture kind decision and verify the import graph after the move.

**(b) Add persisted stock selection and wire stamping.** Register the drawer value, extend kitchen
applicability, add the optional saved fields, and apply the shared stock validation through B05.
Add a valid 19 mm sibling of the sample 18 mm board with the same maker, code and surface. For the
stamp test, set the relevant slot to the 18 mm ID and its piece default to 19 mm so the test proves the
stock swap. Keep existing fixture IDs and use an explicit test profile where a pilot default would change.

**(c) Build the boards from those values.** Wire carcass, shelf and drawer-box stock through physical
geometry, Make and the engine. Preserve legacy dimensions on both kitchen shelf paths and wardrobe
drawer boxes. Reduce the `PANEL` ratchet entries for migrated paths. B09 takes the remaining callers.

**(d) Complete tests and docs.** Document the shared stock selection, the saved shelf SKU and the
known/offered split in [Business studios](../business-studios.md). Update the B08 plan section with the
implementation details and any deviations. Keep commits green, with moves in separate commits.

## Acceptance criteria

- [ ] A rectangular 600 mm single-bay kitchen and wardrobe leave 564 mm between two 18 mm sides and
      562 mm between two 19 mm sides. Read the opening from the physical boards.
- [ ] A 19 mm stock-backed cabinet supplies 19 mm boards and the exact stock ID in `pieceBoards` and
      `buildModel`. Build a valid Make piece and pass it to `verifyPiece`.
- [ ] A 19 mm carcass with 18 mm shelves resolves both IDs and thicknesses independently. Use a
      saved per-part override as another case. Neither the cabinet's front SKU nor backing changes.
- [ ] A 19 mm drawer-box selection reaches the box sides and back in Make and the engine, with the
      current bottom and independent kitchen applied front. Cover a wardrobe inner front as well.
- [ ] A missing, retired-only or hardware-incompatible stock choice leaves the original piece
      unchanged. An already-saved retired stock still opens with its own geometry. A failed
      19 mm default leaves the material selected by the collection slot intact and reports the skip.
- [ ] Save and reopen a wardrobe and a kitchen with non-default stock, then change the studio
      defaults and reopen again. Check material IDs, clear widths and per-part overrides.
- [ ] Old projects preserve their board geometry, including the 16 mm kitchen shelf fallback.
      An 18 mm kitchen carcass gives the fixed filler a 14 mm front minimum, and a 25 mm carcass
      gives it a 7 mm minimum with the same B07 screw.
- [ ] Public goldens and baseline hashes pass unchanged. The architecture ratchet only goes down,
      and the Worker import graph still excludes `active-catalog.ts`.

## Verify

Add `tests/architecture/parameter-board-thickness.test.ts` for the domain and save/load cases. Use an
explicit catalog for stamp tests. Put tests that install a business catalog in their own file because
installation is once per process.

```sh
node --import tsx --test tests/architecture/{parameter-board-thickness,parameters,parameter-assign,parameter-limits,stamp,stamp-joinery,golden,buildability,assembly-plan,engine}.test.ts
npm run check
```

## Report

Give the exact tested commit, fixture stock IDs and dimensions, and the tests run. List the changed
saved fields and removed ratchet entries. Explain any decisions that differed from this handoff and
identify the remaining B09 readers.
