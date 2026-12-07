# Handoff: B04 `resolveCatalog` and profile migrations

You are picking up the fourth task of the business studios plan. Read this whole handoff before you start.

## Context in three sentences

B01 built the registry of numbers (parameters), B02 the registry of libraries (collections) and `resolveCollection`,
and B03 the business profile and its codec. This task turns a profile into **the catalog**: one frozen object that
answers, for one business, which items exist (known), which a client may pick (offered), which a new piece starts with
(defaults per slot and kind) and the workshop range and default of every parameter. It also makes saved profiles
survive a renamed key (D10). Nothing in the app reads the catalog yet: B05 installs it and routes the existing lookups
through it.

Background, in this order:
1. `CLAUDE.md`: commands, layers, guards, how we work.
2. `docs/multi-tenant-tasks.md`: "How everything becomes configurable", "Decisions" (D1, D3, D10 and D11 shape this
   task), "Rules for every task", the B02 and B03 status lines ("As built"), the B04 section, and B05, which reads what
   you build.
3. What B01–B03 built: `src/domain/construction/` (`parameter-registry.ts`, `parameters.ts`, `field-descriptors.ts`),
   `src/domain/catalog/` (`collection-registry.ts`, `resolve-collection.ts`, `collections.ts`, `business-profile.ts`),
   `src/infrastructure/serialization/business-profile-codec.ts`, `tests/fixtures/businesses/`,
   `tests/architecture/business-profile.test.ts`, `docs/business-studios.md`, `docs/adding-a-parameter.md`,
   `docs/adding-a-collection.md`.
4. This handoff. Where it is more precise than the plan, follow this handoff.

**Verify, don't assume.** Every fact below was read from the code at B03's last commit (`7a8dacf`), but code moves.
Before you rely on a fact, read the code. If the code disagrees with this handoff, follow the code, write down the
difference and report it.

**Set up.** The container may start without dependencies: run `npm ci` first.

## Branch

- Start from the plan branch, which holds B01–B03 and the plan:
  `git fetch origin claude/furnidraw-multitenant-saas-kchlnn && git checkout -b claude/biz-B04-resolve-catalog FETCH_HEAD`.
  Before you begin, check that `src/infrastructure/serialization/business-profile-codec.ts` exists.
- Commit on `claude/biz-B04-resolve-catalog` and push there. Never push to `develop` or `main`. Open a pull request only
  if you are asked to.

## What it must not change

**Behaviour.** No visible change, no saved-file change, no existing reader changes. These must pass **without
re-recording**: `tests/architecture/golden.test.ts`, the hashes in `tests/fixtures/editor-baseline.json`,
`buildability.test.ts`, `assembly-plan.test.ts`, `engine.test.ts`, `parameters.test.ts`, `collections.test.ts`,
`business-profile.test.ts`. A profile that parses today must parse the same after this task.

## What exists today (verified at `7a8dacf`)

