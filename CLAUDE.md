# FurniDraw

A browser editor for built-in furniture: wardrobes (shape the cabinet, add fittings, and let Auto
design plan storage for what someone owns) and kitchen cabinets (modular base, wall and tall units
sharing a worktop and plinth). Vite + Three.js r128, one frontend package, Supabase Auth and Postgres
for saved design sessions. See docs/supabase-architecture.md and docs/furniture.md.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server (Vite, http://localhost:5173/editor.html) |
| `npm run check` | **What CI runs.** Boundaries, architecture rules, typechecks, all tests, build. Slow: run it only when a change is broad (see How we work). |
| `npm test` | All tests (`tests/*.test.cjs`, `tests/architecture/*.test.ts`) |
| `node --import tsx --test tests/architecture/<name>.test.ts` | One test file. A test that builds, draws or looks up items imports `../helpers/install-platform` first (a `.test.cjs`: `require('./helpers/install-platform.cjs')`): nothing falls back to the platform when no catalog is installed (B87) |
| `UPDATE_GOLDEN=1 npm test` | Re-record golden fixtures, only for an intended behaviour change |
| `npm run check:architecture` | File/line size limits, no hand-written kind or possession lists, no HTML in domain |
| `npm run check:mobile` | Phone-layout checks (Playwright) |

## Layers

`src/domain` → `src/application` → `src/presentation`, with `src/infrastructure` (saving) and
`src/app` (startup). `npm run check:boundaries` enforces the import directions: domain and
application import no DOM, Three.js or packages; presentation never imports infrastructure.
Details: [docs/architecture.md](docs/architecture.md).

- **Domain** works in centimetres on plain data (the `selection-*` planner uses millimetres
  internally). It returns data, never markup.
- **Application** commands change the design, take undo checkpoints, and report through effects.
- **Presentation** factories take an explicit parameter object typed by an adjacent
  `.ports.d.ts`. Register every listener, timer and observer with the editor `lifetime`.
  Look up controls with `dom.$('#id')`: ids are scoped per mount (`data-editor-id`).

## Where a change goes

| Change | Place |
|---|---|
| New piece of furniture hardware (runners, hinges, handles, rails, pins, connectors, legs, plinth clips, brackets, sliding tracks, kitchen mechanisms) | One entry in `src/domain/hardware/` and `HARDWARE` in `src/domain/hardware/hardware-registry.ts`; shared 3D builders in `src/presentation/viewport/hardware.ts`. Every entry has variants and a `variantChoice`; an alternatives entry's `collection` is made by `HARDWARE_COLLECTIONS` (`hardware/hardware-collections.ts`), the piece's choice read by `pieceVariant` (`hardware/piece-variants.ts`). See [docs/adding-hardware.md](docs/adding-hardware.md) A new variant in an alternatives entry's collection is a new platform item: add it to every profile (`npm run profile -- adopt|decline`, B91). |
| New fitting kind, purpose, or a rule shared by several kinds (trait) | One entry in `src/domain/wardrobe/fittings.ts` / `purposes.ts`. See [docs/adding-a-fitting.md](docs/adding-a-fitting.md) A new kind is a new item of the `fittings` collection: add it to every profile (`npm run profile -- adopt|decline`, B91). |
| Something that differs between wardrobes and kitchen cabinets (limits, allowed fittings, toolbar, duplicate) | The furniture module: `src/domain/furniture/`, `wardrobe/wardrobe-module.ts`, `kitchen/kitchen-module.ts`. A business's size limits come from the size kinds (`furniture/size-kinds.ts`: the wardrobe, each kitchen cabinet unit and each storage piece (`PIECE_PRESETS`)) as generated parameters (`furniture/size-limit-parameters.ts`), read by `sizes(design)` through `narrowSizes` (`furniture/size-limit-values.ts`); what size a new one starts at, a kitchen preset's own size and where a wall unit hangs from `furniture/starting-size-parameters.ts`, stamped through `startAt` or read by the kitchen command through `catalog/starting-values.ts`. See [docs/furniture.md](docs/furniture.md) A new size kind brings new parameters: add them to every profile (`npm run profile -- adopt`, B91). |
| Storage furniture that is not a wardrobe (chest of drawers, sideboard, TV unit, shoe cabinet): its size, what it holds, its fronts | One entry in `PIECE_PRESETS` (`src/domain/furniture/piece-presets.ts`) with its `category` and fitting options; a preset is its own size kind (B53): a business sets its starting size and limits. Add furniture and starter links create empty pieces. Auto design uses the preset's inventory when opened. A business's own preset (`basedOn` a platform one, its own name, category and size) is a profile entry in `piece-presets`, not a code entry (B63, [own storage presets](docs/business-studios.md#own-storage-presets)). See [docs/furniture.md](docs/furniture.md) A new preset is a new item of `piece-presets` with its size kind's parameters: add it to every profile (`npm run profile -- adopt|decline`, B91). |
| A furniture category or room in Add furniture (its name, place in the tree, rooms, Google category) | One entry in `FURNITURE_CATEGORIES` / `ROOMS` (`src/domain/furniture/furniture-taxonomy.ts`); items point at it by id. The tiles, room filter and back link are drawn from it (`furniture-catalog.ts`); `furniture-taxonomy.test.ts` checks every item has a category and every category items. What a business offers, under its names, is `furnitureOffer` (`furniture/furniture-offer.ts`), read only where a piece or a fitting is created; renaming is `renamable` and `labels` on a collection A new category or room: add it to every profile (`npm run profile -- adopt|decline`, B91). |
| Which fittings, kitchen presets, storage pieces and ready-made sketches a business offers, and who reads it (Add item, a fitting's type menu, the add command, Auto design, the Cabinets panel, `addKitchenUnit`, Sketch, the design spec) | `furnitureOffer` (`furniture/furniture-offer.ts`: `offersFitting`, `fittingLimit`, `kitchenPresets`, `offersPreset`, `offersSketchTemplate`); Auto design through `PlannerConfig.fittings` and `plannerTakes` (`planner/planner-fittings.ts`); a kitchen starts from the kitchen-presets `starting` slot's default, read by `startingKitchenPreset(catalog)` (`kitchen/kitchen-collections.ts`). Every profile states each offer item by item: a new platform item reaches a studio only when added to its profile (`npm run profile -- adopt|decline`, B91). See [docs/business-studios.md](docs/business-studios.md) |
| A business's own kitchen unit type (its name, code, starting size), and the name or code a kitchen piece shows | `ownItem` in `src/domain/kitchen/kitchen-collections.ts`; the type, its Cabinets card and `unitTypeOf` / `unitTypeName` in `kitchen/kitchen-unit-types.ts`. A piece keeps `unit` (the platform key) and saves `unitType` beside it. See [own kitchen unit types](docs/business-studios.md#own-kitchen-unit-types) |
| Kitchen units, presets, runs (worktop, plinth), pull-to-array; a unit starts closed, Shelves give way to what is added, kitchens saved before doors | `src/domain/kitchen/`, `application/commands/kitchen-commands.ts`, `presentation/editor/kitchen-*.ts`; `kitchen-migration.ts` (run when a project is read: `infrastructure/serialization/project-migrations.ts`, the codec's migrations), a Shelves fitting's saved shelves `kitchen/cupboard-shelves.ts` (`itemShelfHeights`), the fronts a fitting hangs (a fridge's door, a flap, a corner's, a cover: in `fronts.leaves` with their type) `kitchen/fitting-fronts.ts`, `makeRoom` (`kitchen-fit-commands.ts`). How a piece's fittings show their fronts is `FurnitureModule.fittingFronts`, never `isKitchen(` (counted by the ratchet). See [docs/furniture.md](docs/furniture.md) A new unit or preset: add it to every profile (`npm run profile -- adopt|decline`, B91). |
| Something that stands on a shelf (bags, hats...) | One entry in `src/domain/wardrobe/possessions.ts`. See [docs/adding-a-possession.md](docs/adding-a-possession.md) |
| Geometry or feasibility rule | The module that owns the concern in `src/domain/geometry/wardrobe-rules/`. `wardrobe-geometry.js` only composes them. |
| How far a fitting's edge goes when dragged, typed or keyed (what stops it, what gives way, the reason said) | `resolveVerticalEdge` and `edgeStopText` in `wardrobe-rules/edge-resize.ts`, called by `itemEdgeSize` (`movement.js`). The heights set for the piece (`fittingHeightsOf`: the business's, else the registry's) bind every edit and are never changed here; apart from them only boards, the base and the top stop an edge, and an edge between two fittings moves both. See [docs/millwork-precision.md](docs/millwork-precision.md#fitting-edge-resizing) |
| A piece's inside read as it is built (boards, products, the open rooms between them and what each room is used for); a shelf board an opening brings with it chosen, dragged and taken out as a board; a use given to a room | `interiorOf` (`src/domain/interior/interior.ts`); `shelfBoardAt` and `removeShelfBoard` (`interior/shelf-boards.ts`: the two rooms join within the heights set for the piece, no other board changes), the command `removeShelfBoard` (`divider-commands.ts`), `roomHeight` (`item-commands.ts`); in the editor `editor/board-focus.ts` (`chosenBoard`, kept in `selectionState.board`, never saved). A kind that is a use of a room has the `opening` trait. The saved design stays fittings with a height and loose boards. See [docs/millwork-precision.md](docs/millwork-precision.md#shelf-boards-and-rooms) |
| A construction dimension a business could set differently (board, plinth, front, kitchen settings...) | One entry in the parameter registry, `src/domain/construction/` (entries next to what they describe: `kitchen/kitchen-parameters.ts`, `make/board-parameters.ts`; gathered in `parameters.ts`). An entry with the `business` level declares `assign`. Never a loose constant. See [docs/adding-a-parameter.md](docs/adding-a-parameter.md) and [docs/business-studios.md](docs/business-studios.md) A new entry: add it to every profile (`npm run profile -- adopt`, B91); one whose unsaved piece follows a rule of its own (a material's stock, a grille's switch) declares `unsaved`. |
| A way of building a business could choose differently (base, joints, back fixing: a method family and its methods) | One `defineMethodFamily` and its `defineMethod` entries, listed in `METHODS` (`src/domain/construction/methods.ts`); a piece's are `pieceMethods(design)` (`piece-methods.ts`), a method's own parameters apply only with it (`gateByMethods`), its 3D model is one entry in `METHOD_MODELS` (`viewport/method-models.ts`); walk it with `walkMethodFamily` and certify it with `certifyFamily`. Never a branch on a method. See [docs/adding-a-construction-method.md](docs/adding-a-construction-method.md) A new method or family: add it to every profile (`npm run profile -- adopt|decline`, B91). |
| A piece's base (plinth frame or adjustable legs): what it builds, its limits, its 3D | The `base` family in `src/domain/construction/base-methods.ts`; its boards and Make fittings are builders in `METHOD_PARTS` (`make/method-parts.ts`: `pieceSidesFrom`, `pieceMethodBoards`, `pieceMethodFittings`), its models in `METHOD_MODELS`, its hardware through `methodHardware`, its limits through `rangeForParameter`; the plinth board's setback is `plinth-setback.ts`. Never a branch on the kind or the method. See [docs/adding-a-construction-method.md](docs/adding-a-construction-method.md) |
| A command that sets a business-limited setting, or a business's limit as a range or a list | Ask `ParameterLimits.refusal` (`src/domain/catalog/parameter-limits-port.ts`, `CatalogPort.limits`) before assigning; the limit's shape is `ParameterLimit` (`construction/parameter-limit.ts`), resolved by `limitFor` in `catalog/parameters-section.ts`. See [docs/business-studios.md](docs/business-studios.md#limits-bind-clients-edits) |
| What an editor field offers for a business's limit (a range's ends, or a list as buttons; a saved value outside it) | `fieldChoices` in `src/domain/construction/field-choices.ts`, read by `kitchen-construction-fields.ts` and `wardrobe-shelf-thickness.ts` through `limits.limitFor`. See [docs/business-studios.md](docs/business-studios.md#limits-bind-clients-edits) |
| A construction number or a closed list that stays in code | `scripts/fixed-constants.json` or `scripts/closed-lists.json`. See [the configurability guards](docs/business-studios.md#guards). |
| Board thickness, setback, back board, front thickness, rail drop, hanging depth, kitchen shelf insets, interior floor | `src/domain/wardrobe/carcass.ts`; the back, its groove lip and the setbacks are the piece's own (`back-values.ts`: `backFaceOf`, `partitionSetbackOf`, `fittingSetbackOf`), so are the rail drop and hanging depth (`interior-values.ts`: `railDropOf`, `minHangingDepthOf`; a new rail faces by `railFacesFront`, one already in the piece by `railFacing` / `faceRails`, which never remove it) and a kitchen shelf's insets (`kitchen/kitchen-shelves.ts`: `kitchenShelfSpan`), and so is the front's thickness (`front-values.ts`: `frontThicknessOf`, `doorStandoff`; front stock in `make/front-stock.ts`, hinge choice by thickness in `hinges.ts`, see [docs/doors.md](docs/doors.md)). Never write `d - 2` or `± .5` again. See [docs/millwork-precision.md](docs/millwork-precision.md) |
| Sharing a length into parts (bays, boards) | `shareMillimetres` in `src/domain/geometry/millimetres.ts`: whole millimetres that add back up exactly |
| Alignment and snapping while something is dragged or resized | One rule for all: `resolveAlignment` in `src/domain/geometry/alignment.ts`. The owning module lists the candidates (`scene-gaps.ts` / `align-commands.ts` for wardrobe moves, quarter-turn runs and slider sizes (`sizeTargets`), `board-alignment.ts` for boards, `studio-drag.ts` and `studio-align.ts` for rooms (corners, walls, openings, ceiling depth and heights), `surface-shape-snap.ts` for shapes, `item-resize.js` for fitting edges); guides are drawn by the existing overlays (`assist-overlay.ts`, the `#snap-layer` line in `movement-overlays.js`, the room and shape editors' guides). Offer only candidates the edit can reach, and never add a second guide UI |
| Where a front stands on its opening (overlay, reveal, the boards it covers), any cabinet's openings | One geometry: `frontRect` / `leafRect` in `src/domain/wardrobe/front-rect.ts`, read by `cabinetOpenings` (`door-layout.ts`) and a kitchen fitting's front (`kitchen/owned-fronts.ts`). See [docs/doors.md](docs/doors.md#front-types) |
| A front style (Slab, Shaker, slatted, glazed frame...) or a front geometry: its numbers, whether it fits a leaf, its grip, overlays, how Make and the cut list name it, a business's own style | A geometry is one entry in `FRONT_GEOMETRIES` (`src/domain/wardrobe/front-geometries.ts`, families in `front-geometries-*.ts`) and its 3D builder in `FRONT_BUILDERS` (`viewport/front-style-geometry.ts`, `front-*-3d.ts`) and card in `editor/front-style-art.ts`; a platform style is one entry in `FRONT_STYLES` (`front-styles.ts`), a business's own a profile entry (`front-style-items.ts`). Every reader asks `madeStyle` / `made-fronts.ts` (`frontMadeStyle`, `frontGrips`, `styleLabel`). See [docs/doors.md](docs/doors.md#front-styles-b20) |
| Doors on a wardrobe, storage piece or kitchen unit: where they go (door spaces: the openings less the fronts a fitting owns), a door over several spaces (joined over fixed shelves or a partition), layouts for the whole piece, dragged over spaces, taken off, put on (Doors & handles: layouts and Draw doors on the piece; a chosen door's Doors menu) | `doorSpaces` (`door-layout.ts`, `ownsFront` in `fittings.ts`, `kitchen/owned-fronts.ts`), `src/domain/wardrobe/door-groups.ts`, `door-shaping.ts`, `door-plans.ts` (layouts, a door over a dragged rectangle), `cabinetDoors` in `door-layout.ts`; what a door closes is `door-contents.ts` (a space of drawers alone takes no door: `noDoorProblem`, `openDoorSpaces`, `doorsEverywhere`; a drawer is behind a door only when one covers it: `frontsBehindDoors`, never `design.doors` alone), no door shorter than `HINGE_LEAST_EDGE`, older designs get advice from `manufacturing-rules/door-cover.ts`; commands in `front-commands.ts`; the panel's layouts, drawing and its bar `editor/door-mode.ts`, outlines and drag `viewport/door-spaces.ts`, menu `editor/front-actions.ts`. A wardrobe or storage piece starts open and nothing hangs doors on it on its own; a kitchen unit starts closed (`createKitchenDesign`). How a module's doors sit is `FurnitureModule.doorFit`; every door's handle height `doorHandleHeight`. What every front is (hinged, lift-up, drop-down, drawer, pull-out, fixed, sliding, own face: its family, motion, hardware, cut, handle, symbol, tools) is one entry of `FRONT_TYPES` (`wardrobe/front-types.ts`; a fitting's is `fittingFrontType`, a drawn front's `Front.type`); how it opens (swing, tilt, slide, glide) is its motion, `frontMotionKind` (`drawings/fronts.ts`), read by `frontMotions` (`make/front-motions.ts`) and the editor's pivots; Open / close on a piece is `openPiece` (`front-actions.ts`), what refuses behind shut fronts `hasShutFronts` (see [opening fronts](docs/doors.md#opening-fronts)). Sliding doors: `sliding-doors.ts`; what a business offers of them is the `sliding-leaf-builds`, `panel-layouts` and `sliding-systems` collections, a piece starts on `slidingStart` (B83). See [docs/doors.md](docs/doors.md) |
| Clearances a fitting shows (gaps, rail drop, drawer stack, clear opening) | `src/domain/geometry/wardrobe-rules/clearances.js`; drawn by `viewport/item-dimensions.js` and `component-dimensions.js` |
| Auto design search and scoring | `src/domain/planner/` (`selection-*`, `layout-score.ts`). The numerical engine is `wardrobe-planner.js`. |
| Event listener | The feature's module in `src/presentation/editor/bindings/` |
| Technical drawings (plan, elevations, shop sheets, cutting and hardware lists, PDF) | `src/domain/drawings/` (data, mm) and `src/presentation/drawings/` (paper marks written as SVG and as the PDF file, viewer). See [docs/technical-drawings.md](docs/technical-drawings.md) |
| Credits: prices, packs, a new paid feature, a payment provider | One entry in `src/domain/credits/credit-catalog.ts`; providers implement `PaymentProvider` (`application/credits/credit-ports.ts`). The ledger is `supabase/migrations/*_credits.sql`. See [docs/credits.md](docs/credits.md) |
| What blocks issuing drawings for manufacture | `src/domain/drawings/manufacturing-validation.ts` (independent of the drawing code; a critical finding fails the export closed), its rules in `drawings/manufacturing-rules/` (a saved setting its methods or hardware cannot build: `methodLimits`); every other blocker the assembly gate holds through `engineBlockers` (`domain/engine/release-blockers.ts`); the set, revision and stamp in `presentation/drawings/drawing-release.ts` |
| Toilets, basins and other fixtures (kinds, setups with their boxing, finishes) | One entry in `src/domain/studio/fixtures/fixture-kinds.ts`, its model in `fixture-views.ts` and card in `fixture-art.ts`. See [docs/studio-fixtures.md](docs/studio-fixtures.md) |
| Beds, rugs and other loose furniture in a room (Studio › Furnishings: kinds, sizes, finishes, where a new one goes) | One entry in `FURNISHINGS` (`src/domain/studio/furnishings/furnishing-kinds.ts`), its model in `viewport/furnishing-views.ts` and card in `editor/furnishing-art.ts`. Checked by `tests/architecture/studio-furnishings.test.ts` and `scripts/check-studio-furnishings.cjs` |
| Wall and ceiling shapes (outline editing, presets) | Geometry rules in `src/domain/geometry/profile-polygon.ts`, adapter `src/domain/studio/surface-profile.ts`, presets in `CEILING_SHAPES` (`studio-ceiling.ts`), editor `presentation/editor/surface-shape-*.ts`. Doors and windows on a shaped wall: `src/domain/studio/opening-fit.ts` (they stay inside the shape) and `wall-face.ts` (the face as built). See [docs/studio-handoff.md](docs/studio-handoff.md) |
| Sign in, sign up, moving a guest's designs and credits into it | `src/presentation/account/`, `src/app/account-platform.ts`, `infrastructure/account/` (`guest-handover.ts`, merge endpoint), `account_merge` in `supabase/migrations/`. See [docs/accounts.md](docs/accounts.md) |
| Make: one piece taken down to its parts (parts, measurements, joints and drilling, hardware, drawer boxes, assembly steps, cut layout, saving) | `src/domain/make/` (data: `make-parts`, `make-joints`, `make-hardware`, `make-assembly`, `make-cut-layout`, `make-construction`) and `src/presentation/make/` (3D, marks, panel, PDF/CSV), opened by the `make` tool in `contextual-actions.js`; the joint choice is `application/commands/make-commands.ts`. Draws from `pieceBoards`, never from the 3D renderer. See [docs/make.md](docs/make.md) |
| Whether a piece can be built, and how: build order, the connector each joint takes, bore clearances, the screws that hold hardware, the proof (`verifyPiece`), the gate into assembly, the written assembly plan | `src/domain/make/` (`make-sequence`, `bore-clearance`, `make-fixings`, `make-verify`, `assembly-plan`, `stand-up`), `domain/engine/assembly-gate.ts` and `rules/buildability-pack.ts`; in the editor `presentation/make/make-gate.ts`, `assembly-plan-text.ts`. Derived from the piece, never written per product. See [docs/buildability.md](docs/buildability.md) |
| The engine: what a design is when built (build model, load checks, rule packs, passport, prices, builder profiles, Design check panel) | `src/domain/engine/` and `application/engine/`; the panel is `presentation/insight/`. Read `buildModel`, never the 3D renderer. See [docs/engine.md](docs/engine.md) |
| Bringing people back: the Welcome back card, its next step, the offer to keep a guest's work, visit history and the visit summary | `src/domain/project/next-step.ts`, `src/application/retention/`, `src/presentation/retention/`, `src/app/return-visit.ts`; views in `supabase/migrations/*_return_card_analytics.sql`. See [docs/retention.md](docs/retention.md) |
| Product analytics: a new event, what the owner's views show, the ingest endpoint | One entry in `src/domain/analytics/analytics-events.ts`; `track(...)` from the module's ports where the action commits; views in `supabase/migrations/*_analytics.sql`. See [docs/analytics.md](docs/analytics.md) |
| Sketch: a piece drawn from the front as on paper (boards drawn one by one, a slanted drag for fronts, the catalogue), Draw your own, the Sketch tool, `layout` in a design spec | `src/domain/sketch/` (`sketch-panels` drawing and snapping, `sketch-recognize` panels to a piece, rules, catalogue, to and from a design), `application/commands/sketch-commands.ts`, `src/presentation/sketch/`. The catalogue is the `sketch-templates` collection (`sketch-collections.ts`); what a business shows is `offeredSketchTemplates` (`sketch-catalog-offer.ts`), its storage templates at `sketchCatalog(startOf)`. See [docs/sketch.md](docs/sketch.md) A new ready-made sketch: add it to every profile (`npm run profile -- adopt|decline`, B91). |
| Building designs from a description (agents, imports) | `src/application/spec/` and the spec codec. See [docs/design-spec.md](docs/design-spec.md) |
| Room light: daylight through the room's windows, room lamps by colour temperature, how boards take the light | `src/domain/lighting/` (pure), `viewport/room-lighting.ts`, `room-light-shell.ts`, `board-color-rendering.ts`; the control is the day dial, `experience/day-dial.ts`. 12:30 with no lamp lit stays the colour reference. See [docs/experience.md](docs/experience.md) |
| The Finish panel (the boards: parts with their finishes, real samples by type), Doors & handles (door style, handles as pictures, colours, fittings' metal) and Select, which picks the pieces that take the shown finish | `application/commands/paint-commands.ts` (`PaintChange`; one undo step each; each piece keeps its own rules) the panels `presentation/editor/material-panel.ts` and `handles-panel.ts` (bound in `decor-picker.ts`, Select wired in `bindings/cabinet.js`), picking pieces `piece-picker.ts`, fed taps by `bindings/canvas.js`. See [docs/decor-catalog.md](docs/decor-catalog.md) |
| Wall paint: the makers' colours (Flügger, Jotun, Tikkurila, Farrow & Ball, Dulux), their families, search, Popular, the wall paint panel | Data from `scripts/paints/` (harvest, then `build-paint-data.cjs`) into `src/domain/studio/paints/data/`; `paints/paint-catalogue.ts`, `paint-family.ts`; `StudioWall.paint` via `paintWalls` (`studio-paint.ts`); panel `presentation/editor/studio-paint-panel.ts` in the Finish panel's layout. See [docs/wall-paints.md](docs/wall-paints.md) |
| The welcome, assembly animation, moods (looks, time of day), fit reveal | `src/presentation/experience/` and `viewport/assembly-motion.ts`, `scene-looks.ts`, `daylight.ts`, `workshop-lens.ts`. Never saved in a project. See [docs/experience.md](docs/experience.md) |
| A library a business could narrow or extend (materials, finishes, handles, hinges, fittings, units, presets, kinds, categories) | One `defineCollection` next to the registry it reads, gathered in `src/domain/catalog/collections.ts`; a business's choices go through `resolveCatalog`, which calls `resolveCollection`. See [docs/adding-a-collection.md](docs/adding-a-collection.md) A new collection or item: add it to every profile (`npm run profile -- adopt|decline`, B91); a profile lists every item in `allow` or `declined`, by exact id. |
| A business's own handle or accessory finish (name, code, colour, sheen, sliding frame colour) or its own material family (based on a platform family) | `ownItem` on `HANDLE_FINISHES_COLLECTION`, `ACCESSORY_FINISHES_COLLECTION` and `MATERIAL_FAMILIES_COLLECTION` (`src/domain/materials/material-collections.ts`). Look a finish up with `findHandleFinish` / `handleFinishDef` (`wardrobe/handles.ts`) or `findAccessoryFinish` / `accessoryFinishDef` (`configured-materials.ts`), never the platform list; push to open is `resolveHandle(...).none`. A material keeps its platform family as `category` and an own family as `family`; ask `madeIn(style, decor)`, and `isMirror(decor)` for mirror against glass. See [own finishes and material families](docs/business-studios.md#own-finishes-and-material-families) |
| A business's own hinge or handle (its name, code, picture and datasheet numbers), or own products of another hardware type | The entry's `ownVariant` (fields, build, check against the entry's rules) in `src/domain/hardware/`, shared `OWN_PRODUCT_FIELDS`; hinges are picked by `HINGE_RULES` and `resolveHinge` (`wardrobe/hinges.ts`). See [docs/adding-an-accessory-for-a-business.md](docs/adding-an-accessory-for-a-business.md) |
| Installing a studio catalog or applying its new-piece defaults | `src/domain/catalog/active-catalog.ts` installs the profile in the editor and each worker. New-piece defaults go through `src/domain/catalog/stamp.ts`. See [docs/business-studios.md](docs/business-studios.md#the-active-catalog) |
| A section of the business profile (studio, parameters, collections, and later methods and features) | One entry in `src/domain/catalog/profile-sections.ts` and its schema in `PROFILE_SECTION_SCHEMAS`. See [docs/business-studios.md](docs/business-studios.md) |
| A studio profile field (name, page title, logo, accent, default length unit, language or support email) | `STUDIO_FIELDS` in `src/domain/catalog/business-profile.ts`. See [docs/business-studios.md](docs/business-studios.md#the-profile) |
| Serving a business studio by address (host rule, directory port, file adapter, page/manifest rewriting, build check, Worker routing) | `src/domain/business/business-host.ts`, `src/application/business/business-directory.ts`, `src/infrastructure/business/`, `scripts/business-directory.ts`, `src/app/worker.ts`, `src/app/business-entry.ts`. furnidraw is a record in `businesses/directory.json` (B86): every page the build and the dev server make carries the marketing-site record's `#fd-business` (`pageEntryScript`), the browser installs from the page only, and Node scripts and tests read that entry through `siteEntry()` (`scripts/lib/site-entry.ts`). Every host is served from its entry (B89): a record's `hosts` and the directory's `development` mapping, looked up by `hostEntry`, and one serving rule by agreement, `entryRoute` (`infrastructure/business/entry-serving.ts`), read by the Worker and the dev server. See [docs/business-studios.md](docs/business-studios.md#the-studio-by-address) |
| Anything else | [docs/extending-editor.md](docs/extending-editor.md) |

Never copy registry contents (hardware keys, kind names, possession keys, purpose labels, furniture kinds, kitchen
units, fixture kinds, credit prices) into another file. Ask the registry: `HARDWARE` / `hardware(key)`, `FITTINGS`, `hasTrait(kind, trait)`, `POSSESSIONS`,
`PURPOSES`, `FURNITURE` / `furnitureModule(design)`, `KITCHEN_UNITS`, `FIXTURES`, `CREDIT_FEATURES` / `CREDIT_PACKS`,
`RULE_PACKS`, `BUILDER_PROFILES`, `COLLECTIONS`, `FEATURES` / `featureOn`, `FRONT_STYLES` / `frontStyle`, `FRONT_GEOMETRIES` / `frontGeometry`.

## Guards that must stay green

- **Golden tests** (`tests/architecture/golden.test.ts`) lock Auto design proposals, layout,
  cost, stats and Add item output for six wardrobes. A refactor must not change them. For an
  intended change, re-record and explain the change in the commit.
- **Registry tests** (`hardware.test.ts`, `fittings.test.ts`, `possessions.test.ts`) walk every entry through every
  place that uses it. A new entry that is missing something fails with the step named.
- **Baseline hashes** (`tests/fixtures/editor-baseline.json`) lock `wardrobe-planner.js`,
  `editor.html` and `editor.css`. When you change one of those files on purpose, refresh the hash
  in the same commit and say why.
- **Credit margin** (`tests/architecture/credits.test.ts`) fails when a paid feature keeps less than 65% usually or 40%
  at worst on any pack, after 23% VAT, Stripe's fee, refunds, chargebacks and the Gemini token cost, for every pack in every currency (zloty, euro, dollars) (`domain/credits/unit-economics.ts`). The ledger itself is checked by `supabase/tests/credits_ledger.sql`.
- **Buildability** (`tests/architecture/buildability.test.ts`, `assembly-plan.test.ts`) runs `verifyPiece` and the plan's closures over
  every kitchen unit and preset, every shape, the golden and welcome designs and Auto design from 60 to 300 cm, in all joint systems.
  A new defect there is a real one: fix what Make sets out, never the check.
- **Configurability guards** fail on hardcoded business identities, catalog access in the wrong layer, growth
  in legacy construction-constant uses, unclassified numeric exports or closed lists, and unclassified contextual actions or panels (`scripts/architecture/features.mjs`). See
  [the configurability guards](docs/business-studios.md#guards) for the classification files.
- **Architecture ratchet** (`scripts/architecture-baseline.json`) lists older code that breaks a
  rule. A listed file may only improve. Never raise a number or add a file: fix the code.

## How we work

- Work on a feature branch. Push to `develop` and `main` only when asked, by fast-forward. Never
  force-push unless explicitly asked.
- Keep refactors behaviour-preserving: a move or rename is its own commit, never mixed with a
  behaviour change.
- Test in proportion to the change; never run every test for a small one. Copy, CSS, a marketing page or
  docs: no tests, push straight away. A change in one area: only the tests and checks for that area (e.g.
  `node --import tsx --test tests/architecture/sketch-*.test.ts`, `npm run typecheck:editor`, the one Playwright
  script that covers it). Run the full `npm run check` only for broad or risky changes (planner, golden output,
  shared domain rules, build setup) or when asked; CI runs it anyway. When the user says to deploy without
  testing, deploy. Say plainly what was not verified.
- When asked to check the scope of something, report the scope and wait before building.

## Work in progress

- **Studio** (rooms around the wardrobes), branch `feature/studio`: see [docs/studio-handoff.md](docs/studio-handoff.md)
  for decisions, status and what is left.

## Known gaps

- Kitchen cabinets: design specs and the agent API build wardrobes only; runs do not turn corners;
  sinks and hobs sit on the worktop without a cut-out (docs/furniture.md, Known limits).
- Auto design plans each bay of a shaped wardrobe only up to the lowest point of the top above it
  (`planner/bay-ceilings.ts`), so the space above that point under a slope stays empty. On narrow
  fixed bays the planner can give a whole tall bay to long garments and leave shirts out
  (under-stairs default: 0 of 24 shirts).
- `npm run check:decors` expects the original 13 decors and fails on any decor without an image (glass, H1115, Pfleiderer);
  it predates the material library and needs bringing up to date. The project's Playwright is newer than the browser in
  cloud sessions: run Playwright scripts there with `/opt/node-tools/node_modules/playwright`.
- Technical drawings: no drilling plans or drawer box parts yet; the cutting list gives finished
  sizes without deducting edge banding (docs/technical-drawings.md).
- Alignment covers rooms, shapes, wardrobes and kitchen units (moving, quarter-turn runs, slider sizes), fittings and
  boards inside a wardrobe. It does not line up parts across levels (a fitting with a wardrobe elsewhere in the room),
  units at angles other than equal or a quarter turn, or room parts with furniture. "Fill the gap" (fill-commands.ts)
  slides and widens a piece: kitchen units up to 15 cm each side, other pieces the whole stretch between two walls or
  neighbours, never past their widest.
- Manufacturing check: no material or edge-banding completeness checks, and door swing clearances stay review
  findings on the drawings, not blocking ones.
- `npm run check:mobile` is not part of `npm run check`; for an editor change run only the script that covers it (Vite on port 4173), not the whole set.
- Experience: the welcome builds wardrobes only; kitchen units get no night lamps; sounds are not covered by
  automated checks (docs/experience.md, Known limits).
- Retention: no email or push reminder reaches someone who does not open the app; the retention views are in production
  but stay empty until this app code is deployed (docs/retention.md).
- Accounts: no real sign-up, email code or Google sign-in was run during development; Google stays hidden until it is
  turned on in Supabase. An account cannot change its email or delete itself in the app (docs/accounts.md).
- Buildability: a pantry pull-out is set out as a cargo pull-out at larder height (no wider larder frame in the registry); sets mounted whole and the screws that hold hardware
  are counted and stepped but not drawn or set out hole by hole; tool access is a 150 mm box behind each screw head
  (docs/buildability.md, Known limits).
- Make: a sloped top is screwed straight down rather than square to its face, the cut layout is strips only (no free
  nesting or offcut reuse), and hole positions follow common practice (System 32, 37 mm line) rather than a hardware maker's
  template (docs/make.md, Known limits). Every drawer is a knock-down box on bottom-mounted runners: no side-mounted or
  undermount runners to choose and no soft-close (docs/drawer-assembly.md). A door whose drawers leave no room to spread
  its hinges is a critical finding rather than solved (the drawers must move).
- Engine: Auto design does not read the engineering pack (a test holds its proposals to it: nothing over a limit); loads
  are one density per purpose (no racking, no calculation of the wall fixing itself; tip-over is simple statics for
  wardrobes and storage pieces, kitchen units are not checked); appliance weights are a usual model's, empty; the creep
  factors are Eurocode 5's as recalled, not checked against the text; legs, rails, shelf supports, trouser racks and
  baskets are checked only where a business's own product gives a rating; prices are one dated indicative list; the
  change history and product events are not saved anywhere (docs/engine.md, Known limits).
- Wall paints: Dulux has only the 117 colours its colour page lists; Popular holds only colours a source names (Flügger 32,
  two NCS whites, Tikkurila's list); a wall shows the maker's screen hex under the room's light (docs/wall-paints.md).
- Doors: Sketch keeps one door per space (Update piece splits joined doors); a door covers only spaces that tile a
  rectangle edge to edge; a drag is read on the piece's front only, square to it (docs/doors.md, Known limits).
- Sketch: one floor-standing wardrobe or storage piece per sketch (no wall units, runs or shaped tops); no sliding or lift-up
  doors; shelves and drawers spread evenly, other fittings stack from a space's bottom, and kept fittings and boards move
  only in the 3D editor; no photo of a paper sketch yet (docs/sketch.md, Known limits).
- `bindDividerHeight` (`bindings/divider.js`) adds listeners directly instead of through the
  lifetime, so they are not removed when an editor is disposed.
- Five presentation factories have no parameter type: `contextual-toolbar.js`,
  `resize-fields.js`, `resize-presenter.js`, `viewport/cabinet-layout-renderer.js`,
  `viewport/editor-lifetime.js`.
