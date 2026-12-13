# Doors placed by the person

Every piece hangs doors from one door system: wardrobes, storage pieces and kitchen units alike. A door is separate from
what is inside: taking it off leaves the shelves, putting it back closes them again.

- A **wardrobe or storage piece** starts open and gets doors where the person puts them. Nothing hangs doors on its own:
  new pieces, the shoe cabinet preset, a designer palette and a front finish all leave a piece without doors as it is.
- A **kitchen unit** starts closed: `createKitchenDesign` hangs its doors (`doors: 'hinged'`, never `openByDefault`), so
  every space takes a door by default and a plain base, wall or tall cabinet is Shelves behind a door. A kitchen space
  too low for two hinges (`HINGE_LEAST_EDGE`) stays open unless a count is set for it (`doorLeafCount`): a kitchen unit's
  spaces follow its fittings. A business that does not offer Shelves gets the plain units empty behind their door
  (`offeredContents`, kitchen-preset-offer.ts). Its fittings
  that show their own front (drawers, appliances, pull-outs, the flap, an open shelf: `ownsFront` in `fittings.ts`) keep
  it, and no door hangs over them.

**Doors & handles** lays them out in one tap, or **Draw doors on the piece** by dragging over it; its **Hinged** and
**Glass** buttons still put doors on every space in one go.

## Where they go

A door opening is a space between structural boards (fixed shelves, partitions, the frame): `cabinetOpenings` in
`door-layout.ts`, unchanged. A **door space** is an opening less the fronts a fitting shows itself (`doorSpaces`): each
opening such a front crosses is cut into bands at the fronts' bottoms and tops, the owned stretches taken out, equal
neighbours joined again, and rows numbered bottom to top, then left to right. A cut edge stands half a reveal off the
owned front, as a seam between two fronts does. The rectangles are the drawings' own (`kitchen/owned-fronts.ts`). No
wardrobe fitting owns a front, so a wardrobe's door spaces are its openings (`door-spaces.test.ts` proves it for every
construction case); a kitchen installation strip, end panel or worktop fixture has none. A door covers one opening or several neighbouring ones joined into a rectangle, over a fixed
shelf or a partition (`door-groups.ts`). Its leaves (one, or a pair meeting in the middle) are cut from the whole door.

| What | Where |
|---|---|
| Door spaces: openings less the fronts fittings own | `door-layout.ts` (`doorSpaces`), `fittings.ts` (`ownsFront`), `kitchen/owned-fronts.ts` (`kitchenItemFrontRects`, `clipToFaceWidths`) |
| Openings joined into doors, neighbours | `src/domain/wardrobe/door-groups.ts` (`groupOpenings`, `neighbourOpening`) |
| A cabinet's doors with their leaf counts; leaves | `door-layout.ts` (`cabinetDoors`, `doorLeafCount`, `cabinetDoorLeaves`) |
| Join, separate, take off, put on, and why not (`sizeProblem`: too tall to hang true, too wide for a pair, too short for two hinges; `noDoorProblem`: that or drawers alone); the spaces a door can go on (`openDoorSpaces`), doors on every space that takes one (`doorsEverywhere`) | `src/domain/wardrobe/door-shaping.ts` |
| What a door closes, which drawers stand behind one | `src/domain/wardrobe/door-contents.ts` (`doorContents`, `coverProblem`, `frontsBehindDoors`) |
| Layouts for the whole piece, a door over a dragged rectangle of spaces | `src/domain/wardrobe/door-plans.ts` (`doorLayouts`, `layDoors`, `doorOver`, `spacesBetween`) |
| Saved settings | `front-styles.ts`: `LeafSettings.join` (`up`, `right`), `DesignFronts.openByDefault` |
| Commands (one undo step each) | `application/commands/front-commands.ts`: `layOutDoors`, `doorAcross`, `putDoorOn`, `takeDoorOff`, `separateDoors`, `joinDoor` |
| The layouts in Doors & handles, Draw doors on the piece: the bar, drag and tap | `presentation/editor/door-mode.ts`, fed by `bindings/canvas.js`; styles in `decor-picker.css` |
| Open spaces outlined, the drag's rectangle | `presentation/viewport/door-spaces.ts`, drawn by `door-renderer.ts` while placing |
| A chosen door's Doors menu | `presentation/editor/front-actions.ts` (`leafAction`, `leafToolState.offered`) |

## What a door closes

Every opening of a piece is closed once: by a door, or by the fronts of the drawers that fill it
(`src/domain/wardrobe/door-contents.ts`, read from the piece as built, `interiorOf`).

