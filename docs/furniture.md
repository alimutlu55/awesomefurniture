# Furniture: wardrobes and kitchen cabinets

The editor builds more than one kind of furniture. Everything a piece of furniture shares
(the room, moving, resizing, shaping under a ceiling, sections, Add item, undo, the
Storage counter) is one engine; what differs is a **furniture module**.

```mermaid
flowchart LR
  Registry["domain/furniture/furniture.ts<br/>FURNITURE"] --> W["wardrobe-module.ts"]
  Registry --> K["kitchen-module.ts"]
  W --> Tools["Toolbar, More menu, Add item,<br/>size limits, duplicate, Auto design"]
  K --> Tools
```

## The model

- A cabinet in the scene is a wardrobe unless its design says `product: 'kitchen'`, with a
  `unit` (`base`, `upper`, `tall`). Both fields are optional, so every older project and the
  golden fixtures are unchanged, and both are saved (`editor-mapper.ts`, `project-codec.ts`).
- `furnitureModule(design)` returns the module for a design. Shared code asks it instead of
  knowing wardrobes or kitchens:

| The module says | Used by |
|---|---|
| `sizes(design)`: width, height, depth limits, today's range narrowed by the piece's saved size limits (`narrowSizes`, B15) | resize commands, placing, size fields and sliders, on-model size pills, Fill the gap |
| `newDesigns()`: every piece a new one can start as (a wardrobe; each kitchen unit) | business defaults: one is accepted when its parameter applies to one of them, and each is checked for a needed default |
| `startAt(design, size)`: a new piece at a starting size (a kitchen unit re-shares its contents over a new height, refusing a height they do not fit in, and refuses a width its contents are not made in) | the stamp, for a business's starting sizes (B51) |
| `allows(kind, design)`, `fittingKinds(design)` | Add item, Replace, the type menu, keyboard shortcuts, the command guard |
| `duplicate(design)` | Duplicate, and pull-to-array |
| `reset(design)` | More › Reset restores the design defaults while keeping the piece's size, fitted outline and position. |
| `autoDesign` | Auto design leads the toolbar; the planner refuses others |
| `doorFit` | how its doors sit: the share of a reveal at the plinth and top, and whether a door stands on the carcass edge (kitchen) or at its hinge's standoff (`doorFit` in `door-layout.ts`) |
| `label`, `noun`, `addLabel` | Add sheet tabs, messages, the Add tool's name (New wardrobe / Add cabinet) |
| `shaped` | a Shape tab beside Size |

Every kind of furniture hangs doors from the one door system (Doors & handles, where they are laid out and drawn:
[doors](doors.md)); a kitchen fitting that carries its own front keeps it.

