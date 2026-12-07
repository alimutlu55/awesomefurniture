# Handoff: B02 Collection registry

You are picking up the second task of the business studios plan. Read this handoff completely before you start.

## Context in three sentences

FurniDraw will serve many woodwork businesses, and each one offers its own selection of materials, finishes, handles,
hardware, fittings, units and presets, adds products of its own, and picks its own defaults. B01 built the registry for
**numbers**; this task builds the registry for **libraries**: one way to declare any list a business may narrow or
extend, with the same four operations everywhere (**allow**, **add own**, **default per slot**, **retire**), and the
libraries that exist today registered in it. Nothing in the app reads it yet: B03 saves a business's choices in a
profile, B04 resolves the profile into a catalog, B05 installs it, and Part 3 (B18–B25) switches the pickers over.

Background, in this order:
1. `CLAUDE.md`: commands, layers, guards, how we work.
2. `docs/multi-tenant-tasks.md`: the plan. Read "How everything becomes configurable", "Decisions" (D3, D8, D10 and D11
   shape this task), "Rules for every task", and the B02, B03, B04, B18–B24 sections, so you know what they expect from
   your registry.
3. `docs/handoffs/B01-parameter-registry.md` and what B01 built (`src/domain/construction/`): follow its style.
4. This handoff. Where it is more precise than the plan, follow this handoff.

**Verify, don't assume.** Every fact below was read from the code on the B01 branch (`0174406`), but code moves. Before
you register a library, read it. If the code disagrees with this handoff, follow the code, write down the difference,
and report it.

**Set up.** The container may start without dependencies: run `npm ci` first.

## Branch and precondition

- B02 needs B01 (pull request #44: it extends B01's `field-descriptors.ts`). If #44 is merged into
  `claude/furnidraw-multitenant-saas-kchlnn`, start from that branch:
  `git fetch origin claude/furnidraw-multitenant-saas-kchlnn && git checkout -b claude/biz-B02-collection-registry FETCH_HEAD`.
  If it is not merged yet, start from `claude/biz-b01-parameter-registry-da3434` instead and say so in your report.
- Commit on `claude/biz-B02-collection-registry` and push there. Never push to `develop` or `main`. Open a pull request
  only if you are asked to.

## What it must not change

**Behaviour.** No visible change, and no saved-file change. Except for the one move described under "Accessory finishes", no existing reader is switched to the
registry in this task. These must pass **without re-recording**:
- `tests/architecture/golden.test.ts`;
- the hashes in `tests/fixtures/editor-baseline.json` (do not touch `wardrobe-planner.js`, `editor.html`, `editor.css`);
- `buildability.test.ts`, `assembly-plan.test.ts`, `engine.test.ts`, and the registries' own tests (`hardware.test.ts`,
  `fittings.test.ts`, `handles.test.ts`, `hinges.test.ts`, `front-styles.test.ts`, `furniture-taxonomy.test.ts`,
  `kitchen-registries.test.ts`, `piece-presets.test.ts`, `decor-catalog.test.ts`).

**No copies.** A collection *reads* today's registry. It never retypes an id, a label, a colour or a default.

## What exists today (verified on the B01 branch)