- **A door goes on a compartment**: a space where something needs closing (shelves, a rail, a basket, free room a use
  would fit in). Drawers in such a compartment stand behind its door, as inner drawers.
- **A space that holds drawers alone takes no door**, one drawer or several: their own fronts close it
  (`closedByOwnFront`, `coverProblem`). No layout draws or hangs one there, such a space is not outlined while drawing,
  a tap or a drag over it is refused with the reason, Separate doors leaves it open, and **Hinged** and **Glass** on a
  piece without doors skip it (`doorsEverywhere` writes `leaves: 0` on it). Sketch says so on that space (`sketchProblems`).
- **What counts as room** is the piece's own: the lowest height set for it among the uses that keep things, less the
  shelf board (`leastRoom`). Never a number of its own.
- **No door is shorter than its two hinges need**: twice the hinge's least distance from an end plus the least gap
  between two hinges (`HINGE_LEAST_EDGE` in `hinges.ts`, 22 cm with the registry's 70 mm and 8 cm). A lower space gets
  a door only joined with a neighbour. On an edge under 28 cm the two hinges move out toward the ends
  (`hingeStations`); from 28 cm up nothing changes.
- **A drawer is behind a door only when a door covers it** (`frontsBehindDoors`, drawer by drawer; behind sliding doors
  all are). A drawer in a space with no door is on show whatever doors the rest of the piece has: it keeps its handle and
  the piece's front style in the 3D view, Make, the cut list, the hardware list and the piece's hardware (all read
  `behindDoor` on the drawer front as `cabinetBoards` cuts it, `drawer-fronts.ts`).
- **A design saved before** keeps its doors. Design check gives advice, never a block: `door-cover` (a door over drawers
  alone, `manufacturing-rules/door-cover.ts`) and `leaf-short` (a side-hung leaf too short for two hinges, on wardrobes,
  storage pieces and kitchen units alike, `leaf-size.ts`).
- A kitchen unit's fittings that own their front are never behind a door: its door spaces leave them out. A space with
  Shelves, a sink or free room takes a door; a drawer owns its front, so it is never in a door space.
- While drawing doors, a tap on a kitchen fitting's own front says why no door goes there ("Drawers alone take no door:
  their own fronts close the space.", `ownedFrontProblem` in door-shaping.ts).
- A kitchen unit's partitions and base keep their setback behind its doors, as behind its fittings' own fronts
  (`partitionSetbackFor`): its carcass is built as before.
- **How a kitchen door sits** is the kitchen module's (`FurnitureModule.doorFit`, read by `doorFit`): half a reveal at the
  plinth and the top, reaching over the bottom and top boards as a kitchen front does, its middle half its thickness in
  front of the carcass edge. A plain 60 cm base unit's door is the full-height cupboard front it had before. Where a
  corner's return covers a door, that part is a fixed **Corner return panel** (`clipToFaceWidths`, in the drawings and
  the 3D view alike).

## Saved

- A join is saved on the opening below or to the left of the board it crosses: `fronts.leaves["0.0"].join = ["up"]`.
  The door takes the settings of its first opening (the lowest of its leftmost bay): leaves, hinge side, hinge, decor.
  Joins that do not make a rectangle are not hung; each of those openings keeps its own door.
- `fronts.openByDefault: true`: an opening without its own `leaves` has no door. Set the first time a door is put on a
  space by hand. Designs saved before keep one door per opening, as they had.
- A piece whose last door is taken off has `doors: 'none'`.

## Using it

- **Doors & handles** (More › Doors & handles) on a wardrobe or storage piece shows, under Doors, the layout cards below
  (one tap hangs them) and **Draw doors on the piece**; No doors among them stands for None, and Hinged and Glass stay
  as the doors' kind.
- **Draw doors on the piece**: the panel steps aside, the piece is framed from the front above the bar, its rulers and
  Add item step aside, each open space is outlined, and a bar takes the toolbar's place:
  - **Layout cards**, each a picture of the piece with its doors, drawn from the piece: **No doors**, **1 per bay** (one
    door down each column of spaces, split where it would be taller than a hinge carries), **Top & bottom** (split at the
    board nearest the column's middle), **Lower only**, **1 per space**. A layout that gives the same doors as one before it
    is not shown; the piece's own is marked.
  - **Drag** from one space to another: the rectangle between them turns blue (red when one door cannot hang there, too
    tall, too wide for a pair, or spaces that do not tile it) and becomes one door when let go, a pair when too wide for one
    leaf. Doors it crosses give those spaces up; the rest of each stays, one door per space. Doors it does not touch keep
    their leaves and hinge sides.
  - **Tap** an open space to put a door on it; tap a door to take it off.
  - **Undo**, and **Done** (or Escape, or a tap off the piece) to finish.
- A chosen door's **Doors** menu: 1 or 2 leaves; **Separate doors** (on a door over several spaces: one per space again,
  in the door's look); **Take door off**; **Draw doors**.
- A chosen door's **Style**, **Handle** and **Material** (and a drawer's **Material**) open in the side panel
  (`editor/leaf-popovers.ts`, opened by `front-actions.ts`). They list what the business offers, through the editor's
  `CatalogPort` (`LeafActionPorts.catalog`): its front styles, handles (an own handle with its picture), handle finishes
  (Push to open only when offered) and materials. The door's own style, handle, finish or material stays shown and
  chosen when it is no longer offered (a saved design, D3); the commands behind them refuse an id that is not offered
  (`offeredItem`, see [business studios](business-studios.md)).

