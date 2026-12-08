# Handoff: B18 Saved designs that know their catalog

You are picking up the first task of the pilot (M2: B18 → B19 → B21 → B35). Read this whole handoff before you start.

## Context in three sentences

Today the saved-design codec checks every material, finish, handle, hinge, front style, overlay, unit and preset id
against lists compiled into the app (`decorCatalog`, `HANDLE_FINISHES`, `FRONT_STYLES`…), so an id a business adds
itself would be refused when a design is saved or opened. This task makes the codec check each id that belongs to a
**collection** against the **known** items of the catalog it is given. A design also records which business's catalog
it was made with, so that B19 (own materials) and B21 (own hardware) only have to register their items. For the public
app nothing changes: its catalog knows exactly today's items.

Background, in this order:
1. `CLAUDE.md`: commands, layers, guards, how we work.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D3, D7, D11), "Rules for every task", and the B18 section. Then B19,
   B20, B21, B23, B24, B26 and B38, which finish what you start.
3. What B02–B06 built: `src/domain/catalog/` (`collection-registry.ts`, `resolve-collection.ts`: `known`, `offered`,
   `retired`, `ownItemId`; `resolve-catalog.ts`, `active-catalog.ts`, `platform-catalog.ts`: `PUBLIC_BUSINESS`), the
   guards (`scripts/architecture/catalog-boundary.mjs`, `scripts/closed-lists.json`) and `docs/business-studios.md`.
4. The codec: `src/infrastructure/serialization/` (`project-codec.ts`, `materials-schema.ts`, `fronts-schema.ts`,
   `design-spec-codec.ts`) and `src/application/projects/editor-mapper.ts`.
5. This handoff. Where it is more precise than the plan, follow this handoff.

**Verify, don't assume.** Every fact below was read from the code at B45's last commit (`f90158e`), but code moves.
Before you rely on a fact, read the code. If the code disagrees with this handoff, follow the code, write down the
difference and report it.

**Set up.** The container may start without dependencies: run `npm ci` first.

## Branch

- Start from the plan branch: `git fetch origin claude/furnidraw-multitenant-saas-kchlnn && git checkout -b
  claude/biz-B18-catalog-aware-designs FETCH_HEAD`. Before you begin, check that `src/domain/features/feature-on.ts`
  exists (B45). Its presence confirms you have the right base.
- Open the pull request against **the plan branch** (`claude/furnidraw-multitenant-saas-kchlnn`), not
  `feature/business-studios`. Never push to `develop`, `main` or the plan branch.

## What it must not change

- **The public app.** Every existing design, fixture, golden, draft and spec loads and saves byte for byte as today.
- The hashes in `tests/fixtures/editor-baseline.json` (`editor.html`, `editor.css`, `wardrobe-planner.js`). The
  notice below uses the existing toast or notify port, not new markup.
- Golden output, buildability, assembly-plan and engine tests, and every B01–B45 test.
- **The saved format stays `schemaVersion: 1`.** The new `catalog` field is optional, and a file without it is a
  public-app design.

## What exists today (verified at `f90158e`)

- **Collections and what they hold.** `COLLECTIONS` registers 15 collections (`materials`, `handle-finishes`,
  `accessory-finishes`, `front-styles`, `front-overlays`, `handles`, `hinges`, `sliding-systems`, `fittings`,
  `kitchen-units`, `kitchen-presets`, `piece-presets`, `furniture-kinds`, `furniture-categories`, `rooms`). A resolved
  collection gives:
  - `known`: platform items plus own items, **retired ones included**;
  - `offered`: what the business shows, without the retired;
  - `get(id)` and `isOffered(id)`.

  **No collection declares `ownItem` yet** (`collection-registry.ts:66`). B19 adds own materials and B21 own hardware.
  So for B18, the known items of every real catalog equal the platform's.
