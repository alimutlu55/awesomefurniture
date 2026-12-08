# Handoff: B19 Materials and their stock thicknesses

You are picking up the second task of the pilot (M2: B18 → **B19** → B21 → B35). Read this whole handoff before you
start.

## Context in three sentences

B18 made saved designs accept any material the installed catalog **knows**. Yet nothing can add a material: the
`materials` collection declares no `ownItem`, every lookup (`getDecor`) and every list (Finish panel, decor browser,
palettes) reads the compiled `decorCatalog`, and a texture can only be a file shipped with the app. This task lets a
business add its own boards (its name, code, supplier, stocks, grain, colour, texture, AI description), makes every
lookup and list follow the installed catalog, and gives each board structured edge banding and a substrate, so that
B08 (board thickness), B22 (supplier libraries) and B29 (edge banding) only have to read them.

Background, in this order:
1. `CLAUDE.md`: commands, layers, guards, how we work.
2. `docs/multi-tenant-tasks.md`:
   - "Decisions" D4 (thickness belongs to the stock), D10 (saved keys are permanent), D11 and D13;
   - "Rules for every task";
   - the B19 section, then B08, B20, B22, B29, B35, B38 and B43, which build on what you build.
3. What B02–B18 built:
   - `src/domain/catalog/`: `collection-registry.ts` (`OwnItemDefinition`), `resolve-collection.ts` (`ownItemId`,
     `known` / `offered` / `retired`), `known-items.ts` (B18), `active-catalog.ts`;
   - `src/domain/construction/field-descriptors.ts` (`checkField`, the `asset` field);
   - `docs/business-studios.md` and `docs/adding-a-collection.md`.
4. The materials code: `src/domain/materials/` (all eleven files, 798 lines),
   `src/domain/engine/physics/substrate.ts`, `src/presentation/editor/{material-panel,decor-browser,decor-picker}.ts`.
5. This handoff. Where it is more precise than the plan, follow this handoff.

**Verify, don't assume.** Every fact below was read from the code at B18's merge (`0a956b2`), but code moves. Before you
rely on a fact, read the code. If the code disagrees with this handoff, follow the code, write down the difference and
report it.

**Set up.** The container may start without dependencies: run `npm ci` first.

## Branch

- Start from the plan branch: `git fetch origin claude/furnidraw-multitenant-saas-kchlnn && git checkout -b
  claude/biz-B19-own-materials FETCH_HEAD`. Before you begin, check that `src/domain/catalog/known-items.ts` exists
  (B18). Its presence confirms you have the right base.
- Open the pull request against **the plan branch** (`claude/furnidraw-multitenant-saas-kchlnn`). Never push to
  `develop`, `main`, `feature/business-studios` or the plan branch.

## What it must not change

- **The public app.** Every existing design, golden, draft, spec and profile fixture loads, renders, draws and prices as
  today. The public Finish panel, decor browser and palettes list the same items in the same order.
- Every material id that exists today keeps resolving to the same item: thickness, zones, appearance, edge banding text,
  substrate. That includes the derived ids (`-worktop-38`, `-backing-6`, `-backsplash-12`, `-compact-12`), which saved
  designs **and profiles** already use (`kitchen-studio.json` allows `egger-f237-st76-worktop-38`).
- The hashes in `tests/fixtures/editor-baseline.json`, golden output, buildability, assembly-plan and engine tests, and
  every B01–B18 test.
- The saved design format (`schemaVersion: 1`). Profiles gain `own` materials, which B02's section schema already
  accepts once the collection declares `ownItem`.

## What exists today (verified at `0a956b2`)

**One item per stock, already.**
- `decorCatalog` (`decor-catalog.ts`) holds 425 items, and each item is one board in one thickness.
- The platform already offers one decor in several thicknesses by deriving items with their own ids. For example, 179
  `-backing-6` items, 18 `-worktop-38` items, 17 `-backsplash-12` items and 3 `-compact-12` items copy a panel's facing
  at another thickness, with other zones and other edge banding.
- There is no field linking a derived item to its panel; only its id says so.

