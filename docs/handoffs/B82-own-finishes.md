# B82 handoff: own finishes, material families and glass

## Context

A business wants to offer its own handle metal (a joinery's smoked bronze), its own metal for the fittings inside, and
its own material families (its "Oiled woods"), just as it already offers its own materials (B19), hardware (B21) and
front styles (B20). Today the handle and accessory finishes are collections without own items. Many readers also
look a finish up in the platform list by key, so an own finish would not render, name or save. Material families are
a closed TypeScript union. B82 opens all three as collections with own items. Every lookup by id then reads the
installed catalog. It also settles how glass is chosen: glass stays a filter over materials, as B20 left it.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/adding-a-collection.md` (own items, `checkField`, `from: { collection }`, the admin fields).
3. `docs/adding-an-accessory-for-a-business.md` (B21's own hinges and handles: the pattern to copy for own finishes).
4. `docs/multi-tenant-tasks.md`: the sections B19, B21, B20 (with its As-built note, "B82 inherits") and B82.
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B82-own-finishes`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B20 done"` prints one
  line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B82 runs alone. If `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- The public app's output: every platform finish keeps its colour, name, metal look and sliding-frame colour. The
  goldens, the baseline hashes and the platform's materials stay the same.
  - One exception, decided below: the trouser rack's steel moves from `#b4b8bd` to the catalog's `#b9bdc2`.
- Saved designs keep opening and drawing the same. This includes designs with `handleless_tip_on`, with legacy `fin`
  / `f` / `finish` values, and sketches with `glass: 'glass' | 'mirror'`.
- The finish ids a design saves stay the same: platform keys, and `b:<business>:<id>` for own items.
- Every platform material keeps its `category`. Glass and mirror behaviour, physics, zones and the Finish panel's
  type filters are unchanged for platform materials.

## What exists today (traced by the orchestrator at `090ad2d6`, "Mark B20 done")

- **Handle finishes.**
  - `HANDLE_FINISH_CATALOG` (`src/domain/hardware/handles-hardware.ts:16-21`) holds four entries: matte black,
    brushed brass, anodized champagne and `handleless_tip_on`.
  - `handles.ts:15-19` re-exports it as `HANDLE_FINISH_DEFS`. It also builds the closed `HANDLE_FINISHES`, the union
    type `HandleFinish` and `PUSH_TO_OPEN`.
  - `HANDLE_FINISHES_COLLECTION` (`src/domain/materials/material-collections.ts:137-143`) has a slot and no
    `ownItem`.
- **Accessory finishes.**
  - `ACCESSORY_FINISH_CATALOG` (`configured-materials.ts:9-15`) holds three entries: black, steel and champagne. It
    also builds the closed `ACCESSORY_FINISHES` and the union type `AccessoryFinish`.
  - `ACCESSORY_FINISHES_COLLECTION` (`material-collections.ts:145-151`) has a slot and no `ownItem`.
- **Readers that look a finish up in the platform list, or test a key by name.** Each of these breaks or misnames
  an own finish:
  - `withHandleFinish` and `withAccessoryFinish` (`configured-materials.ts:99-107`) accept only platform keys.
  - `hardwareDescription` and `accessoryDescription` (`configured-materials.ts:120-123`) print the key with `_`
    replaced. They are read by the material schedule (`drawings/material-schedule.ts:54-58`) and the image prompt
    (`application/projects/decor-prompt-manifest.ts:40,60`).
  - `handleLabel` (`handles.ts:135-138`) prints `handle.finish.replaceAll('_', ' ')`. It is read by the hardware list
    (`drawings/hardware-list.ts:127-128`).
  - The Doors & handles panel (`presentation/editor/handles-panel.ts`):
    - `:14` (`FIRST_COLOUR`);
    - `:48`, the colour dots from `HANDLE_FINISH_DEFS`;
    - `:52`, the fittings dots from `ACCESSORY_FINISH_CATALOG`;
    - `:76`, the colour lookup.

    The handle cards already come from `ports.catalog.offered('handles')` (`:31`), and push to open is always shown
    (`:47`).
  - `sliding-doors-panel.ts:169`, `decor-picker.ts:75` and `leaf-popovers.ts:172-178,215` each read the finish list.
  - `viewport/cabinet-materials.ts:51-57`:
    - the sliding frame's colour is champagne only for `anodized_champagne`;
    - the metal is matte only for `matte_black`;
    - the colour is found with `!` in `HANDLE_FINISH_DEFS`, so an unknown key throws.
  - `viewport/door-renderer.ts:177-178` and `viewport/fitting-renderer.ts:93` (`=== 'handleless_tip_on'`).
  - `viewport/trouser-renderer.ts:59-63` has its own colour table. Its steel is `#b4b8bd`; the catalog's is
    `#b9bdc2`.
  - `drawings/material-schedule.ts:57` tests `=== 'handleless_tip_on'`.
- **Saving.** `materials-schema.ts:25-26` already reads both finishes as collection ids (`collectionId(known, ...)`).
  `paint-commands.ts:73,116-118` already refuses a finish that is not offered.
- **Material families.**
  - `DecorCategory` (`decor-types.ts:1-2`) is a union of eight families. `MATERIAL_FAMILIES` (`:44-47`) names them.
  - `CATEGORY_PHYSICS` (`decor-factory.ts:4-13`) gives each family its look.
  - The own material's `category` field takes its fixed options from `MATERIAL_FAMILIES`
    (`material-collections.ts:22,68`). Its build reads `CATEGORY_PHYSICS[category]` (`:98-102`).
  - An own front style's `decors` field also takes its fixed options from `MATERIAL_FAMILIES`
    (`wardrobe/front-style-items.ts:39-40`).
  - Five places test "is this material one the style is made in" with
    `style.decors.includes(decor.category)`:
    - `front-styles.ts:244,284,373`;
    - `editor/door-style-picker.ts:83`;
    - `editor/leaf-popovers.ts:64`.
  - About 30 places read `decor.category === 'glass_mirror'` and other platform families for behaviour (glass doors,
    physics, the browser's type filters in `material-browser.ts:17-43`). They must keep working.
- **Own item builds.**
  - `OwnItemBuildContext` (`catalog/collection-registry.ts:40-42`) offers only `asset(ref)`.
  - Collections resolve in `from` dependency order (`resolutionOrder`, `catalog/collections-section.ts:94-114`).
    The shape check alone (`checkCollectionShape`, `business-profile.ts:145-160`) builds with a deferred lookup and
    throws the built item away.
- **Glass.**
  - A sketch cell's `glass: 'glass' | 'mirror'` (`sketch-schema.ts:14`, `SketchGlass` in `sketch/sketch.ts:55`) is a
    kind of door. `glassDecor` (`sketch/sketch-design.ts:82-85`) takes the first glass or mirror front among the
    materials it is given. `glassKind` (`:87-90`) maps back.
  - Both tell mirror from glass with `/mirror/i.test(d.name)`. So does `isMirrorSku`
    (`editor/leaf-popover-cards.ts:27-28`, with `construction` and `glassStyle` first).
  - Platform mirrors have `construction: 'mirror'` (`decor-library.ts:86-91`). An own mirror named "Spiegel bronze"
    would count as glass.
- **Closed-list ratchet.** These entries in `scripts/closed-lists.json` say `"opens": "B20"`:
  - `ACCESSORY_FINISHES` and `LegacyFinish` (`:83-90`);
  - `DecorCategory` (`:93-95`);
  - `HANDLE_FINISHES` (`:230-232`);
  - `project-codec.ts` `f` and `finish` (`:365-372`);
  - `sketch-schema.ts` `glass` (`:442-445`).

  `LegacyFinish` (`configured-materials.ts:42-51`), `f` (`project-codec.ts:80`) and `finish` (`:153`) are the five
  colour names of designs saved before materials had ids. They map to platform decors.
- **`joinery.json`.** It has own `materials` (the oak, B84), `front-styles`, `handles`, `hinges` and
  `piece-presets`. It has no `handle-finishes`, `accessory-finishes` or `material-families` entry.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **Own handle and accessory finishes.**
   - Both collections gain `ownItem` with these fields:
     - `name`;
     - `code`;
     - `colour`;
     - `sheen`: a choice of `matte`, `satin` or `polished`. It is the metal's look in 3D (roughness and metalness).
       It is a fixed platform list (`FINISH_SHEENS`), classified platform: "how a metal takes light, a rendering
       property";
     - optional `swatch`: an asset picture for the picker.
   - Handle finishes also get an optional `frameColour`, the colour of a sliding leaf's aluminium frame. Without it,
     the frame is `#242426`.
   - The platform entries gain `sheen`, and `frameColour` where it differs, so that every platform finish draws
     exactly as today:
     - matte black is `matte`, the other metals are `satin`;
     - champagne's frame is `#c2b69c`.
   - The type `HandleFinish` becomes a `string` id, and so does `AccessoryFinish`.
2. **One lookup each.**
   - `findHandleFinish(id)` lives in `handles.ts`, next to `findHandleKind`. `findAccessoryFinish(id)` lives in
     `configured-materials.ts`.
   - Each reads `installedItems()?.get(...)` first, then the platform list, as `findHandleKind` does (`handles.ts:79-80`).
   - An unknown id draws as the platform's first finish and never throws. That is the same rule as an unknown front
     style.
   - Every reader under "Readers that look a finish up" asks these lookups. `withHandleFinish` and
     `withAccessoryFinish` accept a known id.
   - The panels (`handles-panel.ts`, `leaf-popovers.ts`) show the offered finishes, read through `CatalogPort`.
     Labels and lists (`handleLabel`, `hardwareDescription`, `accessoryDescription`) print the finish's name.
   - The 3D view takes the sheen and colours from the item.
   - The closed lists `HANDLE_FINISHES` and `ACCESSORY_FINISHES` are deleted, not reclassified.
3. **Push to open stays a handle finish.**
   - `handleless_tip_on` stays a platform item of `handle-finishes`, and saved designs keep it. Its meaning is
     `PUSH_TO_OPEN`, compared through `resolveHandle(...).none` or `PUSH_TO_OPEN`, never through the string literal
     (`fitting-renderer.ts:93`, `material-schedule.ts:57`).
   - A business that retires it gets no Push to open card (`handles-panel.ts:47`, `leaf-popovers.ts`). An own finish
     is always a colour.
4. **The trouser rack reads the catalog.**
   - The `#b4b8bd` was not on purpose: it predates the catalog. The rack takes its colour from `findAccessoryFinish`,
     so steel draws `#b9bdc2`.
   - It keeps its own roughness `.4` and metalness `.6` (a rack's wire, not a sheet).
   - Record this visible change in the PR.
5. **Material families become a collection, `material-families`.**
   - Platform items: the eight families, each `{ id, name, basedOn: id }`.
   - An own item has `name` and `basedOn`. `basedOn` is a choice among the eight platform families, a fixed list,
     because it chooses physics.
   - `DecorCategory` stays as the type of `basedOn` and of a material's `category`. Reclassify it as platform: "The
     physical families a material is made as: its physics, zones and glass behaviour. A business's own family is based
     on one (`material-families`, B82)."
   - `BoardDecorSKU` gains an optional `family`: the own family id a material was entered in. `category` stays the
     platform family it is made as. So the ~30 behaviour reads keep working unchanged.
   - The own material's `category` field reads `from: { collection: 'material-families' }`. A family that is not
     known is refused by `checkField`, with the field named.
   - The build sets `category` to the family's `basedOn` and `family` to the chosen id when that id is an own family.
6. **A build may read an item it depends on.**
   - `OwnItemBuildContext` gains `item(collection, id)`: an item of a collection named by one of this collection's
     `from` fields. `resolutionOrder` already resolves that collection first.
   - In the shape check alone (`checkCollectionShape`), no other collection is resolved, so `item` returns
     `undefined`. A build must still build there, because the item is thrown away. The material build then uses
     the id itself when it is a platform family, and `unicolor_matte` otherwise.
   - This is generic: `collection-registry.ts` and `resolve-collection.ts` name no collection. Document it in
     `docs/adding-a-collection.md`.
7. **Which families a style is made in.**
   - An own front style's `decors` field reads `from: { collection: 'material-families' }`.
   - One rule, `madeIn(style, decor)` in `front-styles.ts`: true when `style.decors` names the decor's `family` or its
     `category`. It replaces the five `style.decors.includes(decor.category)` sites.
   - The sliding special case for glass (`:284`) stays as it is.
8. **Glass stays a filter over materials.** The owner decided this with B20's scope.
   - A sketch's `glass` is a kind of door, not a material. Reclassify it as platform: "Glazed or mirrored: a kind of
     door; its decor is the first glass or mirror front among the business's materials (`glassDecor`)."
   - Mirror is told from glass by one domain rule, `isMirror(decor)`: `construction === 'mirror'`, or a mirror
     `glassStyle`. Put it next to the material types.
   - `glassDecor`, `glassKind` and `isMirrorSku` all use it. No name is matched any more.
   - Check that every `glassDecor` caller passes the business's offered materials, and fix any that does not.
9. **Legacy saved-design names stay closed.** Reclassify `LegacyFinish`, `f` and `finish` as platform: "Maps designs
   saved before the catalog to platform decors; a saved name, never offered."
10. **`joinery.json`.**
    - Add an own handle finish: `smoked-bronze`, "Smoked bronze", code `ADB-SB`, a dark bronze colour, `satin`.
    - Make it the joinery's handle-finish default for wardrobes, so the acceptance check shows it.
    - Add an own family `oiled-wood`, "Oiled wood", based on `natural_veneer`.
    - Add an own material in it (for example an oiled walnut for fronts).
    - Leave the oak and its four stocks exactly as B84 left them.

## Ordered commits

1. `OwnItemBuildContext.item`, with a test-only collection reading another one. No behaviour change.
2. `material-families`: the collection, platform and own items, and `BoardDecorSKU.family`. The own material's
   `category` and the own style's `decors` read it. Add `madeIn` at the five sites. Reclassify `DecorCategory`.
   Tests:
   - an own family shows in both fields' options;
   - an unknown family is refused with the field named;
   - a material in an own family gets its base family's physics and `category`;
   - a style that names the own family is made in that material, and one that names its base family is too.
3. Handle and accessory finishes: `sheen` and `frameColour` on the platform entries, `ownItem`, the two lookups, and
   the `string` ids. Delete `HANDLE_FINISHES` and `ACCESSORY_FINISHES` and their ratchet entries. Every reader listed
   moves to the lookups. Push to open goes through `PUSH_TO_OPEN` / `.none`. Tests:
   - every platform finish draws its old colour, sheen and frame colour;
   - an own finish is accepted by `withHandleFinish`, named by `handleLabel` and the schedule, and saved and loaded;
   - an unknown id draws the first finish without throwing.
4. The panels: the colours and the fittings inside come from the offered items. Push to open appears only when it is
   offered. Read the finish colour in `sliding-doors-panel.ts`, `decor-picker.ts` and `leaf-popovers.ts` through the
   lookup. The trouser rack reads the catalog.
5. Glass: `isMirror`, with `glassDecor`, `glassKind` and `isMirrorSku` using it. Reclassify `glass`, `LegacyFinish`,
   `f` and `finish` with the reasons above. Test: an own mirror whose name has no "mirror" in it round-trips through a
   sketch as `mirror`.
6. `joinery.json` (decision 10) and its tests.
7. Docs:
   - `docs/adding-a-collection.md` (`item` in the build context);
   - `docs/business-studios.md` (own finishes and families);
   - `docs/decor-catalog.md` (families, `family` against `category`);
   - the B82 rows in `docs/multi-tenant-tasks.md`;
   - a `CLAUDE.md` "Where a change goes" row update for finishes and families.

## Acceptance criteria

1. The closed-list ratchet (`scripts/closed-lists.json`) has no finish, glass or family entry left with
   `"opens": "B20"`. `LegacyFinish`, `f`, `finish`, `glass` and `DecorCategory` are classified platform with the
   reasons above, and `HANDLE_FINISHES` and `ACCESSORY_FINISHES` are gone. Evidence: `git grep '"opens": "B20"'
   scripts/closed-lists.json` prints nothing.
2. `joinery`'s own handle finish works everywhere. Evidence: a test under the installed joinery catalog shows that it
   - shows by its name in Doors & handles (the panel's colour row);
   - renders in its colour (the handle material's colour in `cabinet-materials`);
   - is named in the hardware list (`handleLabel` line) and the material schedule.
3. An own material family shows in the own material's category options and in the own style's "Made in" options. A
   family that is not known is refused, with the field path named in the problem.
4. A material in an own family behaves as its base family: the same physics, glass behaviour and browser filter. A
   style is made in it when the style names either the own family or the base family.
5. Every platform finish draws as before: the same colour, metalness and roughness, and the same sliding frame
   colour. The only change is the trouser rack's steel, as decided. Evidence: a test over every platform entry.
6. An own mirror whose name has no "mirror" in it is a mirror to the sketch and the leaf popover.
7. `OwnItemBuildContext.item` is generic. A test-only collection uses it, and no collection is named in
   `collection-registry.ts` or `resolve-collection.ts`.

## Tests to run

- `handles.test.ts`, `accessory-finishes.test.ts`, `fronts-saving.test.ts`, `front-styles.test.ts`,
  `door-styles-3d.test.ts`, and the material collection tests (`git grep -l "material-collections\|OWN_MATERIAL" tests`).
- The `resolve-collection`, `collection-registry` and `business-profile*` tests, `catalog-codec.test.ts`, every
  `business-*joinery*` test, the `sketch-*` tests, and the hardware-list and material-schedule tests.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Not the whole suite: CI runs it.
