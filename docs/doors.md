# Doors placed by the person

A wardrobe or storage piece gets doors where the person puts them. Nothing hangs doors on its own: new pieces, the
shoe cabinet preset, a designer palette and a front finish all leave a piece without doors as it is. The **Doors** buttons
in Doors & handles still put doors on every space in one go, for the person who wants that.

## Where they go

A door opening is a space between structural boards (fixed shelves, partitions, the frame): `cabinetDoorAreas` in
`door-layout.ts`, unchanged. A door covers one opening or several neighbouring ones joined into a rectangle, over a fixed
shelf or a partition (`door-groups.ts`). Its leaves (one, or a pair meeting in the middle) are cut from the whole door.

| What | Where |
|---|---|
| Openings joined into doors, neighbours | `src/domain/wardrobe/door-groups.ts` (`groupOpenings`, `neighbourOpening`) |
| A cabinet's doors with their leaf counts; leaves | `door-layout.ts` (`cabinetDoors`, `doorLeafCount`, `cabinetDoorLeaves`) |
| Join, separate, take off, put on, and why not | `src/domain/wardrobe/door-shaping.ts` |
| Saved settings | `front-styles.ts`: `LeafSettings.join` (`up`, `right`), `DesignFronts.openByDefault` |
| Commands (one undo step each) | `application/commands/front-commands.ts`: `joinDoor`, `separateDoors`, `takeDoorOff`, `putDoorOn` |
| "+ Door" chips | `presentation/viewport/door-add-chips.ts`, drawn by `door-renderer.ts` while placing |
| Place doors, the Doors menu | `presentation/editor/front-actions.ts` (`placeDoorsAction`, `leafAction`, `leafToolState.offered`) |

## Saved

- A join is saved on the opening below or to the left of the board it crosses: `fronts.leaves["0.0"].join = ["up"]`.
  The door takes the settings of its first opening (the lowest of its leftmost bay): leaves, hinge side, hinge, decor.
  Joins that do not make a rectangle are not hung; each of those openings keeps its own door.
- `fronts.openByDefault: true`: an opening without its own `leaves` has no door. Set the first time a door is put on a
  space by hand. Designs saved before keep one door per opening, as they had.
- A piece whose last door is taken off has `doors: 'none'`.

## Using it

- **More › Place doors** on a wardrobe or storage piece: the piece is framed from the front, its rulers and Add item step
  aside, and each open space shows **+ Door**. A tap on one hangs a door (one leaf, or two when wider than a hinge carries)
  and chooses it. Any tap that is not on the piece's doors or chips ends placing.
- A chosen door's **Doors** menu: 1 or 2 leaves; **Join with door above / below / on the left / on the right** (only the
  joins that make one rectangle are listed; a join is refused, with the reason, when the door would be taller or wider
  than its hinges carry); **Separate doors** (one per space again, in the door's look); **No door** (the space shows
  **+ Door** to put it back).

## Tests

`tests/architecture/door-shaping.test.ts` (joins, separate, take off, put on, saving, limits, buildability in every joint
system), `front-commands.test.ts`, `contextual-actions.test.cjs`; in the browser `scripts/check-door-shaping.cjs`
(1440×900 mouse, 375×812 touch).

## Known limits

- Sketch keeps one door per space: **Update piece** and the sketch of a piece with joined doors split them again.
- Doors join only edge to edge: a door cannot reach over a space with a different width above it, or bays whose shelves
  stand at different heights.
- No dragging a door's edge over its neighbour yet: joins are made from the Doors menu.
- A door joined across two bays takes its hinge choice (the zero-protrusion hinge beside drawers) from its first bay.
