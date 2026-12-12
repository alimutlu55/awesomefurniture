# Business profile fixtures

These fictional profiles are placeholders until B00 provides real construction sheets as `real-*.json`. When a task
registers something the plan expects a fixture to exercise, add its values to that fixture.

Every profile is complete (B91): it states every parameter, collection, feature and method family, and its studio's name,
length unit, accent and starting room (`null` for none). A new platform item or setting is added to each with
`npm run profile -- adopt <setting> --into <business>` or `npm run profile -- decline <collection> <id> --all`;
`npm run profile -- gaps` lists what any profile leaves out. What each fixture resolves to and creates is held by
`tests/architecture/resolved-catalogs.test.ts` (`tests/fixtures/resolved-catalogs/`). The choices below are what each
states differently from the registries' own profile; everything else it states as the registries do (`"unsaved"` for a
thickness or grille size it leaves to the piece's own rule).

- `joinery.json` exercises studio branding (name, logo, accent, support email), units and language, different workshop ranges and defaults, a materials
  offer of exact IDs (B91: its `egger-h3170-*` glob written out as the two ids it matched, the other 421 declined), own plywood oak materials in four stock thicknesses (18 mm, 19 mm, 22 mm fronts and 8 mm backing) with
  `asset:` textures, entered once as one material with its `thicknesses` (B84: each stock names its old id, `oak`, `oak-19`,
  `oak-22` and `oak-backing`, and gives its own name, description, zones and edge band where it differs), 22 mm kitchen fronts and 18 mm wardrobe fronts stamped from the front material's stock (B13), a 2 mm reveal round kitchen fronts (`frontReveal`, B49; wardrobes keep the platform's 2 mm), a 30 mm worktop overhang (`worktopOverhang`, B52: a drawer unit's worktop is 61 deep and a sink or hob added over it stands at 96 cm), 22 mm end panels and 600 × 80 mm vent grilles (`endPanelDefaultThickness` 22, `ventGrilleWidth` 600 and `ventGrilleHeight` 80 mm, B54: an End/Separator pane added beside a base unit is 2.2 cm, and a grille switched on by typing its width 45 on a fridge unit is 8 cm high), a 500 mm hanging depth for slim hangers (`minHangingDepth` 500–560 mm, B14: a 53 cm hinged wardrobe keeps side-facing rails), 18–25 cm wardrobe drawers and 12–40 cm kitchen drawers (`drawerMinHeight` 180 and `drawerMaxHeight` 250 mm wardrobe defaults, 120 and 400 mm kitchen defaults, B50; the cutlery and pan drawers are drawers since C4), wardrobes at most 300 cm wide and 260 cm tall (`wardrobeMaxWidth` 3000 and `wardrobeMaxHeight` 2600 mm defaults, B15), chests of drawers that start 100 cm wide and are held to 120 and TV units that start 55 cm high (`chestPieceDefaultWidth` 1000, `chestPieceMaxWidth` 1200 and `tvUnitPieceDefaultHeight` 550 mm defaults, B53; a sideboard and a shoe cabinet keep their own sizes and the platform's limits), new wardrobes 240 × 240 cm, base units 92 cm high with their contents laid out for it, corner units 90 cm wide and wall units hung at 150 cm (`wardrobeDefaultWidth` 2400, `wardrobeDefaultHeight` 2400, `baseUnitDefaultHeight` 920, `cornerPresetWidth` 900 and `upperUnitElevation` 1500 mm defaults, B51; a lift-up unit keeps its own 80 × 40, a wall shelf its 142 cm), own hinges (`blum-110`, 40 mm cup, 16–22 mm doors; `thick-23`, a thick-door hinge for 23–28 mm doors, offered without a default) and an own handle (`oak-bar`) with pictures,
  per-kind material defaults, retirement, its own names for the Add furniture categories and rooms in French
  (`furniture-categories.labels`, `rooms.labels`, B24; the Laundry category and room are Buanderie, and since joinery
  narrows no kitchen presets it offers the laundry presets under that tile, B80; the Dressings category keeps its name,
  Dressings, and the Dressing room is Dressing, B81), and client-off / staff-on feature switches
  (`make`, `assembly`, `drawings`, `ai-images`).
  It also has an own storage preset, the Oak chest (`piece-presets.own`, B63: a chest of drawers filed under Chests that
  starts 100 cm wide, `b:joinery:oak-chest`; the Add sheet shows it after the four platform pieces). Its `layout` (B74)
  opens a new one with four drawers and open fronts.
  It offers its own front styles beside the platform's (`front-styles.own`, B20), allowed only in joinery: Shaker 80/8
  (`b:joinery:shaker-80`, a Shaker routed from one board with 80 mm stiles and rails and an 8 mm recess, made in veneers
  and mattes) and Slatted oak (`b:joinery:slatted-oak`, upright 30 mm slats with 10 mm gaps on a backing board, the
  remainder shared at both ends and one rhythm along a row, in veneers) and Glazed frame (`b:joinery:glazed-frame`, a 60 mm
  frame holding the platform's smoked grey glass, in veneers and mattes).
  It offers its own handle finish Smoked bronze (`b:joinery:smoked-bronze`, code ADB-SB, a satin dark bronze, B82), the
  handle-finish default of its wardrobes, and its own material family Oiled wood (`b:joinery:oiled-wood`, based on
  `natural_veneer`) with an oiled walnut entered in it (`b:joinery:walnut`, 19 mm, fronts), made as real wood veneer.
  It offers its own sliding panel layout Low rail (`panel-layouts.own`, B83: `b:joinery:low-rail`, one transom at 30 % of
  an aluminium leaf's height), the fifth layout card after the platform's four.
- `kitchen-studio.json` sets a studio name and accent colour (with no logo, exercising the generated letter icon),
  offers only kitchens (an empty session opens an empty room and Add furniture shows Kitchen cabinets alone;
  wardrobe starter links are refused, B24), narrows the kitchen unit and preset libraries (the Cabinets panel shows Base
  cabinet, Drawer unit, Wall cabinet and Tall cabinet; an oven tower is refused, B23; Sketch shows nothing ready-made),
  adds an own kitchen unit type (Base 45, code B45, a base unit 45 cm wide: a card in the Cabinets panel, B73),
  retires the microwave and dishwasher fittings (its appliances are the other seven, the washing machine and
  tumble dryer among them, B33; Add item, a fitting's type menu and
  the add command leave them out, its four presets hold neither, and a saved kitchen holding them opens with them, B47),
  changes the plinth height, keeps base units
  30–90 cm wide (`baseUnitMinWidth` 300 and `baseUnitMaxWidth` 900 mm defaults, B15; every offered preset fits),
  offers a small choice of materials and handles, and switches `credits` (disabling `ai-images` and `drawings`),
  `auto-design` and `sketch` off.
- `minimal.json` sets a studio name and sells dressings only (B81): a session starts in the walk-in room
  (`studio.startingRoom`) with a hanging unit against the wardrobe wall (with no Wardrobes category offered, the first piece
  is the first storage piece offered: `firstPreset`), and Add furniture offers the Dressings tile alone, in
  the Dressing room alone (`furniture-categories`, `rooms`), with the four dressing presets (`piece-presets`), each opening
  furnished. It keeps the wardrobe kind: the dressing units are its pieces. It offers one material per wardrobe zone,
  one handle, one handle finish and one front style (Shaker: its door picker shows only it, B20), with explicit defaults, the regular wardrobe shape alone
  (`wardrobe-shapes`, B24), eight wardrobe fittings (no trouser pull-out, pull-out basket or pull-down rail, and no
  kitchen fittings: `fittings`, B23) and six ready-made sketches (`sketch-templates`, B23; the chest's is not shown, as the
  chest is not offered), switches `studio` on so a client can see and size the room, and `auto-design`, `sketch`,
  `ai-images` and `welcome` off. The material for the carcass also serves the fronts and drawers. Its sliding doors have
  board leaves only (`sliding-leaf-builds`, B83: no aluminium frame, so no panel layouts and, with no glass offered, no
  glass swatches); a design saved with an aluminium leaf still opens with it.

B02 resolves slot defaults against every registered kind, and since B91 each profile states them all. Where a fixture
removes the platform default from an offered list, it states the replacement for every affected kind, even when it
narrows the furniture kinds.
The JSON files use the codec's two-space formatting and end immediately after the final brace for byte-for-byte tests.
