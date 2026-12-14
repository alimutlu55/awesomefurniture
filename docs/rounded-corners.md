# Rounded corners

A wardrobe or storage piece can have rounded corners in two ways:

- **A rounded carcass corner.** The top (and, where the piece allows it, the bottom) turns round the corner as one
  formed board bent about the piece's depth, between the side and the top or base. Made **kerfed and bent** or
  **laminated over a former**.
- **A flat board with rounded corners.** A front (the `rounded` front style) or any board given a contour: cut on the
  CNC along its outline and edged along it.

Two curves: **Parabola** and **Round** (a circular arc). FurniDraw offers everything; a workshop switches on only what it
makes. Where it makes no rounded corner of a curve, nothing about corners shows and the commands refuse with the reason.

## The pieces

| Concern | Place |
|---|---|
| The curves and their maths (length, tightest bend, points along it) | `CORNER_CURVES` in `src/domain/wardrobe/shape/corners.ts`, tested by `corner-curves.test.ts` |
| A piece's corners (a leg in cm, a curve, which corners) | `PieceCorners` in `wardrobe/shape/piece-corners.ts`, saved as `design.corners`; absent on a square piece |
| A board's contour (rounded corners on a flat board) and form (a board bent round a corner) | `board-shape.ts` (`faceOutline`, `withContour`, `roundedRectangle`, `contourTightest`, `routedOnCnc`) |
| The carcass round a top corner, and a back cut to it | `shape/corner-boards.ts` (`builtCorners`, `withCornerBoards`, `withCornerOutline`), read by `cabinetBoards` |
| The bottom profile: where the sides start, the base's run, the floor line | `shape/bottom-profile.ts` (`bottomCorners`, `sideFrom`, `baseSpan`, `flatBottom`, `floorPolyline`) |
| How a formed corner is made (the method family) | `CORNER` in `construction/corner-methods.ts`: `butt` (square, the default), `kerfed`, `laminated`; `CORNER_MAKING` names each method's least bend and the curves it makes |
| The numbers a workshop sets | `make/corner-parameters.ts`: `cornerRadius` (cm), `contourLeastRadius`, `kerfWidth`, `kerfSkin`, `kerfLeastRadius`, `laminateLayer`, `laminateLeastRadius` (mm) |
| The command | `cornerChange` / `createCornerCommands` (`application/commands/corner-commands.ts`): sets the first rounded method the workshop offers for the curve, asks `limits.refusal('cornerRadius')`, then the fit rules; squaring every corner takes the corners and the method off. `cornerOffer` is what Sketch shows |
| What refuses a corner | `geometry/wardrobe-rules/corner-fit.ts`: a corner that does not fit the piece, a fitting where a bottom corner curves, a hinged door left with less straight edge than its hinges need (`HINGE_LEAST_EDGE`), bottom corners on a plinth frame |
| Make: the formed part, its joints, slots or layers, the DXF | `make/formed-parts.ts`, `make/corner-joints.ts`, `make/contour-parts.ts` (route and tape), `make/part-dxf.ts` and `presentation/make/dxf-writer.ts` |
| Doors over a corner | `doorBottom`, `doorLeafOutline` and `hingeEdge` in `wardrobe/door-layout.ts`: a door follows the curve, its hinges keep to its straight edge |
| A rounded front | the `rounded` geometry (`front-geometries-rounded.ts`) and style (`front-styles.ts`), its 3D `front-rounded-3d.ts` |
| 3D | `viewport/formed-board-3d.ts` bends a formed board; `frame-geometry.ts` draws it |
| Paper | `drawings/corner-callouts.ts`: a call-out at every bend and contour corner ("R 15 round"), and a section of each formed corner with its developed length |
| Manufacture check | `manufacturing-rules/rounded-parts.ts`: a rounded part without complete production data is a critical finding |
| Sketch | Drawn with the pen: a curved bend at a frame corner, in an outline or across the corner later, curves it (`readInk`, `domain/sketch/ink/`); a tap picks it for How curved (`presentation/sketch/sketch-corners.ts`); one curve, a circle's; the corners ride beside the drawing as `Sketch.corners` (see [sketch.md](sketch.md#curved-corners)) |
| Design spec | `corners` beside `layout` on a wardrobe (`design-spec-codec.ts`, `build-from-spec.ts`) |

