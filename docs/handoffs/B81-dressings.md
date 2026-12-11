# B81 handoff: dressings, the category, presets and the walk-in start

## Context

A business that sells walk-in dressing rooms (the `minimal` fixture, "Minimal Dressing") needs three things the app does
not have yet:
- a Dressings category, with ready-made dressing units that start furnished, since such a business has Auto design off;
- a way to start a session in the walk-in room rather than with a bare wardrobe;
- a fixture that offers dressings only.

This task adds all three as data and one profile setting. Split from B33 as B34, then B81 (orchestrator, 2026-12-10).

Read first, in this order:
1. `CLAUDE.md` ("Where a change goes": storage furniture presets, furniture categories and rooms, the business catalog).
2. `docs/furniture.md` (piece presets, the taxonomy), `docs/sketch.md` (`layout` in a design spec, the sketch nodes),
   `docs/adding-a-collection.md`, `docs/studio-handoff.md` (templates, placing a studio).
3. `docs/multi-tenant-tasks.md`: the sections B23, B24, B74 (with their As-built notes) and B81.
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B81-dressings`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: B80 is merged. `git log --oneline origin/feature/business-studios | grep "Mark B80 done"`
  prints one line, and `git merge-base --is-ancestor <that SHA> HEAD` succeeds. B80 changed the same taxonomy, tiles and
  pinned room lists; start from its result.
- B81 runs alone. If the orchestrator tells you the base moved, merge `origin/feature/business-studios` in before your
  next push.

## What must not change

- The public app's existing output: the six wardrobe goldens, baseline hashes, every existing piece preset (chest,
  sideboard, TV unit, shoe cabinet) with its parameter entries, the existing tiles and rooms. A fresh public session
  starts as today: a wardrobe with no room (`FIRST_PIECES.wardrobe`), a kitchen in the bedroom room. What is new on the
  public app is only additive: a Dressings tile in a Dressing room. No existing expected output is re-recorded; new
  parameter entries are appended.
- `joinery` and `kitchen-studio` behave as before, apart from the new category and room appearing in their lists (as
  Laundry did in B80).
- No hand-written list of preset ids, template ids, categories or rooms in code. Read `PIECE_PRESETS`,
  `STUDIO_TEMPLATES`, `FURNITURE_CATEGORIES`, `ROOMS`.

## What exists today (traced by the orchestrator at `3a605d1d`, "Start B80"; B80 adds Laundry on top)

- **Piece presets.** `PIECE_PRESETS` (`src/domain/furniture/piece-presets.ts:41-62`): chest, sideboard, tv-unit,
  shoe-cabinet. The entry shape is `PiecePreset` (`:13-39`): `id`, `category`, `name`, `description`, `size {w,h,d}`,
  `holds` (counts by possession), `fittings`, optional `smallItemsLabel`, `doors`, `look`. `layout?: SketchNode`,
  `frontStyle?` and `handle?` (`:33-38`) are commented "A business's own preset only", but the type allows them on a
  platform entry.
  - Every preset is a wardrobe-module piece tagged `piecePreset: id` (`createPresetDesign`,
    `domain/wardrobe/default-design.ts:13-23`; `furnitureKind = design.product ?? 'wardrobe'`).
  - `createEditorState` (`application/projects/editor-state.ts:23-31`) lays out a preset's `layout` through
    `presetLayoutDesign` (`domain/furniture/preset-layout.ts:33`). It looks the preset up with `piecePreset(id)`
    (platform first) and does not check `basedOn`, so a platform preset with a layout is laid out too. Reset re-lays it
    (`:50-56`).
  - Own presets: `joinery.json:312-327` (`oak-chest`, `layout {fill:'drawers',count:4,front:'open'}`); their fields are in
    `furniture-collections.ts:15-48`.
  - Each platform preset is also a size kind `<camelId>Piece` with limits and starting-size parameters
    (`domain/furniture/size-kinds.ts:27,53-57`).
- **Tests over presets.** `tests/architecture/piece-presets.test.ts:27-57` walks every preset. It asserts:
  - the piece starts empty (`:37-40`);
  - a `short` rail is refused (`:46-47`);
  - Auto design proposes a layout and `verifyPiece` passes in each joint system (`:52-56`).

  `buildability.test.ts` does not walk piece presets (`:55` construction cases, `:63` goldens and welcome designs,
  `:73,:87` Auto design). The parameter fixtures add `piece-preset:<id>` for every preset
  (`tests/fixtures/parameter-designs.ts:20-22`, append only) in `parameter-baseline.json`, `parameter-limits.json` and
  `parameter-saved.json`.
- **Taxonomy.** `ROOMS` (`furniture-taxonomy.ts:11-16`, plus B80's laundry) and `FURNITURE_CATEGORIES` (`:27-37`, plus
  laundry). There is no dressing category or room. Pinned lists: `furniture-offer.test.ts`, `furniture-taxonomy.test.ts`
  and `joinery.json:328-344` (French labels), as B80 changed them.
- **Studio templates.** `STUDIO_TEMPLATES` (`domain/studio/studio-templates.ts:40-81`) includes `walk-in`: "A 2.2 × 2.4
  m dressing room with a door" (`room(220, 240)`, door on w3). Built-in rooms are laid out around the wardrobe wall (w1).
  "Placing a studio moves it so existing wardrobes stand against that wall" (the file's header). Templates are a code
  registry. They are not a collection, and no profile chooses one.
- **How a session starts.**
  - `createEditorModel(catalog, initialScene, newId, firstKind)` (`application/projects/editor-model.ts:21-22`): with
    no scene it runs `FIRST_PIECES[firstKind]`. For a wardrobe that is one wardrobe and no `studio`. For a kitchen it is
    `kitchenStartingScene`, which uses `startingScene()` (`editor-mapper.ts:83-85`): `createStudio('bedroom')`.
  - `startingScene()` is also used by `projectToScene` (empty project, `:90`), Reset (`scene-commands.ts:105-110`) and
    `buildStarterDesign` (`build-starter-design.ts:21`).
  - `firstKind` comes from `furnitureOffer(...).firstKind` (`furniture-offer.ts:99`) and is passed in
    `editor-runtime.ts:94,157,356`.
- **Fresh-session checks.**
  - `experience.ts:278` `fresh()`: no wardrobes and (no studio, or a studio equal to `createStudio('bedroom')`). It
    applies only when `welcome` is on.
  - `guest-work.ts:17-20` `hasDesignWork`: a studio that differs from `createStudio('bedroom')` and from
    `singleWallStudio()` counts as work.
- **Profile settings.** Sections are studio, parameters, collections, features and methods (`profile-sections.ts:119-121`).
  `studio` (`business-profile.ts:18-25`) holds name, logo, accent, lengthUnit, language and supportEmail. Parameters
  apply to pieces only. There is no starting-room setting.
- **`minimal.json`.** It offers:
  - one material, the `knob` handle, the `shaker` style and 8 fittings;
  - the `wardrobe` kind and the `regular` shape;
  - six sketch templates;
  - every piece preset and room (it narrows neither).

  Off for clients and staff: auto-design, sketch, ai-images, studio, welcome. It is pinned by:
  - `furniture-offer.test.ts:91-101,114,239-273`
  - `business-offered-fittings-minimal.test.ts`
  - `features.test.ts:285-292,317-322`
  - `business-agent-guide-minimal.test.ts`
  - `business-leaf-popovers-minimal.test.ts`
  - `design-spec.test.ts:112-133`
  - `business-profile*.test.ts`
  - `business-directory-build.test.ts`
  - `scripts/check-businesses.cjs:238-265` (Playwright: add a regular wardrobe, open Make)
- **Studio feature.** `editor-runtime.ts:91,187`: with `studio` off, the room wiring is not created, so a room can be
  neither selected nor edited.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **Taxonomy.** `ROOMS` gets `{ key: 'dressing', label: 'Dressing room' }`. `FURNITURE_CATEGORIES` gets the leaf
   `{ id: 'dressings', label: 'Dressings', parent: 'cabinets-storage', rooms: ['dressing', 'bedroom'] }`. Add a `google`
   mapping only if the Google Product Taxonomy has a matching category; otherwise leave it out, as other leaves do.
2. **Dressing presets.** These are platform `PIECE_PRESETS` entries with `category: 'dressings'`, `doors: 'none'` (open
   units) and a `layout`, so each starts furnished whether or not Auto design is on. Four entries, appended after
   shoe-cabinet:
   - `dressing-hanging`, "Hanging unit": 100 wide, a long-hang rail under a top shelf.
   - `dressing-double`, "Double hanging unit": 100 wide, two short-hang rails, one over the other.
   - `dressing-drawers`, "Drawers and shelves": 60 wide, drawers at the bottom and shelves above.
   - `dressing-shoes`, "Shoe unit": 60 wide, shoe shelves.

   All four are 60 deep (a hanging rail needs it). Their height fits under the walk-in room's walls
   (`STUDIO_DEFAULTS.height`) with the gap the editor keeps under a ceiling: read it, don't guess it.
   - `holds` and `fittings` say what each holds, so Auto design (where it is on) plans the same kind of unit.
   - Express each `layout` with the sketch nodes, as `oak-chest` does.
   - Change the comment at `piece-presets.ts:33-38`: a platform preset may now carry a `layout`.
   - If the sketch nodes cannot express a layout above (a rail under a shelf, say), use the nearest one they can, and
     write the difference in the PR body.
3. **The starting room is a profile setting.** It is `studio.startingRoom?: <a STUDIO_TEMPLATES id>` in
   `business-profile.ts`, checked by the profile's codec against the registry's ids (never a copied list). It is a
   setting about how a session looks when it starts, like `lengthUnit`. It is not a collection, because a room is not
   set on a piece, and collection slots are.
   - **Absent:** everything starts as today.
   - **Set:** a session with nothing in it starts in that room, with its first piece standing against the room's
     wardrobe wall, as placing a studio places existing pieces.
   - **The same room is used** by `startingScene()` (so Reset, an empty project and a starter link start in it) and by
     the kitchen start. Pass it in as a value: domain and application never read the profile.
   - **Fresh checks:** `experience.ts` `fresh()` and `guest-work.ts` `hasDesignWork` count that untouched room as no
     work, as they count the bedroom today.
4. **Room sizes are not parameters.** Parameters apply to pieces, and B81 keeps it so. A client sizes the walk-in in
   Studio. Record it in `docs/multi-tenant-tasks.md`'s B81 section as a known limit.
5. **`minimal.json` becomes dressings only.**
   - `studio.startingRoom: 'walk-in'`.
   - `piece-presets` allows the four dressing presets.
   - `furniture-categories` and `rooms` offer `dressings` and `dressing`.
   - Feature `studio` is turned on for clients and staff, so the client can see and size the room. The other features
     stay as they are (Auto design, sketch, welcome and ai-images off).

   If offering only the Dressings category conflicts with offering the `wardrobe` kind (a catalog check refuses the
   wardrobe module's own Wardrobes category being absent), keep the Wardrobes tile and say why in the PR body. Update
   every test that pins `minimal` for these changes, test by test. Do not loosen a check to make it pass.
6. **joinery** gets French labels for the new category and room: "Dressings" and "Dressing". Update its pinned lists in
   `furniture-offer.test.ts` and the fixtures README, as B80 did for Buanderie.
7. **Buildability.** Add the four presets, as laid out, to `tests/architecture/construction-cases.ts`, so
   `buildability.test.ts` walks them in every joint system.
   - In `piece-presets.test.ts`, the "starts empty" and "refuses a short rail" assertions apply to presets with no
     `layout`.
   - A preset with a layout starts with its layout's fittings, each one allowed by its `fittings`.
8. **Parameter fixtures**: append the four `piece-preset:dressing-*` entries to the three fixtures (baseline, limits,
   saved). Their size kinds' rows are appended as well. A pinned count that grows by the new kinds is updated, with the
   reason in the PR body.

## Ordered commits

1. The Dressing room and the Dressings category (decision 1).
2. The four dressing presets with their layouts, their size kinds, the appended parameter entries, the construction cases
   and the `piece-presets.test.ts` change (decisions 2, 7, 8).
3. `studio.startingRoom`: the profile field and its check, the starting scene, the first piece placed in the room, and
   the fresh checks (decision 3). Behaviour is unchanged while no profile sets it.
4. `minimal.json` dressings only, and joinery's labels, with every pinned test that changes (decisions 5, 6).
5. Tests in a new `tests/architecture/dressings.test.ts`, then the Playwright change in `scripts/check-businesses.cjs`
   (below).
6. Docs:
   - `docs/furniture.md`: the dressing presets and the category.
   - the business profile docs: `studio.startingRoom`.
   - `tests/fixtures/businesses/README.md`: minimal and joinery.
   - B81's criteria ticked in `docs/multi-tenant-tasks.md`, with its known limit (decision 4).

## Tests (`dressings.test.ts`)

- The platform offers a Dressings tile in the Dressing room, and its cards are exactly the presets filed under
  `dressings`, read from `PIECE_PRESETS`.
- Each dressing preset starts furnished with its layout, with Auto design off, every fitting allowed by the preset, and
  `verifyPiece` passing.
- Under `minimal`, a session with nothing in it starts in the walk-in room (`template: 'walk-in'`) with its first piece
  against wall 1. Adding a dressing preset puts a second piece in the room.
- Under the platform, `joinery` and `kitchen-studio`, a fresh session starts exactly as before: a wardrobe with no room,
  and a kitchen in the bedroom.
- `startingScene()` with the walk-in room: Reset, an empty project and a starter link start in it.
- The fresh checks: an untouched walk-in start is not design work, and a resized walk-in is.
- A profile whose `studio.startingRoom` is not a template id is refused, with the field named.

## Acceptance criteria

1. Under `minimal`, a client starts in a walk-in dressing room, adds wardrobes (the dressing units), and sees only its
   materials, handles, sizes and construction. Public app unchanged, apart from the additive Dressings tile and Dressing
   room.
2. Every platform dressing preset passes `buildability.test.ts`.
3. No hand-written list of presets, templates, categories or rooms.

## Tests to run

- `buildability.test.ts`, `piece-presets.test.ts`, `furniture-taxonomy.test.ts`, `furniture-offer.test.ts`,
  `dressings.test.ts`, every `business-*minimal*` test, `features.test.ts`, `design-spec.test.ts`,
  `business-profile*.test.ts`, `parameters.test.ts`, `parameter-limits.test.ts`, `parameter-starting-sizes.test.ts`,
  `storage-piece-sizes*.test.ts`, `golden.test.ts`, `studio.test.ts`.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Playwright: `scripts/check-businesses.cjs` for `minimal` only, changed to check the walk-in start. On load, the room is
  the walk-in with one piece in it. Add a dressing unit from the Dressings tile, then open Make. Run it with
  `/opt/node-tools/node_modules/playwright`, as CLAUDE.md says for cloud sessions.
- Not the whole suite: CI runs it.
