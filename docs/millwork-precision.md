# Millwork precision and contextual dimensions

Audit of dimensional accuracy (bays, board deductions, slopes, clearances) and of the dimension
overlay, with what was fixed and what is left. Branch `feature/millwork-precision`, October 2026.

## Rules now in force

| Rule | Where |
|---|---|
| Bays are whole millimetres; `Σ bays + (n + 1) × 1.8 = W` exactly, for any width, bay count and weighting | `sectionWidths` (`shape/wardrobe-shape.ts`) via `shareMillimetres` (`geometry/millimetres.ts`) |
| Auto design, section split/merge and the kitchen renderer use the same bay widths | `selection-spaces.ts` `partitionOptions`, `section-change-plan.ts`, `kitchen-run-renderer.ts` |
| Every board deduction is the piece's own, read through one module: the back board (6 mm by default), a grooved back's lip (6 mm), the partition setback (5 mm) and the fitting setback (14 mm; usable depth `d − 2` at the defaults), rail 6 cm under the clear top (`railDrop`, B14), a kitchen shelf 14 mm in front of the back's face, 40 mm behind the front and 5 mm each side (B14). Since B12 these are parameters a business sets (`backThickness`, `backGrooveLip`, `partitionSetback`, `fittingSetback`, `railDrop`, `minHangingDepth`, the kitchen shelf insets), saved on `Construction` in mm; read them with `backFaceOf`, `partitionSetbackOf` / `partitionSetbackFor`, `fittingSetbackOf`, `baseDepthOf`, `fittingDepthOf`, `railDropOf`, `minHangingDepthOf`, `kitchenShelfSpan` | `src/domain/wardrobe/back-values.ts`, `interior-values.ts`, `kitchen/kitchen-shelves.ts`, `carcass.ts` |
| No board runs into another (shelves start on the back's face; partitions and the base board on a nailed back's face, or at the rear grooved for a grooved back) | `carcass.ts`, `frame-geometry.ts`, `fitting-renderer.ts`, `roof-divider.ts`, `make/back-construction.ts` |
| Clearances run to the face of what is really there (fitting, shelf board, top, base), never through it | `wardrobe-rules/clearances.js` |

## Findings

### Precision

1. **Sub-millimetre bays (fixed).** Bays were float weight shares (`200 cm, 3 bays → 64.2666… cm`):
   71% of width/bay combinations gave sub-mm bays, and in 45% the bay widths shown at 0.1 cm did not
   add up to W. Auto design planned on 0.01 mm widths (`64.267`) and placed shelf boards that wide.
2. **Duplicated width formula (fixed).** `layout.js`, `wardrobe-shape.ts`, the kitchen renderer and the
   section-change planner each computed bay widths separately.
3. **Outer W/D labels (fixed)** printed the raw number instead of the shared formatter; the bay hover
   label used `toFixed(1)` ("64.0" vs "64").

### Carcass deductions

4. **Boards inside the back board (fixed).** Shelves, fitting boards, partitions and the base board started
   at z = 0.5 cm while the back board occupies z = 0–0.6: a 1 mm interference along every board.
5. **Scattered literals (fixed).** `d − 2`, `d − 1`, `±0.5`, `−1.5`, `value + 2`, rail `− 6` and radius
   `1.2` were repeated across renderers, measurements, the roof divider and the depth badge.
6. **Preview board schedule (fixed).** Side panels were full height under a top that lies on them (one
   board of overlap at each corner).
7. **Slopes (verified, unchanged).** A sloped top's vertical thickness is `t·√(1 + m²)` (`shapeBoards`),
   clear heights are floored to 0.01 cm, a sloped panel's length is the true hypotenuse with vertical end
   cuts. The planner plans each bay up to the lowest point of the top above it (known gap, CLAUDE.md).

### Clearances

8. **Gaps measured through neighbours (fixed).** A selected fitting's "distance above/below" ran to the
   carcass top and base board through whatever was between (a shelf on a rail fitting showed "102.4 cm"
   below while standing on it). Now `gapAbove`/`gapBelow` are net; the editable badge converts back.
9. **Move preview (fixed)** measured up to `h − 1.8` (the flat outer height, wrong under any shaped top)
   and through neighbours.
10. **Pitch vs clear opening (added).** An open shelf's `H` is its pitch; its clear opening between its own
    boards is now shown beside it ("26 cm clear").
11. **Rail (added).** Rail height against Reach and the drop below it to what is there.
12. **Drawer stack (added).** Whole stack height and the clear height above the stack.
13. **Kitchen elevations (verified).** Plinth 8 + carcass 78 = 86, worktop 4 → work surface 90 cm; wall
    units at 142 cm → 52 cm splashback; wall units are recessed (35 vs 58 cm). Tested.

### Dimension overlay

14. **Unlabelled free-space rulers (fixed):** now W, H, D. Under a slope H reads lowest–tallest and its ruler
    stands where the space is tallest; before, it stood 4 cm from the right edge and could cross the top.