| Library | Where | Items, and their id | Label | Picture | What a new piece gets today |
|---|---|---|---|---|---|
| Materials (board decors) | `decorCatalog`, `domain/materials/decor-catalog.ts:11` | 425 `BoardDecorSKU`, `id`. The derived stocks (`-worktop-38`, `-backing-6`, `-backsplash-12`, `-compact-12`) are items of their own in this list | `name` | `pbr.swatchUrl`, else `pbr.baseHex` | Per zone, through `defaultMaterials(finish)` (`configured-materials.ts:33`): carcass and fronts get the finish's decor; worktop, backing, drawers and backsplash are absent and follow another zone (for example `backingDecorId ?? carcass`, `cabinet-materials.ts:55`) |
| Handle finishes | `HANDLE_FINISH_CATALOG`, `hardware/handles-hardware.ts:6`, re-exported as `HANDLE_FINISH_DEFS` (`wardrobe/handles.ts:13`) | 4, `key`. One of them, `handleless_tip_on`, means no handle (push to open) | `name` | `colour` | `brushed_brass` (`defaultMaterials`) |
| Accessory finishes (the metal of rails, brackets) | `ACCESSORY_FINISHES`, `materials/configured-materials.ts:6` | 3 strings, no labels or colours in the domain | **In presentation only**: `ACCESSORY_LOOKS` (`presentation/editor/handles-panel.ts:11`); the colours again in `viewport/cabinet-materials.ts:60` and in `viewport/trouser-renderer.ts:63`, there with a **different** steel (`#b4b8bd`, not `#b9bdc2`) | as label | `anodized_champagne` (`defaultMaterials`) |
| Front styles | `FRONT_STYLES`, `wardrobe/front-styles.ts:62` | 4, `key` | `name` | none | `DEFAULT_FRONT.style` `slab` (a design with no `fronts`) |
| Front overlays | `FRONT_OVERLAYS`, `wardrobe/front-styles.ts:29` | 3, `key` | `name` | none | `DEFAULT_FRONT.overlay` `full` |
| Handles (kinds) | `HANDLES`, `wardrobe/handles.ts:35`, built from `HANDLE_ENTRY.variants` | 6, `key` (saved as `materials.handleKind`) | `name` | none | `DEFAULT_HANDLE.kind` `bar` (`resolveHandle` for a design with no `handleKind`) |
| Hinges | `HINGES`, `wardrobe/hinges.ts:47`, built from `HINGE_ENTRY.variants` | 7, `key` (saved per leaf as `hingeKind`) | `name` | none | `DEFAULT_HINGE` `standard` (from `HINGE_ENTRY.defaultVariant`). Note: `hingeFor` picks glass, zero-protrusion or 155° hinges by rule, and the kitchen corner unit its blind-corner hinge (`kitchen-fronts.ts:25`); `standard` is what a door gets when no rule picks another |
| Sliding systems | `SLIDING_SYSTEMS`, `wardrobe/sliding-doors.ts:117`, built from `SLIDING_TRACK_ENTRY.variants` | 4, `key` | `name` | none | Chosen by carriage and track count (`slidingSystem`), not saved by key; no single default |
| Interior fittings | `FITTINGS`, `wardrobe/fittings.ts:142` | 28, `key` | `name` | none (`icon` is presentation) | none |
| Kitchen unit types | `KITCHEN_UNITS`, `kitchen/kitchen-units.ts:35` | 8, `key` (saved as `design.unit`) | `name` | none | none |
| Kitchen presets | `KITCHEN_PRESETS`, `kitchen/kitchen-design.ts:16` | 22, `key`, each naming its `unit` (some have `key === unit`: the plain unit) | `name` | none | none |
| Piece presets | `PIECE_PRESETS`, `furniture/piece-presets.ts:28` | 4, `id` (`chest`, `sideboard`, `tv-unit`, `shoe-cabinet`) | `name` | none | none |
| Furniture kinds | `FURNITURE`, `furniture/furniture.ts:13` | 2, `key` (`wardrobe`, `kitchen`) | `label` | none | none |
| Furniture categories | `FURNITURE_CATEGORIES`, `furniture/furniture-taxonomy.ts:27` | 7, `id`, a tree by `parent` | `label` | none | none |
| Rooms | `ROOMS`, `furniture/furniture-taxonomy.ts:11` | 4, `key` | `label` | none | none |

**Materials' defaults depend on the furniture kind.** A new wardrobe is Oak: `createInitialDesign()`
(`wardrobe/default-design.ts:5`) has `fin: 'Oak'` and no `materials`, so `resolveMaterials` gives `defaultMaterials('Oak')`;
`editor-state.ts:8` does the same. A new kitchen unit is White: `createKitchenDesign` (`kitchen/kitchen-design.ts:79`) sets
`materials: defaultMaterials('White')`. Which zones a kind has comes from `boardFinishGroups` (`configured-materials.ts:52`):
worktop and backsplash only for kitchens.

**Hardware variants mean three different things.** This is why B02 does **not** generate a collection for every
`HARDWARE` entry:
- **alternatives** a person or a rule chooses between: hinges, handles, sliding gear (and possibly the drawer lock's
  plate or lever);
- **parts of one set**: the cargo mechanism's variants are its frame, two baskets, a front bracket and a locking screw
  (`kitchen-hardware.ts:15`);
- **sizes or uses chosen by the code**: dowels (standard, short for the sloped roof joint, expanding through a drawer
  back), screws (`4x40`, `4x30`... each for one job), nails, confirmat, bolt.