- **Ids in the codec that belong to a collection** (compiled today; the `collectionLists` ratchet counts them):
  - `materials-schema.ts`: the decor ids, checked by `decorCatalog.some(…allowedZones.includes(zone))`, plus
    `handleFinish`, `internalAccessoryFinish` and `handleKind`. `frontProfile` is B20's.
  - `fronts-schema.ts`: `hingeKind` (hinges), `style` (front-styles) and `overlay` (front-overlays). `carriage` and
    `build` are B20's, and `reveal` is B13's.
  - `project-codec.ts`: `piecePreset` (`PIECE_PRESET_IDS`) and `unit` (`KITCHEN_UNIT_KEYS`).
  - `design-spec-codec.ts`: `handle.kind` (`HANDLES`) and `handle.finish` (`HANDLE_FINISH_DEFS`).
- **Ids that stay compiled**, with the task that owns them:
  - fitting kinds (`kindEnum`, code: behaviour);
  - `product` (code);
  - `f`/`finish` (the legacy finish names);
  - `joints`/`back` (B26);
  - `template` and `shape` (B24);
  - `basketStyle` (B21);
  - studio templates, ceiling shapes and openings (not collections).

  Do not move these.
- **Who parses designs:**
  - `parseProject` and `parseStoredProject` are called by `persistence/browser-drafts.ts`, `persistence/records.ts`,
    `indexeddb/indexeddb-project-repository.ts`, `supabase/project-repository.ts`, `account/guest-handover.ts` and
    `app/design-link.ts`;
  - `deserializeProject` is used by tests and links.

  All of these are created in `src/app` (`session-bootstrap.ts`, `design-workspace.ts`, `editor.ts`).
- **The catalog boundary (B06)** forbids `activeCatalog()` in `src/infrastructure/`. The codec must be **given** what
  it checks against. It may not reach for it.
- `resolveCatalog(profile, { business, registries, sections, agreement })` accepts test-bound registries, which is how a
  test gives a collection an own item before B19 exists.

## Decisions for this task

1. **One lookup, built in the domain, given to the codec.**
   - Add `knownItems(catalog)` in `src/domain/catalog/known-items.ts`. It returns
     `{ business, has(collection, id), get(collection, id) }` over the resolved collections' `known` lists.
   - `platformKnownItems()` is the public catalog's lookup (memoized).
   - The codec's parse functions take it as an argument: `parseProject(value, known = platformKnownItems())`, and the
     same for `parseStoredProject`, `deserializeProject` and the spec codec.
   - Each infrastructure factory that parses takes `known` through its constructor or ports.
   - `src/app` passes `knownItems(activeCatalog())`.

   Keep the default argument, so tests and every existing caller behave as today.

2. **Declare the binding once, never per field by hand.**
   - One helper, `collectionId(collection, { zone? })`, returns a zod string checked with `known.has`. For materials
     it also checks that the known item's `allowedZones` includes the zone, as today.
   - Every field listed above uses it.
   - Build the schemas per lookup with a small memo keyed by the lookup object. Never rebuild them per parse.
   - Error messages stay as today for platform ids, so existing tests and spec messages do not change. The spec
     codec's `.describe()` text still lists the platform's items.
   - Lower the `collectionLists` ratchet for every field you move, and remove its row from `scripts/closed-lists.json`
     if one exists. A test proves that a field bound to a collection accepts a test-bound own id and refuses an id no
     catalog knows.

3. **A design records its catalog.**
   - `ProjectDocument` gains `catalog?: { business: string; revision?: string }`, round-tripped by `editor-mapper.ts`
     and the codec.
   - It is written when a design is saved under a business. Leave it absent for the public business, so public files
     stay byte for byte as today.
   - `revision` stays undefined until B35 or B38 supply one through `CatalogSource` (add `revision?: string` there).
   - Reading a design without `catalog` means `PUBLIC_BUSINESS`.

