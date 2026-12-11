# Adding a piece of hardware

Every piece of furniture hardware is declared once in `src/domain/hardware/` (plain data,
millimetres) and exported in `HARDWARE` (`src/domain/hardware/hardware-registry.ts`).
Editor 3D, Make and Assembly Studio 3D, domain rules, fittings and studio fixtures,
technical drawings, hardware and buy lists, drilling checks, Auto design limits, and
project save/load all read from that entry.

Never copy hardware kinds, dimensions, or hole patterns into another file: the
architecture check (`npm run check:architecture`) fails on hand-written lists of
hardware keys outside `src/domain/hardware/`.

| Family | File | Entries |
|---|---|---|
| Registry & stages | `hardware-registry.ts` | `ASSEMBLY_STAGE_SPECS`, `HARDWARE` |
| Drawer runners | `drawer-hardware.ts` | `RUNNER_ENTRY` |
| Hinges, plates & door tracks | `hinges-hardware.ts` | `HINGE_ENTRY`, `PLATE_ENTRY`, `SLIDING_TRACK_ENTRY` |
| Handles & push latches | `handles-hardware.ts` | `HANDLE_ENTRY`, `PUSH_TO_OPEN_ENTRY` |
| Rails and pins | `rails-supports-hardware.ts` | `RAIL_ENTRY`, `RAIL_SUPPORT_ENTRY`, `SHELF_PIN_ENTRY` |
| Pull-out racks | `pullout-hardware.ts` | `PULL_DOWN_RAIL_ENTRY`, `TROUSER_RACK_ENTRY`, `WIRE_BASKET_ENTRY` |
| Carcass & back connectors | `connectors-hardware.ts` | `CONFIRMAT_ENTRY`, `CAM_ENTRY`, `BOLT_ENTRY`, `DOWEL_ENTRY`, `SCREW_ENTRY`, `NAIL_ENTRY` |
| Legs, plinths & wall brackets | `legs-brackets-hardware.ts` | `LEG_ENTRY`, `PLINTH_CLIP_ENTRY`, `CABINET_HANGER_ENTRY`, `WALL_BRACKET_ENTRY`, `SHELF_BRACKET_ENTRY` |
| Kitchen mechanisms & services | `kitchen-hardware.ts` | `CARGO_MECHANISM_ENTRY`, `CORNER_MECHANISM_ENTRY`, `LIFT_FITTING_ENTRY`, `CABINET_LED_ENTRY`, `APPLIANCE_KIT_ENTRY`, `VENT_GRILLE_ENTRY` |

## Recipe

