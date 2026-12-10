# B63 handoff: own storage presets

## Context

A business can offer or leave out the platform's storage pieces (chest of drawers, sideboard, TV unit, shoe cabinet),
but it cannot add its own: its "Oak chest", a chest of drawers 100 cm wide that it files under Chests. This task adds
own storage presets: a platform preset (`basedOn`) with the business's own id, name, description, category and starting
size. It keeps its base's holds, fittings, doors and look. Every reader finds it through the installed catalog. A saved
design of one keeps opening after the business retires it (D3).

The plan's B63 was split on 2026-12-10 (decided by the orchestrator, from a trace of the code at `4c125ea2`):
- **B63**, this task: own storage presets.
- **B73**: own kitchen unit types.
- **B74**: own presets that carry a layout (fittings by bay, fronts) in the design-spec form, with a nested-value field
  kind.
- **B75**: own presets in Sketch, after fixing Sketch's storage templates, which today make a plain wardrobe.

Read first, in this order:
1. `CLAUDE.md` ("Storage furniture that is not a wardrobe", "A furniture category or room", "Guards that must stay
   green").
2. `docs/multi-tenant-tasks.md`:
   - decisions D3 and D13, and rules 1–15;
   - the sections B63, B23, B24 and B53 with their "As built" notes;
   - B19's lookups through `installed-items.ts`.
3. `docs/business-studios.md` (known, offered, retired, own items) and `docs/adding-a-collection.md` (own items, field
   kinds, choice fields).
4. `src/domain/furniture/piece-presets.ts`, `furniture-collections.ts`, `furniture-offer.ts`, `size-kinds.ts`;
   `src/domain/catalog/starting-values.ts`, `stamp.ts` (`storagePieceStart`, `storagePieceSize`) and `catalog-checks.ts`
   (`offeredPresetsFitSizeLimits`); `src/domain/wardrobe/default-design.ts`;
   `src/presentation/editor/piece-preset-art.ts` and `add-menu-presenter.js`; `src/domain/project/starter-design.ts`.

## Branch

- Branch: `claude/biz-B63-own-storage-presets`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor 4c125ea2 HEAD` succeeds (`4c125ea2` is "Start B68").
- B68 (per-door pickers and item-setting commands) runs beside this task. Its files are the front, appearance and
  sliding commands, `build-from-spec.ts` and the leaf popovers. Both tasks touch `cabinet-piece-commands.ts` and
  `editor-runtime.ts`, in different lines: only add your own lines there. When the orchestrator tells you the base moved,
  merge `origin/feature/business-studios` (never rebase) and post `Merged base <SHA>`.

## What must not change

- **The public app:**
  - on the platform the Add sheet shows the same four storage cards, in the same order, at the same sizes;
  - every new piece starts as it does today;
  - golden output, baseline hashes and the buildability tests stay as they are.
- **B53's generated parameters:** one size kind per platform preset (`SIZE_KINDS`), 36 parameters. An own preset gets
  no kind and no parameter of its own. It is sized through its base's kind.
- **The server worker graph** (`src/app/worker.ts`) still does not reach `active-catalog.ts` (reach script). Run it with
  `src/domain/furniture/piece-presets.ts` too.
- **Saved designs:** `piecePreset` stays the saved field. A platform design saves exactly what it saves today.

## What exists today (verified by the orchestrator at `4c125ea2`)

- **`PIECE_PRESETS` and `piecePreset`:**
  - `PIECE_PRESETS` (`piece-presets.ts:28–49`) holds four `PiecePreset` (`:11–26`): `id`, `category`, `name`,
    `description`, `size {w,h,d}`, `holds`, `fittings`, `smallItemsLabel?`, `doors`, `look`.
  - `PiecePresetId` is the literal union (`:51`), and `PIECE_PRESET_IDS` is the list of ids (`:52`).
  - `piecePreset(id)` finds an id in the registry only (`:54–56`).
  - `presetChoice(id)` gives `{ preset }` for a known id (`:72–75`).
- **The collection** `PIECE_PRESETS_COLLECTION` (`furniture-collections.ts:6–10`) has no `ownItem`.
  - Only materials, hinges and handles have own items: `material-collections.ts:54`, `front-collections.ts:35, 57`.
  - Collections resolve in dependency order (`resolutionOrder`, `collections-section.ts:143`). A choice field
    `from: { collection: 'furniture-categories' }` therefore makes categories resolve first.
  - A choice field cannot point at its own collection (a resolution cycle).
- **The saved field and creating a piece:**
  - `EditorDesign.piecePreset?: PiecePresetId` (`editor-design.ts:81`); also `wardrobe.ts:110`.
  - `createPresetDesign(id)` (`default-design.ts:12–15`) reads `piecePreset(id)!`, so an unknown id throws. Reset calls
    it through `resetCabinetState` → `initialDesign(current.piecePreset)` (`editor-state.ts:29`).
  - `wardrobe-module.ts:28` `newDesigns()` lists `PIECE_PRESET_IDS.map(createPresetDesign)`.
- **Size kinds:**
  - `storageKind(preset)` (`size-kinds.ts:48–51`) makes one size kind per platform preset (`SIZE_KINDS`, `:55–62`).
  - `sizeKindOf(design)` matches `kind.preset === design.piecePreset` (`:75–79`). An unknown id gets no kind, so the
    piece has the wardrobe's sizes, any fitting, and no planner needs.
- **Starting values:**
  - `storageStartingValues(preset, parameters)` (`starting-values.ts:41–50`) gives, per axis, the kind's business
    starting size, else the preset's size (mm).
  - `storageStartingSize` (`:52–60`) reads it back in cm.
  - `stamp.ts:56–68` wraps both for the active catalog (`storagePieceStart`, `storagePieceSize`).
  - A kitchen preset's own size already wins over its unit's starting size through the stamp's `own`
    (`presetStartingValues`, `:29–38`).
- **Catalog check:** `offeredPresetsFitSizeLimits` (`catalog-checks.ts:86–108`) holds every offered **kitchen** preset
  inside its unit kind's business limits. There is no such check for storage presets.
- **The offer and the Add sheet:**
  - `furnitureOffer` reads only the ids of the offered piece presets (`furniture-offer.ts:66`).
  - `presetKind` reads the registry (`:56–59`).
  - The tiles are built from `PIECE_PRESETS` (`:79`).
  - The Add sheet's cards are `piecePresetButtons(offer.offersPreset)` (`add-menu-presenter.js:72`). That function
    filters `PIECE_PRESETS`, defaults to `() => true`, and draws `preset.size` (`piece-preset-art.ts:6–7, 25`).
  - A click calls `presetChoice(id)` (`add-menu-presenter.js:78`).
- **Starter links:** `starterDesignFromUrl(url, offer?)` (`starter-design.ts:15`) takes an optional offer.
  `requestedStarter` refuses a preset the registry does not know (`:28`).
- **Lookups the server reaches:** `piecePreset()` is reached by the worker graph (`wardrobe-module.ts`, `size-kinds.ts`,
  `starting-size-parameters.ts`, `default-design.ts`, `planner-config.js`, `sketch-catalog.ts`). `installed-items.ts` is
  a leaf the worker may reach (`installedItems()` returns `undefined` there, since the server installs no catalog).
- **Fixtures:** no fixture has a `piece-presets` entry. `joinery` has category and room labels and the
  `chestPiece*` / `tvUnitPiece*` parameters.

## Decisions

1. **An own preset is a platform preset with the business's name, place and size.** `PiecePreset` gains
   `basedOn?: PiecePresetId` (own items only) and `ownSize?: Partial<Record<'w' | 'h' | 'd', number>>` (the axes the
   business set, cm). `PIECE_PRESETS_COLLECTION` gains `ownItem`.
   - **Fields:**
     - `name` (text, 40);
     - `description` (text, 80, optional: the base's);
     - `basedOn` (choice);
     - `category` (choice, `from: { collection: 'furniture-categories' }`);
     - `widthCm`, `heightCm`, `depthCm` (numbers, optional, whole cm, inside the platform's storage range:
       `WARDROBE_KIND.platform` with the base kind's lowest height).
   - **`basedOn`** is a choice of `{ options: PIECE_PRESETS ids and names }`. It is not a collection reference, because
     a piece-preset field cannot point at its own collection. An own preset is never a base. Build the options from
     `PIECE_PRESETS` (no copied list), and say in the field's comment why this is a fixed list.
   - **`build(values, id)`** returns `{ ...base, id, name, description, category, basedOn: base.id, size, ownSize }`, where
     `size` is the base's size with each axis the business set.
   - A category has no kind link (`FurnitureCategory`, `furniture-taxonomy.ts:19–25`). So any category the business
     offers may hold an own preset; decision 5 refuses one that is not offered.
2. **One lookup, known items included.**
   - `piecePreset(id: string | undefined)` reads the registry, else `installedItems()?.get('piece-presets', id)?.item`.
     Known items include retired ones, so a saved design of a retired own preset still finds it.
   - Its return type becomes `PiecePreset | undefined`, with `id: string`.
   - Add `basePresetOf(preset): PiecePresetId` (`preset.basedOn ?? preset.id`).
   - `PiecePresetId` stays the platform's literal union, for `SIZE_KINDS`, the parameters and `basedOn`.
   - Saved fields and functions that take a preset a design names take `string`: `EditorDesign.piecePreset`,
     `wardrobe.ts:110`, `createPresetDesign`, `presetChoice`, `storageStartingValues` / `storageStartingSize` /
     `storagePieceStart` / `storagePieceSize`, and `sketch-catalog.ts`'s preset id.
   - The type widening is its own commit (behaviour unchanged).
3. **Sizes through the base's kind.**
   - `sizeKindOf` matches `kind.preset === basePresetOf(piecePreset(design.piecePreset))`.
   - `storageStartingValues(id, parameters)` resolves the preset and uses its base's kind. On each axis it takes, in this
     order: the own size the business set (`ownSize`, in mm); then the kind's business starting size; then the preset's
     size. So an own preset's size wins over the business's starting size for its base, as a kitchen preset's does.
   - A new catalog check, `offeredStoragePresetsFitSizeLimits` (`catalog-checks.ts`, beside the kitchen one), holds every
     offered own preset's starting size inside its base kind's business limits. Path: `collections.piece-presets`.
     Message: `offers <name> at <cm> cm <word>, outside <kind name> <plural> <range> cm (parameters.<key>): leave it out
     or widen the limit`.
4. **Creating a piece and Reset.**
   - `createPresetDesign(id)` takes the resolved preset's size, doors and profile, and `piecePreset: preset.id` (the own
     id).
   - An id that nothing knows no longer throws: `createPresetDesign` returns `undefined`, and its callers decide.
     - `resetCabinetState` resets as a plain design and keeps `piecePreset`, size and kind as they are.
     - `presetChoice` gives `{}`.
     - `newDesigns()` lists only the platform presets, as today.
   - The commit that makes it not throw comes first, with a test.
5. **The offer lists what is offered, own presets included.**
   - `FurnitureOffer` gains `storagePresets: readonly PiecePreset[]`: the offered piece-preset entries whose kind is
     offered, in collection order (platform, then own). It is built from `port.offered('piece-presets')` items, never
     from `PIECE_PRESETS`.
   - `presetKind` reads the entry's item (via its base), not the registry.
   - The tiles come from `storagePresets` categories (`furniture-offer.ts:79`).
   - An offered own preset whose category is not offered is a catalog problem at `collections.piece-presets`:
     `<name> is filed under <category>, which is not offered: offer it or choose another`.
6. **The Add sheet shows them at the size they start at.**
   - `piecePresetButtons(presets, startOf)` takes the offer's `storagePresets` and a `startOf(id): {w,h,d}` port, both
     required. The card draws the piece at `startOf(id)` (the stamp's `storagePieceSize`, as Sketch's `startOf` does at
     `editor-runtime.ts:258`), with `name` as its label and its category tag.
   - The add-menu ports gain `startOf`.
   - A click keeps `presetChoice(id)`.
7. **Starter links take the offer.** `starterDesignFromUrl(url, offer)` makes the offer required. `requestedStarter`
   passes the preset id through, and the offer decides it (`offersPreset`), so `?starter=piece&preset=b:joinery:oak-chest`
   works under joinery. Update every caller.
8. **Joinery's fixture.** Add `collections['piece-presets'].own: [{ id: 'oak-chest', name: 'Oak chest', basedOn:
   'chest', category: 'chests', widthCm: 100 }]`. Add a line in the fixture's README.

## Work, in ordered commits

1. **An unknown preset no longer throws** (decision 4's fallback), with a test. Reset of a design whose `piecePreset`
   nothing knows keeps its size and kind.
2. **Preset ids are strings where a design names one** (decision 2's widening; no behaviour change). Typecheck evidence.
3. **Own storage presets** (decision 1): `ownItem`, `basedOn`, `ownSize`, the lookup through installed items,
   `basePresetOf`, plus collection tests (an own preset resolves; a bad `basedOn`, category or size is refused by path).
4. **Sizes through the base's kind** (decision 3) and the new catalog check, with tests.
5. **The offer, the Add sheet and starter links** (decisions 5–7).
6. **Joinery's own preset** (decision 8) and a joinery test file (`business-own-presets-joinery.test.ts`).
7. **Docs:**
   - `docs/business-studios.md`: own storage presets;
   - `docs/furniture.md`: the preset's `basedOn`;
   - `CLAUDE.md` "Storage furniture that is not a wardrobe": an own preset is a profile entry, not a code entry.

## Acceptance criteria

- [ ] Under joinery, `furnitureOffer(appCatalog())`:
  - lists `b:joinery:oak-chest` in `storagePresets` after the platform's offered presets;
  - its tiles include `chests`;
  - `piecePresetButtons` (presenter test) gives an "Oak chest" card tagged `chests`, drawn at 100 cm wide.
- [ ] A new piece from it, under joinery:
  - is 100 cm wide, and as high and deep as a new chest of drawers under joinery;
  - is named "Oak chest";
  - has `piecePreset: 'b:joinery:oak-chest'`, the chest's fittings (`allowsPresetFitting`) and the chest's holds in its
    profile;
  - passes the live check (`verifyPiece`).
- [ ] D3: a design saved with `b:joinery:oak-chest`, opened under a joinery version that retires it:
  - opens (`deserializeProject` with that catalog's known items);
  - its size kind is the chest's;
  - Reset keeps it an Oak chest, at its size.
- [ ] A design whose `piecePreset` nothing knows opens and resets without throwing (commit 1's test).
- [ ] Refused, with their paths:
  - `widthCm: 400` (outside the chest's business limits): at `collections.piece-presets`, from the new check;
  - `basedOn: 'wardrobe'`: at `collections.piece-presets.own[0].basedOn`;
  - a category that is not offered: at `collections.piece-presets`.
- [ ] `?starter=piece&preset=b:joinery:oak-chest` opens an Oak chest under joinery, and is refused (no starter) on the
      platform.
- [ ] Platform unchanged:
  - the Add sheet's four storage cards and their sizes;
  - `golden.test.ts`, `furniture-offer.test.ts`, the size-kind and starting-size tests, `kitchen-registries.test.ts`,
    `fittings.test.ts`, `design-spec.test.ts` and the buildability tests all pass with no expected value changed;
  - `SIZE_KINDS` still has its 36 storage parameters.
- [ ] The reach script: `src/app/worker.ts` reaches `piece-presets.ts` and `installed-items.ts`, and not
      `active-catalog.ts`.
- [ ] `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries` and `npm run check:architecture` pass.

## Tests to run

- The test files named above, plus the new ones.
- The four checks.
- The reach script (`docs/handoffs/ORCHESTRATOR.md` has it).
- No Playwright script covers the storage cards (`grep -l "data-add-piece" scripts/` finds none). Test the cards with a
  presenter-level test of `piecePresetButtons`.
- Not the full suite: CI runs it.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (commands and output lines).
- The list of files whose preset type was widened.
- Differences from the handoff, with reasons, and what was not verified.