**Lookups and lists read the compiled list.**
- `getDecor(id)` is called 59 times across 42 files (domain, application and presentation).
- `decorCatalog` is read directly in `configured-materials.ts:55` (`boardGroups`, compiled once at module load and used
  by `withBoardFinish` to accept a decor), `material-browser.ts:48` (`browseMaterials`, which feeds `material-panel.ts`
  and `decor-browser.ts`), `sketch-design.ts:75,80`, `front-styles.ts:296` and `design-image-contract.ts:51`.
- `designerPalettes` (`designer-palettes.ts`) name fixed platform ids; `decor-picker.ts:50` shows all six.

**The server reaches the material lookups.**
- `src/app/worker.ts` → `api-router.ts` → `gemini/design-image-handler.ts` → `design-image-contract.ts` →
  `decor-catalog.ts`, `configured-materials.ts` (through `materials-schema.ts`) and
  `application/projects/decor-prompt-manifest.ts` (through `configuration-summary.ts`).
- B06's guard (`workerCatalogIssues`, `scripts/architecture/catalog-boundary.mjs`) fails if that graph reaches
  `active-catalog.ts`. **So `getDecor` may not call `activeCatalog()`**, which is what the plan's B19 text said. Decision 2
  solves this.

**Own items.**
- `OwnItemDefinition` (`collection-registry.ts:39`) has `fields`, `build(values, id)` and `check`. `resolveCollection`
  namespaces ids as `b:<business>:<id>` and checks each field with `checkField`.
- Field kinds (`field-descriptors.ts`): `number` (unit `mm` or `cm`, always required), `text`, `code`, `choice` (one
  value; from a collection or fixed options), `colour`, `asset`. **There is no multi-value field**, and a board has
  several zones.
- `asset` values are checked as `asset:` plus a relative path (no `..`, no URL). Nothing resolves them yet: no catalog
  field or `CatalogSource` field says where a business's files are (B43 stores them later; B35 serves profile files).

**Item data.**
- `BoardDecorSKU` (`decor-types.ts`) holds: `manufacturer` (the closed type `BoardManufacturer`; `scripts/closed-lists.json`
  says it opens in **B19**), `code`, `surfaceStructure`, `name`, `category` (`DecorCategory`, which opens in B20 as
  `material-families`), `allowedZones`, `thicknessMm`, the free-text `edgeBandingSpec`, `grainDirection`,
  `construction`, `pbr`, `aiPromptDescriptor` and `sourceUrl`.
- There are 11 distinct edge banding texts. 200 items say `1mm matching ABS edge-banding`, and 179 backings say
  `Matching facing on 6mm backing; concealed cut edges`.
- `decor-catalog.ts:10` appends `'drawers'` to every carcass panel's zones even when `decor-factory.ts:20` already put it
  there, so 166 items list `drawers` twice. It is harmless, since only `includes` reads it, but it is wrong.
- Physics (`pbr`) defaults per category are in `decor-factory.ts:4`. The texture size falls back to 231.1 × 130 cm in
  `cabinet-materials.ts:28`.

**Readers of texture and swatch URLs** use `sku.pbr.textureUrl` and `swatchUrl` as plain URLs:
- `cabinet-materials.ts`;
- `material-panel.ts`, `decor-browser.ts`, `decor-picker.ts` and `sliding-doors-panel.ts`;
- `ai/decor-swatch-references.ts`, `gemini/decor-swatch-inputs.ts` and `design-image-contract.ts`;
- the collection's `pictureOf`.

**Substrate** (`engine/physics/substrate.ts`): `BY_CONSTRUCTION` maps 7 constructions to 5 `SUBSTRATES`. There is no
plywood.

**Fixtures.** `joinery.json` allows `egger-h3170-*`, two exact ids and one retired id, with per-kind defaults.
`kitchen-studio.json` allows two materials, including a derived worktop id. Neither has own materials.

**No dev switch installs a business profile in the editor.** `src/app/editor.ts:52` installs the public profile, and B35
adds addresses.

## Decisions for this task