15. **Labels on handles (fixed).** Measurements could sit on item handles, + Add item or each other; a pass
    after placement (`label-deconflict.ts`) moves them beside their line.
16. **Reduced motion (fixed).** Measurement labels inherited `transition-duration: .01ms` on `transform`, so
    each frame's placement became a transition and layout lagged a frame behind.
17. **Outer vs net (added).** Net figures carry a dashed rule; outer sizes keep solid pills on extension lines.

## Fitting edge resizing

`wardrobe-rules/movement.js:itemEdgeSize` owns the resize constraints; a top or bottom edge is solved by
`wardrobe-rules/edge-resize.ts:resolveVerticalEdge`. The rule is the one a person expects of a built piece:

- **The heights set for the piece bind every edit.** A fitting stops at its least and most height: `fittingHeightsOf`,
  the piece's saved heights (a business's `<kind>MinHeight` / `<kind>MaxHeight`, B50), else the registry entry's `min` /
  `max`. No drag, key, typed size, fitting that gives way or fitting that follows goes past them, and nothing in the
  resize code changes them: a limit that looks too tight is the profile's to change.
- **Apart from that, only what is built stops an edge.** A shelf board, the base and the top never move. Free room
  beside the edge, in the fitting itself or in the one next to it, is never a stop.
- **An edge between two fittings is one line.** A growing edge takes the free gap first; then the fitting in the way
  gives way, down to its least height, its far edge staying where it is. A shrinking edge takes a fitting that touches
  it along, up to its most height and to whatever it rests on or hangs under, so no gap opens between them while
  the heights allow it. The solver returns the other fittings' new sizes as `others`; the command applies the whole
  section in one step.
- **A stop has a reason.** The result's `stop` says what held the edge (`most`, `least`, `top`, `base`, `board`,
  `neighbour`); `edgeStopText` words it ("Drawer: 30 cm at most.", "Drawer is at its smallest, 15 cm."). A drag
  says a stop that cannot be seen on release (feedback is hidden while a handle is held); a typed size and a key say
  any stop at once.

Item geometry uses cabinet-local x coordinates, while obstacle x coordinates are relative to the bay,
so overlap comparisons subtract `bayL`. Vertical obstacle coordinates include the cabinet's interior floor.
Side (width) edges are solved as before: they stop at the nearest fitting or board and move nothing else.

Pointer drags, keyboard handles, numeric edits (the Size field and `setItemH`) and snapping all resolve through this
solver. Snap candidates must lie inside the interval it returns, and their targets and guides follow its resolved
coordinates. This prevents an unreachable alignment through a solid from blocking a valid drag.
Existing fitted sizes outside the catalogue interval remain reachable without jumping on first contact.
The application command pins the section's fittings when a bottom or side edge moves or another fitting gives way,
and validates the complete candidate section before replacing it; one completed gesture creates one undo checkpoint.

Two boards left a few millimetres apart (under `void`'s least height, with nothing between) are a manufacturing
warning, `board-slot` (`drawings/manufacturing-rules/board-slot.ts`): the space cannot be used or reached.

Regression coverage: `tests/item-resize.test.cjs` exercises every fitting registry entry and the geometry,
command and gesture paths; `tests/item-shared-edge.test.cjs` the shared edge, the stops and their reasons, and
`tests/architecture/board-slot.test.ts` the slot warning. `scripts/check-item-shared-edge.cjs` drags the top of a
drawer under a shelf space, and of a shelf space under a drawer and under a shelf board. `scripts/check-item-edge-resize.cjs` exercises real touch and mouse handles,
keyboard input, reversals, cancellation and undo at phone and desktop widths, including an item between
neighbors, a fitted drawer below its catalogue minimum, a wall unit, and a shelf board under a slope.

## Shelf boards and rooms

A piece's inside is boards, the products mounted between them (a drawer, a rail, a pull-out) and the open rooms the
boards leave. The design saves it another way, for good reasons: as fittings with a height (a pitch: from what the
fitting stands on to the top of the board over it, which is what a business's least and most heights measure) and as
loose boards. `interiorOf(design)` (`src/domain/interior/interior.ts`) reads both as the one thing they are:

- **Boards.** A loose board (Add item › Shelf) and a fitting's own top or bottom board are the same board, each with
  its owner. The model's boards are exactly the shelf boards the cut list holds (`interior-model.test.ts` checks this
  in every design the app builds).
- **Products** are the fittings with a body. **Openings** are the open rectangles left; an opening carries the uses
  the fittings with the `opening` trait give it (`void`, `shelf`, `shoe`, `folded`, `seasonal`), or none when it is
  free room. A use is a label on a room: it adds no part.

The editor works on a board as a board (`src/domain/interior/shelf-boards.ts`, `presentation/editor/board-focus.ts`):

- **A tap on a shelf board chooses the board**, whoever put it there; a tap in the room chooses the room. For a board
  an opening brings with it, the choice is kept in the editor's selection state (`selectionState.board`: the fitting
  and the edge the board lies on) and nothing is saved. A product's own boards stay part of the product.
