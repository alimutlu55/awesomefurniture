# One cabinet standard: task list

## What this delivers

Every cabinet FurniDraw builds is described the way a workshop builds it, with one model and one set of tools. That
covers the wardrobe, chest, sideboard, TV unit and shoe cabinet, and the kitchen base, wall and tall unit. The model has
four parts:

1. **Carcass**: the box, how it stands (plinth, floor, hung on a wall) and its back.
2. **Openings**: the spaces between its structural boards.
3. **Interior** of each opening: shelves, drawers, rails, appliances, mechanisms.
4. **Front** of each opening, separate from the interior: hinged, lift-up, drop-down, fixed, or none. A drawer, a
   pull-out and an appliance carry their own front.

What the catalogue offers ("Fridge housing", "Wall cabinet", "Chest of drawers") is a **factory default**: a carcass
with an interior and fronts already fitted. Nothing in it is locked.

## Status on develop at `6663d0c6` (checked by the orchestrator, 2026-12-12)

The findings below were written before PR #111 ("Kitchen units hang doors", merged into develop at `6663d0c6`). Read
each task against the code as it is now. Follow the code where it already does what a task asks, and say so in the PR.

**Already done by PR #111:**
- **Kitchen units hang doors from the wardrobe door system.** `KITCHEN_MODULE.wholeDoors: true`, door spaces leave out
  the fronts a fitting shows itself (`ownsFront`, `doorSpaces` in `door-layout.ts`, `kitchen/owned-fronts.ts`).
- **The `cupboard` fitting is now "Shelves", an inside only.** The `sink` is an inside only. Their doors are door-system
  leaves, drawn by `door-renderer.ts`, swung, chosen as leaves, and edited with `front-commands.ts`, Draw doors and the
  layouts.
- **Plain Base, Wall and Tall cabinets start with a door over Shelves.** A load migration
  (`kitchen/kitchen-door-migration.ts`, called in `projectToScene`) opens older kitchens as they looked.
- **One handle height** (`doorHandleHeight`), the module's door fit, and `clipToFaceWidths`.
- **Open is enabled** when a piece has doors or a pull-out (`inspector-presenter.js:183`).