1. **Keep one item per stock; a board's code groups its stocks.**
   - Do **not** turn derived items into stocks nested inside one material. That would change every reader of
     `thicknessMm` and `allowedZones` and break profiles that name derived ids.
   - The stocks of one board are the items with the same `decorCode` (maker, code and surface). This was checked at
     `0a956b2`:
     - the 208 items that are not derived have 208 different codes;
     - every derived item has its panel's code.
   - Add `stocksOf(items, id, zone?)` in `src/domain/materials/material-stocks.ts`: the items with `id`'s code
     (itself included), optionally filtered by zone, sorted by thickness. Add a test that keeps every non-derived
     platform code unique.
   - **No new field links stocks.** A field pointing at another material would be a choice from `materials` inside
     `materials`. `resolutionOrder` (`collections-section.ts:79`) follows choice fields and throws "Collection dependency
     cycle: materials -> materials" for every profile, the public one included. The lookup of a collection also exists
     only after it has resolved (`collections-section.ts:123`).

   An own material in several thicknesses is several own items with the same supplier, code and surface. An own stock
   with a platform board's maker, code and surface joins that board's stocks (a business adds a thickness its supplier
   makes). B08 chooses thickness among these: a 19 mm carcass swaps the zone's item for the same board's 19 mm stock, or
   is refused when there is none.

2. **Lookups follow the installed catalog through one leaf module, never `activeCatalog()`.**
   - Add `src/domain/catalog/installed-items.ts`, with no runtime imports. It holds:
     - `installedItems(): KnownItems | undefined`;
     - `useInstalledItems(known)`, which **only `installCatalog` calls**. Add that rule to
       `scripts/architecture/business-code.mjs`, next to the `installCatalog` rule.
   - `getDecor(id)` returns `installedItems()?.get('materials', id)?.item`, then the platform item, then throws as today.
   - Every direct `decorCatalog.find` by id (`front-styles.ts:296`, `sketch-design.ts:80`) goes through `getDecor` or a
     non-throwing `findDecor(id)` beside it.

   The server never installs a catalog (the worker cannot reach `active-catalog.ts`), so its lookups see the platform's
   items. Passing the business's lookup there is B38's job; see the plan note below. The editor and the two design
   workers (`planner-worker.ts`, `spec-worker.ts`) install, so own materials resolve wherever a platform one does.

3. **Lists read the offered items, given to them.**
   - `browseMaterials(items, zone, query, filter)` takes the items to browse. Its sorting and filters are unchanged.
   - `boardFinishGroups` / `withBoardFinish` accept any **known** material allowed in the zone (through `getDecor`), so
     stamping (B05), the agent API and saved designs can set an own or retired material. Today `withBoardFinish` checks
     the compiled `boardGroups`, and `zoneSlot.assign` falls back to the design unchanged (`?? design`), so an own
     default would be dropped without a word.
   - Stamping a piece reads the **installed** lookup even when `stampNewPiece` is given another catalog. Tests install
     the catalog they stamp with, as `stamp-joinery.test.ts` does.
   - **One catalog port for every list, not a materials port.** Add `CatalogPort { offered(collection): readonly
     CollectionEntry[] }` in `src/domain/catalog/`. It is built in `src/app` from `activeCatalog()` and travels the
     path `features` already travels: `editor-runtime.ts:83` → `mount-editor.ts:73` →
     `mount-editor-bindings.js:36` → `bindings/cabinet.js:83` (`bindDecorPicker`) → the material panel and decor
     browser. Its default is the platform catalog. B20 and B21 read handles, finishes, hinges and front styles through
     the same port. Presentation never calls `activeCatalog()` itself.
   - `sketch-design.ts:75` lists glass and mirror fronts from items it is given. Its caller passes the offered ones.
   - A designer palette is shown only when every material it names is offered (one pure function, tested). The palette
     command is unchanged.
   - For the public app, the offered list is `decorCatalog` in its order. Prove it with a test comparing
     `browseMaterials` output for every zone and filter before and after.

