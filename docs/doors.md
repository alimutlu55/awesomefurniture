# Doors placed by the person

A wardrobe or storage piece gets doors where the person puts them. Nothing hangs doors on its own: new pieces, the
shoe cabinet preset, a designer palette and a front finish all leave a piece without doors as it is. **Doors &
handles** lays them out in one tap, or **Draw doors on the piece** by dragging over it; its **Hinged** and **Glass** buttons
still put doors on every space in one go.

## Where they go

A door opening is a space between structural boards (fixed shelves, partitions, the frame): `cabinetDoorAreas` in
`door-layout.ts`, unchanged. A door covers one opening or several neighbouring ones joined into a rectangle, over a fixed
shelf or a partition (`door-groups.ts`). Its leaves (one, or a pair meeting in the middle) are cut from the whole door.

| What | Where |
|---|---|
| Openings joined into doors, neighbours | `src/domain/wardrobe/door-groups.ts` (`groupOpenings`, `neighbourOpening`) |
| A cabinet's doors with their leaf counts; leaves | `door-layout.ts` (`cabinetDoors`, `doorLeafCount`, `cabinetDoorLeaves`) |
| Join, separate, take off, put on, and why not (`sizeProblem`: too tall to hang true, too wide for a pair) | `src/domain/wardrobe/door-shaping.ts` |
| Layouts for the whole piece, a door over a dragged rectangle of spaces | `src/domain/wardrobe/door-plans.ts` (`doorLayouts`, `layDoors`, `doorOver`, `spacesBetween`) |
| Saved settings | `front-styles.ts`: `LeafSettings.join` (`up`, `right`), `DesignFronts.openByDefault` |
| Commands (one undo step each) | `application/commands/front-commands.ts`: `layOutDoors`, `doorAcross`, `putDoorOn`, `takeDoorOff`, `separateDoors`, `joinDoor` |
| The layouts in Doors & handles, Draw doors on the piece: the bar, drag and tap | `presentation/editor/door-mode.ts`, fed by `bindings/canvas.js`; styles in `decor-picker.css` |
| Open spaces outlined, the drag's rectangle | `presentation/viewport/door-spaces.ts`, drawn by `door-renderer.ts` while placing |
| A chosen door's Doors menu | `presentation/editor/front-actions.ts` (`leafAction`, `leafToolState.offered`) |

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
- **Which hinge** (`HINGE_RULES` in `hinges.ts`, first match): beside a blind corner, glass or mirror (clamped), pull-outs
  behind, against a wall or neighbour, a door at least as thick as the piece's thick-door hinge takes (26 mm on the
  platform's; a business's own thick-door hinge sets its own), else standard. The zero-protrusion and by-a-wall hinges take
  doors up to 28 mm, so the thick-door hinge replaces only the standard one. Each rule is a slot of the `hinges` collection
  (`thick-doors` for the thick-door rule). The range a piece's fronts may take joins the hinge a leaf takes on a thinner door
  to the thick-door hinge's, where the two meet (`pieceHardwareLimits`): 16–28 mm on the platform. A door over a pull-out or
  at a tight wall keeps its zero or wide hinge's 16–28 mm.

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
- **Handle height**: a door's handle sits at the piece's `handleHeight` (`construction.handleHeightMm`, 800–1200 mm in
  10 mm steps, 1000 mm unsaved) where the leaf spans it (`handlePlacement`); a kitchen unit keeps 1000 mm, and its 3D view
  still places handles by unit (`HANDLE_REACH`).

## Tests

`tests/architecture/door-shaping.test.ts` (joins, separate, take off, put on, saving, limits, buildability in every joint
system), `door-plans.test.ts` (layouts offered and hung, tall pieces, drags over doors, buildability), `front-commands.test.ts`, `contextual-actions.test.cjs`; in the browser `scripts/check-door-shaping.cjs`
(1440×900 mouse, 375×812 touch). Thickness and hinge choice: `parameter-fronts.test.ts` and, with a business's catalog,
`parameter-fronts-catalog.test.ts`; the per-door popovers and commands under a business's catalog:
`business-leaf-popovers-minimal.test.ts`, `item-setting-commands.test.ts`; `hinge-choice.test.ts`, `door-geometry.test.ts`. Reveals, inner fronts and the
handle height: `front-reveals.test.ts`, `parameter-fronts-fit.test.ts`, `inner-fronts.test.ts`, `handle-positions.test.ts`,
and the joinery rows in `stamp-joinery.test.ts`.

## Known limits

- Sketch keeps one door per space: **Update piece** and the sketch of a piece with joined doors split them again.
- A door covers only spaces that tile a rectangle edge to edge: it cannot reach over a space with a different width above
  it, or bays whose shelves stand at different heights (the drag shows red).
- A drag is read on the piece's front plane: turned far to one side, the spaces under the finger are where the front
  would be, not the sides.
- A door joined across two bays takes its hinge choice (the zero-protrusion hinge beside drawers) from its first bay.