| Fact | Where | What it means for B04 |
|---|---|---|
| `resolveCollection(collection, choice, { business, lookup? })` returns `{ ok: true, collection }` or `{ ok: false, problems }`. It checks the business id, own items (fields, `build`, `check`, duplicate ids), `allow` (ids, globs, `layer:`; an entry that matches nothing is a problem), `retired` (known ids only) and `defaults[slot][kind]` (offered, accepted by the slot, slot applies to the kind). It also checks that the platform's default is offered where the business gives none | `resolve-collection.ts` | The catalog calls it once per collection and **never repeats one of these rules** |
| Its result: `known` (platform and supplier items, then own), `offered`, `get`, `isKnown`, `isOffered`, `defaultFor(slot, kind)`. The result, its lists, its entries and each own item are frozen. **Platform items are the registries' own objects and are deliberately not frozen**: B02 first froze them deeply and froze shared registry data (PR #45 review) | `resolve-collection.ts` | The plan's "the catalog is deeply frozen" cannot hold for platform items. Freeze what the catalog makes, never a registry's object (decision 5) |
| `lookup: CollectionLookup = (collection, id, slot?) => boolean` answers choice fields that point at another collection (`{ from: { collection, slot? } }`). Default: nothing is known | `field-descriptors.ts:64`, `resolve-collection.ts` | The catalog supplies the real lookup (decision 3) |
| **No registered collection has `ownItem` yet** (B19–B24 add them) | `grep -rn ownItem src` | Own items and cross-collection references are tested with test-only collections, as B03 did |
| Problems are `FieldProblem { path, message }` with paths such as `own[0].width`, `defaults.fronts.kitchen`, `allow[0]` | `field-descriptors.ts` | The catalog prefixes them: `collections.materials.allow[0]`, `parameters.plinthHeight.max`, `studio.name` |
| `checkParameterChoice(parameter, choice, kinds?)` checks a range and per-kind defaults against the platform's range and step, the business range and the kinds the parameter applies to (through `newDesign()`). `checkStudioSettings(values)` checks the studio fields | `business-profile.ts` | The catalog calls both, so a direct domain caller (a test, an agent, B42's admin preview) gets the same answers as the codec |
| `businessParameters(list?)`: the entries with the `business` level (six) | `business-profile.ts` | A profile's `parameters` keys come from it |
| A parameter's `fallback(design)` is **per piece, not per kind**: `plinthOf` gives 0 to a wall unit or end panel and the saved or 8 cm plinth to the others (`carcass.ts:68`); `kitchenFrontThickness` reads the front material's stock (`installation-parts.ts:25`); `shelfThickness` follows the carcass's saved value or fallback (`board-parameters.ts:35`) | `kitchen-parameters.ts`, `board-parameters.ts` | The platform has **no per-kind parameter default**. Writing one down would be wrong for every unit that differs from the kind's new piece (decision 2) |
| `businessProfileSchema({ parameters, collections, kinds })` takes registries, so tests pass test-only ones; `parseBusinessProfile`, `deserializeBusinessProfile` use the platform's. The version is `z.literal(1, { error: 'unknown profile version' })`. The size check runs before parsing | `business-profile-codec.ts` | Migrations run after the size check and before the schema (decision 6) |
| The project codec rejects unknown versions and never resets them (`project-codec.ts:245-247`) | `project-codec.ts` | The profile chain does the same |
| `parameterRegistry(list)` throws when two entries share a key; `collectionRegistry(list)` likewise; `defineCollection` throws when two slots share a key | `parameter-registry.ts`, `collection-registry.ts` | Former keys are checked in the same places (decision 7) |
| Parameter keys, collection keys and slot keys are not saved in designs. Designs save values (`plinthHeight` on a unit's state, `construction.panelThicknessMm`) and item ids | `parameters.ts`, `project-codec.ts` | Renaming one of these keys concerns profiles only. Renaming an **item id** concerns designs too and is not in this task |

## Decisions for this task

1. **The catalog is a result, not a second registry.** `resolveCatalog` returns `{ ok: true, catalog }` or
   `{ ok: false, problems }` with every problem at its full path, as `resolveCollection` does. Problems from all
   sections come back together. It never throws for a bad profile. It throws only for a programmer error in the
   registries (decision 3).

2. **No `platform-defaults.ts`.** The plan asked for "the public app as a profile, generated from the registries".
   The public app's profile is `{ "schemaVersion": 1 }`, nothing more. An explicit profile listing per-kind parameter
   defaults would restate fallbacks that are per piece (a wall unit has no plinth; front thickness follows the front
   material), so stamping it would change pieces. Listing the collection defaults would copy `platformDefault`
   values into a second place. Instead:
   - `src/domain/catalog/platform-catalog.ts` exports `platformCatalog()`, the result of resolving
     `{ schemaVersion: 1 }` with the business id `platform`. It is computed on first call and kept, never at import
     time: resolving calls `newDesign()` for every kind and reads every registry.
   - A parameter with no business default has `defaultFor(kind) === undefined`, which means "use the parameter's own
     fallback". The catalog never invents a number.
   - Correct the plan's B04 section to say so.

3. **Own items may point at other collections; collections resolve in dependency order.**
   - An own item's choice field `{ from: { collection, slot? } }` names another collection. The lookup answers from
     that collection's **resolved** catalog: `isKnown(id)`, and when a slot is named, `slot.accepts?.(item) ?? true`
     for that slot. A slot that does not exist answers false.
   - **Known, not offered.** An own handle in a finish the business later retires must keep resolving, as a saved
     design does. Whether an own item should only use offered items is a policy for B42's admin, not a resolution rule.
   - Order collections so that each resolves after every collection its own-item fields point at. The order comes
     from the registry's declarations (`ownItem.fields[].from.collection`), not from the profile.
   - A field that points at a collection not in the registry, a self-reference or a cycle **throws** (a registry bug,
     with the collections named). A test proves the platform registry has none.
   - When a collection fails, collections pointing at it are still resolved. Their lookups answer from what the failed
     collection's own items would have been, as far as known: use the **requested** own ids (`b:<business>:<id>`) plus
     the platform items, so one bad own item produces one problem, not a cascade. Without a slot check: an item that
     failed cannot be asked.

4. **Every parameter is in the catalog; only `business`-level ones take a choice.**
   - `catalog.parameter(key)` answers for all twelve. Each returns `{ key, parameter, range, defaultFor(kind) }`.
     `range` is `{ min: choice.min ?? platform.min, max: choice.max ?? platform.max }`. `defaultFor(kind)` is the
     business's default or `undefined`.
   - A profile key that is not a business parameter is a problem at `parameters.<key>`.
   - The catalog **resolves, it does not apply**: a range narrower than a piece's own (`parameterRange`) and where a
     default is used are B05's. Do not change `param()` or `parameterRange()`.

5. **Frozen: everything the catalog makes, nothing it borrows.** Freeze the catalog, its lists, each resolved
   parameter, its range and defaults, and a copy of the studio settings. Never freeze a registry object, a platform
   item or the caller's profile. A test checks both sides: the catalog's parts are frozen, and a platform item
   (a decor entry) is still not frozen after resolving. Correct the plan's acceptance criterion "the catalog is deeply
   frozen" to say this.

6. **Migrations: a version chain for structural changes, declared former keys for renames.**
   - **Version chain.** `src/infrastructure/serialization/business-profile-migrations.ts`:
     - exports `CURRENT_PROFILE_VERSION = 1` and `PROFILE_MIGRATIONS`, a list of steps `{ from, migrate(raw) }`, each
       turning version `from` into `from + 1`. It is empty today.
     - `migrateBusinessProfile(raw, options?)` reads `schemaVersion`. Anything that is not an integer between 1 and the
       current version is refused at `schemaVersion` with the codec's message, "unknown profile version". It then runs
       the steps up to the current version. A missing step throws (a bug).
     - It never mutates its input.
   - **Renames.** A renamed key is not a version step: it is declared once, on the entry that now has the key, and kept
     for good. Add `formerKeys?: readonly string[]` to `ParameterDefinition`, `CollectionDefinition` and
     `CollectionSlot`. After the version chain, `migrateBusinessProfile` moves:
     - `parameters.<former>` to its current key;
     - `collections.<former>` to its current key;
     - `collections.<key>.defaults.<former slot>` to its current slot.
     If a profile holds both a former key and its current key, that is a problem at the **former** key's path
     ("renamed to `<key>`; keep one"). Moving does not change the value.
   - **Splitting a key, changing its unit or its meaning** needs a version step, never `formerKeys`. Say so in the docs.
   - **Where it runs.** `parseBusinessProfile` and `deserializeBusinessProfile` run the size check, then
     `migrateBusinessProfile` with the platform's registries, then the schema. The schema's version literal is
     `CURRENT_PROFILE_VERSION`. `serializeBusinessProfile` always writes current keys and the current version.
   - **For tests.** `migrateBusinessProfile` takes `{ parameters, collections, migrations, current }`, so tests use
     test-only registries and a test-only chain.

7. **Former keys are permanent and unique.** `parameterRegistry` and `collectionRegistry` throw when a former key
   equals any current key or another entry's former key. `defineCollection` does the same for its slots. A key once
   used is never reused for something else (D10).

8. **The business id comes from the caller.** `resolveCatalog(profile, { business, parameters?, collections?, kinds? })`.
   The profile does not name its business (B03, decision 3). `business` goes to every `resolveCollection` call. A bad
   business id is reported once, at `business`, not once per collection. The registry options default to the
   platform's and exist for tests, as in `businessProfileSchema`.

## What to build

### 1. `src/domain/catalog/resolve-catalog.ts`

- Types:
  - `Catalog`: `business`, `studio` (a frozen copy, or `undefined`), `collections` (every resolved collection, in
    registry order), `collection(key)`, `parameters` (every resolved parameter, in registry order) and `parameter(key)`.
  - `ResolvedParameter`.
  - `CatalogResult`.
- `collection(key)` is typed for the platform registry: the item type of the entry with that key, derived from
  `COLLECTIONS`, never written per collection. An unknown key throws, like `collection()` in `collections.ts`.
  `parameter(key)` likewise.
- **Steps:**
  1. Check the business id once.
  2. Check the studio with `checkStudioSettings` (prefix `studio.`).
  3. For each business parameter in the profile, run `checkParameterChoice` (prefix `parameters.<key>.`). Any other
     key is unknown (`parameters.<key>`).
  4. Collection keys not in the registry are a problem at `collections.<key>`.
  5. Resolve the collections in dependency order (decision 3), each with `resolveCollection` and the lookup, its
     problems prefixed with `collections.<key>.`. A missing choice is `{}`.
  6. If there is no problem, build and freeze the catalog.
- Report the business id's problem once (decision 8): pass a valid id to `resolveCollection` only after checking it,
  or drop its repeated `business` problems. Choose the simpler and say which.
- Keep the file under the architecture limit. If it grows, put the dependency order in
  `src/domain/catalog/collection-order.ts`.
- Do not add it to `REGISTRY_FILES` in `scripts/check-architecture.mjs`: that list exempts files that hold
  hand-written registry lists, and neither B02's nor B03's catalog files are in it (verified at `7a8dacf`).

### 2. `src/domain/catalog/platform-catalog.ts`

`platformCatalog()`: computed once on first call (decision 2). It throws if the platform does not resolve: a registry
whose platform default is not offered is a bug, and `collections.test.ts` already guards the parts.

### 3. Former keys

The `formerKeys` fields and the registry checks (decision 7). No entry gets a former key today.

### 4. `src/infrastructure/serialization/business-profile-migrations.ts`

As decision 6. Then change `business-profile-codec.ts`:
- `parseBusinessProfile` and `deserializeBusinessProfile`: size check, migrate, schema.
- The version literal becomes `CURRENT_PROFILE_VERSION`.
- Migration problems are reported as `ZodError` issues at their paths, like the codec's own. Keep the "unknown key"
  splitting as it is.

### 5. Docs

- `docs/business-studios.md`: a "The catalog" part covering:
  - known and offered;
  - defaults per slot and kind;
  - parameter ranges and "undefined means the fallback";
  - own items pointing at other libraries, and their resolution order;
  - `platformCatalog()`;
  - what is frozen.
- `docs/adding-a-parameter.md` and `docs/adding-a-collection.md`: "Renaming a key".
  - Add the old key to `formerKeys` and never remove it.
  - A split, a unit change or a change of meaning is a step in `PROFILE_MIGRATIONS`, with a test.
  - Item ids are not keys: renaming one is not covered (it touches saved designs).
- `docs/multi-tenant-tasks.md`, the B04 section:
  - no `platform-defaults.ts`; `platformCatalog()` instead;
  - the frozen criterion as in decision 5;
  - the lookup and the resolution order;
  - `formerKeys` plus the version chain.
- `CLAUDE.md`: extend the "A library a business could narrow or extend" row: "a business's choices go through
  `resolveCatalog`, which calls `resolveCollection`".

## Tests

New `tests/architecture/resolve-catalog.test.ts`:
1. **The platform resolves to the registries.** Resolving `{ "schemaVersion": 1 }` gives:
   - for every collection: `known` ids equal `platformEntries` ids in order; `offered` is the platform layer;
     `defaultFor(slot, kind)` equals `slot.platformDefault(kind's newDesign())` for every slot and kind the slot
     applies to;
   - for every parameter: `range` equals the platform range, and `defaultFor` is `undefined` for every kind.
   `platformCatalog()` returns this and the same object on a second call.
2. **The fixtures resolve.**
   - `minimal` offers exactly the two materials, the one handle, finish and front style, and only `wardrobe` among the
     furniture kinds. Every platform material is still known.
   - `joinery`: `kronospan-5981-bs` is known and not offered; `plinthHeight` has range 10–16 and `defaultFor('kitchen')`
     12, `defaultFor('wardrobe')` undefined.
   - `kitchen-studio`: the kitchen units and presets offered are the allowed ones.
3. **Refusals name their full path:**
   - a range wider than the platform's (`parameters.plinthHeight.max`);
   - a parameter without the business level (`parameters.fridgeSplit`);
   - an unknown collection (`collections.invented`);
   - an allow entry that matches nothing (`collections.materials.allow[0]`);
   - a default not offered (`collections.materials.defaults.fronts.kitchen`);
   - a retired id that is unknown;
   - markup in the studio name (`studio.name`);
   - a bad business id (`business`, once);
   - an own item that fails its field or `check` (test collection);
   - several of these together, all reported.
4. **Own items across collections** (test-only registry: a collection `a` with own items and a slot that accepts only
   some, and `b` whose own item has a choice field pointing at `a` and its slot):
   - `b` pointing at `b:biz:x`, an own item of `a`, resolves, **whichever order the registry lists them in**;
   - a platform item of `a` resolves;
   - an unknown id fails at `collections.b.own[0].<field>`;
   - an item `a`'s slot does not accept fails;
   - a bad own item in `a` gives one problem in `a`, not a second in `b`;
   - an unknown target collection, a self-reference and a cycle each throw, naming the collections;
   - the platform registry has no such references.
5. **Frozen** (decision 5): the catalog, its lists, a resolved parameter and its range, and the studio copy are
   frozen. A platform decor entry and the caller's profile object are not frozen after resolving.
6. **Lookups:**
   - `catalog.collection('materials').get(id)` returns the entry;
   - an unknown collection or parameter key throws;
   - `parameter(key)` answers for every registered parameter, including those without the business level.

New `tests/architecture/business-profile-migrations.test.ts`:
1. Every fixture passes through `migrateBusinessProfile` unchanged and still round-trips byte for byte.
2. `schemaVersion` 0, 2, `'1'`, 1.5 and a missing version are refused at `schemaVersion` with "unknown profile version".
3. With a test-only chain (current 2, one step from 1), a version-1 profile comes out at version 2, changed by the step.
   A chain with a gap throws.
4. **Renames (the plan's acceptance criterion).** With a test-only registry where a parameter, a collection and a slot
   each declare a former key, an older profile written with the former keys migrates, parses with
   `businessProfileSchema` over the same registries, and resolves **equal** to the profile written with the current
   keys.
5. A profile with both a former and a current key fails at the former key's path.
6. A former key equal to a current key or to another entry's former key throws in `parameterRegistry`,
   `collectionRegistry` and `defineCollection`.
7. The input object is unchanged after migrating.

Run, in proportion (CLAUDE.md "How we work"):
- `node --import tsx --test tests/architecture/resolve-catalog.test.ts tests/architecture/business-profile-migrations.test.ts tests/architecture/business-profile.test.ts tests/architecture/collections.test.ts tests/architecture/parameters.test.ts`
- `npm run typecheck:editor`, `npm run check:architecture`, `npm run check:boundaries`
- `npm run check` once at the end. The registry types change (`formerKeys`), and the codec path changes.

## Acceptance criteria

- [ ] Resolving `{ "schemaVersion": 1 }` equals the registries item for item and parameter for parameter;
      `platformCatalog()` is that, computed once.
- [ ] Each fixture resolves; `minimal` offers only what it allows and still knows every platform item.
- [ ] Widening, an unknown id, a default not offered, a bad business id and an own item that fails its checks each
      fail with a full path, all reported together.
- [ ] An own item can point at another collection's own item, whatever the registry order; a cycle or unknown target
      is a registry error.
- [ ] A test renames a parameter key, a collection key and a slot key; an older profile using the old keys migrates
      and resolves the same. Unknown versions are refused at `schemaVersion`.
- [ ] The catalog's own parts are frozen; registry objects and platform items are not; lookups by key and id work.
- [ ] Golden, baseline, buildability and the earlier registry tests pass without re-recording.

## Commits

Small commits in this order. Each must build, and its tests must pass:
1. `resolve-catalog.ts` and `platform-catalog.ts`, with their tests.
2. `formerKeys` on parameters, collections and slots, with the registry checks and their tests.
3. `business-profile-migrations.ts` and the codec wiring, with tests.
4. Docs, `CLAUDE.md` and the plan corrections.

Commit messages say what changed and why, in plain words.

## Not in this task

- No `installCatalog`, `activeCatalog`, `param()` change or stamping (B05). No reader of `decorCatalog`, `hardware`,
  handles or presets changes.
- No item id renames (they touch saved designs: register the first one when it happens, in both codecs).
- No splitting of what reaches the browser (D11; B36).
- No new parameters, collections, own items, `methods` or `features` sections.
- No admin (B42), no directory or business ids beyond the `business` option (B35, B37).

## When you finish

Report:
- what you built, file by file;
- which tests and checks you ran, with their results;
- anything you could not verify;
- every place where the code disagreed with this handoff, or where you had to choose differently, and why.