4. **Own materials.** `MATERIALS.ownItem` gets these fields:

   | Key | Kind | Notes |
   |---|---|---|
   | `name` | text, 60 | |
   | `code` | code, 40 | Printed in the cutting list and drawings through `decorCode` |
   | `supplier` | text, 60 | Becomes `manufacturer` |
   | `surface` | text, 20, optional | Becomes `surfaceStructure`, `''` when absent |
   | `category` | choice, fixed options: the `DecorCategory` keys | B20 points it at the `material-families` collection with the same ids |
   | `construction` | choice, fixed options: the `BY_CONSTRUCTION` keys plus `plywood` | |
   | `zones` | choice, **multiple**, fixed options: the `TargetZone` keys | |
   | `thicknessMm` | number, mm, 3–60, step 1 | |
   | `edgeBandMm` | number, mm, 0–3, step 0.5 | |
   | `edgeBandMatching` | choice: `matching` / `contrasting` | |
   | `edgeBanding` | text, 120 | The display text |
   | `grain` | choice: `vertical` / `horizontal` / `none` | |
   | `colour` | colour | |
   | `texture` | asset, optional | |
   | `swatch` | asset, optional | |
   | `description` | text, 200 | Becomes `aiPromptDescriptor` |

   - `build` makes a `BoardDecorSKU` with the category's physics (`decor-factory.ts`'s table, exported, not copied),
     the colour as `baseHex`, and the resolved texture and swatch URLs (decision 6).
   - `check` refuses zones that do not suit the construction (glass only in fronts).
   - The construction options come from one `CONSTRUCTIONS` list in `decor-types.ts`, which the `construction` type and
     `BY_CONSTRUCTION` are keyed by. Do not import `engine/physics/substrate.ts` into `material-collections.ts`:
     the server worker reaches `material-collections.ts` (through `known-items.ts`), and it does not reach the engine
     today.
   - Add `multiple?: true` to `ChoiceFieldDescriptor`. `checkField` then wants a non-empty array of unique allowed
     values. It is the only place the rule lives.
   - The profile codec must accept the array. `fieldObject` (`business-profile-codec.ts:25`) maps every non-number field
     to `z.string()` today, so it would refuse `zones` before `checkField` runs. Map a multiple choice to
     `z.array(z.string())` and leave the checking to `checkField`.
   - `manufacturer` becomes `string`. Remove the `BoardManufacturer` row from `closed-lists.json` and its ratchet entry.
     Platform data keep their maker names as data.
   - An own id is `b:<business>:<id>`. Every reader handles it like a platform id.

5. **Edge banding and substrate become structured, beside the text.**
   - Add `edgeBand: { thicknessMm: number; matching: boolean }` to `BoardDecorSKU`. Set it where each of today's 11
     texts is written (`decor-base.ts`, `decor-factory.ts`, `decor-library.ts`, the derivations in `decor-catalog.ts`),
     never parsed from the text.
   - Concealed, postformed, polished-glass and exposed-core edges have `thicknessMm: 0`.
   - `edgeBandingSpec` stays as the display text. B29 reads `edgeBand`, and nothing reads it in this task beyond tests.
   - Add the `plywood` construction and a `plywood` substrate. Take the density and bending modulus from a cited
     published source (for example EN 636 birch plywood datasheets), written in the file's comment like the others.
     If you cannot find one you trust, stop and report rather than guess.
   - **A board price is optional.** `BOARD_EUR_M2` (`engine/catalog/price-list.ts:19`) is typed as a `Record` over
     every construction, so adding `plywood` would force a price. Make it `Partial`. `boardEurM2` already prices an
     unknown decor as melamine, and it does the same for a construction with no price. Add no plywood price: only own
     materials are plywood, and a business's studio hides the quotes (D9, B35). Prices stay outside the plan.
   - Solid wood waits for B00.

6. **Where a business's files are.**
   - Add `assets?: string` to `CatalogSource`: a URL prefix ending in `/`. B35 sets it from the profile folder and B43
     from storage.
   - `resolveCatalog` passes it to `resolveCollection`, which gives `build` a third argument,
     `{ asset(ref): string }`. That function maps `asset:textures/oak.webp` to `<assets>textures/oak.webp`.
   - Only `checkField`'s pattern reaches it, so a reference can never leave the prefix. A business with own items that
     use assets but no `assets` is a profile problem naming the field.
   - The built item holds plain URLs, so every reader listed above works unchanged.

7. **No business-specific code** (B06). Nothing compares a business id. Profiles are data. Fixtures change only
   through their JSON files.

8. **Commits, in order:**
   - (a) `stocksOf`, `edgeBand` and the zones fix, with no behaviour change (the derived-id test, below);
   - (b) `installed-items.ts` and `getDecor` through it, plus the guard rule;
   - (c) lists from offered items: the catalog port, `browseMaterials`, the board finish groups, palettes and sketch;
   - (d) the multiple choice field, `assets` and own materials;
   - (e) plywood;
   - (f) fixtures, docs and plan notes.