## Front types

Every front is one entry of `FRONT_TYPES` (`domain/wardrobe/front-types.ts`, C2): `hinged`, `lift-up`, `drop-down`,
`drawer`, `pull-out`, `fixed`, `sliding` and `own-face`. An entry says its family (*hung* on the carcass, independent of
what is inside, or *carried* by a fitting and coming and going with it), how the drawings say it opens, its motion, the
hardware that hangs it (on the carcass, and on an appliance it is the door of: the appliance's kit), whether it is cut
from board, where its handle goes, its drawing symbol and what can be done with it. A fitting points at its type through
its `opens` and `ownFront` (`fittingFrontType`); each front `piecefronts` sets out carries its type (`Front.type`). Its
motion (`frontMotionKind`), Make's hinges, handle, appliance kit and front screws (`make-hardware.ts`), the cutting
list's cut and fixed fronts (`cabinet-boards.ts`) and the hardware list's handle lines read the entry, never `opens` or a
fitting's name. `front-types.test.ts` walks every entry through those readers over every kitchen preset, the golden
wardrobes and a sliding wardrobe.

**How a door opens** (C4, `domain/wardrobe/front-type-fit.ts`): a chosen door's Style panel opens with Opens
(`presentation/editor/leaf-front-types.ts`), the fronts hung on the carcass an opening's door can be (`HUNG_FRONT_TYPES`:
hinged, lift-up, drop-down, fixed panel; the panel offers those the carcass's own hardware hangs, so not drop-down), on
every kind of piece. It is not on the door's toolbar: it is seldom changed, and a tool there read as an action.
Whether one fits is the hardware that would hang it, read from the registry (`frontTypeRefusal`: the lift fitting's
largest front, 60 cm high, 180 cm wide, a carcass 24 cm deep, so a standard 70 cm wall door takes a lift-up front only on
a business's own lift fitting (`ownVariant`); a drop-down door hangs only on an appliance's kit), and a
type that does not fit is shown disabled, its reason written under the cards. The type is saved on the opening (`fronts.leaves["bay.row"].type`;
hinged is not written), a door of any other type is one leaf (`doorLeafCount`), and every reader follows it: the drawings
(`piecefronts`), the 3D view (a lift-up door tilts up, a fixed panel stays), Make (a lift fitting pair on the System 32
line instead of hinges; a fixed panel screwed on, with no handle), the hardware list and the engine (`flap-load`, where the
lift fitting is rated). A fitting's own hung front (a fridge's door) keeps its fitting's type; the others are offered
blocked ("It comes with its fridge"). `setFrontType` in `front-commands.ts` is one undo step.

**Fronts a kitchen fitting hangs** (`kitchen/fitting-fronts.ts`): a fridge's door (two, one over the other, where it
splits), a lift-up flap, a blind corner's door and its fixed blind panel, and a cover's fixed panel are hung on the
carcass, so they are in the fronts model: each closes an opening of its own (`fittingFrontSpaces`, its fitting's front
rectangle, numbered in its bay after the unit's door spaces so a unit door keeps its key) and its settings are that
opening's in `fronts.leaves["bay.row"]`: its `type` (saved; a type that is its fitting's own is dropped when a project
opens), its hinge side, and a corner's blind leaf as `"bay.row.leaf": { type: 'fixed' }`. The fitting is what is inside
(the fridge, the flap's lift fitting, the corner's trays). Hinge side on a corner writes its opening (`setFittingHinge`),
a door hang for the whole unit clears it, Reset takes it away with the fitting. A drawer's, a pull-out's, a dishwasher's
drop-down door and an appliance's own face are carried by their fitting. Settings by opening follow the row numbers as a
unit door's do: a unit whose door spaces change number can carry a setting to the opening that takes the number.

