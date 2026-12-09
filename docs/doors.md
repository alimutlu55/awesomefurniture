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

## Tests

`tests/architecture/door-shaping.test.ts` (joins, separate, take off, put on, saving, limits, buildability in every joint
system), `door-plans.test.ts` (layouts offered and hung, tall pieces, drags over doors, buildability), `front-commands.test.ts`, `contextual-actions.test.cjs`; in the browser `scripts/check-door-shaping.cjs`
(1440×900 mouse, 375×812 touch).

## Known limits

- Sketch keeps one door per space: **Update piece** and the sketch of a piece with joined doors split them again.
- A door covers only spaces that tile a rectangle edge to edge: it cannot reach over a space with a different width above
  it, or bays whose shelves stand at different heights (the drag shows red).
- A drag is read on the piece's front plane: turned far to one side, the spaces under the finger are where the front
  would be, not the sides.
- A door joined across two bays takes its hinge choice (the zero-protrusion hinge beside drawers) from its first bay.