4. **Opening a design made with another catalog.**
   - When a design's `catalog.business` differs from the installed business, or it holds ids this catalog does not
     know, the pure function `adoptDesign(project, known, catalog)` (in `src/application/projects/`) returns
     `{ project, replacements: [{ path, collection, from, to }] }`.
   - Each unknown id is replaced by the catalog's default for that slot and kind (`defaultFor`). Where no slot
     applies, the collection's first offered item.
   - The editor opens that **copy** under a new id and shows one notice through the existing notify port: "Made with
     another studio: N items were replaced", with the list in the notice's details. The original stored design is
     never overwritten.

   This replaces the plan's read-only mode. The editor has no read-only mode to reuse, and B38 already keeps a shared
   design on its own business's host. Correct the B18 section of the plan to say so.

   A design whose catalog is unknown (a deleted business) is treated the same way.

5. **Retired items.** They are known, so they load, render and draw. They are not offered, so no picker shows them.
   - Add `checkRetirement(previous, next)` in `src/domain/catalog/retirement.ts`. It is pure and compares two
     resolved catalogs. Every item that `previous` offered must be offered or retired in `next`. Otherwise there is a
     problem naming the collection and id.
   - B37/B41 call it on publish. Here it is a function with tests only.

6. **No business-specific code** (B06):
   - Nothing compares `catalog.business` with a literal. The only comparison is with the installed catalog's
     business.
   - Own ids keep the `b:<business>:<id>` form made by `ownItemId`, and only `src/domain/catalog/` builds or parses
     them.

7. **Commits, in order:**
   - (a) `knownItems` and `platformKnownItems`, with tests;
   - (b) the codec takes `known`, bound fields through `collectionId`, callers pass it, with no behaviour change (all
     existing codec tests green);
   - (c) `catalog` on the design and `adoptDesign` with the notice;
   - (d) `checkRetirement`;
   - (e) docs.

## Tests

- New `tests/architecture/catalog-codec.test.ts`:
  - **Public loads unchanged:** every golden design, every `tests/fixtures` design and `parameterDesigns()` parses and
    serializes byte for byte with `platformKnownItems()`.
  - **Own items:** a catalog resolved with a test-bound `materials` registry that declares an `ownItem` (an own board
    `b:joinery:oak`, carcass and fronts zones) saves and loads a design using it.
  - **Unknown ids:** the public lookup refuses that design with the field path.
  - **Retired items:** a retired material still loads, renders and appears in `pieceBoards`, but is not in
    `offered`.
  - **Adopting a design:** `adoptDesign` on that design under the public catalog replaces `b:joinery:oak` with the
    public carcass default and lists it. The original document is unchanged (deep-equal before and after).
  - **`checkRetirement`:** dropping a previously offered item without retiring it is a problem; retiring it is fine.
- Existing: `editor-migration.test.ts`, `fronts-saving.test.ts`, `business-profile*.test.ts`, `resolve-catalog.test.ts`,
  `configurability.test.ts`, `golden.test.ts`, the design-spec and agent-api tests.

## Docs

- `docs/business-studios.md`, a "Saved designs and their catalog" section:
  - what the codec checks against;
  - the `catalog` field;
  - what happens when a design from another catalog is opened;
  - retirement.
- `docs/adding-a-collection.md`: a field in the saved format that holds an id of a collection uses `collectionId`,
  never a compiled enum.
- `docs/multi-tenant-tasks.md`:
  - B18's status line "As built";
  - the corrected open-as-copy decision;
  - any place the code disagreed.

## Verify

`node --import tsx --test tests/architecture/{catalog-codec,editor-migration,fronts-saving,resolve-catalog,configurability,golden}*.test.ts`,
the typechecks, `npm run check:boundaries`, `npm run check:architecture`, then `npm run check` once (the plan asks for
it: the codec is shared by every saved design).

## Report

In the pull request:
- every codec field you bound, with its collection;
- the ratchet rows removed;
- each caller that now passes `known`;
- what `adoptDesign` replaces when no slot applies;
- where the code disagreed with this handoff;
- what you did not verify.