A business "default" makes sense only for the first. Deciding what every entry's variants are, and giving the rest of
the hardware its collections, is B21's job.

**Watch the name.** `domain/materials/decor-collection.ts` (`collectionDecors`) already uses "collection" for a wider set
of decors. It is unrelated; do not rename it in this task. Say "collection registry" in docs to keep them apart.

## What to build

### 1. `src/domain/catalog/collection-registry.ts`

The types and the operations, with no entries in this file (as `parameter-registry.ts`):

```ts
defineCollection<T>({
  key,        // 'materials', 'handle-finishes'... kebab-case. Permanent once a business saves it (D10): choose carefully.
  label,      // 'Materials': for the admin.
  items,      // () => readonly T[]: reads today's registry. Never a copy, never filtered into a new literal.
  idOf,       // (item) => string: the id designs already save where they save one (decor id, finish key, unit key...).
  labelOf,    // (item) => string: today's name or label, word for word.
  pictureOf?, // (item) => { colour: '#rrggbb' } | { image: string } | undefined
  slots?,     // where a business may choose a default; see below. Absent: no defaults (fittings, units...).
  ownItem?,   // how a business describes an item of its own; see below. Absent: no own items yet.
})
```

- Every item is presented as `{ id, label, picture?, layer, item }`, where `item` is the registry's own object (the same
  reference, not a clone) and `layer` is `'platform'`, `` `supplier:${string}` `` (used from B22) or `'own'`. Every item
  read from today's registries is `platform`.
- **Slots.** A slot is a place a default applies: `{ key, label, kinds, accepts?, platformDefault }`.
  - `kinds(kind)`: whether the slot exists for a furniture kind (`FURNITURE` keys; a worktop slot only for kitchens).
  - `accepts(item)`: whether an item may fill it (a decor whose `allowedZones` includes the zone).
  - `platformDefault(design)`: the id today's code gives **a new piece of that kind**, read from the new piece, or
    `undefined` where the slot follows something else (backing follows the carcass). Never a retyped id.
  - Defaults are **per furniture kind** for every slot, because materials already differ (Oak, White) and a business
    will want kitchen and dressing defaults apart. B03's profile then has one shape: `defaults[slot][kind]`.
- **New piece per kind.** Add `newDesign(): EditorDesign` to `FurnitureModule` (`furniture/furniture-module.ts`):
  `WARDROBE_MODULE` returns `createInitialDesign()`, `KITCHEN_MODULE` returns `createKitchenDesign` for the first unit
  type (`kitchen-module.ts` already imports it). Nothing but the collections and their tests calls it in this task. B05
  will route the creators and stamping through the module. Check with a test that every kitchen unit type gives the
  same materials, handles and fronts as the first; if one does not, defaults must be per unit type: stop and report.
  If adding it creates an import cycle, stop and report rather than work around it.
- **Own items.** `ownItem: { fields, build, check? }`:
  - `fields`: field descriptors (section 3) for the values a business enters;
  - `build(values, id)`: the item made from them, of the same type `T` as the platform's, so every later reader handles
    it like any other item;
  - `check(item)`: problems found by the domain's own rules, as `{ path, message }[]` (for hardware, D7: the entry's
    rules).

  **No real collection declares `ownItem` in this task.** What a business's own material, finish, handle or preset is
  made of is decided where it is built: B19 (materials and stocks), B20 (finishes, front profiles), B21 (hardware and
  handles), B23 (presets, unit types), B24 (categories). Only the test-only collection declares one here.
- `collectionRegistry(list)` returns `{ COLLECTIONS, collection(key) }` with a stable order, as B01's
  `parameterRegistry(list)` does.

### 2. `resolveCollection`: the four operations, for one collection

`src/domain/catalog/resolve-collection.ts`:
`resolveCollection(collection, choice, { business })`. It is pure and returns either the resolved collection or every
problem, each with a path. B04's `resolveCatalog` calls it once per collection and never repeats its rules.

```ts
choice = {
  allow?,    // ids, globs ('egger-*') or layers ('layer:platform', later 'layer:supplier:egger'). Absent: every platform item.
  own?,      // values for the collection's own-item fields, each with an `id`
  defaults?, // { [slot]: { [kind]: id } }
  retired?,  // ids
}
result = { known, offered, defaultFor(slot, kind) }
```