- **The board is dragged where it lies**, or by its one handle: that is the fitting's edge, solved by the edge rule
  above, so the room on its other side gives the same amount back and every height set for the piece holds.
- **Remove takes the board out and joins the two rooms it parted** (`removeShelfBoard`). No other board changes: the
  result is checked against the model, board by board. The joined room keeps a use where one fits the heights set
  for the piece (a use before a room left free on purpose, then the larger room's); under a rail the rail's room
  reaches down. Where no use fits, the room is left free, the reason is said ("Folded shelf: 38 cm at most, so the
  room is left free."), and a board the freed fittings carried stays as a loose board. A board a product stands on
  stays, and the answer names the product. No limit is passed or changed.
- **A use given to a chosen room takes the room** (`roomHeight` in `item-commands.ts`): Add item › Folded shelf, Boxes
  or Shoes in a room whose height the use allows fills it from board to board and adds no board. A taller room gets
  a room of the usual height with the board that closes it, as before.

Free room carries nothing in the engine (the `free` purpose weighs nothing, `purposes.ts`) and is not counted as
storage: a room on a hand-placed shelf counts once it is given a use.

Regression coverage: `tests/architecture/interior-model.test.ts`, `shelf-board-removal.test.ts` (hand cases, and every
opening's board in every design the app builds: the board comes out alone, the bay stays valid, no fitting passes its
most height) and `room-use.test.ts`; `scripts/check-shelf-board.cjs` taps, drags and removes boards with a real mouse
and finger at phone and desktop widths.

## Focus tiers (as built)

| Focus | Shown |
|---|---|
| Wardrobe (Furniture root) | Outer W, H (left and right on a shaped top), D, Reach line |
| Size / Shape sheet | Outer measurements become controls; Shape adds panel length, angle and step rise per panel |
| Section | Net W, H (lowest–tallest under a slope), D of the selected free space; bay width on hover |
| Fitting | W, H (pitch), D; net gaps above/below; open shelf clear opening, rail height vs Reach and drop, drawer stack |
| Dragging an edge or moving | Only the size being set and the gaps it closes (unchanged behaviour, now net) |

## Behaviour changes to review

- **Golden fixtures re-recorded.** Equal-bay proposals moved by ≤ 0.7 mm; coverage unchanged everywhere.
  The 90 cm wardrobe's best match now has a 31.0 cm bay that takes drawers (cost 915 → 974).
- **Under-stairs default Auto design** now returns one idea (4 bays, every category served, 60% coverage)
  instead of three (best 79%). At 47.8 cm the 4-bay option fits folded stacks it could not at 47.75 cm,
  so it is the only plan serving every requested category, and the planner's existing rule ("never erase
  a feasible category", `inclusivePool` in `selection-planner.ts`) keeps only that one. The rounding is
  right; whether that rule should outweigh 19 points of coverage is a planner decision.

## Left as is

- Wall-unit tops (142 + 70 = 212 cm) sit 3 cm under tall-unit tops (215 cm). Aligning them is a default
  change (elevation 145 → 55 cm splashback); tested as current.
- `cost()` prices side panels at outer height (an estimate, golden-locked).
- Older saves with a pinned fitting width a fraction of a millimetre wider than its now whole-mm bay are
  clamped by the planner (`itemWidth`); not otherwise migrated.
- Shape editing and Size show slope break positions through the existing Shape sheet rulers only; the
  wardrobe root does not show the horizontal slope run.
- Browser checks: `check-contextual-toolbar`, `check-mobile-sheets`, `check-tactile-canvas`,
  `check-first-wall`, `check-front-growth`, `check-roof-divider`, `check-desktop-regression` and
  `check-shape-editing` fail identically on `develop` before these changes.

## Millimetre resize and movement controls (October 2026)

Furniture Size sliders and dimension scrubbing now preserve the requested millimetre. Near a neighbour's edge they do not capture or hold a magnetic size; collision and fitting limits still clamp an impossible edit at its real boundary. Numeric entry continues using the same validation.

Cabinet body drags use a 1 mm movement grid, with displacement rounded in the cabinet's frame for floor drags so a rotated unit can keep its direction along a wall. Axis handles retain their world-axis constraint. Movement no longer pulls a unit into nearby contacts or turns it to match a wall. Exact wall contact can still show a guide. Shift retains continuous movement.

Fitting edge and board drags show alignment at exact contact without closing nearby gaps. Interior fitting drags use a 1 mm placement grid with magnetic placement disabled. Measurement badge arrow keys change lengths by 1 mm, or 10 mm with Shift. Explicit Fill and alignment commands remain separate actions.

`tests/architecture/millimetre-interaction.test.ts` and the edge-resize tests cover 10..1 mm gaps, contact, reversal, rotated movement and undo. `scripts/check-millimetre-edits.mjs` checks native Size range arrows and exact number entry at 375 and 1440 px.
