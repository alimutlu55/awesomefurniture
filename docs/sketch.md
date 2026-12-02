# Sketch: a piece drawn from the front

A person draws a wardrobe or storage piece face on, as on paper: a frame, lines that become boards, a tap to fill a space
or close it. The sketch is checked against the editor's own rules as it is drawn and built as one undo step. A piece
already in the scene opens as a sketch to be redrawn (its **Sketch** tool).

## Where it lives

| Part | File | What it does |
|---|---|---|
| Model | `src/domain/sketch/sketch.ts` | The sketch: outer size and a tree of boards (`SketchSplit`: axis, centre line, two sides) ending in spaces (`SketchCell`: fill, count, front, hinge). Layout of spaces and boards, bays. |
| Edits | `src/domain/sketch/sketch-edits.ts` | Add, move, take out a board; fill a space; close it; resize the frame; spread boards evenly. Each returns the new sketch or why not. |
| Strokes | `src/domain/sketch/sketch-stroke.ts` | What a hand-drawn stroke means: a tap, a line (straightened), a box, a scribble. |
| Rules | `src/domain/sketch/sketch-rules.ts` | Problems, each with its space and the fix: frame sizes, at most 6 bays, the least space (one that takes a shelf), drawer and shelf counts from the fittings' own limits, a rail's height, the door leaf limit. |
| To a design | `src/domain/sketch/sketch-design.ts` | Bays from the full-height uprights, the other boards as dividers, fittings per space, doors as each opening's `fronts.leaves` (0 leaves: open). Keeps the rest of the piece it redraws. |
| From a design | `src/domain/sketch/sketch-read.ts` | A design back as a sketch, or why it cannot be one (a shaped top, a board that stops short, mixed fittings in one space). |
| Commands | `src/application/commands/sketch-commands.ts` | Check, apply, read the selected piece, redraw it as one undo step. |
| Sheet | `src/presentation/sketch/` | `sketch-sheet.ts` (gestures, tools, its own undo), `sketch-drawing.ts` (the SVG elevation), `sketch-panel.ts` (the picked space or board), `sketch-wiring.ts` (entry points), `sketch.css`. |
| Spec | `wardrobes[].layout` in `src/domain/spec/design-spec.ts`, schema `infrastructure/serialization/sketch-schema.ts` | The same tree in a design spec, built by `buildFromSpec` with the same code. |

## Coordinates

Centimetres on whole millimetres. A board's `at` is its centre line in the carcass's clear interior: x from the inside face
of the left side, y from the top of the base board. A space's rectangle is clear: board faces, not centre lines. This is how
the carcass's own dividers are stored (bay coordinates), so the conversion is a shift, never a guess.

## Using it

- **Draw your own**, first tile of Add furniture, opens a 120 × 200 × 60 frame (a draft left unbuilt opens again).
- **Sketch** in a selected wardrobe's toolbar opens it as a sketch; **Update piece** redraws it.
- Tools: Draw (a line is a board, a tap picks), Shelves and Drawers (a tap adds, again for more), Rail, Doors (open → one leaf
  hinged on the side tapped, when the leaf rule allows → a pair → open), Erase. A line always draws a board and a scribble
  always rubs out, whatever the tool. Drag a board to move it; type its clear size in the panel.
- Build it / Update piece is enabled only when nothing is left to put right.

## Tests

`tests/architecture/sketch.test.ts`: the conversion (bays close on the width, dividers, fittings, fronts), the round trip,
buildability (`verifyPiece` in every joint system and back), edits, strokes, rules, and the spec's `layout`.

## Known limits

- Wardrobes and storage pieces only; kitchen units and shaped tops are not drawn.
- Shelves and drawers are spread evenly over their space; a space holds one kind of fitting. A shelf drawn as a line with
  the Shelves tool adds one to the space rather than placing it where drawn.
- A redraw respaces shelves and drawers evenly; a piece planned by Auto design usually mixes fittings in a bay and cannot
  be redrawn (the tool says why).
- No 3D preview inside the sheet: the piece is seen in 3D once built.
- No photo of a paper sketch yet (planned as a paid feature in `credit-catalog.ts`).