Toolbars are built from what each part can do (D7, `domain/furniture/part-capabilities.ts`): a piece, a front hung on its
carcass, a fitting and a board each answer which of their tools they have, read from the model, and
`domain/wardrobe/contextual-actions.js` lays those tools out in one fixed order per part, as a room piece's are
(`roomPieceActions`). A capability that is absent hides its tool; one present but blocked shows the tool disabled with
its reason (`blockedReason`: Open / close on a piece with nothing that opens, a fridge door's Doors and Take door off). The
module states only Auto design and Sketch; there is no list per kind. `part-tools.test.ts` walks every preset of every
category. Every kind of furniture shows the same tools in the same order, the steps furniture planners use, so learning
one teaches the other:

| Tool | What it opens |
|---|---|
| **Add** | The Add sheet on this kind: another one beside the selected piece |
| **Interior** | A menu: Auto design (where the module plans), Sections, Add item |
| **Size** | Width, height, depth; a Shape tab where the module is `shaped` |
| **Fronts** | Doors and the finish, on one sheet |
| **More** | Duplicate, Reset, Remove |

With nothing selected, Furniture shows only Add, Undo and Redo: Add opens one sheet with a tab per kind
(the Add context `furniture`), and furniture already in the room is selected by tapping it. A new project
starts without furniture.

**Measurements on the model** (W, H, D, an item's or a divider's sizes) are readings in Furniture: a drag
or a tap passes through them to the furniture, so touching a piece always moves it. While a Size sheet is open
(the piece's Size or Shape, an item's or a divider's Size) they are controls: drag to change, tap to type. A
tap on a piece's W, H or D with Size closed opens Size with that field focused (`dimension-scrubbers.ts`,
`furniture.css`). Studio keeps its measurements as controls.

## Kitchen cabinets

| File | What it owns |
|---|---|
| `domain/kitchen/kitchen-units.ts` | Base, wall and tall units: sizes, limits, height above the floor, worktop and plinth |
| `domain/kitchen/kitchen-design.ts` | Presets for the Cabinets panel (a plain unit starts empty), new designs (closed: a door on every space that has something to close), copies including appliances |
| `domain/kitchen/kitchen-migration.ts` | Kitchens saved before units hung doors, read as they looked (run by the codec, `infrastructure/serialization/project-migrations.ts`) |
| `domain/kitchen/retired-cupboards.ts` | Kitchens saved with a cupboard (production's Cupboard door, develop's Shelves), read as they looked: doors where the cupboards were, their shelves as loose shelf boards, each door joined over them (`withRetiredCupboards`) |
| `domain/kitchen/fitting-fronts.ts` | The fronts a fitting hangs on the carcass (a fridge's door, a flap, a corner's door and blind panel, a cover) in the fronts model: their openings, type and hinge side; the side a corner's mechanism stands (`cornerDoorSides`) |
| `domain/furniture/fitting-fit.ts` | Whether a fitting goes in a piece, on every kind of piece (D4): `fittingFit` from the fitting's `fits`; Add item's order, what suits the piece first (`suitedKinds`, a preset's `fittings`) then everything else that fits under More (`addKinds`) |
| `domain/kitchen/kitchen-runs.ts` | Runs, shared worktop and plinth spans, poses beside a unit or a run |
| `domain/kitchen/kitchen-storage.ts` | What a kitchen holds, for the Storage panel |
| `application/commands/kitchen-commands.ts` | Add a unit: from Add furniture straight into the middle of the room (no search for a place); from a selected unit's Add, beside it. Duplicate, pull-to-array |
| `presentation/viewport/kitchen-fitting-renderer.ts` | The fittings and the fronts they carry (drawers, pull-outs, appliance faces, the dishwasher's door), Shelves, a corner's mechanism; every front hung on the carcass (doors, a fridge's doors, a flap, a corner's door and blind panel, a cover) is `door-renderer.ts`'s |
| `presentation/viewport/kitchen-run-renderer.ts` | Worktop, plinth, sinks with taps, hobs |
| `presentation/editor/kitchen-panel.ts`, `kitchen-art.ts` | The Cabinets add panel and card art |
| `presentation/editor/kitchen-suggestions.ts` | Add item cards inside a kitchen unit |
| `presentation/editor/kitchen-array-gesture.ts` | Pull-to-array grips and long press |
| `presentation/editor/kitchen-plan.ts`, `furniture-framing.ts` | Storage panel for a kitchen; framing a kitchen run |

**Shelves behind a door** (C4). A Shelves fitting's shelves are items: a tap on one with the piece open (or with no door
over it) chooses it as a board, with Size, Duplicate, Held (on pins or fixed) and Remove, and it is dragged up or down;
Add item › Shelf adds one in the largest room, with the piece open or where no door closes the fitting. Each is one undo
step (a drag when it is let go). A shelf on pins rests on four pins Make drills; a fixed one is a structural board joined
between the sides. The same Held choice is a loose shelf board's in a wardrobe (`EditorDivider.held`), refused where
something stands on it (`interior/shelf-hold.ts`). A kitchen unit's shelf thickness is set on the piece.

**Fronts close the unit** (`domain/kitchen/kitchen-fit.ts`, `application/commands/kitchen-fit-commands.ts`). A kitchen
unit is shut by its fronts from its bottom board to its top board, never with a strip of open carcass between them:

- Add item gives a fitting its usual height, but grows it into a leftover lower than the smallest front the unit can
  hold (72 cm Shelves in a 74.4 cm base unit become 74.4 cm). Drawers stack until the last one closes the unit.
- **Shelves give way** (`makeRoom` in `kitchen-fit-commands.ts`): a fitting added to a unit Shelves fill takes its usual
  height from the Shelves nearest the top, which shrink to make room, or go when that would take them under their own
  lowest height. It goes where they were (below them; a fitting in the worktop on top), and a whole front takes the
  place of Shelves that are all the unit holds. One undo step; no limit moves.
- A space the fittings' own fronts leave (Shelves, a sink, free room) is closed by a door of the unit (doors.md).
- A **whole front** (`kitchen.whole`: sink, dishwasher, washing machine, tumble dryer, under-counter fridge,
  corner and cargo pull-outs and covers in a base unit) fills the unit and goes only into an empty one; its card says
  *Takes the whole cabinet front*. In a tall unit a fridge, cargo or pantry still shares the height with a cupboard
  above, and a washer and dryer stack (about 85 cm each) with a pull-out to close the rest.
- Appliances and mechanisms are made in set widths (`maxWidth`): oven, microwave, integrated fridge and pantry
  pull-out a 60 cm unit, dishwasher, washing machine and tumble dryer 45–60, base cargo 15–50, corner pull-out
  90–120, hob and hood up to 90. A wider bay is refused (*Made up to … wide*; add a divider or narrow the unit), and
  a unit holding one grows no wider than it (*Widest this cabinet can be…*).
- A hob's drawer is pinned under the worktop it is set in; the space below it is selected for the drawers under it.
- A unit made taller grows the fronts that closed it; a lower one shrinks them. An open space the user left stays open.

Kitchen fittings (cutlery and pan drawers, lift-up flap, open shelf, sink, hob,
oven, microwave, fridge, dishwasher, washing machine, tumble dryer, pantry, cargo) are entries in the one
fittings registry, each with a `kitchen` field naming the units it fits and how Add item ranks it. Traits
carry the rules: `front` (shows its own front), `appliance` (an appliance fitting), `worktop` (sits in the worktop).
`ownsFront` says which keep their own front over a door space: the `front` trait, a pull-out pulled by its front (the
basket) and an open shelf. The sink is an inside only: the unit's door closes it. A shelf in a kitchen unit is a loose
shelf board, as in every piece (Add fitting › Shelf; on pins or fixed, `interior/shelf-hold.ts`).

**Kitchens saved with a cupboard.** Production saved a kitchen unit `doors: 'none'` with its door a `cupboard` item's own
("Cupboard door": a hinged door with shelves inside, drawn about one every 34 cm and never saved); develop saved the
same key as Shelves, its shelves saved (`shelves`, each one's centre above its bottom, on pins or `{ at, held: 'fixed' }`),
behind a door of the unit. Neither is a fitting now. As the file is read, before it is checked, each cupboard is taken out
and its room left empty, what stood above it at its height (`readCupboards`, `infrastructure/serialization/retired-shelves.ts`),
and what it stood for is kept by piece: its room, its door's hinge side, its shelves. Once the file is checked, the
codec's migration (`parseProject` → `migrateProject`, `project-migrations.ts`) gives each such piece, in
`withRetiredCupboards` (`kitchen/retired-cupboards.ts`):
- its doors, if it was saved before units hung doors: `migrateKitchenDoors` hangs one on each space that held a
  cupboard (its room passed in, held as a cupboard item was) or a sink, a single leaf keeping the hinge side; stacked
  cupboards with no board between them are one space, so one door;
- the cupboard's shelves as loose shelf boards across its room: those it saved, a fixed one fixed, else where production
  drew them (`shelfHeights`); a saved empty list stays empty. Each rests on pins unless saved fixed or the boards round it
  cannot take its pin holes (`pinsRefusal`);
- every door kept over the rectangle it had (`frontsKept`): the boards split its space, its settings move to the lowest
  space now inside it, it is joined over the boards again, and a space left open stays open.

The piece as read holds no cupboard, so reading it again changes nothing; a piece with none is not touched. The fixed
board a develop Shelves fitting stood on over another fitting is not put back. Checked against production's Make for
each saved shape (`kitchen-retired-cupboards.test.ts`) and against develop's before Shelves went (`merged-fittings.test.ts`).

How a piece's fittings show their fronts is its module's `fittingFronts`: `overlay` on a kitchen unit (a fitting's own
front over the carcass boards round it, fronts cut to a corner's widths, a fitting over another seated on a fixed shelf),
`inner` on a wardrobe or storage piece. The drawings ask it, not the product. The architecture ratchet counts product
branches (`isKitchen(`, `product === 'kitchen'`) outside the kitchen's own files and fitting kinds compared by name
outside `fittings.ts` and the planner, per file (`productBranches`, `kindNames`); a count may only go down.

A tap on a kitchen unit's door, a fridge's door or a flap chooses that front, with the wardrobe leaf toolbar: Open, Hinge
side, Style, Handle, Material, Doors (leaves, Separate doors, Take door off), Details, as its front type has them (a flap has
no hinge side); Doors & handles lays out and draws them, as on a wardrobe. A tap on a front its fitting carries (a drawer's,
a dishwasher's, an oven's) chooses the fitting. A chosen fitting that owns its front has the tools it can take, from
the registry (`itemFrontTools` and `kitchenFrontSwings` in `drawings/fronts.ts`, shown by `front-actions.ts`): **Open**
where it moves, as Make moves it (`kitchenFrontMotion`, [opening fronts](doors.md#opening-fronts)): a drawer, a hob's
drawer or a pull-out slides; a blind corner's door and a fridge's doors swing on their hinges; a lift-up flap tilts up and
a dishwasher's door drops (`front-swing.ts`), **Hinge side** on a pull-out with a side handle (the pantry's handle, the blind corner's door), and
**Material** where the cutting list cuts its front: that front is cut from the decor chosen (the fitting's `decor`) at the
unit's front thickness, and the 3D view draws it so. Shelves have no front tools. `check-fitting-tools.cjs` taps every
fitting and uses each tool, and a kitchen wall unit's door.

Built-in appliances have a unit prepared for each (Cabinets panel, under *Sinks and appliances*): a sink unit,
hob unit, hob and oven, dishwasher, under-counter fridge, microwave and cooker hood wall units and an oven
tower. There is one card per kind, never one per size. There is no freestanding cooker: a hob is a fitting in a
base cabinet. A tall fridge-freezer (190 cm) and the fridge housing (215 cm) both have a continuous
fridge fitting without a separate cupboard and differ only in the unit's height.
Every one is resized with Size like any other cabinet. A sink or hob is drawn as wide as its own fitting, wherever
that stands in the bay: set the fitting's width and the sink or hob on the worktop follows, so a 90 cm cabinet can hold
an 80 cm sink beside a 40 cm cupboard.

Presets name a unit and its contents, and may give their own width and height (`size`): the lift-up wall
cabinet is 80 × 40 cm and the microwave wall unit 60 × 50 cm, both wall units.

**Laundry presets** (B80). A preset may name its own `category`, a taxonomy leaf; left out, it is filed under the kitchen
module's (`kitchenPresetCategory` in `kitchen-module.ts`). The laundry presets are filed under Laundry, each one unit (a
pair side by side is two units): a washer and a dryer under the worktop (the base unit's whole front, 74.4 cm), a washer
and dryer tower (washer, pull-out basket, dryer: 85 / 33.4 / 85 cm in the 215 cm tall unit), a cleaning cupboard (a 40 cm
basket under a 163.4 cm cupboard), two laundry baskets sharing a base unit (37.2 cm each), a laundry sink (the sink unit)
and a laundry wall cupboard. The Cabinets panel shows a preset filed elsewhere under that category's name (Laundry, or a
business's name for it) after Tall cabinets; the phone cards carry their preset's category, and the Add sheet's tiles add
the categories of the kitchen presets a business offers, so the Laundry tile shows in the Laundry room.
A preset may also say what its storage `keeps` where that is not the fitting's usual: the cleaning cupboard and the
laundry wall cupboard start as Cleaning & bins, not Plates & glasses (each part whose fitting offers the purpose takes
it), so the engine weighs what is really kept in them.

The pull-out laundry basket goes in kitchen base and tall units as well as wardrobes (`kitchen.inWardrobes`,
`suits` in `fittings.ts`; whether it goes in is its fit, `fitting-fit.ts`); in the kitchen Add item menu it follows the dryer (`kitchen.order`). In a kitchen unit
it is a pull-out front (`kitchenFrontOpening`: a pull-out with no `opens` of its own pulls), cut in Make and carried by
the basket set on its own runners, with no drawer box behind it; in a wardrobe it stays as it was.

**Runs are not stored.** Units side by side on one back line form a run (`kitchenRuns`); each
run of base units gets one worktop and each run of floor units one plinth (`kitchenSpans`). Moving a
unit away splits the worktop; pushing it back joins it. The run renderer rebuilds only when a
kitchen unit's pose, size or contents change, every frame, so drags and pulls update it live.

**Pull-to-array.** A selected unit shows a grip at each end of its run. Dragging one outward lays
copies along the run (`arrayCount`: a copy appears once the pull passes 40% of a unit's width),
pulling back removes them, and release keeps them as one undo step. A long press on the unit
(`HOLD_MS`) followed by a slide does the same. Copies keep the unit's size, sections, finishes,
front settings and appliances. An appliance cabinet needs space for a full-size copy when using `+`.

A fridge occupying a tall housing on its own has outer fronts up to the housing's top. Resizing the
housing changes these fronts in 3D, drawings and cutting data while retaining the appliance fitting's height.
Additional storage, dividers or an offset appliance define their own front openings.

## Adding a kind of furniture

1. Write its module (`FurnitureModule` in `domain/furniture/furniture-module.ts`) beside its
   domain rules, and add it to `FURNITURE` in `furniture.ts`.
2. Give the design a value for `product` (and any field like `unit`), with codec validation and
   mapper round trip; keep it optional so older projects load.
3. Add its fittings to `fittings.ts` with a field that names where they fit (as `kitchen` does),
   and draw them (a renderer beside `kitchen-fitting-renderer.ts`).
4. Add a panel for what can be added (like `kitchen-panel.ts`) and a root button in `editor.html`
   with `data-furniture="<key>"`.
5. Run `npm test`: `tests/architecture/kitchen*.test.ts` show the checks a module needs.

## Size limits

Centimetres, width × height × depth. Kitchen limits are in `kitchen-units.ts` (`sizes`), the wardrobe's in
`wardrobe-module.ts`; a fitting can still need more than a size allows (its own minimum width, depth and height).
The module answers them through `sizes(design)`, narrowed by the piece's saved size limits (`Construction.sizeLimitsMm`,
`furniture/size-limit-values.ts`): a business sets them per size kind (the wardrobe and each cabinet unit,
`furniture/size-kinds.ts`) and new pieces are stamped with them (B15, [business studios](business-studios.md)). A saved
limit only narrows. The table is the platform's.

What size a new piece **starts at** is today's new wardrobe (200 × 230 × 60), a unit's `w`, `h`, `d` in `kitchen-units.ts`,
or a kitchen preset's own `size`; a wall unit hangs at its unit's `elevation` (142 cm). A business can set each
(B51, `furniture/starting-size-parameters.ts`): a size kind's starting size is stamped on a new piece through
`startAt`, a preset's own size and the wall unit's height are read by the kitchen command (`catalog/starting-values.ts`).
A preset's own size wins over its unit's starting size. A placed or duplicated unit keeps the height it was given.

| Piece | Width | Height | Depth |
|---|---|---|---|
| Wardrobe | 20–600 | 180–300 (down to 60 once short or shaped) | 15–90 |
| Base cabinet | 15–150 | 70–100 | 30–80 |
| Wall cabinet | 30–150 | 35–130 | 25–70 |
| Tall cabinet | 30–100 | 150–270 | 30–80 |

The wall and tall units' 30 cm width floor comes from the engine's 25 cm minimum bay (see Known limits).

## Known limits

- Floor units use the wardrobe engine's 8 cm base: they stand on an 8 cm plinth. A wall unit has none: its bottom
  board is its lower edge (`plinthOf` in `carcass.ts`; everything vertical starts from it), so its height is the whole
  visible height and its fittings fill it less 3.6 cm of boards.
- Sinks and hobs are drawn on the worktop; the worktop is not cut out under them.
- A fixed shelf under an oven or a microwave is a whole board (`kitchen-seats.ts`): the gap an appliance maker asks for
  behind it for air is not cut, and an appliance's space is the model's height, not a maker's niche size. A dryer over a
  washer stands on such a shelf inside its own 85 cm, so its space is 83.2 cm where a usual machine is 84 to 85 cm: make
  its space a board higher (it goes to 89 cm) for a full-height machine.
- An appliance's own face (an oven's, a microwave's, a hood's, a washer's) does not open, in the editor or in Make; a
  fridge's doors and a dishwasher's door do. A fridge's door has no Hinge side tool.
- The Laundry sink is a sink placed on a worktop (a fixture, no carcass): it hangs no door. A sink in a base unit (Add
  item) is behind the unit's door.
- A kitchen saved before units hung doors gets a door on each space that held a cupboard or a sink; stacked cupboards
  with no board between them become one door.
- The base (B28, [construction methods](business-studios.md#construction-methods)): a piece stands on a plinth frame or
  on adjustable legs, chosen per kind by a business. There is no per-piece base picker in the editor. Legs stand at a
  piece's ends and under its partitions only: no spacing rule, load or sag check for a wide bay. A kitchen run's plinth
  clips are not set out in a unit's Make, as its plinth board is not. A field cannot offer `off` (0, no plinth) beside a
  range yet (B42), and an own leg's height range does not limit the plinth yet (B85).
- A sink or hob stands on the worktop under it when it is added, duplicated or moved (B52), and a plinth or worktop
  thickness change on the unit under it carries it. Resizing that unit's height does not: a lower unit leaves the sink
  above its worktop until the sink is moved (a taller one is refused while the sink stands on it).
- An end panel takes its unit's carcass material at any thickness up to 10 cm (the Size field, or a business's
  `endPanelDefaultThickness`, B54); nothing checks that the material comes in that thickness.
- A vent grille can be set on any kitchen cabinet through the command, though the Size panel shows its fields only on
  fridge units. A business's grille size (B54) only sizes a grille a person switches on.
- Design specs (`#spec=`, the agent API) build wardrobes only.
- Storage pieces under a business (B53, B23, B63): a new chest, sideboard, TV unit or shoe cabinet starts at the
  business's size and keeps to its limits; the Add sheet shows the pieces the business offers, its own included, at the
  size they start at. A business's own preset has no layout of its own (B74) and is not in the Sketch catalogue (B75).
- Kitchen unit types under a business (B73): a business can add its own unit types, each a platform unit under its own
  name, code and starting size, with one card each in the Cabinets panel. A piece of one is its platform unit (`unit`)
  with the type saved beside it (`unitType`), read only for its name; an own kitchen preset with parts of its own is
  not offered ([business studios](business-studios.md#own-kitchen-unit-types)).
- Corner units and worktops that turn a corner are not modelled: each straight run has its own.
- A washing machine or tumble dryer under the worktop (B33) is fitted in the base unit's carcass, like the dishwasher, so
  its housing is about 74 cm high (86 cm less the 8 cm plinth and two 1.8 cm boards) where a real machine needs
  82–85 cm. A housing with no carcass, sized by the appliance model, is B57. The laundry presets (B80) hold them the same
  way.
- In a tall unit, a stack whose last fitting reaches its highest can leave a strip lower than any front: Add item's
  washer, pull-out, then dryer leaves 1.4 cm open at the top of a 215 cm unit, since the dryer grows no higher than
  89 cm (`kitchenFitHeight` grows only the fitting being added). Adding the washer, the dryer, then the pull-out closes
  it, and so does a preset sharing the height (B80, `shareHeight`).
- The pull-out basket's height parameters (`basketMinHeight`, `basketMaxHeight`, B50) apply to wardrobes and storage
  pieces only, its home: in a kitchen unit it takes its entry's 25–45 cm whatever a business sets (B80).


## Piece presets: storage furniture that is not a wardrobe

`PIECE_PRESETS` (`src/domain/furniture/piece-presets.ts`) lists the chest of drawers, sideboard, TV unit and shoe cabinet:
a size, fitting options, inventory defaults and fronts. They are factory defaults (C5): each comes built as a workshop
delivers it, from the layouts the Sketch templates proved buildable: a chest of four overlay drawers, a sideboard of three
drawers and two pairs of doors with a shelf behind each, a TV unit of drawers either side of an open space, a shoe
cabinet of four shoe racks behind a pair of doors. Added from the catalogue or opened through a starter link
(`/editor/?starter=piece&preset=chest`), a piece is made by `createPresetDesign`, stamped as itself, then built by the one
preset builder (below). Each category's last card is its empty carcass (`presetChoice(id, true)`: the first piece of the
category, nothing fitted). Each
preset is a size kind of its own (B53, `furniture/size-kinds.ts`), so a business can set its starting size and limits.
A business may add presets of its own (B63): each names the platform preset it is (`basedOn`) and keeps that preset's
fittings, holds, fronts and look under its own name, category and starting size (`ownSize`), sized through its base's
kind (`basePresetOf`). It is a profile entry, not a code entry; see
[business-studios.md](business-studios.md#own-storage-presets). Its preset is saved with the design. The selected piece
determines the fittings offered in Add and the inventory shown in Auto design. Sections and fittings use the
selected space's dimensions. Auto design builds a layout when requested. The preset tests check that the resulting
layouts are buildable in every joint system.

### One preset form, one builder (C5)

`CabinetPresetForm` (`furniture/cabinet-preset.ts`) is the form every cabinet preset is written in, `KITCHEN_PRESETS` and
`PIECE_PRESETS` alike, and a business's own storage preset is one: its category, how it stands (`stands`: the first is a new
one's, the rest what Size offers), its size, what is in each opening with its front, and its drawer fronts. What is in
the openings is a sketch `layout` for a storage piece (bays, fixed boards, fills, fronts), or `parts` for a kitchen unit:
the fittings of its one opening sharing its height in proportion (a kitchen unit's height is its business's, so its parts
are shares), a door closing what their fronts leave (`kitchen-fill.ts`). `buildPreset` (`furniture/preset-builder.ts`)
builds both: `createKitchenDesign` and `withPresetLayout` call it. A platform preset's layout follows the width a business
starts the piece at, its bays grown alike (`presetLayoutAt`); a layout holding a fitting the business does not offer opens
the empty carcass. A board across in a layout may have its own thickness (`SketchSplit.thicknessMm`): the dressing units'
shelf over the rail is 25 mm, the thinnest that spans 96 cm (D2). A storage card is drawn from a new piece of its preset
as built (`piece-preset-art.ts`, `presetPiece`); a kitchen card from its unit and parts (`kitchen-art.ts`).

### How a piece stands (C5)

A design says how it stands (`stands`, `furniture/piece-stand.ts`): on a plinth, on the floor (its base board at the
floor), or hung on a wall. Absent, it stands as its kind always has: a wardrobe or storage piece on its plinth, a kitchen
unit as its unit does. `plinthOf`, `hasPlinth`, a kitchen front's lower edge, the room's mobility (`pieceMobility`: a hung
piece is a `WallUnit`, moving along and up its wall), the fit rules (a hood needs a hung piece) and Make (a pair of
`CABINET_HANGER_ENTRY` over each bay of a hung piece, no wall bracket) read it. Each module states the ways its pieces may
stand (`FurnitureModule.stands`): a kitchen unit only as its unit does, a wardrobe on its plinth or the floor, a storage
piece as its preset lists (a sideboard and a TV unit may hang). Size shows them as a row of buttons
(`piece-stand-fields.ts`); `setPieceStand` keeps the piece's outer size: the plinth goes from under its carcass or comes
back, the inside takes the difference at its top and the fittings reaching it share it in whole millimetres
(`stand-refit.ts`), so standing it back as it was gives back the same piece. A hung piece hangs with its underside at its
kind's hanging height (`<kind>HangHeight`, a business starting-size parameter, 300 mm on the platform; a profile written
before it reads the registries' value, `addedLater`). One undo step each.

### Dressings (B81)

Four presets furnish a walk-in dressing room, filed under the Dressings category (in the Dressing room and the bedroom):
a hanging unit (100 wide, a long-hang rail under a top shelf), a double hanging unit (100 wide, two rails of shirts and
jackets), drawers and shelves (60 wide, three drawers under four shelves) and a shoe unit (60 wide, six shoe racks under
three shelves). They are open (`doors: 'none'`), 60 cm deep, and 251 cm tall: the tallest a 60 cm deep piece built lying
down can be stood up under the 260 cm walls a room is given (`tallestToStandUp(STUDIO_DEFAULTS.height, 60)`, computed
in `piece-presets.ts`). Unlike the others they open furnished: each carries a `layout` in the design spec's sketch form,
laid out by `createEditorState` as a business's own preset's is (B74), so a business with Auto design off still gets
a furnished unit. Positions in a layout are measured up from the interior's floor, so a taller unit gains its space at
the top. Their `holds` and `fittings` say what each holds, so Auto design, where it is on, plans the same kind of unit.
They are not Sketch templates (`sketched: false`). `construction-cases.ts` adds every
preset with a layout, so `buildability.test.ts` walks them in every joint system; `dressings.test.ts` checks the tile,
the layouts and the walk-in start. An own preset based on a dressing keeps its base's layout unless it gives one.

## Add furniture: the category tree

What Add furniture offers is filed in one tree, `FURNITURE_CATEGORIES` (`src/domain/furniture/furniture-taxonomy.ts`):
Furniture › Cabinets and storage › Wardrobes, Chests of drawers, Sideboards and TV units, Shoe cabinets, Kitchen cabinets,
Laundry, Dressings (B81, no Google category), named as furniture shops name them and mapped to the Google Product Taxonomy where it has the category. Every item
points at a category by id: a furniture module (`category` in `wardrobe-module.ts`, `kitchen-module.ts`), a piece preset,
or a kitchen preset that names its own (B80: the laundry presets, in the Laundry room).
Rooms (`ROOMS`) are an attribute of a category, used as a filter, never as categories of their own.

The sheet (`presentation/editor/furniture-catalog.ts`) opens on a room filter and a tile per category that has items,
drawn with its first item's card, then shows the chosen category's items with "‹ All furniture" and its place in the
tree. A new kind of furniture is one category entry and its items; the sheet, its tiles and the filter need no change.
`tests/architecture/furniture-taxonomy.test.ts` keeps the tree whole: one root, every parent real, unique names, every
item under a category without children, and every such category holding items and belonging in a room.
