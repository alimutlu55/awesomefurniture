# Sketch: a piece drawn from the front

A piece drawn as on paper, with a pen: whatever is drawn shows as ink as the hand makes it, and when the pen lifts it is
read and put right (boards snapped to the boards they meet, a whole outline made the frame, curved corners, doors, a
scratch-out taken away). Everything is put right afterwards by tapping it. Tapping a space
opens its panel: what is in front of it (open, a door either way, two doors; board, glass or mirror) and what is inside. The drawing is read as a piece as it is made, checked
by the editor's own rules, and **Build in 3D** builds it as one undo step. A piece in the scene opens as a sketch with its
**Sketch** tool (**Update piece**).

The drawing interaction (one tool, the shape of a stroke deciding what it is) was first studied on Flatma Sketch
(flatma.com/en/sketch, December 2026). Its look, layout and wording are this editor's own: its colours and panels, a tool
rail, the joiner's swing lines on doors, and no text taken from it. Keep it that way.

## Where it lives

| Part | File | What it does |
|---|---|---|
| Drawing | `src/domain/sketch/sketch-panels.ts` | Boards drawn one by one (`SketchPanel`: axis, centre line, ends) and marks (what a space holds and how it closes, at a point in it). `readDrag`: a drag as a tap or a board; `snapPanel`: a board's line and ends snapped with `resolveAlignment` (other boards' lines, the middle between two, a board's end, the plinth above the sides' bottom; faces and ends; across the whole space when drawn inside one). Move (the boards resting on it follow), `stretchPanel` (a picked board lengthened or shortened by an end, caught like a drawn one), remove, `markSpace`. |
| Reading ink | `src/domain/sketch/ink/` | `inkShape` (`ink-shape.ts`): a stroke as a person sees it: its straight runs (across, upright, slanted), the bends between them with how curved each is, whether it closes, whether it is a scratch-out; tolerances in screen pixels, so a hand's wobble reads the same at any zoom. `readInk` (`ink-read.ts`): what it means for the drawing, every board through `snapPanel` and `tidyFrame`, corners through the workshop's offer. See [Drawing freely](#drawing-freely). |
| Recognition | `src/domain/sketch/sketch-recognize.ts` | The drawing as a piece (`frameOf`), read as people draw a box, ends past each other and all: the highest board across two uprights reaching up to it is the top, the outermost uprights under it the sides (of any length), the lowest board across them the base when a side ends near it (the piece's bottom a plinth under it; with no base, where the sides end, at any height on the sheet); `tidyFrame`, applied to every edit, draws that frame as it is built (overhangs trimmed, the sides down to the plinth once there is a base); every board between splits the space it crosses. Names boards that stop short (a free end holds nothing up); a line clear of the piece is left out of it, faded, and does not stop the build. `drawingFromSketch` draws a sketch back out (redraw, catalogue). |
| Model | `src/domain/sketch/sketch.ts` | The piece as a tree of splits ending in spaces (`SketchCell`: fill, count, front, hinge, glass; a `fittings` space's `items` and `boards`), and its fronts' style and overlay. |
| Fittings | `src/domain/sketch/sketch-fittings.ts` | What a space holds as fittings: the quick fills spread (`spaceItems`), any fitting kept where it is placed (`keptItem`, settings and all), boards that stand in a space without splitting it whole kept as the editor has them (`keptBoard`), the fittings Inside's More offers, in Add item's order, without the quick fills (`fittingChoices`), one put in on top of what a space holds (`addFitting`), one taken out (`takeOut`). |
| Rules | `src/domain/sketch/sketch-rules.ts` | Only real limits: frame sizes and at most 6 bays (the editor's own), boards that do not overlap, drawer and shelf counts and a rail's size from the fittings themselves, the door leaf limit from the hinges. An empty space of any size is allowed. |
| To and from a design | `sketch-design.ts`, `sketch-read.ts` | Bays, dividers, fittings, door openings (`fronts.leaves`, 0 leaves open, glass and mirror leaves in the catalogue's glass decors). Every wardrobe and storage piece of a regular shape reads back and builds again as it was: a space reads as shelves, drawers or a rail only when those are exactly what that fill makes, and otherwise as a `fittings` space keeping each fitting and board where it is. |
| Catalogue | `src/domain/sketch/sketch-catalog.ts`, `sketch-collections.ts`, `sketch-catalog-offer.ts` | Ready sketches: wardrobes (2, 2 mirror, 3, 4 doors), open sections, storage pieces. A collection (`sketch-templates`, B23): a business offers some, and the sheet shows those whose kind, storage preset and fittings it offers too (`offeredSketchTemplates`; none: "Nothing ready-made here: draw your own."). `sketchCatalog(startOf)` builds them with each storage piece at the size a new one of its preset starts at under the business (`storagePieceSize`, B53); `SKETCH_CATALOG` is the platform's, at the presets' own sizes. The storage layouts are one table, `STORAGE_LAYOUTS`, keyed by platform preset id. A storage template builds its preset's piece (B75): the drawing carries the template's `preset` (`Sketch.preset`, `SketchDrawing.preset`, kept by every edit, cleared by a template without one or by removing the last board), Build in 3D adds a piece of it (`addPiece({ w, h, d, ...presetChoice(preset) })`, the drawn size winning over the preset's stamped size in `addCabinet`) and `check` builds on `newSketchPiece(preset)` (`createEditorState(preset)`); a dropped template is drawn with that piece's boards (`boardsOf`). A redraw keeps the piece it redraws and ignores the preset. A business's own presets (B63) are templates after the platform's (`sketchCatalog(startOf, presets)`, given the offered presets: those `basedOn` a platform one become templates), drawn with their own layout (B74, `presetLayoutSketch`) or their base preset's, at the size they start at, and offered when the preset is (`sketch-templates` narrows only the platform's). A space's Inside offers only the business's fittings (`fittingChoices(design, offersFitting)`, `quickFills`). |
| Edits | `src/domain/sketch/sketch-edits.ts` | `resizeFrame`: the piece at a new outer size, boards in proportion. |
| Commands | `src/application/commands/sketch-commands.ts` | Check, apply, read the selected piece, redraw it as one undo step. |
| Sheet | `src/presentation/sketch/` | `sketch-sheet.ts` (gestures, tools, own undo), `sketch-ink.ts` (the ink, the result settling in, the note of what it became, with Undo), `sketch-corners.ts` (curved corners drawn, picked, How curved), `sketch-intro.ts` (the first-time intro card's slides, [intro-card.md](intro-card.md)), `sketch-canvas.ts` (the drawing as SVG), `sketch-front-menu.ts`, `sketch-catalog-bar.ts`, `sketch-view.ts` (pan, zoom, fit), `sketch-sheet-markup.ts`, `sketch-wiring.ts` (entry points), `sketch.css`. |
| Spec | `wardrobes[].layout` in `src/domain/spec/design-spec.ts` | The tree in a design spec, built by `buildFromSpec` with the same code. |
| Own storage preset | `layout` on a business's own `piece-presets` entry (`src/domain/furniture/preset-layout.ts`, B74) | The tree in the spec's form, checked by path when the profile resolves and applied once to a new piece of the preset (`createEditorState`). |
| Wardrobe designer page | `src/presentation/marketing/wardrobe-hero.ts`, `wardrobe-planner.ts` | The page's opening: size fields, the empty carcass for that size (`sketchCanvasMarkup` on its squared paper, with its sizes; written into the page, then lines drawn in it become boards with Sketch's own `readDrag`, `addPanel` and `tidyFrame`, Undo, nothing else; a size typed redraws the carcass, or stretches what was drawn), and Build it in 3D, a `#spec=` link with it as `layout`. Nothing is put inside for the visitor. Checked by `scripts/check-wardrobe-hero.cjs`. |

## Coordinates

Centimetres on whole millimetres. A drawing is a front view: x to the right, y up; a board's `at` is its centre line.
There is no floor line: where the piece stands is decided when it is placed in the room, not by the drawing. The tree is in the carcass's clear interior (x from the inside of the left side, y from the top
of the base board), as the carcass's own dividers are stored.

## Using it

- **Draw your own**, the first tile of Add furniture, opens a blank sheet (a draft left unbuilt opens again);
  **Start from…** offers ready pieces. The first time Sketch opens, its intro card plays four short clips at the upper
  right; **How to** on the rail opens it again. An empty sheet shows a hand drawing an outline until the first stroke.
- No modes and nothing to choose before drawing: see [Drawing freely](#drawing-freely). A tap picks a space, a board or a
  curved corner; only what is picked gets a panel, beside the piece (from the bottom on a phone, with the piece moved above
  it):
  - a space: **In front** (open, a door either way, two doors; board, glass or mirror) and **Inside**: empty, shelves,
    hanging or drawers with a count (each sets the whole space), and **More**, which opens a tile for every other fitting
    Add item offers for the piece (shoe rack, trouser pull-out, basket...), put in on top of what the space holds: filling
    the height left when the fitting can be that tall, otherwise at its usual height. Under it, the fittings and boards
    the space keeps, each with × to take it out;
  - a board: the clear space on each side, typed to move it, and **Remove**. A picked board drags to move, and its ends,
    shown as handles, drag to make it longer or shorter;
  - a curved corner: **How curved** and **Make square** (see [Curved corners](#curved-corners)).
- A choice the space cannot take is not made, and the reason is said; a door too wide for one leaf becomes two doors.
- Rail: Undo, Redo, See inside, Whole piece, How to. Two fingers, the wheel or the middle button move and zoom the view.
- Front style and handles are set after building, in the editor's Finish panel.

## Drawing freely

A stroke is ink: nothing snaps, guides or previews while it is drawn. When the pen lifts, `readInk` reads it, the ink
fades as what it became settles in where it was drawn, and a note beside it says what that is (*Frame 100 × 220 cm*,
*Shelf*, *Curved corners 15 cm*, *Door, hinged right*), with **Undo**. One stroke is one undo step. What a stroke is:

| Drawn | Becomes |
|---|---|
| An outline in one go (closed or open at the bottom, either way round, started anywhere) | The frame: its sides, top and, when drawn, base. A base drawn at the sides' bottom is the piece's bottom, on its plinth, so the piece is as high as drawn |
| A line up or down, or across | An upright or a board across, its ends meeting the boards near them, across the whole space when drawn across most of it (`snapPanel`); a rough box drawn line by line tidies itself (`tidyFrame`) |
| A line drawn on from a board's end along it | That board, longer |
| A curved bend at a frame corner, in an outline or drawn across the corner later | That corner curved, as curved as drawn |
| A sharp turn drawn into a curved corner | That corner square again |
| A V or < in a space | A door, hinged on the side the V points to |
| A slanted line in a space | A door; a second slanted line over a door, or a diamond, makes two |
| A scratch-out (back and forth over one place) | Takes away the curved corner, else the board, else the doors it covers |
| Anything else | Nothing; the note says what can be drawn |

A stroke's runs are read over its whole length, so a hand's wobble (a few pixels whatever the zoom) and a line drawn a
little past where it meets are allowed; a run is across or upright within 13° end to end, otherwise slanted. A board
drawn over one that is there already is that board. Everything is put right afterwards: a board picked moves and
stretches, a corner picked sets How curved, a space picked sets its front and what it holds.

## Curved corners

Where the workshop makes a curved corner (`cornerOffer`, `application/commands/corner-commands.ts`), a corner is curved
by drawing it curved (above). Sketch offers one curve, a circle's (the engine's Round, `circular`): every curved corner
shares it and one size. The size drawn is the quarter circle the turn's middle passes through, caught by
`resolveAlignment` on the sizes the `cornerRadius` limit allows (`fieldChoices`). A corner that cannot be curved (a plinth
frame's bottom two) stays square and the note says why. A tap on a curved corner picks it; a corner just drawn is picked
at once. Its panel has **How curved**, a slider within the workshop's limit (its list as buttons where it sets one), the
corner following it as it moves, and **Make square**; a handle on the curve also drags its size.

A design spec may still name the Parabola curve (`corners.curve`); Sketch shows it as it is until the corner is drawn or
changed. Parabola leaves each board gently and turns tightest in the middle: for the same size its tightest bend is the
size divided by √2.

The drawing stays a tree of rectangular spaces: recognition, snapping and the tree know no curves. The corners ride beside
it as `SketchDrawing.corners` / `Sketch.corners`, by frame corner, through `recognize`, `drawingFromSketch`,
`resizeFrame`, `sketchToDesign` and `designToSketch`; `sketch-commands.ts` builds them with `cornerChange`, a refusal
being a problem on the frame. Clearing the sheet squares them. A curve drawn on its own across a corner is read by
`readCornerStroke` (`domain/sketch/sketch-corner-stroke.ts`). See [rounded-corners.md](rounded-corners.md).

What a space holds stands under a curved corner, never through it: its shelves, drawers or rail are set out in the
room below where the corner starts to curve (`fillRoom`; see
[inside a rounded corner](rounded-corners.md#inside-a-rounded-corner)).

## Tests

`tests/architecture/sketch-ink.test.ts`: hand strokes (wobbling, unevenly paced, overshooting) read: an outline in one go,
curved corners as drawn and refused with the reason, lines one by one, doors, scratch-outs, a curve across a corner and a
corner squared, noise left alone, a stroke's shape at any zoom. `sketch-corner-stroke.test.ts`: a lone curve across a
corner. Browser checks: `scripts/check-sketch-ink.cjs` (drawing freely, the intro card), `check-sketch-corners.cjs`.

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
