# Handoff B08 · Board thickness in the domain

A kitchen base unit and a wardrobe should build from the stock saved for each piece. B07 already checks what the
hardware can hold, and B19 supplies the stock choices for each material. B08 connects those frameworks to
construction and geometry so every downstream reader can use the same dimensions.

## Before starting

- B07 and B19 are merged. Start with sample studio profiles that offer 18 mm and 19 mm stocks for the same
  material. Run the tests automatically using those profiles. Real workshop validation is deferred to B00.
- Read [CLAUDE.md](../../CLAUDE.md), [plan decisions D2–D5 and B08–B09](../multi-tenant-tasks.md),
  [B07](B07-hardware-limits.md), [B19](B19-own-materials.md), and [Adding a
  parameter](../adding-a-parameter.md).
- Branch `claude/biz-B08-board-thickness-domain` from the current `claude/furnidraw-multitenant-saas-kchlnn`
  head. Before editing, confirm the base contains `3b20c550` and this handoff. Target the plan branch with the
  PR.

## Existing code verified at `578e4603`

- [Board parameters](../../src/domain/make/board-parameters.ts) already register carcass and shelf stock in
  whole millimetres. They apply to wardrobes and storage pieces. [Construction
  storage](../../src/domain/make/make-construction.ts) already preserves `panelThicknessMm` and
  `shelfThicknessMm` on a piece.
- [Carcass geometry](../../src/domain/wardrobe/carcass.ts) has its own readers for these values. The kitchen
  paths still return fixed 18 mm stock. The offset in `dividerBoardRect` encodes a saved horizontal divider
  coordinate.
- [Material stock grouping](../../src/domain/materials/material-stocks.ts) provides `stocksOf(items, id,
  zone?)`. It groups by maker, code and surface and filters the zone. [Configured
  materials](../../src/domain/materials/configured-materials.ts) maps zones to saved item IDs and preserves
  linked carcass and front finishes.
- [Parameter limits](../../src/domain/construction/parameter-limits.ts) calculates `fixedPanelThroughMm` from
  the piece’s carcass. The registry imports these limits, which reach the carcass through several paths.
  [Kitchen parameters](../../src/domain/kitchen/kitchen-parameters.ts) also import `plinthOf` from the carcass.
- [Stamping](../../src/domain/catalog/stamp.ts) already applies collection slots before parameter defaults.
  [Piece construction](../../src/domain/construction/piece-construction.ts) gathers applicable parameters from
  the registry.
- [Drawer box geometry](../../src/domain/make/drawer-box.ts) uses 18 mm for kitchen box stock and the inner
  front’s thickness for wardrobe box stock. Drawer-bottom and groove settings belong to B30. The [project
  codec](../../src/infrastructure/serialization/project-codec.ts) uses a strict construction schema, and the
  [project mapper](../../src/application/projects/editor-mapper.ts) copies the piece construction in both
  directions.

## Work in order

1. **Break the import cycles with behaviour-preserving changes.** Separate the stock resolution needed by
   geometry from hardware range and assignment logic. Keep `fixedPanelThroughMm` reading the piece’s own
   carcass, including on the front-only range path. Reuse the furniture module’s `isKitchen` decision. Verify
   the imports in a fresh process from both the parameter registry and the carcass entry points.
2. **Connect the three stock parameters.** Extend the existing carcass and shelf entries to kitchens. Declare
   `drawerThickness` beside them and preserve the existing drawer-box fallback per kind when the new value is
   absent. Keep saved board and part overrides working. Use the existing construction storage for the new
   optional drawer thickness, with validation delegated to the parameter in the project codec. For a new
   stock-backed thickness choice, select the matching SKU for the same material and zone with `stocksOf`,
   intersect it with the existing hardware range, and update the thickness and material ID for that zone
   together. Keep the existing linked finish appearance and preserve other zones’ stock choices. If the stock is
   absent, leave the original piece intact and return the reason at the existing assignment or command boundary.
   Pass offered items in from the catalog. Resolve already-saved IDs through the existing installed-item
   lookups. Keep the existing collection-slot and parameter stamping order.
3. **Move the domain geometry to the resolved values.** Use the same values through `pieceConstruction` and make
   the board accessors share the parameter fallback. Preserve the saved divider datum and existing per-side
   kitchen overrides. Exercise the result through `pieceBoards`, `buildModel` and `verifyPiece`. Include the
   codec and mapper work needed for a saved design to reload. B09 migrates the remaining drawing, export,
   sketch, application and presentation readers. Retain the separate front, back and drawer-system decisions
   assigned to later tasks. Reduce the `PANEL` ratchet for the B08 files without expanding the remaining
   allowances.

## Acceptance and review

- In a 600 mm wide rectangular cabinet with one bay, two 18 mm sides leave 564 mm clear. Two 19 mm sides
  leave 562 mm clear. Verify both in the board geometry.
- A kitchen base unit and a wardrobe using a 19 mm stock report 19 mm board thickness through `pieceBoards` and
  `buildModel`. Their clear internal widths reflect both side boards, and `verifyPiece` returns no defects for
  the valid fixtures.
- A request for 19 mm on a board offered only in 18 mm leaves the material and thickness intact. Choosing an 18
  mm-only material for an existing 19 mm piece also leaves it intact. Both failures identify the missing stock.
  A matching 19 mm stock changes both together. Reload the resulting design and verify the dimensions from its
  saved stock and settings.
- For the same fixed filler screw, an 18 mm kitchen carcass gives a 14 mm front minimum. A 25 mm carcass gives a
  7 mm front minimum. Assert that `fixedPanelThroughMm` reads each piece’s saved stock.
- Cover saved pieces that predate the change, explicit shelf and divider overrides, and both kitchen and
  wardrobe drawer-box fallbacks. Public goldens and baseline hashes stay intact.
- Run the new board-thickness test, the parameter ranges, buildability, assembly and engine tests, the
  architecture guards, and `npm run check`. Keep any new test that installs a catalog in its own file. Report
  the changed ratchet entries, any schema additions, and concrete before-and-after board dimensions.