## Tests

- **Split the tests by catalog.** `installCatalog` takes one catalog per process (`active-catalog.ts:21`), and
  `node --test` runs each file in its own process. So put public and `kitchen-studio` checks (resolved with
  `resolveCatalog`, stamped with an explicit catalog) in `business-materials.test.ts`, and everything that needs
  `joinery` installed in `business-materials-joinery.test.ts`, as `stamp-joinery.test.ts` does.
- **New `business-materials.test.ts` and `business-materials-joinery.test.ts`:**
  - **Every derived id** (each `-worktop-38`, `-backing-6`, `-backsplash-12`, `-compact-12`) resolves to the same
    thickness, zones, appearance, edge text and substrate as before (record before your change, compare after), and
    `stocksOf` groups it with its panel; every non-derived platform code is unique.
  - **The public app's lists are unchanged:** `browseMaterials` over the public offered list equals today's output for
    every zone and filter. All six palettes are shown.
  - **`kitchen-studio`:** in every zone, the lists hold only its allowed materials, and a new piece's carcass, fronts and
    worktop use its defaults (through B05's stamping).
  - **`joinery` own oak.** Add to `joinery.json` an own `oak` (18 mm, carcass, fronts and drawers, vertical grain,
    `asset:textures/oak.webp`) and an own `oak-backing` (8 mm, backing, same supplier, code and surface), with
    `assets` set in the test's `CatalogSource`. Then:
    - it is in the Finish panel's offered list for those zones;
    - `createDecorMaterial` gets the texture at `<assets>textures/oak.webp`;
    - `cutLayout` keeps it from turning (grain);
    - the cutting list and material schedule print its code;
    - `stocksOf` returns both stocks;
    - the engine gives it the plywood substrate.
  - **Profile problems:** a texture `asset:../x.webp`, an `https://` URL, assets without an `assets` prefix, an empty
    `zones`, a duplicate zone, and glass in the carcass are each refused with the field path, through both the profile
    codec and `resolveCatalog`.
  - **The server:** `npm run check:architecture` still passes the worker rule, so `worker.ts` reaches
    `installed-items.ts` but never `active-catalog.ts`. The new `business-code.mjs` rule fails a test file that calls
    `useInstalledItems` outside `active-catalog.ts`.
- **Existing:** `decor-catalog.test.ts`, `decor-collection.test.ts`, `decor-textures.test.ts`, `collections.test.ts`,
  `catalog-codec.test.ts`, `front-styles.test.ts`, `glass-leaves.test.ts`, `ai-design-images.test.ts`,
  `resolve-catalog.test.ts`, `business-profile*.test.ts`, `golden.test.ts`, `buildability.test.ts`.
- **No Playwright screenshot.** No dev switch installs a profile until B35, which takes over the plan's screenshot of
  the Finish panel under `joinery`.

## Docs

- `docs/business-studios.md`: a section "Own materials", covering:
  - the fields;
  - stocks, grouped by code;
  - where files are (`assets`);
  - what the server sees until B38.
- `docs/adding-a-collection.md`: the multiple choice field, and `build`'s `asset` argument.
- `docs/decor-catalog.md`: stocks grouped by code (`stocksOf`) and `edgeBand`.
- `docs/multi-tenant-tasks.md`:
  - B19's status line "As built";
  - any place the code disagreed with this handoff.

  The plan notes for B08, B20, B22, B35 and B38 are already written (see the B19 section). Correct them if the code
  says otherwise.

## Verify

`node --import tsx --test tests/architecture/{business-materials*,decor-*,collections,catalog-codec,front-styles,glass-leaves,ai-design-images,resolve-catalog}*.test.ts`,
the typechecks, `npm run check:boundaries`, `npm run check:architecture`, then `npm run check` once (materials are read
by almost every part of the app).

## Report

In the pull request:
- the readers of `decorCatalog` and `getDecor` you changed, and any you left (with why);
- the edge banding values set per source;
- the plywood figures and their source;
- the ratchet and closed-list rows removed;
- where the code disagreed with this handoff;
- what you did not verify.