**Still open (each task's own text says how):**
- **C1:**
  - fridge doors still do not swing (`make-hardware.ts:104,373`: `opens === 'side' && !label`);
  - no `tilt` motion for the lift-up flap and the drop-down dishwasher;
  - Make's literal open angle;
  - More › Open doors on every kind;
  - one "has shut fronts" rule for the gestures;
  - `check-open-doors.cjs`.
- **C2:**
  - the front type registry;
  - fridge, flap, dishwasher and corner fronts in the model;
  - shelves saved as items instead of `shelfHeights` (still read in `furniture-parts.ts:86`, `drawings/fronts.ts:108`
    and `cabinet-boards.ts:202`);
  - the migration moved into `project-codec.ts`;
  - the ratchet counts.
- **C3:**
  - the toolbar built from capabilities (D7);
  - `wholeDoors` removed;
  - fronts carried by fittings chosen as their fitting.
- **C4 and C5:** not started.

## Why: what is wrong today

Found by reading the code on 2026-12-12 (nothing was run in a browser).

| Finding | Where |
|---|---|
| Two definitions of a door. Wardrobes: a leaf over an opening, separate from the inside. Kitchens: a fitting (`cupboard`, `fridge`, `flap`) that takes a slice of the height; the piece's `doors` is always `none` | `wardrobe/door-layout.ts`, `kitchen/kitchen-design.ts` |
| **Open / close** is disabled when `doors === 'none'`: every kitchen cabinet. More › Open doors, which applied to all furniture, was removed in `b9644c8d` (7 Dec; in `main`) | `inspector-presenter.js:184`, `contextual-actions.js` |
| Kitchen doors are fixed panels in 3D: no hinge, no motion. Only kitchen drawers slide | `viewport/furniture-parts.ts`, `kitchen-fitting-renderer.ts` |
| Make swings a side-hung door only when its fitting is not an appliance, so fridge and sink doors stay shut. It has no motion for a lift-up or drop-down front | `make/make-hardware.ts` (`frontMotions`) |
| A cupboard's shelves are not saved: one every 34 cm, computed in three places | `kitchen-fronts.ts` (`shelfHeights`), `drawings/cabinet-boards.ts:176`, `drawings/fronts.ts:144`, `furniture-parts.ts:72` |
| A fitting belongs to kitchens or to wardrobes, never both | `fittings.ts` (`fittingProduct`), the modules' `allows` |
| Chest, sideboard, TV unit and shoe cabinet are wardrobes with a short allowed list, started empty, on a fixed 8 cm plinth, with drawer fronts set inside the carcass | `furniture/piece-presets.ts`, `carcass.ts` (`plinthOf`, `innerFront`) |
| Only kitchen wall units hang on a wall | `pieces/cabinet-piece.ts` (`hangsOnWall`) |
| A tapped wardrobe door is a `leaf`, with Hinge side, Doors, Handle and Details. A tapped kitchen door is an `item`, with Replace, Size, Duplicate and Remove | `contextual-actions.js`, `scene-selection.js:28` |
| Each kitchen fitting is drawn, cut and listed by a branch on its name. 33 files compare fitting kinds by name; 66 files branch on kitchen versus wardrobe | `kitchen-fitting-renderer.ts`, `drawings/fronts.ts`, `drawings/cabinet-boards.ts` |

**What is sound and stays:**
- the carcass rules;
- the hardware registry;
- the wardrobe door system (`door-layout.ts`, `door-groups.ts`, `door-shaping.ts`, `front-styles.ts`);
- the board list that Make, drawings and the engine share (`pieceBoards`);
- the room-level piece model (`domain/pieces/`).

The plan generalises the wardrobe door system and moves kitchens onto it. It does not rewrite the engine.

## How the work is split

Five tasks. Each ends where something can be shipped and checked on its own, and each boundary is a real one:

| ID | Task | Why it is its own task | Depends on | Size |
|---|---|---|---|---|
| C1 | Every front opens | Fixes a production bug; touches no saved data | — | M |
| C2 | One model for fronts and interiors (domain and saved format) | Changes how kitchens are saved; must be proven to change no board before any screen changes | C1 | L |
| C3 | The editor on the one model (3D, selection, one toolbar) | The visible change; needs C2's model and nothing else | C2 | L |
| C4 | Customize the inside and the fronts | New abilities on top of the model: shelves, any fitting that fits, front types | C3 | L |
| C5 | Factory-built pieces | Changes what the catalogue adds; needs C4's fittings and fronts to build them | C4 | L |

**Not in this plan:**
- design specs and the agent API for kitchens;
- Auto design and Sketch for kitchens;
- runs that turn corners, and worktop cut-outs;
- new appliances (B47), legs (B28) and other drawer runner systems (B30);
- construction numbers as parameters (B11–B15).

See [multi-tenant-tasks.md](multi-tenant-tasks.md). C2 changes what B14, B23 and B47 build on: do C2–C4 before them, or
re-read their text after.

## Decisions

| | Decision |
|---|---|
| **D1** | **One model.** Carcass, openings, interior, front. The wardrobe's opening and door code is the base; kitchens move onto it. |
| **D2** | **Two families of front.** *Hung on the carcass* (hinged, lift-up, drop-down, fixed panel): independent of what is inside, chosen per opening. *Carried by a fitting* (drawer front, pull-out front, an appliance's own face or integrated door): comes and goes with the fitting. |
| **D3** | **One front type registry.** How a front opens, its motion, hardware, handle position, drawing symbol and tools come from one entry. No code decides these by comparing `opens` or a fitting kind by name. |
| **D4** | **Fit rules, not product.** Whether a fitting goes in an opening is decided by size, depth, how the piece stands and what the fitting needs. The furniture's name only orders the Add menu. |
| **D5** | **Presets are factory defaults.** Data: carcass, interior, fronts. A preset restricts nothing after it is added. |
| **D6** | **Saved designs keep opening.** A model change comes with a migration in `project-codec.ts`; a migrated design gives the same boards, hardware and holes as before, proven by test. |
| **D7** | **Tools from capabilities.** A selected part's toolbar is built from what it can do, as room pieces already are (`roomPieceActions`). Same tools, same order, on every kind. |
| **D8** | **Wardrobes do not change** unless a task says so: `golden.test.ts`, `buildability.test.ts`, `assembly-plan.test.ts`, `engine.test.ts` stay green without re-recording. |

**For every task:**
- read a reader before changing it, and follow the code where it disagrees with this plan;
- moves are their own commit;
- registry contents are never copied;
- update `docs/furniture.md`, `docs/doors.md` and `CLAUDE.md` "Where a change goes";
- say plainly what was not verified.

---

## C1 Every front opens

**Size** M · **Depends on** — · **Behaviour change** (editor and Make). Ships on its own.

**Why.** "I cannot open the fridge door. I cannot open the wall cabinet." Three causes:
- the button is disabled on every kitchen cabinet;
- kitchen fronts are static meshes;
- the domain has no motion for half the kinds of front.

**Do.**

*Domain: a motion for every front.*
- Add a motion about a horizontal edge to `Motion` (`make/make-hardware.ts`): `tilt`, with its edge (top for a lift-up
  flap, bottom for a drop-down door) and its angle.
- `frontMotions` gives every cut front its motion from `Front.opens`:

  | `opens` | Motion |
  |---|---|
  | `side` | `swing`, appliance or not; a split fridge gives two |
  | `up` | `tilt` about the top |
  | `down` | `tilt` about the bottom |
  | `pull` | `slide` |
  | `slide` | `glide` |
  | `fixed` | none |

  An appliance's own face (`ownFront`) keeps none. On a blind-corner pull-out the door swings and the blind panel stays.
- The open angle comes from the hardware registry. For a door, it is the angle of the hinge it hangs on
  (`resolveHinge(...).angle`, as the editor's wardrobe doors already use). For a flap, it is the lift fitting's entry.
  Make's literal `OPEN_ANGLE` goes.

*Make.* `make-3d.ts` (`place`) draws `tilt`.

*Editor.*
- **Pivots.** `createFrontParts` (`viewport/furniture-parts.ts`) hangs each kitchen leaf on a pivot at its hinge edge
  and registers it with `renderState.pivots`, as `door-renderer.ts` does for wardrobe leaves.
  - A flap and a drop-down door pivot on their horizontal edge.
  - Motion and angle come from the domain function above, so the editor and Make agree.
  - `frame-renderer.js` eases a tilt as it eases a swing.
  - A handle travels with its front.
- **The button.** Open / close (`inspector-presenter.js`) is enabled when the piece has a front that opens, asked of the
  domain, not when `doors !== 'none'`.
- **More menu.** Open / close returns to the More menu of every furniture kind (`menusOf`, `contextual-actions.js`) and
  stays in Doors & handles. Classify it in `scripts/architecture/features.mjs`.
- **Reaching inside.** While a kitchen piece is open, what is inside can be tapped. The gestures that refuse while doors
  are shut read one "has shut fronts" rule instead of `doors !== 'none'`: `editor-gestures.js`, `item-resize.js`,
  `divider-drag.js`, `accordion-gestures.ts`, `bindings/canvas.js`, `viewport-handles.js`.
- **The check.** Bring `scripts/check-open-doors.cjs` up to date (it still clicks an entry that was removed, on a
  wardrobe only) and add kitchen pieces.

**Acceptance criteria.**
- [ ] **Each front moves as it should**, on a selected piece:
  - doors swing open on a *Fridge housing*, *Tall fridge-freezer*, *Under-counter fridge*, *Wall cabinet*, sink base unit
    and *Corner pull-out*;
  - *Lift-up wall cabinet* lifts;
  - *Dishwasher* drops;
  - drawers and cargo slide.

  Pressing again closes them to exactly where they were. The same happens in Make with Open doors on.
- [ ] An oven, microwave and hood do not move; a piece with only those has Open / close disabled.
- [ ] Open / close is on every kind (More › Open / close, and Doors & handles › Open / close), is not an undo step and is not saved.
- [ ] With reduced motion fronts are open at once; without it they move over several frames.
- [ ] A test walks every entry of `FITTINGS` that opens and is cut from board, in every kitchen unit it fits: each cut
      front has a motion.
- [ ] Wardrobes behave as before; golden, buildability and assembly-plan tests green without re-recording.
- [ ] The browser check passes at 1440×900 (mouse) and 375×812 (touch).

**Verify.**
- New `front-motions.test.ts`.
- Unit tests: `make.test.ts`, `front-actions.test.ts`, `tests/contextual-actions.test.cjs`, `features.test.ts`,
  `buildability.test.ts`, `assembly-plan.test.ts`.
- Browser checks: `scripts/check-open-doors.cjs`, `scripts/check-contextual-toolbar.cjs`.

Refresh the `editor.html` hash only if the markup changes, and say why.

---

## C2 One model for fronts and interiors: domain and saved format

**Size** L · **Depends on** C1 · **Saved format change, no visible change**

**Why.** This is the fork itself. A kitchen `cupboard` is a door and its shelves in one item; a `fridge` is an appliance
and its door in one item. Everything else in this plan stands on separating them. It is done in the domain first, with
proof that not one board moves, before any screen changes.

**Do.**

*Front type registry (D3).* `FRONT_TYPES` in `src/domain/wardrobe/front-types.ts`.
- **Entries:** `hinged`, `lift-up`, `drop-down`, `drawer`, `pull-out`, `fixed`, `sliding`, `own-face`.
- **What each entry gives:** its name, its family (D2), its motion (C1), the hardware that hangs it, whether it is cut
  from board, where its handle goes, its drawing symbol, and what it can do (hinge side, leaves, join, handle, take off).
- **Who points at it:** a fitting's `opens`, `ownFront` and `sideHandle`.
- **Who asks it:** `drawings/fronts.ts`, `door-sheet.ts`, `hardware-list.ts`, `make-hardware.ts` and the two front
  renderers.
- **Its test:** `front-types.test.ts` walks every entry through each of those, as `fittings.test.ts` does.

*One geometry.*
- One function gives any cabinet's openings (for a wardrobe, what `cabinetDoorAreas` returns today).
- One function gives a front's rectangle from its opening, the piece's overlay and reveal, and how it stands.
- A kitchen unit's overlay becomes a default of its kind instead of `kitchenFrontRect`. That overlay is the whole side
  panel at the unit's edge, half a shared partition, over the bottom and top boards, and on a wall unit down to its
  lower edge.

*Kitchens in the model.* A kitchen unit's openings carry fronts as a wardrobe's do (`fronts.leaves[bay.row]` with a
front type), and its items are what is inside:

| Today | Interior | Front |
|---|---|---|
| `cupboard` | adjustable shelves, as items | hinged (one leaf or a pair) |
| `flap` | empty | lift-up |
| `niche` | a shelf | none |
| `cutlery`, `pan` | drawer | carried: drawer front |
| `hob` | hob in the worktop, drawer under it | carried: drawer front |
| `sink` | sink in the worktop | hinged |
| `fridge` | fridge | hinged; two doors where it splits |
| `dishwasher` | dishwasher | carried: drop-down door |
| `oven`, `microwave`, `hood` | the appliance | carried: own face |
| `cargo`, `pantry` | the mechanism | carried: pull-out front |
| `corner` | swing-out mechanism | hinged door and a fixed blind panel |
| `cover` | none | fixed panel |

- The rule that fronts close a kitchen unit (`kitchen-fit.ts`) stays as what Add item does by default.
- A migration in `project-codec.ts` (its first explicit one) turns a saved kitchen into the new form. A cupboard's
  shelves are written at the heights `shelfHeights` gave. Hinge sides, handles, the fridge split and the corner side are
  kept.
- `piecefronts` and `cabinetBoards` lose their kitchen branch for fronts and shelves. Corner and cargo mechanisms stay
  as their fittings' own geometry.
- The editor draws kitchens through an adapter from the new form to what `kitchen-fitting-renderer.ts` takes today, so
  no pixel changes here. C3 removes it.
- The mapper round trip, duplicate, reset, pull-to-array and the kitchen storage count follow.

*Guard.* Add two per-file counts to the architecture ratchet. They may only go down; this task lowers them for the
drawings:
- product branches (`isKitchen(`, `product === 'kitchen'`) outside the kitchen's own files;
- fitting kinds compared by name outside `fittings.ts` and the planner.

**Acceptance criteria.**
- [ ] **Nothing built changes.** Every `KITCHEN_PRESETS` entry in `base`, `upper` and `tall`, and every kitchen design in
      the fixtures, gives identical boards (name, size, position, stock), hardware list, holes and Make steps before and
      after migration. The cases include the full-height fridge housing, a split fridge, a two-bay unit and a corner unit
      with its installation strip.
- [ ] The new front rectangle equals `kitchenFrontRect` to 0.1 mm for every one of those, and equals today's leaves for
      the golden wardrobes.
- [ ] **Saved projects.** A project saved before this task opens, shows the same kitchen and saves in the new form.
      Saving and opening again changes nothing. Unknown versions are still refused.
- [ ] `buildability.test.ts` and `assembly-plan.test.ts` green over every kitchen unit and preset in all joint systems.
- [ ] Wardrobes: golden green without re-recording; a wardrobe project's saved form is unchanged.
- [ ] `drawings/fronts.ts` and `drawings/cabinet-boards.ts` have no kitchen branch for fronts or shelves. Adding a new
      `isKitchen(` to a listed file fails `npm run check:architecture`.
- [ ] Kitchen and wardrobe screenshots unchanged.

**Verify.** `npm run check` (saved format and shared domain rules). New `front-types.test.ts`,
`cabinet-openings.test.ts`, `kitchen-migration.test.ts`.

---

## C3 The editor on the one model: 3D, selection, one toolbar

**Size** L · **Depends on** C2 · **Behaviour change**

**Why.** With one model, a kitchen door is a door: drawn, chosen and edited as a wardrobe's is. And the toolbar stops
being written per kind by hand, which is how the same door got two toolbars.

**Do.**

*3D.*
- Fronts hung on the carcass are drawn by the door renderer on every kind (`door-renderer.ts`), with C1's motions.
- Fronts carried by a fitting are drawn with their fitting.
- `kitchen-fitting-renderer.ts` keeps only fittings: drawer box, appliance body and face, mechanisms.
- Remove C2's adapter.

*Selection* (`scene-selection.js`):
- a tap on a shut door chooses the door, on every kind;
- with the piece open, a tap chooses what is inside;
- a front carried by a fitting chooses its fitting.

*Commands.*
- `front-commands.ts` work on a kitchen unit, one undo step each: `putDoorOn`, `takeDoorOff`, `setOpeningLeaves`,
  `flipLeafHinge`, `joinDoor`, `separateDoors`, `layOutDoors`, `doorAcross`.
- Doors & handles shows the door layouts and Draw doors on the piece for kitchens too (`door-mode.ts`, `door-spaces.ts`).
- `FurnitureModule.wholeDoors` goes.

*One toolbar (D7).* Each selectable part answers what it can do, from the model:
- a **piece**: add inside, size, shape, sketch, Auto design, make, drawings, open, finish, doors and handles, duplicate,
  reset, remove;
- a **front**: open, hinge side, leaves, handle, take off, details;
- a **fitting**: replace, size, duplicate, remove, what it stores, its own options (a cargo's tiers);
- a **board**: size, duplicate, remove.

How the toolbar is built:
- `contextualActions` builds the tools from those in one fixed order, as `roomPieceActions` does.
- A capability that is absent hides its tool. One that is present but blocked shows the tool with its reason.
- `FurnitureModule` keeps only what truly differs by kind (`autoDesign`, `shaped`, `sketch`, sizes).
- Every action is classified in `scripts/architecture/features.mjs`.

**Acceptance criteria.**
- [ ] **One door toolbar.** A tapped door of a base cupboard, a wall cabinet and a fridge housing shows the same tools as
      a wardrobe door: Hinge side, Doors, Handle, Details.
  - Hinge side flips it.
  - Doors › 2 doors splits a wide one.
  - Take door off leaves the opening open with its shelves showing.
  - Undo restores each.
- [ ] Draw doors on the piece works on a tall kitchen unit: a drag over two openings hangs one door over both.
- [ ] A tapped drawer front, dishwasher, oven or cargo front chooses that fitting.
- [ ] A table test covers every preset of every category. A selected hinged door offers the same tool keys in the same
      order, and so do a selected drawer, shelf and piece. The only exceptions are Auto design, Shape and Sketch, which
      the kind states.
- [ ] `contextual-actions.js` has no hand-written list per furniture kind; `wholeDoors` appears nowhere in `src/`.
- [ ] Cutting list, hardware list (hinges per door from `resolveHinge`), door sheet and drawings follow every change.
- [ ] Wardrobe checks unchanged: `check-door-shaping.cjs`, `check-door-selection.cjs`, `check-leaf-toolbar.cjs`.

**Verify.**
- Unit tests: `front-commands.test.ts`, `door-shaping.test.ts`, `door-plans.test.ts`, `door-facts.test.ts`,
  `kitchen.test.ts`, `tests/contextual-actions.test.cjs`, `features.test.ts`, `buildability.test.ts`.
- Browser checks at 1440×900 and 375×812: the door checks above with a kitchen run, and `check-contextual-toolbar.cjs`.

---

## C4 Customize the inside and the fronts

**Size** L · **Depends on** C3 · **Behaviour change**

**Why.** "I cannot add shelves to a kitchen cabinet." And a fitting or a kind of door that exists in one piece of
furniture is refused in another for no physical reason.

**Do.**

*Shelves behind a door.*
- C2 saves a Shelves fitting's adjustable shelves on the fitting (`editorItem.shelves`, `kitchen/cupboard-shelves.ts`);
  C4 turns them into shelf items.
- With a piece open, or in an opening without a front, Add item offers a shelf. It is dragged, duplicated and removed
  like any item, down to none.
- A shelf says how it is held: adjustable on pins, or fixed (a structural board that splits the opening). One choice, on
  every piece.
- `shelfHeights` is called once, to place a new cupboard's shelves.
- Shelf thickness can be set on a kitchen unit (`make-commands.ts` refuses kitchens today).
- Pins are counted and their holes set out from the items.

*One fittings list (D4).*
- `fittingProduct` and the product test in `allows` go.
- Each fitting states what it needs in one `fits` field:
  - least and greatest width, least depth and height;
  - how the piece must stand: a sink and a hob need a worktop over the unit, a hood a hung unit;
  - made widths.
- One domain function over the piece and the opening replaces `allows` and `fittingKinds`. The command guard refuses
  only what does not fit, with the reason.
- Kinds that are one thing under two names merge, with a migration: the open shelf (`niche`) and the wardrobe shelf; the
  kitchen drawers (`cutlery`, `pan`) and the wardrobe drawers.
- Add item shows first what suits the piece's category, then everything else that fits under *More*. A preset's
  `fittings` list orders the menu and no longer refuses.
- The planner is not touched.

*Front types.*
- A chosen door's tools offer **Type**: the fronts hung on the carcass that fit its opening (hinged, lift-up,
  drop-down, fixed panel). Each says why not when it does not fit, for example a flap over its lift fitting's limits.
- It works on every kind: a wardrobe's top box can take a lift-up front, a kitchen opening a glass door.
- Hardware follows: hinges by `resolveHinge`, a lift fitting pair for a flap. Make drills for them.

*Design check.*
- Contents and carriers come from the openings' items on every kind (`engine/physics/contents.ts`), so a kitchen shelf
  is checked like a wardrobe shelf.
- Hinge, lift and runner loads cover every front and fitting on every kind.
- Loads still never block.

**Acceptance criteria.**
- [ ] **Shelves in a wall cabinet.** Add a third shelf, move it, remove all shelves. Each is one undo step, and 3D, the
      cutting list, the pin count and the drawings follow. A new base, wall and tall cupboard start with the same shelves
      as before this plan.
- [ ] **Fittings by fit.**
  - A sideboard takes a cargo pull-out where it is wide and deep enough.
  - A tall kitchen unit takes a hanging rail and a pull-out basket.
  - A chest takes any drawer.
  - A sink in a wardrobe is refused: *Needs a worktop over it*.
- [ ] **Front types.**
  - A wall cabinet's door changed to lift-up lifts when opened, lists the lift fitting instead of hinges, is drilled for
    it in Make, and is one undo step.
  - A wardrobe opening 40 cm high can take a lift-up front; one 120 cm high cannot, and says why.
  - A fixed panel has no handle and no motion.
- [ ] `fitting-fit.test.ts` walks every entry through `fits` in every kind of piece; `front-type-choice.test.ts` builds
      each hung type on each kind (`fittings.test.ts` and `front-types.test.ts` keep the registry walks). `verifyPiece` is clean for every combination those tests build, in every joint system.
- [ ] A 120 cm kitchen shelf of dishes warns in Design check as a 120 cm wardrobe shelf of the same load does.
- [ ] Old designs with `niche`, `cutlery` and `pan` open with the same boards and hardware.
- [ ] Golden green without re-recording; `wardrobe-planner.js` hash unchanged.

**Verify.**
- `npm run check`.
- Unit tests: `fittings.test.ts`, `fitting-fit.test.ts`, `front-types.test.ts`, `front-type-choice.test.ts`, `kitchen-registries.test.ts`, `piece-presets.test.ts`,
  `piece-hardware.test.ts`, `engine.test.ts`.
- Browser checks: `scripts/check-add-item-flow.cjs` with kitchen cases, `scripts/check-leaf-toolbar.cjs`.

---

## C5 Factory-built pieces

**Size** L · **Depends on** C4 · **Behaviour change**

**Why.** "The pieces we build by default are factory built." Today kitchen presets come built, but a chest of drawers
comes as an empty wardrobe box on a wardrobe plinth, with drawer fronts set inside the carcass.

**Do.**

*How a piece stands.*
- The design says it (`stands`, `furniture/piece-stand.ts`: `standOf`): on a plinth, on the floor with no plinth, or hung
  on a wall. Absent means what its kind does today.
- `plinthOf` (and through it `interiorFloorOf`), `hangsOnWall`, the room's mobility and C2's front rectangle read it,
  instead of a kitchen unit key. The room asks `pieceMobility(state)` (`pieces/piece-kinds.ts`), which reads the stand;
  `kitchenMobility(unit)` stays only for a kitchen unit kind's own (a sink or hob on a worktop).
- A hung piece moves along and up its wall as kitchen wall units do: it is a `WallUnit` (`pieces/cabinet-piece.ts`, a
  `HangingPiece`), and is set out with `CABINET_HANGER_ENTRY` in Make, a pair over each bay.
- Size offers the choices the kind allows (`FurnitureModule.stands`). A piece keeps its outer size whichever way it
  stands; a hung one hangs at its kind's hanging height (`<kind>HangHeight`, a starting-size parameter, 300 mm).
- Plinth height stays B11's, and legs B28's.

*Drawer fronts.* A drawer's front follows its opening:
- **behind a door:** an inner front with a finger grip, as today;
- **no door over it, and the piece set to overlay:** an overlay front, in the piece's overlay and reveal, with its handle.

The setting is saved on the piece; older designs keep inner fronts. The drawer box (`drawer-mechanism.ts` has both
forms), the cutting list, the handle and Make's drawer installation follow.

*Presets.*
- **One preset form** for every cabinet: category, how it stands, size, bays and fixed boards, what is in each opening,
  and each opening's front. One builder.
  - `KITCHEN_PRESETS` and `PIECE_PRESETS` are written in it.
  - It is the form B23 gives a business for its own presets.
- **Storage pieces come built** as a workshop delivers them, from the layouts the preset tests already prove buildable:
  - a chest with overlay drawers;
  - a sideboard with doors and a shelf behind each;
  - a TV unit with open spaces and drawers;
  - a shoe cabinet with racks and doors.
- Each category also offers an empty carcass.
- Card art is drawn from the preset's own design.

*Final check of the whole plan.*
- `tests/architecture/cabinet-standard.test.ts` and `scripts/check-cabinet-standard.cjs` walk every catalogue piece. For
  each: add it, open it, add a shelf behind a door, change a front's type, open Make, and find no blocking finding.
- The ratchet from C2 is lowered to its end state: product branches only for what is truly a kitchen's (runs, worktop,
  plinth spans, installation parts).

**Acceptance criteria.**
- [ ] **Every preset is complete.** Every preset in Add furniture adds a complete piece: every opening has an interior or
      is open on purpose, and every front opens. A starter link (`?starter=piece&preset=chest`) opens the built chest.
- [ ] **Drawer fronts.** A new chest has overlay drawer fronts with handles. Putting a door over a drawer turns its front
      into an inner front with a finger grip; taking the door off turns it back.
- [ ] **How pieces stand.**
  - A sideboard and a TV unit can be hung: they lift off the floor, lose the plinth board, slide along the wall, and Make
    lists and sets out the hangers.
  - A chest set on the floor with no plinth has its base board at the floor.
- [ ] `verifyPiece` is clean and Design check has no blocking finding for every preset, each way it can stand and both
      drawer front forms, in every joint system.
- [ ] Designs saved before this task (an empty chest, a kitchen wall unit, a wardrobe) open, look and cut the same.
- [ ] One preset builder is left; `plinthOf` no longer reads a kitchen unit key.
- [ ] The walk-through passes for every catalogue piece at 1440×900 and 375×812; `npm run check` green.

**Verify.**
- `npm run check`.
- Unit tests: `piece-presets.test.ts`, `kitchen-registries.test.ts`, `furniture-taxonomy.test.ts`, `room-pieces.test.ts`,
  `kitchen-runs.test.ts`, `drawer-installation.test.ts`, `drawer-mechanism.test.ts`, `buildability.test.ts`,
  `engine.test.ts`.
- The two new checks.