1. Add a `HardwareEntry` in the matching family file in `src/domain/hardware/` and append it
   to `HARDWARE` in `src/domain/hardware/hardware-registry.ts`:
   - **What it is**: `key`, `category`, `name`, `unit`, `mountsOn`, `sizesMm`, `variants` (at least
     one: the platform product, its `name` the entry's and its `sizeLabel` the list spec, with `loadKg`
     where the rules have a load), `defaultVariant`, and `variantChoice` (every entry declares it, B48):
     `'alternatives'` (a person or rule picks between them; must have exactly one collection in
     `COLLECTIONS` whose platform ids match its variant keys), `'parts'` (pieces of one set; may
     declare `alternativeGroups` for alternatives inside the set, such as the cargo basket style),
     or `'sizes'` (sizes the code picks). No collection reads a `'parts'` or `'sizes'` entry. Variant
     keys are unique across every entry and every collection (the alignment test compares id lists).
     Give a new variant no `tools`, `cue` or `label` unless it differs from its entry: `fittingTools`
     and the Make panel read them by `sizeLabel`.
   - **Its collection (`collection`, B48)**: an `'alternatives'` entry whose collection holds its variants
     themselves declares `collection: { key, label }` (`legs`, `lift-fittings`...). One generator,
     `HARDWARE_COLLECTIONS` (`src/domain/hardware/hardware-collections.ts`), makes that collection: items
     its variants, own items through `ownProductItem`, and one optional slot, `pieces`, the piece's choice
     (`construction.hardware`, read by `pieceVariant` and written by `withHardwareVariant`,
     `piece-variants.ts`). `COLLECTIONS` lists them after its last entry, so nothing else is written for a
     new one. Hinges, handles and sliding gear keep their own typed collections (`front-collections.ts`).
   - **Own products (`ownVariant`, optional)**: for `'alternatives'` entries where a business can add
     its own datasheet variants (D7), declare `ownVariant: { fields, build, check }`. The entry's
     collection prepends `OWN_PRODUCT_FIELDS` (`src/domain/hardware/own-product-fields.ts`: `name`,
     `code`, `supplier`, optional `picture`), builds the variant through `ownVariant.build`, maps it
     to the collection's typed def, and validates it with `ownVariant.check`. See
     [adding-an-accessory-for-a-business.md](adding-an-accessory-for-a-business.md).
     A new entry with a collection, or a new variant of one, is a gap in every profile (B91): each lists every variant
     in `allow` or `declined` and states the `pieces` default where it offers one the slot accepts. Add it with
     `npm run profile -- adopt collections.<collection>.<variant> --into <business>`, `decline <collection> <variant>
     --all`, or `adopt collections.<collection> --all` for a whole new collection.
     An entry with a generated collection takes the shared builder: wrap it in `withOwnProducts({...})`
     (`ownProductVariant`: `OWN_PRODUCT_RANGE_FIELDS`, an optional board range and load). The runner has a
     collection and no own products until B30.
   - **Rules (`rules`)**: `clearanceMm` (side, frontSetback, rearGap, bottomGap, topDrop,
     standoff, reveal), `boardThicknessMm` (`min`, `max`, `standard`), and optional
     `minCarcassDepthMm`, `quantityByHeightMm`, `edgeInsetMm`, `maxSpacingMm`, `maxSpanMm`, `heavySpan`,
     `maxLeafMm`, `systemLineMm`, `pitchMm`, `frontFacingMm` (what a rail facing front needs: `minWidth`,
     `minDepth`), `cargo` (a cargo frame's tiers, tall height, tier pitch and bracket heights, `CargoFrameRules`), and
     `exclusions` (such as `material: 'glass', forbidsHoles: true`). The types are in `hardware-rules.ts`.
   - **Drilling (`drilling`)**: hole patterns referenced to `system32`, `front-edge`,
     `rear-edge`, `joint-line`, `centre`, or `rebate`, with `face`, `kind`, `dMm`, and `depthMm`.
   - **Fixings (`fixings`)**: which fasteners go into which `target` board (must be in
     `mountsOn`), from which face (`fromFace`), `size`, `qtyPerUnit`, and `pilotHole`.
   - **Motion (`motion`, optional)**: `swing`, `telescope`, `slide`, or `lift`, with its
     pivot/travel `axis`, limits, and intermediate member ratios (`members`).
   - **Assembly (`assembly`)**: `stage`, `requires` (the stages that must be in place first;
     `resolveAssemblyStages()` derives the build sequence from these dependencies), `phase`,
     `approachFrom`, and `instructions` (`title`, `summary`, `drill`, `place`, `fix`).
   - **Display (`display`)**:
     - `model3d`: `family`, `primitives` (in mm, tagged with `lod: 'editor' | 'make' | 'studio' | 'all'`),
       and `approachVector`. Shared 3D builders live in `src/presentation/viewport/hardware.ts`
       and `hardware-models.ts`.
     - `drawingMark`: technical drawing `symbol`, optional `strokeDash`, and `label`.
     - `listLine`: `label`, `unit`, and `defaultSpec` for the hardware and buy lists.
   - **Source (`source`)**: cite the generic millwork standard or trade rule.
2. If a wardrobe/kitchen fitting or a Studio room fixture is held by the new hardware,
   reference its key in `FITTINGS` (`src/domain/wardrobe/fittings.ts`) or `FIXTURES`
   (`src/domain/studio/fixtures/fixture-kinds.ts`).
3. Run `npm test` and `npm run check:architecture`. `tests/architecture/hardware.test.ts`
   walks every entry in `HARDWARE` through `domain`, `drilling`, `editor 3D`, `Make 3D`,
   `drawings`, `lists`, `steps`, `motion`, `planner`, and `save/load`, naming the entry and
   step if anything is missing.

## Thickness limits

`pieceHardwareLimits` gives, for every entry in `pieceHardware`, the records of the variants the piece uses
(B48): one record from `pieceVariant` (an own product with its own `boardThicknessMm` names itself, else the
entry's key and range), or, for an entry a piece uses several variants of, its reader in `VARIANTS_IN_USE`
(hinges: `hingeRecords`, by their rule table).

`boardThicknessMm` and `mountsOn` together limit the thickness settings of every piece that uses the entry.
Use the board roles the hardware actually fixes into. For a screw whose clearance depends on the thickness
of the board it passes through, use the specific fixing and its mounting geometry. The kitchen fixed-panel
screw uses this approach: its minimum reads the carcass board it passes through from the piece
(`fixedPanelThroughMm`), never a fixed 18 mm. Adding or changing an entry can narrow the range shown in the editor and in a
business catalog, and can raise a critical manufacturing finding on a saved board.
The piece-hardware test checks that the design summary covers the registered hardware Make puts on the buy list.
See [Limits from the hardware](business-studios.md#limits-from-the-hardware).

## Where we simplify

- **Generic System 32 millwork, not brand templates**: hole patterns follow generic System 32
  practice (37 mm front setback, 32 mm vertical pitch, 12.5 mm side clearance per telescopic
  runner member, Ø35 × 13 mm hinge cup centred 22.5 mm from the door edge, 50 mm connector
  end inset and ≤ 300 mm spacing). Always check the hardware maker's drilling template before
  boring production stock.
- **Sloped-top joints**: a sloped top is drilled and screwed straight down into the uprights
  below rather than mitre-bored normal to the sloped face.
- **Procedural 3D levels of detail**: 3D models are built from shared procedural primitives
  in `src/presentation/viewport/hardware.ts` (`editor` keeps silhouette-Defining parts;
  `make` and `studio` include telescoping intermediate rails, fasteners, cam housings, and
  adjustment screws) rather than external CAD meshes.