## Rules

- **Nothing rounded, nothing changed.** A piece without `corners` builds the same boards, Make output, drawings and
  build model as before, and no new piece is stamped with a corner method (`butt` is the family's read default).
- **Bottom corners on a plinth frame stay square.** The sides run past the base to the floor; the command says so and
  rounds the top two. On legs, on the floor or on the wall all four round; the legs stand inside the curve.
- **Corners are kept by frame corner**, never by a board id: Sketch, its recognition and redraw, the design and the
  spec all carry `topLeft`, `topRight`, `bottomLeft`, `bottomRight`.
- **The size is a workshop's limit.** `cornerRadius`'s range is narrowed by the method's least bend (`kerfLeastRadius`,
  `laminateLeastRadius`) and the piece; a leg outside it is refused with the range.
- **A door keeps room for its hinges.** A corner that leaves a hinged door less straight edge than two hinges need is
  refused ("Make the corner smaller").
- **Incomplete production data fails closed.** A formed or contoured part Make cannot set out completely is a critical
  finding; issuing drawings is refused.

## Inside a rounded corner

Nothing is built through a corner's curve: the side ends where the corner starts to curve, so a drawer, a shelf board
and a rail above that line would have nothing straight to stand on.

- **Sketch sets its fills out under the curve.** `fillRoom` (`sketch/sketch.ts`) is the room a space's own shelves,
  drawers or rail are set out in: the space itself, and under a rounded top corner only up to where the corner starts
  to curve. `sketchToDesign`, `sketchProblems`, the reader (`sketch-read.ts`), the canvas and the space menu all
  measure in it; the recognizer (`sketch-recognize.ts`) keeps as many shelves or drawers as fit it, so curving a
  corner over three drawers leaves the two that fit and a square corner gives the third back. What is left under the
  curve stays open; the room over the highest shelf runs up to the top, so no board is added.
- **A pull-out cut by a corner is refused** on every other route (`cornerProblem`: "A drawer reaches into the
  corner"): Make cuts no box for it.
- **A door's handle keeps to the straight run of its free edge** (`handlePlacement`, `wardrobe/handles.ts`): under a
  curve or a slope the leaf is as tall as its lowest point between the edge and the handle's inset.
- **A formed board is marked out along its curve** (`flatFrame`, `make/make-assembly.ts`): its width is its depth,
  however long the curve is beside it.

`tests/architecture/sketch-corner-build.test.ts` builds sketches with every fill and door under corners of several
sizes and holds each to `verifyPiece` with its hinges, plates and handle screws on board.

## Adding a curve or a method

A curve is one entry in `CORNER_CURVES` (its point, length and tightest bend). A method is one `defineMethod` in the
`corner` family with `parts` naming its `CORNER_MAKING` entry, its parameters in `corner-parameters.ts` and its part
builder in `METHOD_PARTS`; walk it with `walkMethodFamily(METHODS, 'corner', …)` and certify it with `certifyFamily`
(`rounded-corners.test.ts`). Both are platform items: add them to every profile (`npm run profile -- adopt|decline`, B91).

## Known limits

- **Moulding is not built**: only kerfed and laminated corners are made.
- The joint at each end of a formed corner follows common practice and is unconfirmed by a workshop until the first
  client (2026-12-16).
- Corners are set in Sketch and in a design spec; the 3D editor has no corner control of its own.
- Slabs, end panels and storage presets carry no rounded corners of their own; Auto design does not plan for the curve
  of a bottom corner (the fit rules refuse a fitting there).
- A rounded front's reveal lines and the drawer and kitchen fronts beside it stay square.
- Sketch draws doors square over a rounded corner; the built piece shapes them.