**Drawn, chosen and edited as doors (C3).** `piecefronts` gives every front hung on the carcass its key in the fronts
model (`Front.leaf`: a unit door's `bay.row.leaf`, a fitting's hung front's `bay.row`, a wide fitting door's or a corner's
`bay.row.leaf`), and the decor, style and handle set on that leaf; `hungFrontAt` finds one by its key. `door-renderer.ts`
draws them all: a door swings on its hinge edge, a lift-up front tilts up about its top (`tiltAngle`), a fixed panel
stays; each moving one is a pivot under its key, so a tap on it chooses it (`scene-selection.js`, on every kind) and Open
opens it. Its handle is where Make drills it (`handlePlacement`); no carcass hinges are drawn for a fitting's door (it hangs
on its fitting's kit). `kitchen-fitting-renderer.ts` draws only fittings: drawer boxes, appliance faces, the dishwasher's
drop-down door, cargo and pantry, a blind corner's mechanism. The leaf commands (`front-commands.ts`) find a leaf the same
way: Hinge side on a fitting's door hangs all its doors on that side (a fridge's over its freezer's, `setFittingHinge`);
its leaves and taking it off are its fitting's, refused with the reason (`part-capabilities.ts`).

**One front geometry** (`wardrobe/front-rect.ts`): `frontRect` gives the rectangle a front covers from its opening's
edges (an outer side, base or top; a board it meets; a board it runs over; a seam with the next front), the piece's
overlay and reveal (`doorFit`); `leafRect` the leaf hung there. `cabinetOpenings` lays out every door opening with it,
and a kitchen fitting's front (`kitchenItemFrontRect`) is a kitchen unit's overlay by default (over the whole side panel,
half a partition, over the bottom and top boards, a wall unit's down to its lower edge). `cabinet-openings.test.ts`
holds both to the numbers they had.

## Opening fronts

Every cut front moves as it opens, on every kind of piece, read from its type (`Front.type`, `FRONT_TYPES` motion:
`frontMotionKind` in `drawings/fronts.ts`): a side-hung door **swings** about its hinge edge (an appliance's door too;
a split fridge's two doors each on its own), a lift-up flap **tilts** up about its top edge, a drop-down door (a
dishwasher's) tilts down about its bottom edge, a drawer or pull-out **slides** out, a sliding door **glides**. A fixed
panel (a blind corner's) and an appliance's own face (an oven's, a microwave's, a hood's, a washer's) do not move.
`frontMotions` (`make/front-motions.ts`) gives each board its motion for Make; the editor hangs the same fronts on pivots
(`door-renderer.ts`, `viewport/front-swing.ts`: `hingedFront`, `tiltedFront`) with the same motion and angle. The angle
comes from the hardware: a door's is the hinge it hangs on (`resolveHinge(...).angle`), a flap's its lift fitting's
(`LIFT_FITTING_ENTRY.motion`), a drop-down door's the appliance's (`APPLIANCE_KIT_ENTRY.motion`, `tiltAngle`). A front's
path is checked against the boards, the other fronts and the room (`front-travel.ts`): a tilting board is held as the
boxes round eight slices of it.

- **Open / close** on a chosen piece (More › Open / close on every kind, and the button in Doors & handles) opens every
  front it has, or closes them all; it is offered only where something opens (`opensAFront`: not on an oven, a microwave
  or a hood alone). A chosen door or fitting has its own **Open**. Opening is a preview: not an undo step, never saved
  (`front-motion-state.ts`). With reduced motion fronts are open at once; otherwise they move over several frames.
- **Reaching inside**: while a front is not fully open, what is behind it cannot be dragged, resized or tapped through it
  (`hasShutFronts`, then `frontBlocks` in `scene-picking.js`, read by the gestures and the resize handles); open, what is
  inside can be tapped and moved.
  The chosen space's Add fitting pill shows only while no shut front covers where it sits (`space-add-button.js`, by
  `frontBlocks`, on the gap between a pair of leaves too): over a shut door a tap chooses the door, never the pill.

## Thickness and hinges

- **How thick a door is** (`src/domain/wardrobe/front-values.ts`, B13): the piece's `frontThickness` (centimetres, saved on
  the piece) is the thickness of every front without its own decor: doors, drawer fronts and flaps, on wardrobes, storage
  pieces and kitchen units. Unsaved, it is the front material's thickness (18 mm on a kitchen unit without materials; 16 mm,
  the hinge's thinnest door, on a piece without materials). A leaf with its own decor takes that decor's thickness; glass
  keeps the glass's; an old piece saved with a whole-piece board stock keeps doors at its carcass thickness and has no
  setting. `leafThickness` and `doorThickness` in `door-layout.ts` read it.
- **Where it stands**: a closed door's middle stands `doorStandoff` in front of the carcass: the hinge's 12 mm, or half
  the door and the 3 mm bumper gap for a door thicker than 18 mm; an inset door half its thickness behind the front edge.
  These are the hinge's clearances (`HINGE_ENTRY.rules.clearanceMm`), not a setting.
- **Front stock**: with a business's materials the thickness is the front material's stock: setting it picks the same board
  at that thickness and marks the fronts stock-backed (`'front'` in `construction.stockBacked`, `make/front-stock.ts`).
  Choosing a front finish then moves the thickness with it within the hinges' range, or is refused with the limit;
  glass drops the mark.
- **Which hinge** (`HINGE_RULES` in `hinges.ts`, first match): beside a blind corner, a pane of glass (clamped), pull-outs
  behind, against a wall or neighbour, a door at least as thick as the piece's thick-door hinge takes (26 mm on the
  platform's; a business's own thick-door hinge sets its own), else standard. The zero-protrusion and by-a-wall hinges take
  doors up to 28 mm, so the thick-door hinge replaces only the standard one. Each rule is a slot of the `hinges` collection
  (`thick-doors` for the thick-door rule). The range a piece's fronts may take joins the hinge a leaf takes on a thinner door
  to the thick-door hinge's, where the two meet (`pieceHardwareLimits`): 16–28 mm on the platform. A door over a pull-out or
  at a tight wall keeps its zero or wide hinge's 16–28 mm.
