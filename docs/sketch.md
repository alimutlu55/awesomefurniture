# Sketch: a piece drawn from the front

A piece drawn as on paper: a blank sheet where every line is a board (a line up or down an upright, a line
across a shelf), snapped to the boards it meets and measured as it is drawn. Tapping a space
opens its panel: what is in front of it (open, a door either way, two doors; board, glass or mirror) and what is inside. The drawing is read as a piece as it is made, checked
by the editor's own rules, and **Build in 3D** builds it as one undo step. A piece in the scene opens as a sketch with its
**Sketch** tool (**Update piece**).

The drawing interaction (one tool, the direction of a stroke deciding what it is) was studied on Flatma Sketch
(flatma.com/en/sketch, December 2026). Its look, layout and wording are this editor's own: its colours and panels, a tool
rail, the joiner's swing lines on doors, and no text taken from it. Keep it that way.

## Where it lives

| Part | File | What it does |
|---|---|---|
| Drawing | `src/domain/sketch/sketch-panels.ts` | Boards drawn one by one (`SketchPanel`: axis, centre line, ends) and marks (what a space holds and how it closes, at a point in it). `readDrag`: a drag as a tap or a board; `snapPanel`: a board's line and ends snapped with `resolveAlignment` (other boards' lines, the middle between two, a board's end, the plinth above the sides' bottom; faces and ends; across the whole space when drawn inside one). Move (the boards resting on it follow), `stretchPanel` (a picked board lengthened or shortened by an end, caught like a drawn one), remove, `markSpace`. |
| Recognition | `src/domain/sketch/sketch-recognize.ts` | The drawing as a piece (`frameOf`), read as people draw a box, ends past each other and all: the highest board across two uprights reaching up to it is the top, the outermost uprights under it the sides (of any length), the lowest board across them the base when a side ends near it (the piece's bottom a plinth under it; with no base, where the sides end, at any height on the sheet); `tidyFrame`, applied to every edit, draws that frame as it is built (overhangs trimmed, the sides down to the plinth once there is a base); every board between splits the space it crosses. Names boards that stop short (a free end holds nothing up); a line clear of the piece is left out of it, faded, and does not stop the build. `drawingFromSketch` draws a sketch back out (redraw, catalogue). |
| Model | `src/domain/sketch/sketch.ts` | The piece as a tree of splits ending in spaces (`SketchCell`: fill, count, front, hinge, glass; a `fittings` space's `items` and `boards`), and its fronts' style and overlay. |
| Fittings | `src/domain/sketch/sketch-fittings.ts` | What a space holds as fittings: the quick fills spread (`spaceItems`), any fitting kept where it is placed (`keptItem`, settings and all), boards that stand in a space without splitting it whole kept as the editor has them (`keptBoard`), the fittings Inside's More offers, in Add item's order, without the quick fills (`fittingChoices`), one put in on top of what a space holds (`addFitting`), one taken out (`takeOut`). |
| Rules | `src/domain/sketch/sketch-rules.ts` | Only real limits: frame sizes and at most 6 bays (the editor's own), boards that do not overlap, drawer and shelf counts and a rail's size from the fittings themselves, the door leaf limit from the hinges. An empty space of any size is allowed. |
| To and from a design | `sketch-design.ts`, `sketch-read.ts` | Bays, dividers, fittings, door openings (`fronts.leaves`, 0 leaves open, glass and mirror leaves in the catalogue's glass decors). Every wardrobe and storage piece of a regular shape reads back and builds again as it was: a space reads as shelves, drawers or a rail only when those are exactly what that fill makes, and otherwise as a `fittings` space keeping each fitting and board where it is. |
| Catalogue | `src/domain/sketch/sketch-catalog.ts`, `sketch-collections.ts`, `sketch-catalog-offer.ts` | Ready sketches: wardrobes (2, 2 mirror, 3, 4 doors), open sections, storage pieces. A collection (`sketch-templates`, B23): a business offers some, and the sheet shows those whose kind, storage preset and fittings it offers too (`offeredSketchTemplates`; none: "Nothing ready-made here: draw your own."). `sketchCatalog(startOf)` builds them with each storage piece at the size a new one of its preset starts at under the business (`storagePieceSize`, B53); `SKETCH_CATALOG` is the platform's, at the presets' own sizes. The storage layouts are one table, `STORAGE_LAYOUTS`, keyed by platform preset id. A storage template builds its preset's piece (B75): the drawing carries the template's `preset` (`Sketch.preset`, `SketchDrawing.preset`, kept by every edit, cleared by a template without one or by removing the last board), Build in 3D adds a piece of it (`addPiece({ w, h, d, ...presetChoice(preset) })`, the drawn size winning over the preset's stamped size in `addCabinet`) and `check` builds on `newSketchPiece(preset)` (`createEditorState(preset)`); a dropped template is drawn with that piece's boards (`boardsOf`). A redraw keeps the piece it redraws and ignores the preset. A business's own presets (B63) are templates after the platform's (`sketchCatalog(startOf, presets)`, given the offered presets: those `basedOn` a platform one become templates), drawn with their own layout (B74, `presetLayoutSketch`) or their base preset's, at the size they start at, and offered when the preset is (`sketch-templates` narrows only the platform's). A space's Inside offers only the business's fittings (`fittingChoices(design, offersFitting)`, `quickFills`). |
| Edits | `src/domain/sketch/sketch-edits.ts` | `resizeFrame`: the piece at a new outer size, boards in proportion. |
| Commands | `src/application/commands/sketch-commands.ts` | Check, apply, read the selected piece, redraw it as one undo step. |
| Sheet | `src/presentation/sketch/` | `sketch-sheet.ts` (gestures, tools, own undo), `sketch-canvas.ts` (the drawing as SVG), `sketch-front-menu.ts`, `sketch-catalog-bar.ts`, `sketch-view.ts` (pan, zoom, fit), `sketch-sheet-markup.ts`, `sketch-wiring.ts` (entry points), `sketch.css`. |
| Spec | `wardrobes[].layout` in `src/domain/spec/design-spec.ts` | The tree in a design spec, built by `buildFromSpec` with the same code. |
| Own storage preset | `layout` on a business's own `piece-presets` entry (`src/domain/furniture/preset-layout.ts`, B74) | The tree in the spec's form, checked by path when the profile resolves and applied once to a new piece of the preset (`createEditorState`). |
| Wardrobe designer page | `src/presentation/marketing/wardrobe-hero.ts`, `wardrobe-planner.ts` | The page's opening: size fields, the empty carcass for that size (`sketchCanvasMarkup` on its squared paper, with its sizes; written into the page, then lines drawn in it become boards with Sketch's own `readDrag`, `addPanel` and `tidyFrame`, Undo, nothing else; a size typed redraws the carcass, or stretches what was drawn), and Build it in 3D, a `#spec=` link with it as `layout`. Nothing is put inside for the visitor. Checked by `scripts/check-wardrobe-hero.cjs`. |

## Coordinates

Centimetres on whole millimetres. A drawing is a front view: x to the right, y up; a board's `at` is its centre line.
There is no floor line: where the piece stands is decided when it is placed in the room, not by the drawing. The tree is in the carcass's clear interior (x from the inside of the left side, y from the top
of the base board), as the carcass's own dividers are stored.

## Using it

- **Draw your own**, the first tile of Add furniture, opens a blank sheet (a draft left unbuilt opens again);
  **Start from…** offers ready pieces.
- No modes. A line drawn anywhere, from a board too, is a board along its main direction. A tap picks a space or a board;
  only what is picked gets a panel, beside the piece (from the bottom on a phone, with the piece moved above it):
  - a space: **In front** (open, a door either way, two doors; board, glass or mirror) and **Inside**: empty, shelves,
    hanging or drawers with a count (each sets the whole space), and **More**, which opens a tile for every other fitting
    Add item offers for the piece (shoe rack, trouser pull-out, basket...), put in on top of what the space holds: filling
    the height left when the fitting can be that tall, otherwise at its usual height. Under it, the fittings and boards
    the space keeps, each with × to take it out;
  - a board: the clear space on each side, typed to move it, and **Remove**. A picked board also drags to move.
- A drag from a board's free end along that board makes it longer or shorter (a board that stops short is fixed this way;
  no tap first; a fingertip's reach on a touch screen, sized in screen pixels). A drag from the same end across the board draws a new one (the top from a side's top). A picked board
  shows its ends as handles.
- A rough box tidies itself as it is drawn: two uprights and two boards across them, drawn as a # with the ends running
  past, become the box they mean.
- A choice the space cannot take is not made, and the reason is said; a door too wide for one leaf becomes two doors.
- Rail: Undo, Redo, See inside, Whole piece. Two fingers, the wheel or the middle button move and zoom the view.
- Front style and handles are set after building, in the editor's Finish panel.

## Rounded corners

A corner is drawn as with a pen on paper. Every line drawn on the sheet shows as ink while it is drawn. Where the
workshop makes a rounded corner (`cornerOffer`, `application/commands/corner-commands.ts`), a curve drawn across a frame's
corner, from its side to its top (or its base), rounds it: while it is drawn the rounded corner and its size show, the
size caught by `resolveAlignment` on the sizes the `cornerRadius` limit allows (`fieldChoices`). The line may begin or end
a little off the boards, wobble, run either way, or be traced down the side, round the corner and along the top in one go.
A drawn corner is **Round** (a quarter circle); every rounded corner shares one curve and one size. A line drawn into the
square corner, side to top, makes it square again. A corner that cannot be rounded (a plinth frame's bottom two) stays
square, the status line saying why. A tap on a rounded corner's curve picks it: its panel, beside the piece as a board's
is, sets the curve (**Parabola** or **Round**) and the size, or makes it square; a handle on its curve drags its size. The
status line says how to round a corner until one is.

**Round** is a quarter circle: the same radius all the way round, and a production file keeps it as a true arc.
**Parabola** leaves each board gently and turns tightest in the middle (a quadratic curve with its control point on the
square corner): for the same size it looks softer at the ends and its tightest bend is the size divided by √2, so a formed
board needs a larger size to bend it.

The stroke is read by `readCornerStroke` (`domain/sketch/sketch-corner-stroke.ts`): a corner meets both boards (comes
within a band of each one's outer face, at least `CORNER_STROKE_BAND_CM`) and bows toward the corner, as a curve does and a
straight slanted drag (a front) does not; its size is the quarter circle its middle passes through, measured from how far
off the boards its ends lie. Beyond half the frame's smaller size the line must run along a board; anything else stays a
board. The canvas draws a corner as a path (`Q` for a parabola, `A` for a round), the boards up to its legs.

The drawing stays a tree of rectangular spaces: recognition, snapping and the tree know no curves. The corners ride beside
it as `SketchDrawing.corners` / `Sketch.corners`, by frame corner, through `recognize`, `drawingFromSketch`,
`resizeFrame`, `sketchToDesign` and `designToSketch`; `sketch-commands.ts` builds them with `cornerChange`, a refusal
being a problem on the frame. Clearing the sheet squares them. The code is `presentation/sketch/sketch-corners.ts`, tests
`tests/architecture/sketch-corner-stroke.test.ts`;
browser check `scripts/check-sketch-corners.cjs`. See [rounded-corners.md](rounded-corners.md).

## Tests

`tests/architecture/sketch-drawing.test.ts`: strokes read as boards, snapping (an end that stops inside a space meets its face), stretching by an end, recognition, marks staying with
their space, moving, loose boards, the round trip, and every catalogue sketch built and buildable.
`tests/architecture/sketch.test.ts`: the tree to a design, fronts, read back, buildability in every joint system, rules,
resizing, the spec's `layout`. `tests/architecture/sketch-fittings.test.ts`: a shoe rack and any other fitting read back
and built as it was, every regular golden wardrobe round-tripped (fittings, boards, doors) and buildable, fittings put in
and taken out, kept boards, too much kept for a space.

## Known limits

- One piece per sketch, standing on the floor (no wall units, no runs of units); wardrobes and storage pieces only.
- No sliding, lift-up or flap-down doors yet, and no board thickness to choose (18 mm); fronts' style and overlay are the
  piece's own.
- The quick fills (shelves, drawers) spread evenly over their space; other fittings stack from the bottom of a space in
  the order they are put in, at their usual height, and a kept fitting or board is moved in the 3D editor, not on the sheet.
- A shaped wardrobe (sloped or stepped top) does not open as a sketch yet.
- Doors are drawn square over a rounded corner on the sheet; the built piece shapes them.
- No photo of a paper sketch yet (planned as a paid feature in `credit-catalog.ts`).