Rules:
- **known**: every platform item (whatever `allow` says, so saved designs keep opening) plus the business's own items.
- **offered**: the allowed platform items plus own items, minus retired, in registry order, then own items in the
  order given.
- **allow**: an entry that matches nothing is a problem (`allow[2]: matches no item`), so a typo never empties a list.
  An explicit empty list offers no platform item.
- **own**: refused when the collection has no `ownItem`. Each value is checked field by field (`own[0].colour: ...`),
  then by `check`. Own ids follow the code pattern of section 3, are unique, and become `b:<business>:<id>` in
  `known` and `offered`. The business name is a parameter here; nothing in `src/` compares it (plan rule 3).
- **retired**: each id must be known; a retired item stays known, is not offered, and cannot be a default.
- **defaults**: the slot must exist and apply to the kind; the item must be offered and accepted by the slot. Where the
  business sets none, the platform default applies, and **if the business does not offer it, that is a problem**
  (`defaults.fronts.kitchen: the platform default egger-w1100-st9 is not offered; choose one`). A slot with no platform
  default (it follows another) has no default unless the business sets one.
- The result is deeply frozen, with lookups by id.

### 3. Field descriptors: the other kinds

Extend B01's `src/domain/construction/field-descriptors.ts` (keep `NumberFieldDescriptor` and its functions as they
are) with:
- `text`: plain text, a maximum length; no markup (refuse `<` and `>`), no control characters;
- `code`: `[A-Za-z0-9._-]`, a maximum length (a product code, an own item's id);
- `choice`: either the ids of another collection (`{ collection: 'materials', slot?: 'fronts' }`) or a fixed list of
  `{ value, label }` for platform geometry only (a grain direction). A fixed list of things a business could extend is
  a collection, never a choice list;
- `colour`: `#rrggbb`;
- `asset`: an `asset:` reference (`asset:` followed by a relative path of `[a-z0-9/_.-]`, no `..`). Never a URL. Where
  assets resolve comes in B19 and B43.

Export `FieldDescriptor` as the union of all kinds and **one** `checkField(descriptor, value, lookup)` returning
problems, where `lookup` answers whether an id is a known item of a collection. This function is the only place these
rules live. The domain imports no packages, so there is no zod here. B03's codec (infrastructure, zod) must call
`checkField` rather than restate the rules (the plan's B03 section is corrected to say so).

### 4. Register today's libraries

`src/domain/catalog/collections.ts` gathers them, in this order. Keep each definition next to what it describes, as B01
did with `kitchen-parameters.ts` and `board-parameters.ts` (for example `materials/material-collections.ts`,
`wardrobe/front-collections.ts`, `furniture/furniture-collections.ts`), where that does not create an import cycle.
Registry modules must never import `collections.ts`.

| Key | Reads | Slots and platform default (read from `module.newDesign()`) |
|---|---|---|
| `materials` | `decorCatalog` | one per `TargetZone` (`materialZoneFields`), for the kinds whose `boardFinishGroups` show it; accepts decors allowed in the zone; default the zone's field in `resolveMaterials(newDesign)`, `undefined` where absent |
| `handle-finishes` | `HANDLE_FINISH_CATALOG` | `handles`: `resolveMaterials(newDesign).handleFinish` |
| `accessory-finishes` | the new `ACCESSORY_FINISH_CATALOG` (below) | `accessories`: `resolveMaterials(newDesign).internalAccessoryFinish` |
| `front-styles` | `FRONT_STYLES` | `fronts`: the new piece's front style through today's reader (`DEFAULT_FRONT.style` for a design with no `fronts`) |
| `front-overlays` | `FRONT_OVERLAYS` | `fronts`: likewise, `DEFAULT_FRONT.overlay` |
| `handles` | `HANDLES` | `fronts`: `resolveHandle(resolveMaterials(newDesign)).kind.key` (`kind` is the `HandleDef`) |
| `hinges` | `HINGES` | `doors`: `DEFAULT_HINGE`, labelled as the hinge a door takes when no rule picks another |
| `sliding-systems` | `SLIDING_SYSTEMS` | none: chosen by carriage and tracks today (B21 decides) |
| `fittings` | `FITTINGS` | none |
| `kitchen-units` | `KITCHEN_UNITS` | none |
| `kitchen-presets` | `KITCHEN_PRESETS` | none |
| `piece-presets` | `PIECE_PRESETS` | none |
| `furniture-kinds` | `FURNITURE` | none |
| `furniture-categories` | `FURNITURE_CATEGORIES` | none |
| `rooms` | `ROOMS` | none |

**Not registered here**, and why (write this list into `docs/adding-a-collection.md`):
- the other hardware (connectors, screws, dowels, runners, legs, brackets, mechanisms...): B21 first decides what each
  entry's variants are;
- glass: glass is materials (`category: 'glass_mirror'`, `glassStyle`); whether glass styles need a collection is B20's
  decision;
- material families (`MATERIAL_FAMILIES`): derived from materials; B20;
- front reveals (`FRONT_REVEALS_MM`): a number, so a parameter (B13);
- possessions and purposes: what people own, the planner's vocabulary, not a business's library;
- wall paints, fixtures and furnishings: Studio rooms, outside the businesses' request.

### 5. Accessory finishes get a domain catalog (one move commit)

The accessory finishes have no names or colours in the domain, so the collection would have nothing to read. In its own
**move** commit, before the registry:
- add `ACCESSORY_FINISH_CATALOG` next to `ACCESSORY_FINISHES` (or in `hardware/`, beside `HANDLE_FINISH_CATALOG`) with
  `key`, `name` and `colour` moved from `ACCESSORY_LOOKS`, and derive `ACCESSORY_FINISHES` from it (same values, same
  order, same type);
- `handles-panel.ts` and `cabinet-materials.ts:60` read it, and `ACCESSORY_LOOKS` goes (only `handles-panel.ts` uses
  it). Their output is unchanged: same names, same colours;
- **leave `trouser-renderer.ts:63` as it is**: its steel is a different colour, and making it the same would change the
  3D view. Note it in the plan's B20 section ("the trouser rack's steel `#b4b8bd` differs from the catalog's
  `#b9bdc2`: decide whether it is a darker render on purpose"). Do not decide it here.

### 6. Guards and docs

- `check:boundaries`: `src/domain/catalog/` is domain code, so no DOM, Three.js or packages.
- `npm run check:architecture`: files under the line limit; never raise a number in `scripts/architecture-baseline.json`.
  The new files should not need `REGISTRY_FILES`: they hold no hand-written kind or hardware lists. If the check flags
  one, the code is copying a list: fix the code.
- New `docs/adding-a-collection.md`: what a collection is; the four operations and their rules; slots and why defaults
  are per furniture kind; layers; how a later task adds own items (`ownItem`); the hardware variant note; the "not
  registered" list; how a key is renamed later (it points to B04's profile migrations, D10).
- `docs/business-studios.md`: it says "four frameworks"; the plan has **five** (parameters, collections, methods,
  features, the studio section). Update the table to five and mark the collection registry as built.
- Add a row to `CLAUDE.md` "Where a change goes": *A library a business could narrow or extend (materials, finishes,
  handles, hinges, fittings, units, presets, kinds, categories)* → one `defineCollection` next to the registry it reads,
  gathered in `src/domain/catalog/collections.ts`; see `docs/adding-a-collection.md`. Add `COLLECTIONS` to the
  "Ask the registry" list.
- Correct the plan's B02 section (and B03, B04, B20, B21, B23 where this handoff says so) if what you built differs.

## Tests

New `tests/architecture/collections.test.ts`:
1. **Every collection is sound.** Unique collection keys. Every item has a non-empty id and label and a layer; ids are
   unique within a collection; pictures are `#rrggbb` colours or image paths.
2. **No copies.** For each collection, `items()` returns the very objects of the registry it reads, in its order
   (`assert.equal(item.item, REGISTRY[i])`), and the ids equal the registry's own keys.
3. **Platform defaults are today's.** For every furniture kind and every slot that applies to it: the platform default
   is an item the slot accepts, and it equals what today's creator gives a new piece (compare with
   `createInitialDesign()` and `createKitchenDesign(unit)` for **every** unit type, read through today's resolvers).
   Spell the expected values out in this test only as a cross-check of the reading (`egger-h1318-st10` for a wardrobe's
   carcass, `egger-w1100-st9` for a kitchen's, `brushed_brass`, `anodized_champagne`, `slab`, `full`, `bar`,
   `standard`).
4. **The four operations, on a test-only collection** declared in the test: a few items, two slots, and an `ownItem`
   using every field kind. Cover: absent, exact, glob and layer `allow`; an `allow` entry matching nothing; own items
   (namespaced ids, duplicate ids, each field kind's bad value, a failing `check`, own items refused where `ownItem` is
   absent); `retire` (known, not offered, not a default, unknown id); defaults (business default, platform default,
   platform default not offered, default not accepted by the slot, slot not applying to the kind). Every failure
   carries its path.
5. **The real collections resolve unchanged.** `resolveCollection(c, {}, ...)` for every registered collection offers
   every item, knows every item, and gives today's defaults.
6. **Field descriptors.** Each new kind accepts a good value and refuses bad ones (markup in text, `#fff`, `https://`
   and `asset:../x` as an asset, an unknown id in a choice). B01's number descriptor tests still pass unchanged.
7. **Accessory finishes.** `ACCESSORY_FINISHES` is unchanged (same values and order), and the Doors & handles markup for
   the accessory swatches is identical before and after the move (render `handles-panel` as its test or a DOM test does
   today; if none does, compare the generated markup string).

Run, in proportion (CLAUDE.md "How we work"):
- `node --import tsx --test tests/architecture/collections.test.ts tests/architecture/parameters.test.ts tests/architecture/handles.test.ts tests/architecture/hinges.test.ts tests/architecture/front-styles.test.ts tests/architecture/furniture-taxonomy.test.ts tests/architecture/kitchen-registries.test.ts tests/architecture/piece-presets.test.ts tests/architecture/fittings.test.ts tests/architecture/hardware.test.ts`
- `npm run typecheck:editor`, `npm run check:architecture`, `npm run check:boundaries`
- This adds to the furniture module and moves a presentation catalog, so **run `npm run check` once at the end**.

## Acceptance criteria

- [ ] `defineCollection`, `collectionRegistry`, `resolveCollection` and the field descriptor kinds exist in the domain,
      with no packages.
- [ ] The fifteen collections in the table are registered; each reads its registry, never a copy.
- [ ] Slot defaults are per furniture kind, read from a new piece of that kind; a wardrobe's are Oak and a kitchen's
      White, exactly as today.
- [ ] No real collection declares `ownItem`; the test-only collection exercises own items, allow, defaults and retire
      with no other code.
- [ ] Every failure in `resolveCollection` and `checkField` names its path.
- [ ] `ACCESSORY_FINISH_CATALOG` exists in the domain; `ACCESSORY_LOOKS` is gone; the panel and 3D colours are unchanged;
      the trouser rack is untouched and noted in B20.
- [ ] `FurnitureModule.newDesign` exists, called only by the collections and tests.
- [ ] Nothing outside `src/domain/catalog/`, its entry files and tests imports the collections.
- [ ] Golden, baseline hash, buildability, assembly-plan, engine and the registries' tests pass without re-recording.
      Saved files are unchanged.
- [ ] `npm run check` passes.
- [ ] Docs: `docs/adding-a-collection.md`, `docs/business-studios.md` with five frameworks, the `CLAUDE.md` row, and the
      plan corrected where needed.

## Commits

Small commits in this order; each builds and its tests pass:
1. Move: `ACCESSORY_FINISH_CATALOG` into the domain; the panel and the cabinet materials read it.
2. Field descriptor kinds and `checkField`, with their tests.
3. The registry and `resolveCollection`, with the test-only collection's tests.
4. `FurnitureModule.newDesign`; the fifteen collections and their tests.
5. Docs, the `CLAUDE.md` row, and plan corrections.

Commit messages say what changed and why, in plain words. They must not contain model names.

## Not in this task

- No consumer switched: no picker, panel, codec or command reads the collections yet (B05, B18–B24).
- No own items for any real collection, no supplier layer content (B19–B23, B22).
- No business profile, codec or catalog (B03, B04), no `installCatalog` (B05).
- No change to what hardware variants mean, no collections for the other hardware (B21).
- No change to the trouser rack's colour, `MATERIAL_FAMILIES`, glass styles or the push-to-open finish (B20).
- No storage change: designs save exactly what they save today.

## When you finish

Report:
- what you built, file by file;
- which tests and checks you ran, with their results;
- anything you could not verify;
- every place where the code disagreed with this handoff, or where you had to choose differently, and why.