- **Glass against mirror** (`leafClamped` in `door-layout.ts`, `isPane` in `materials/substrate.ts`): a pane of glass is
  clamped at its edge with nothing bored in it. A mirror door is 4 mm of mirror on a carrier board (20 mm finished, a
  16 mm carrier): a board door. It hangs on cup hinges bored in the carrier, and Make checks each bore against the
  carrier alone (`boreableCm`), never the glass. No handle is screwed through either face (`leafGlass`).
- **How many hinges** (`hingesCarrying` in `hinges.ts`, read through `leafHingeCount`): by the hinge edge's length (2 up
  to 900 mm, 3 to 1600, 4 to 2000, then 5), and enough to carry the leaf's weight at the hinge's own rating (`loadKg`),
  whichever is more; never closer than 8 cm apart between the end insets. An 18 mm chipboard leaf within the leaf limits
  hangs on its height's count; a 26 mm leaf 240 cm high takes six, a mirror leaf six. Make, the 3D view, the drawer
  spacers and the door's facts read the one count.

## Reveals, inner fronts and the handle height

- **The reveal** (B49): the gap round each front, between leaves and drawer fronts and between kitchen units, is the
  `frontReveal` parameter, saved on the fronts as `fronts.reveal` in mm (2–4 on the platform). Unsaved it is 2 mm on a
  wardrobe or storage piece and the hinge entry's 3 mm on a kitchen unit (`frontRevealMmOf` in `front-values.ts`); the
  door layout, Make's hinges, the drawings, D1–D3 and the 3D view all read it. A reveal equal to the piece's own fallback
  is never written. The Doors & handles picker offers the range's steps (2, 3, 4 mm); kitchens have no picker, a business
  sets their reveal (stamping) or the agent API does.
