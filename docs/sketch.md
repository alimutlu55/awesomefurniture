# Sketch: a piece drawn from the front

Drawn as on paper, the way Flatma Sketch works (studied on flatma.com/en/sketch, December 2026): a blank, dark sheet with
a grid and a floor line. Every drag is a board: **up or down an upright, sideways a shelf**. A **slanted drag** over a
space (or a tap on it) opens its menu: how the fronts are hung and made, a door hinged left or right, a pair, glass or
mirror, drawers, what stands inside. Boards snap to the boards they meet and show their sizes as they are drawn. The
drawing is read as a piece as it is made, checked by the editor's own rules, and **Create 3D model** builds it as one
undo step. A piece in the scene opens as a sketch with its **Sketch** tool (**Update piece**).

## Where it lives

| Part | File | What it does |
|---|---|---|
| Drawing | `src/domain/sketch/sketch-panels.ts` | Boards drawn one by one (`SketchPanel`: axis, centre line, ends) and marks (what a space holds and how it closes, at a point in it). `readDrag`: a drag as a tap, a board or an area; `snapPanel`: a board's line and ends snapped with `resolveAlignment` (other boards' lines, the middle between two, a board's end, the plinth; faces, ends, the floor; across the whole space when drawn inside one). Move (the boards resting on it follow), remove, `markSpace`. |
| Recognition | `src/domain/sketch/sketch-recognize.ts` | The drawing as a piece: outermost uprights are the sides, the highest board across them the top, a board at plinth height the base; every board between splits the space it crosses. Names boards that stop short or stand outside. `drawingFromSketch` draws a sketch back out (redraw, catalogue). |
| Model | `src/domain/sketch/sketch.ts` | The piece as a tree of splits ending in spaces (`SketchCell`: fill, count, front, hinge, glass), and its fronts' style and overlay. |
| Rules | `src/domain/sketch/sketch-rules.ts` | Frame sizes, at most 6 bays, the least space, drawer and shelf counts from the fittings' limits, a rail's height, the door leaf limit. |
| To and from a design | `sketch-design.ts`, `sketch-read.ts` | Bays, dividers, fittings, door openings (`fronts.leaves`, 0 leaves open, glass and mirror leaves in the catalogue's glass decors). A regular wardrobe reads back. |
| Catalogue | `src/domain/sketch/sketch-catalog.ts` | Ready sketches: wardrobes (2, 2 mirror, 3, 4 doors), open sections, storage pieces sized from `PIECE_PRESETS`. |
| Edits | `src/domain/sketch/sketch-edits.ts` | `resizeFrame`: the piece at a new outer size, boards in proportion. |
| Commands | `src/application/commands/sketch-commands.ts` | Check, apply, read the selected piece, redraw it as one undo step. |
| Sheet | `src/presentation/sketch/` | `sketch-sheet.ts` (gestures, tools, own undo), `sketch-canvas.ts` (the drawing as SVG), `sketch-front-menu.ts`, `sketch-catalog-bar.ts`, `sketch-view.ts` (pan, zoom, fit), `sketch-sheet-markup.ts`, `sketch-wiring.ts` (entry points), `sketch.css`. |
| Spec | `wardrobes[].layout` in `src/domain/spec/design-spec.ts` | The tree in a design spec, built by `buildFromSpec` with the same code. |

## Coordinates

Centimetres on whole millimetres. A drawing is in the room's front view: x to the right, y up from the floor; a board's
`at` is its centre line. The tree is in the carcass's clear interior (x from the inside of the left side, y from the top
of the base board), as the carcass's own dividers are stored.

## Using it

- **Draw your own**, the first tile of Add furniture, opens a blank sheet (a draft left unbuilt opens again).
- Top left: Undo, Redo, Select (V: drag a board to move it, the boards on it follow; drag the sheet to pan), Draw (D),
  Delete, Hide the fronts (see inside), Fit. Top right: the piece's width and height once it is a piece, and depth.
- The menu offers only what the rules allow: one door only where one leaf can span the space, a pair only where two can,
  only the drawer counts that fit.
- Wheel or two fingers zoom; on a phone the catalogue starts folded and the menu is a sheet at the bottom.

## Tests

`tests/architecture/sketch-drawing.test.ts`: strokes read as boards or areas, snapping, recognition, marks staying with
their space, moving, loose boards, the round trip, and every catalogue sketch built and buildable.
`tests/architecture/sketch.test.ts`: the tree to a design, fronts, read back, buildability in every joint system, rules,
resizing, the spec's `layout`.

## Known limits

- One piece per sketch, standing on the floor (no wall units, no runs of units); wardrobes and storage pieces only.
- No sliding, lift-up or flap-down doors yet, and no board thickness to choose (18 mm); fronts' style and overlay are the
  piece's own.
- Shelves and drawers are spread evenly over their space, one kind per space.
- No photo of a paper sketch yet (planned as a paid feature in `credit-catalog.ts`).