- **A drawer's own front behind the doors** (`innerFront`): its thickness is `innerFrontThickness`: the item's own board,
  else the front material's on a stock-backed carcass (never glass: a glass or mirror front material gives the item's
  board), else the carcass board. It does not follow `frontThickness`. Its fit is `innerFrontFit`: the gap behind the
  carcass front (`innerFrontGap`, 3 mm), the reveal between stacked fronts (`innerFrontReveal`, the hinge's 3 mm) and the
  gap each side (`innerFrontSideGap`, 2 mm), saved on `Construction` in whole mm for wardrobes and storage pieces.
- **A drawer's front follows its opening** (C5, `wardrobe/drawer-fronts.ts`): behind a door it is an inner front with a
  finger grip; with no door over it, on a piece set to overlay (`drawerFronts: 'overlay'`, saved on the piece; Size ›
  Drawer fronts, inset or overlay), it is an overlay front over the carcass edges round it, as a door over its space would
  hang (`overlayDrawerFront`: the one front geometry, `leafRect`, in the piece's overlay and reveal), standing on the
  carcass edge, with its handle across its middle, the same place on every drawer (`handlePlacement`'s `centred`, read by
  the 3D view and Make's holes alike; doors keep the handle-height rule). Its drawer box takes a box front behind the applied one (`drawer-box.ts`), Make screws the
  front on from inside the box (`drawer-installation.ts`), the cut list cuts it as cut (`cabinetBoards`, `overlay` on the
  board) and the 3D view draws it from that board. A design saved before keeps inner fronts. Kitchen units' fittings show
  their own fronts whatever this says (`FurnitureModule.fittingFronts`).
- **Handle height**: one rule for every door, `doorHandleHeight` in `front-values.ts`, read by the 3D view, Make, the
  door's facts and sliding leaves. A wardrobe's or storage piece's door takes its handle at the piece's `handleHeight`
  (`construction.handleHeightMm`, 800–1200 mm in 10 mm steps, 1000 mm unsaved) where the leaf spans it
  (`handlePlacement`); a kitchen unit's at the edge nearest `HANDLE_REACH_CM` (110 cm) against the unit's elevation: the
  top of a base unit's door, the bottom of a wall unit's.

## Front styles (B20)

A front style is data: a **geometry** from the code registry and that geometry's **numbers**. `FRONT_GEOMETRIES`
(`src/domain/wardrobe/front-geometries.ts`, its families in `front-geometries-*.ts`, its field helpers and shared choices
in `front-geometry-fields.ts`) is the only place a geometry is defined: its number fields with their platform limits, `fits`
(whether a leaf can be made in it), `overlays` (which overlays it hangs with), `grips` (the front is its own grip: no handle
anywhere), `label` (the short numbers Make prints), `describe` (a picture prompt's words) and `infill`. Field keys end in
their unit (`…Mm`, `…Deg`); a field two geometries share (`frameMm`, `recessMm`, `gapMm`, `direction`, `remainder`,
`rhythm`) is the same field in each.

| Geometry | Numbers | Fits | Hangs | Label |
|---|---|---|---|---|
| `slab` | edge (square, R2, chamfer, moulded), moulding width | moulded: 2 × width + 2 cm each way | moulded: not inset | moulded: width; R2, chamfered |
| `shaker` | routed or five-piece, stile, rail, recess, inner profile | 2 × stile (rail) + 4 cm | full, inset | stile/recess (stile/rail/recess) |
| `grip` | routed or J-pull, top or bottom edge, height, depth | a straight top, height + 4 cm | not inset | height/depth |
| `mock-inframe` | groove inset, width, depth | 2 × (inset + width) + 4 cm | all | inset/width |
| `grooved` | V, square or round groove, width, depth, pitch, direction, remainder, rhythm | a rectangle with two boards | all | width/pitch |
| `slatted` | slat width, gap, depth, direction, backing board or open on battens, remainder, rhythm | a rectangle with two slats | all | slat/gap |
| `louvre` | frame, slat width, gap, angle, remainder | a framed rectangle with two slats | full, inset | slat/angle° |
| `framed-infill` | frame; the style's infill | 2 × frame + 4 cm | full, inset | frame |
| `aluminium-frame` | profile width; the style's infill | 2 × profile + 4 cm | full, inset | profile |
| `raised` | frame, recess, raise width, panel edge (bevel, ogee, cove) | frame and a field inside its border | full, inset | frame/raise |
| `arched` | frame, recess, arch height | a straight top, the arch inside the panel, at most half its width | full, inset | frame/arch |

- **The platform styles** (`FRONT_STYLES`): Slab is a square-edged `slab`, Profiled edge a `slab` moulded at 10 mm,
  Shaker a routed `shaker` 65/65/6, Handle rail a routed top `grip` 30 × 20. Their keys and saved form are unchanged; a
  design saved before styles still names one through `materials.frontProfile`, which only `resolveFronts` and
  `material-items.ts` read.
- **The fit rule**: `fittedStyle(style, leaf)` returns the style when its geometry fits the leaf (`frontLeafOf(outline)`:
  width, height, and whether it is a plain rectangle), else its `fallback` (a platform style whose geometry fits every leaf;
  absent: the platform slab). `madeStyle(design, decor, style, leaf)` asks it, and every reader asks `madeStyle`: 3D, Make,
  the hardware list, the piece's hardware and door facts (`made-fronts.ts` `frontMadeStyle`, `frontGrips`, `pieceFront`
  give a front its leaf: a hinged leaf's outline under a slope from `doorLeafOutline`). A style in a decor it is not made
  in is a slab, as before.
- **Overlays** are the geometry's rule (`styleOverlays`): framed geometries refuse a part cover, edge details refuse
  inset, the rest take all, in `FRONT_OVERLAYS` order; an own style may narrow its geometry's with `overlays`.
- **The division rule**: `divideRun(lengthMm, { widthMm, gapMm, remainder, rhythm, offsetMm })` shares a run of grooves,
  slats or louvre slats in whole millimetres (`shareMillimetres`): as many as fit, the millimetres left over split between
  the two ends (`ends`), put into the middle element (`centre`) or all at the start (`start`); the run and a row's offset
  are first taken to whole millimetres. With the `row` rhythm the elements sit on one grid from the piece's left edge, so
  neighbouring fronts line up: every front drawn in a style is given where it starts from the piece's left edge (hinged
  leaves, kitchen fronts, drawer fronts, sliding board leaves). A front that starts at a fractional millimetre (a kitchen
  door half a 3 mm reveal in) keeps the grid to within half a millimetre.
- **3D** (`viewport/front-style-geometry.ts`, `FRONT_BUILDERS`, one builder per geometry in `front-*-3d.ts`): each leaf
  is one merged geometry per material (its face, an aluminium frame's metal, its infill), repeated elements merged, and
  its detail drawn as shadow lines with the reveal line. Kitchen fronts, drawer fronts on show and sliding board leaves
  are drawn in their made style too; the fixed micro-Shaker ring is gone. The aluminium frame is the glass door's own
  (`front-surface.ts` `aluminiumFrame`). Picker cards are drawn from the numbers (`editor/front-style-art.ts`).
- **Make and the cut list** name each front by `styleLabel(style)` (name and numbers, once: `Door, Shaker 80/8`); a plain
  slab has no label. The front stays one part: Make sets out no stiles, rails, slats, joints or machining.
- **Limits**: every number's platform `min` and `max` is **wide until sourced**: no maker's data sheet has been checked
  for these limits yet, so they are wide enough for any style seen in practice and none is a proven limit
  (`fixed-constants.json` holds none of them). A business's own style is checked against them
  (`front-style-items.ts` `frontStyleProblems`, see [own front styles](business-studios.md#own-front-styles)).
- **The guard**: `npm run check:architecture` rule 10 refuses a style or geometry key, or a style's number read by name,
  outside the registry, the geometries, their 3D builders and card drawings.

## Sliding doors: what a business offers (B83)

Sliding leaves run across a wardrobe's whole front (`src/domain/wardrobe/sliding-doors.ts`, the one place their geometry
comes from). What a business offers of them is three collections (`front-collections.ts`):

- **Leaf builds** (`sliding-leaf-builds`): Plain (`board`) and Aluminium frame (`aluminium`), platform items only: a
  build is a geometry in code (frame depth, infill, mass). A business narrows them with `allow`.
- **Panel layouts** (`panel-layouts`): how an aluminium leaf is split by transoms, as shares of its height from the
  bottom (`PanelLayoutDef`): One, Two, Three and Five panels, and a business's own (a name and its transom heights in %,
  checked by `panelLayoutProblems`: at most 9, each 10 to 90 %, neighbours at least 10 % apart). A layout is how the
  panel picks heights: a design saves the heights (`panels[i].at`, `panelHeights`), never the layout, and the panel
  tells a split's layout by its heights (`panelLayoutOf`).
- **Gear** (`sliding-systems`): a carriage and a track count name one system (`slidingSystem`), so a business narrows
  both by the systems it offers (`offeredSlidingGear`). `SLIDING_CARRIAGES` only names the two carriages.

**Where a piece starts.** `slidingStart(builds, systems)` is the one rule: board leaves on the bottom-running two tracks
where both are offered (the platform, `{}`), else the first offered build and the carriage of the first offered two-track
system; none when no build or no two-track system is offered (the business offers no sliding doors, and the Sliding card
is hidden). `setSlidingDoors` and the design spec ask it; the catalog check `offeredSlidingCanStart` refuses a profile
that offers sliding systems but no two-track one or no build.

**A new choice keeps to the offer; a saved one stays.** `setSlidingDoors` refuses a build or a system the business does
not offer when the change chooses it (`offeredItem`, "Aluminium frame is not offered here."), and `setSlidingPanels` a
layout. A piece saved with a build, carriage, split or glass no longer offered opens, draws and goes through Make and
the drawings as before, takes other changes (decors, soft close, leaves on the same gear), and shows its own build,
carriage or glass first and marked in Doors & handles (`sliding-doors-choices.ts` `slidingChoices`); choosing another
works, choosing it back is refused. The glass swatches are the offered materials whose category is `glass_mirror`.
A design spec is held to the same choices at `.fronts.sliding.build` and `.fronts.sliding.carriage`.

## Tests

`tests/architecture/door-shaping.test.ts` (joins, separate, take off, put on, saving, limits, buildability in every joint
system), `front-motions.test.ts` (every opening front's motion and angle), `door-contents.test.ts` (what a door closes on every path that hangs one, a drawer on show keeps its handle in
Make and the hardware list, the least door height, every piece the app builds itself), `door-plans.test.ts` (layouts offered and hung, tall pieces, drags over doors, buildability), `front-commands.test.ts`, `contextual-actions.test.cjs`; in the browser `scripts/check-door-shaping.cjs`
and `scripts/check-door-cover.cjs` (1440×900 mouse, 375×812 touch); `scripts/check-open-doors.cjs` opens and closes a
wardrobe and each kitchen unit (fridges, wall cabinet, sink unit, corner, lift-up, dishwasher, drawers, cargo) at both. Thickness and hinge choice: `parameter-fronts.test.ts` and, with a business's catalog,
`parameter-fronts-catalog.test.ts`; the per-door popovers and commands under a business's catalog:
`business-leaf-popovers-minimal.test.ts`, `item-setting-commands.test.ts`; `hinge-choice.test.ts`, `door-geometry.test.ts`. Reveals, inner fronts and the
handle height: `front-reveals.test.ts`, `parameter-fronts-fit.test.ts`, `inner-fronts.test.ts`, `handle-positions.test.ts`,
and the joinery rows in `stamp-joinery.test.ts`. Front styles: `front-geometries.test.ts` (fits, overlays, division),
`front-styles.test.ts`, `door-styles-3d.test.ts` (every geometry's draws and bounds), `front-style-agreement.test.ts` (3D,
Make and the hardware list agree on every leaf), `front-style-readers.test.ts`, `front-styles-own.test.ts`,
`front-styles-installed.test.ts`, `front-geometry-number.test.ts`, `front-style-guard.test.ts`, and with a business's
catalog `business-front-styles-joinery.test.ts` and `business-door-style-picker-minimal.test.ts`. Sliding doors: `sliding-doors.test.ts`
(geometry, Make, the start and layout rules), `sliding-spec.test.ts`, `sliding-choices-platform.test.ts`, and with a
business's catalog `business-sliding-doors-minimal.test.ts` and `business-sliding-doors-joinery.test.ts`.

## Doors over a rounded corner

A door whose opening reaches a rounded corner follows the curve: its outline is cut to it (`doorLeafOutline`,
`doorBottom` in `door-layout.ts`) and its board is routed. Its hinges keep to the straight part of its hinge edge
(`hingeEdge`), read by the renderer, Make and the hinge spacers; a corner that leaves fewer than two hinges room
(`HINGE_LEAST_EDGE`) is refused ("Make the corner smaller"). The `rounded` front style gives any front its own rounded
corners (curve, size, which corners), drawn by `front-rounded-3d.ts`. See [rounded-corners.md](rounded-corners.md).

## Known limits

- A rounded front's reveal lines, and the drawer and kitchen fronts beside it, stay square.

- Sketch keeps one door per space: **Update piece** and the sketch of a piece with joined doors split them again.
- A door covers only spaces that tile a rectangle edge to edge: it cannot reach over a space with a different width above
  it, or bays whose shelves stand at different heights (the drag shows red).
- A drag is read on the piece's front plane: turned far to one side, the spaces under the finger are where the front
  would be, not the sides.
- A door's hinge is chosen by its bay: a door in a bay that has drawers gets the zero-protrusion hinge also when the
  drawers are not behind that door (it works, but is more hinge than needed). The least door height is the hinge
  type's own (`HINGE_ENTRY.rules`); a business's own hinge cannot state another yet.
- A drawer put into a door's compartment later, or a shelf taken out so only drawers are left, keeps the door: Design
  check says so (`door-cover`); nothing takes a door off on its own.
- A business cannot yet say it builds no drawers behind doors at all: it can decline the drawer fittings, nothing finer.
- A drawer's front always sits inside the carcass, also beside overlay doors: the two are not flush.
- A door joined across two bays takes its hinge choice (the zero-protrusion hinge beside drawers) from its first bay.
- Front styles: the fit rule knows a leaf's size and outline only; grooved, slatted, louvre and arched fronts need a
  straight-topped leaf (a sloped one is its fallback); a row rhythm keeps its grid to within half a millimetre on a front
  that starts at a fractional millimetre. Platform limits on style numbers are wide until sourced.
- Kitchen units: the overlay choice is hidden (their doors sit on the carcass edge as their fronts do). A kitchen saved
  before units hung doors is read with a door on each space that held a cupboard or a sink (`kitchen-migration.ts`,
  run by the codec when a project is read: `project-migrations.ts`):
  stacked cupboards with no board between them become one door. A fridge's door is the appliance's own front and has no
  Hinge side tool; it swings about its edge (no cup hinge's path), as far as the hinge `resolveHinge` gives it.
- A flap's and a drop-down door's angle is the platform's lift fitting's and appliance kit's: a business's own lift
  fitting does not change it yet.
