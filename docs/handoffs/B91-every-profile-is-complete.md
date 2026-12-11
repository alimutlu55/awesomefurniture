# B91 handoff: Every profile is complete

## Context

The owner's decisions (2026-12-11, confirmed by the owner in the orchestrator's session), not to be reopened:
1. Every profile is complete: furnidraw's and every business's.
   - A profile states every setting: parameters (limit and default), collections (offer, slot defaults, own items,
     retirements), features (clients and staff) and methods.
   - Nothing is taken from code values by omission.
   - Registry values only describe what the app can build: the outer limits and the items that exist. They are never a
     studio's chosen value.
2. A new platform item is not offered automatically. It reaches a studio, furnidraw included, only when someone adds it
   to that studio's profile.
3. Nothing changes on furnidraw.com: the same offer, defaults, ranges, features and credits.
4. One task, one PR, with its commits in order. Configuration stays as files in the repo. The paid-feature payment
   choice is not part of B91.

Today an absent setting means "the platform's":
- an absent `allow` offers every platform item;
- an absent slot default takes the registry's default;
- an absent limit takes the registry's range;
- an absent feature choice takes the registry's `defaultFor`;
- an absent method default takes the family's default.

furnidraw's profile is only its studio block. B91 writes every setting into every profile and makes an absent setting
an error.

## Read first

Read in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`:
   - D3 (:110), "the stamp writes only business defaults";
   - B66 (:4023);
   - B86 (:4125);
   - B87 (:4245) and its As built;
   - B60's Deferred note (:356).
3. `docs/business-studios.md`: "The profile" (:21-68), "The catalog" (:80-105), "Limits" (:107-143), "The active
   catalog" (:165-230), "Stamping" (:232-260).
4. `docs/handoffs/B87-no-catalog-fallback.md`.
5. `tests/fixtures/businesses/README.md`.
6. The files in "What exists today".

## Branch

- Branch: `claude/biz-B91-every-profile-is-complete`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B87 done"` must print one
  line, and that commit must be an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B91 runs alone. When `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- **furnidraw.com.** Its resolved catalog must stay the same:
  - every collection's known items, offered items, labels and slot defaults;
  - every parameter limit;
  - every feature through `featureOn`;
  - methods and studio.
  Every new piece must also stay byte-identical: all 54 creation paths (17 `newDesigns`, 29 kitchen presets and 8
  piece presets).
- **Every fixture business** (joinery, kitchen-studio, minimal, closed) must resolve and stamp the same. The B91 rules
  below are chosen so that all four stay byte-identical. This was measured on all 46 kitchen and wardrobe creation
  paths; piece presets were not measured for the fixtures, and the gate covers them.
- **Golden tests pass unchanged.** Never re-record them.
- **Credits and the credit margin.** Features stay exactly as agreed (`businesses/directory.json` agrees all 16 for
  furnidraw).
- **Saved designs open as before.** Retired and declined items stay known. Only `offered` changes meaning.
- **B87 stands:**
  - resolving never installs anything and reads only `withRegistryItems` (`resolve-catalog.ts:61`,
    `registry-items.ts:40`);
  - the Worker never installs a catalog.
- **The schema stays `schemaVersion: 1`** (Decision 9).

## What exists today (traced at `9255a76d`, "Mark B87 done")

Profile and sections:
- There are 5 sections: studio, parameters, collections, features and methods (`profile-sections.ts:129-131`). Their
  registries are bundled at `profile-sections.ts:27-31`.
- `CURRENT_PROFILE_VERSION = 1` (`business-profile.ts:16`).
- `PROFILE_MIGRATIONS = []` (`business-profile-migrations.ts:13`). An unknown version throws "Missing business profile
  migration" (:43).
- Each section is `.optional()` in the codec (`business-profile-codec.ts:143`).
- An absent section is not checked (`resolve-catalog.ts:86`).
- `STUDIO_FIELDS` (`business-profile.ts:43-61`): `name` is required. title, logo, accent, lengthUnit, language,
  supportEmail and startingRoom are optional.
- The directory requires `studio.name` and an `agreement` (`scripts/business-directory.ts:150`).
- Only 4 profile files exist:
  - `businesses/furnidraw/profile.json`, which holds the studio only (name, title, supportEmail);
  - `tests/fixtures/businesses/{joinery,kitchen-studio,minimal}.json`. `closed` is suspended and uses `minimal.json`
    (`tests/fixtures/businesses/directory.json`).
- No stored profiles exist: B60 is deferred (`multi-tenant-tasks.md:356`).

Collections:
- There are 32 collections (`collections.ts`), with 594 platform items. materials has 425 of them. Every item's layer is
  `platform`.
- `CollectionChoice` keys: allow, own, defaults, retired, labels (`resolve-collection.ts:20-31`).
- An absent `allow` offers every platform-layer item (`resolve-collection.ts:310`).
- `allow` takes ids, `*` globs and `layer:` (`resolve-collection.ts:83-87`).
  - The matcher builds a new RegExp for every element it tests (`resolve-collection.ts:314-315`).
  - joinery uses a glob: `"egger-h3170-*"` (`joinery.json:144`).
- Slot defaults: a slot without a business default takes `slot.platformDefault(newDesign(kind), items)`. If that item
  is not offered, the problem is "the platform default X is not offered; choose one" (`resolve-collection.ts:357-379`).
- `hasBusinessDefault` records which defaults the business wrote (`resolve-collection.ts:66, 396`).
- `optional` slots are skipped when nothing is offered (`collection-registry.ts:41`, `resolve-collection.ts:368`).
- material-families: its `offered` has no reader. Its items are read by id:
  - through own materials' category (`material-collections.ts:71, 104`);
  - through own front styles (`front-style-items.ts:41`).
  Every other collection's `offered` is read somewhere.

Parameters:
- 195 parameters. 189 are business-level. 6 are piece-only: leftPanelThickness, rightPanelThickness,
  endPanelThickness, ventilationWidth, ventilationHeight, fridgeSplit.
- 11 are `readAtCreation`. 178 have `assign`.
- By group: base 2, kitchenUnits 4, fronts 6, worktop 2, carcass 3, backs 4, interior 5, stockSheet 4,
  fittingHeights 40, startingSizes 47, sizeLimits 72.
- An absent limit takes the registry's: `choice?.min ?? platform.min` (`parameters-section.ts:117`).
- An absent default is `undefined` (`parameters-section.ts:123`).
- 142 of the 178 assigns write their field even when given the value the piece already reads.
- Some parameters mean something different when stated than when left out:
  - The 5 stock-backed parameters carry `stock` (`board-parameters.ts:68, 155, 203`, `back-parameters.ts:25`,
    `kitchen-parameters.ts:160`). A stated default makes the part cut from its material's stock: joinery's
    `frontThickness` 1.8 writes `stockBacked: ['front']`, asserted by `stamp-joinery.test.ts:43-44`.
  - When unsaved, these read the piece's own choices:
    - `frontThicknessFallback` reads the front material (`front-values.ts:45-50`);
    - `shelfFallbackMm` reads the carcass (`board-values.ts:79-89`);
    - worktopThickness reads the worktop material (`kitchen-parameters.ts:184-193`);
    - endPanelDefaultThickness reads the carcass board (`kitchen-parameters.ts:136-146`).
  - `grilleSwitchedOn` reads only the saved vent grille size, never a fallback (`ventilation.ts:15-28`). joinery's
    stated 600 × 80 turns on auto-sizing; furnidraw's absent value leaves it off.

Features and methods:
- 16 features. An absent choice takes `entry.defaultFor` (`features-section.ts:151-152`).
- An absent `agreement` means every feature (`features-section.ts:133-134`).
- 1 method family: base, with the methods plinth and legs. Its defaults are plinth for wardrobe and legs for kitchen.
- An absent method default takes `familyDefault` when it is offered (`methods-section.ts:102-103`).
- The platform-default check is at `methods-section.ts:63-69`.

Stamp (D3):
- Collection slots are stamped only where `hasBusinessDefault` (`stamp-defaults.ts:113`).
- Methods go through `stampMethods`, only where `hasBusinessDefault` (`stamp-defaults.ts:139`,
  `methods-section.ts:112-118`).
- Then parameters are stamped in registry order, wherever `defaultFor` is defined (`stamp-defaults.ts:144-165`).
- `hasCarcassParam` and `hasDrawerParam` mean "a default is stated" (`stamp-defaults.ts:52-53`).
- Zone-slot and handle-finish assigns are idempotent (`material-collections.ts:18-22, 194`).

Platform catalog and tests:
- `platformCatalog()` resolves `{ schemaVersion: 1 }` (`platform-catalog.ts:12`).
  - It has no production `src` caller.
  - It is called in 229 test files and 40 scripts.
- `tests/helpers/install-platform.ts` and its `.cjs` twin install the same empty profile. 194 files import them.
- `furnidraw-entry.test.ts` asserts:
  - furnidraw's profile keys are only `schemaVersion` and `studio`;
  - furnidraw equals `platformCatalog()` per collection.
- Readers that still use code values when a setting is absent:
  - `starting-values.ts:37, 70, 96-97, 108` read `defaultFor(...) ??` with a registry value;
  - `catalog-checks.ts:60, 86, 116, 154, 322, 338` read `defaultFor`.
- Studio code values:
  - `DEFAULT_LENGTH_UNIT = 'cm'` (`length-units.ts:10`). `editor.ts:56` applies `studio.lengthUnit` only when it is
    set. `useFirstVisitLengthUnit` does nothing when the unit equals the current one (`length-unit-state.ts:22-26`).
  - `DEFAULT_STARTING_ROOM = 'bedroom'` (`studio-templates.ts:88`). It is used when `studio.startingRoom` is absent
    (`experience.ts:288`, `editor-mapper.ts:84`, `guest-work.ts:17`).
  - An absent accent keeps the stylesheet's `--acc`. A set accent adds a style to `<html>` (`business-page.ts:84`,
    `mount-editor.ts:90`).
  - `STARTING_KITCHEN_PRESET` (`piece-commands.ts:312`, `catalog-checks.ts:265`) has no profile setting yet
    (Decision 11 adds one).
- Each page embeds the raw profile text as `#fd-business` (`business-page.ts:38-46`). It is parsed at
  `business-entry.ts:44`.

Measured on a prototype complete furnidraw profile (the orchestrator's probe at `9255a76d`):
- Size: 47,476 bytes pretty (2,285 lines). Compact it is 29,423 bytes: 5,088 gzipped, 4,149 brotli.
- Lines by section: parameters 1,338, collections 861 (materials 439), features 66, methods 12.
- It passes the codec. It resolves with 0 differences from `platformCatalog()`.
- Resolve time:
  - empty profile: 4.6 ms;
  - complete profile: 135 ms, plus 23 ms to parse.
  - Collections take 94 ms of that, all from the per-element RegExp over materials' 425 × 425 ids. Without `allow`
    lists they take 3.7 ms.
  - Parameters, features and methods take 30 ms. With `newDesigns` memoised per resolve they take 10.7 ms.
- Today's fixture resolves: joinery 10.7 ms, kitchen-studio 3.3 ms, minimal 2.9 ms.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **What counts.**
   - **Collections:** 31 of 32 count, with 586 platform items.
     - Exempt: `material-families`. It has no offer: nothing reads its `offered`. Its items are categories that other
       items point at by id.
     - `furniture-kinds` counts. kitchen-studio and minimal narrow it.
     - The single-item hardware collections count:
       - kitchen-studio states `lift-fittings allow []`;
       - 10 of the 11 take own items;
       - offering a new hinge type is exactly what Decision 2 governs.
   - **Parameters:** all 189 business-level parameters count. The 6 piece-only parameters are exempt: a business cannot
     set them.
   - **Features:** all 16 count.
   - **Methods:** every family counts (1 today).
   - **Studio:**
     - `name`, `lengthUnit` and `startingRoom` become required. Absent ones take code values today.
     - furnidraw states `cm` and `bedroom`, which change nothing.
     - `title`, `logo`, `language` and `supportEmail` stay optional. Absent means: the name, the letter icon, the
       visitor's language, no address. None is a code value.
     - `accent` becomes required: a colour, or `null` for the app's own colours. `null` adds no style, exactly as an
       absent accent does today (`business-page.ts:84`, `mount-editor.ts:90`). furnidraw states `null`, so no page
       changes.
   - **The agreement** stays the record's (`directory.json`). Its "absent means every feature" path is not used by any
     directory business; leave it.
2. **Shape of a complete profile.** It stays readable and is diff-friendly, one setting per line.
   - `collections.<key>`:
     - `allow` and a new `declined` list each hold exact platform ids.
     - Together they hold every platform id of the collection, each exactly once.
     - Globs and `layer:` are refused. They would offer a new item unasked, and they cost the 90 ms.
     - `defaults.<slot>.<kind>` is required for every registered kind whose new piece has an item in that slot
       (`platformDefault` is defined). For an `optional` slot, it is required only where the business offers an item
       the slot accepts.
     - `own`, `retired` and `labels` stay optional. They add to the platform; leaving them out takes nothing from code.
   - `parameters.<key>`:
     - a limit: `min` and `max`, or `values`;
     - `defaults.<kind>` for every kind the parameter applies to, with any of the kind's methods. That is 203 per-kind
       defaults today (202, plus `plinthSetback.wardrobe`, which applies only with legs).
   - `features.<key>`: `clients` and `staff`, both stated.
   - `methods.<family>`:
     - `allow` and `declined` hold every method of the family, each once;
     - `defaults.<kind>` for every kind the family applies to.
   - Example:

     ```json
     "hinges": { "allow": ["standard", "wide-angle"], "declined": ["push-open"], "defaults": { "hinge": { "wardrobe": "standard" } } },
     "frontThickness": { "min": 1.6, "max": 2.5, "defaults": { "wardrobe": "unsaved", "kitchen": "unsaved" } }
     ```
3. **"unsaved" is a stated default, not an absence.**
   - Nine parameter entries gain an `unsaved` field. It describes, as data, what a piece reads when it saves no value:
     - the 5 stock-backed parameters: frontThickness, carcassThickness, shelfThickness, drawerThickness, backThickness;
     - worktopThickness and endPanelDefaultThickness;
     - ventGrilleWidth and ventGrilleHeight.
   - For those nine, a profile may state the default `"unsaved"`: new pieces save nothing and follow their own
     material, carcass or grille rule.
   - furnidraw, kitchen-studio and minimal state `"unsaved"` where they state nothing today. joinery keeps its numbers.
   - Why: in these nine, stated and absent behave differently today.
     - A stated thickness makes the part stock-backed.
     - A stated grille size turns on auto-sizing.
     - A complete profile without this marker cannot express furnidraw's behaviour.
   - Measured with this marker:
     - every fixture's unstated non-`unsaved` parameter stamps exactly the registry's start value (0 differences in
       joinery, kitchen-studio and minimal);
     - so the fill is simple: "the registry profile overlaid with the business's own choices".
   - Without the marker, filling from registry values is wrong:
     - kitchen-studio's wardrobe fronts read 1.8 (registry 1.6);
     - kitchen-studio's worktop reads 3.8 (registry 4);
     - joinery's wardrobe shelves and drawers read 19 (registry 18).
   - A new guard rule: a reader that uses a parameter's saved field without its fallback (`savedField(` outside a
     parameter definition) must belong to an entry with `unsaved`. Today the only such readers are `ventilation.ts:15`
     and `kitchen-parameters.ts:127`.
4. **The stamp writes only what differs.** D3 is reworded: "the stamp writes a stated default only where the piece
   would not already read it."
   - Collection slots: drop `hasBusinessDefault`. Stamp every stated slot. The assigns are idempotent, so this was
     measured at 0 changes.
   - Methods: write a stated method only when it differs from the method the piece reads.
   - Parameters:
     - `"unsaved"` writes nothing.
     - A stated number on an entry with `unsaved` is always written, as today, with its stock role.
     - Any other stated number is skipped when it equals `entry.saved(design) ?? entry.fallback(design)` at that
       point.
   - `hasCarcassParam` and `hasDrawerParam` keep their meaning, "a number is stated".
   - Measured, saved-file differences against today:
     - furnidraw, all 54 paths: 0;
     - joinery, kitchen-studio and minimal, 46 paths each: 0.
   - Measured alternatives, both rejected:
     - Skip anything equal to the current read, with no `unsaved` marker: joinery loses its front stock role and its
       grille size. 44 differences; `stamp-joinery.test.ts:44, 93`, `parameter-fronts-catalog.test.ts:61` and
       `end-panels-vent-grille-joinery.test.ts:30` fail.
     - Skip anything equal to the registry's new piece: minimal gets 18 extra writes, kitchen-studio 51 and joinery 62.
5. **Absent is an error, everywhere.**
   - One module, `src/domain/catalog/profile-completeness.ts`, exports `profileGaps(profile, registries)`. It returns
     every missing setting and every platform id in neither `allow` nor `declined`.
   - The codec check (`business-profile-codec.ts:139`) and `resolveCatalog` run it. Absence is no longer a separate
     path.
   - Messages name the new item and both fixes, for example: `collections.hinges: "soft-close" is a new platform item;
     add it to allow or declined`.
   - Remove these fallbacks:
     - `allow === undefined` (`resolve-collection.ts:310`);
     - the platform slot-default fill (`resolve-collection.ts:357-379`), along with its "choose one" message;
     - `?? platform.min` and `?? platform.max` (`parameters-section.ts:117`);
     - `?? entry.defaultFor` (`features-section.ts:151-152`);
     - `familyDefault` in `defaultFor` (`methods-section.ts:102-103`) and the check at :63-69;
     - `hasBusinessDefault` (`resolve-collection.ts:66, 396`, `methods-section.ts:23, 105`).
   - Sections become required in the codec and in resolve. `studio` is required only for directory businesses.
6. **One registry profile, used where `platformCatalog()` resolves today.**
   - New `src/domain/catalog/registry-profile.ts` exports `registryProfile(registries)`, which builds a complete
     profile from the registries:
     - every item in `allow` and none declined;
     - each slot's `platformDefault`;
     - each parameter's platform range and the start value of the kind's new piece;
     - `"unsaved"` for the nine;
     - each feature's `defaultFor`;
     - each family's methods and defaults.
   - It runs inside `withRegistryItems`.
   - `platformCatalog()` and `install-platform` resolve it. Then the 229 + 194 callers need no edit.
   - It is the tests' standard. It is never a studio's profile: `business-code.mjs` limits its importers to
     `platform-catalog.ts`, the test helpers and `scripts/`.
   - The tests' standard starts from the registries, not from `businesses/furnidraw/profile.json`, for three reasons:
     - `src` may not read `businesses/` (B86);
     - it equals `platformCatalog()` by construction;
     - a test of a new item sees it without editing furnidraw.
7. **A generator script, `scripts/business-profile.ts`** (`npm run profile -- <mode>`). Every write it makes is a
   reviewed diff in a repo file.
   - `fill <file>` is one-time. It writes the registry profile overlaid with the file's own choices:
     - globs are expanded;
     - `declined` is the complement of `allow`;
     - slot defaults are dropped where not offered (optional slots only);
     - features follow `requires`: a feature whose required feature is off is written `false`.
     The "absent is an error" commit removes this mode.
   - `new <id> --name <name> --agreement <keys>` copies furnidraw's profile without its studio identity. It sets every
     feature outside the agreement to `{ clients: false, staff: false }` and cascades `requires`.
   - `gaps` lists every profile's gaps (Decision 5).
   - `decline <collection> <id> [--into <business>|--all]` and `adopt <setting> --into <business>` write one new item
     or setting into a profile, from the registry's values. This is how a developer lands a new item: it is stated in
     each file, never taken by omission.
8. **Tests.**
   - New `tests/helpers/complete-profile.ts` exports `completeProfile(changes)`: `registryProfile` overlaid with
     `changes`, with the same rules as `fill`. It runs inside `withRegistryItems`.
   - Inline partial profiles in tests become `completeProfile({...})`. The change is mechanical.
   - Measured: about 191 sites in 69 files. Counting the tests derived from fixtures and the section-resolver tests,
     83 files are affected: 82 test files and helpers, plus `scripts/check-business-build.mjs:88-89`.
   - Rewrite the tests that assert absence semantics:
     - `hasBusinessDefault` (1 file);
     - `defaultFor(...)` being `undefined` (6 lines);
     - "choose one" or "needs a default" messages (13 lines in 7 files);
     - glob and layer tests (`collections.test.ts:244-253`, `business-material-limits-palette.test.ts:29`,
       `business-material-limits.test.ts:44`, `saved-stocks-joinery.test.ts:50`), which assert the refusal instead.
   - `furnidraw-entry.test.ts` asserts the resolved equality (the gate) instead of "studio keys only".
   - Watch B87:
     - `registryProfile` builds inside `withRegistryItems`, like `resolveCatalog`;
     - `registryItems` stays the only item source while resolving;
     - nothing installs.
9. **Keep `schemaVersion: 1`.**
   - No stored profiles exist (B60 is deferred).
   - The PR rewrites all 4 files.
   - A bump needs a migration (`business-profile-migrations.ts:13`). Such a migration could only fill values in from
     code, which Decision 1 forbids, or pass the file through unchanged.
   - Record in `docs/business-studios.md` that version 1 means complete.
10. **Performance.**
    - `allow` and `declined` are matched as a `Set` of exact ids.
    - `newDesigns()` is memoised per resolve, for slot defaults and parameter starts.
    - Budget: parse plus resolve of furnidraw's complete profile at most 40 ms in Node. Estimated about 15 ms from the
      probe.
    - The page weight grows by about 5 KB gzipped per page (`#fd-business`). Accept it. Record it in the PR.
11. **What still reads registry values afterwards.** All of these describe what a piece is when it saves nothing,
    never a studio's choice:
    - each parameter's `fallback` and platform range, as the outer limit (`rangeForParameter`);
    - `familyDefault`, through `withEachMethod`, for pieces saved before methods existed;
    - slot `platformDefault`, used only by `registryProfile`.
    Two code values remain, and one of them becomes a setting:
    - `STARTING_KITCHEN_PRESET` (`piece-commands.ts:312`, `catalog-checks.ts:265`) is a studio's choice. It becomes a
      slot of the kitchen-presets collection, `starting` for the kitchen kind, whose `platformDefault` is today's
      constant. Decision 2 then requires it like any slot default, and it must be offered. The kitchen start and the
      catalog check read the catalog's default. If the slot shape does not fit, put the setting in the collections
      section another way and say why in the PR; never as a code constant.
    - `DEFAULT_LENGTH_UNIT` stays. It is the visitor's own saved preference before any studio unit applies, not a
      studio's choice; a studio's unit is `studio.lengthUnit`, now required.
    The `defaultFor(...) ??` registry arms in `starting-values.ts` and `catalog-checks.ts` become unreachable for a
    complete profile. Keep them: `catalog-checks` serves test registries. Note them in the As built.

## Ordered commits

1. **Equality gate.**
   - New `tests/architecture/resolved-catalogs.test.ts`. Its fixtures are
     `tests/fixtures/resolved-catalogs/{platform,furnidraw,joinery,kitchen-studio,minimal}.json`. closed shares
     minimal's profile.
   - Each fixture records:
     - known items (id, label, layer), offered, retired and slot defaults;
     - parameter limits and each kind's effective start;
     - features through `featureOn`;
     - methods offered and `defaultFor`;
     - studio;
     - each of the 54 creation paths' stamped piece, as leaf values.
   - Each source is recorded in its own child process, with that business installed.
   - Re-record only with `UPDATE_GOLDEN=1`. No commit after this one may change these fixtures.
2. **The stamp writes only what differs.**
   - Add the `unsaved` field to the nine entries, and the skip rule for the others (Decision 4).
   - Make methods skip-equal.
   - Remove `hasBusinessDefault` from the stamp only.
   - The gate stays green.
3. **Exact ids.**
   - Make `allow` a `Set` match.
   - Refuse globs and `layer:`.
   - Expand joinery's glob in `joinery.json`.
   - Rewrite the glob tests.
   - The gate stays green.
4. **Memoise new designs per resolve.** No behaviour change.
5. **Complete profiles, same answers.**
   - Add `declined` and `"unsaved"` to the codec and the resolvers.
   - Add `registry-profile.ts` and the generator's `fill`.
   - Rewrite the 4 profiles with `fill`.
   - `platformCatalog()` and `install-platform` resolve `registryProfile`.
   - Add the kitchen-presets `starting` slot (Decision 11); every profile states today's preset.
   - Add the `business-code.mjs` importer rule.
   - The gate stays green.
6. **Absent is an error.**
   - Add `profile-completeness.ts`.
   - Remove the fallbacks (Decision 5).
   - Add the `completeProfile` helper and the about 83 test edits.
   - Make the `studio` fields required for directory businesses, `accent` included (`null` allowed).
   - Remove `fill`.
7. **Loud on new items.**
   - `buildBusinessDirectory` (`scripts/business-directory.ts:397`) lists every business's gaps before it throws. Today
     it throws on the first.
   - Add the generator's `new`, `gaps`, `decline` and `adopt` modes.
   - Add the `savedField` guard (Decision 3).
   - New `profile-completeness.test.ts`: adding a fake item or parameter to a test registry fails with the item named;
     `decline` and `adopt` fix it.
8. **Docs.**
   - `CLAUDE.md` rows. Each says "and add it to every profile (`npm run profile -- adopt|decline`)":
     - hardware;
     - fitting kind;
     - storage presets;
     - furniture categories and rooms;
     - furnitureOffer;
     - kitchen units and presets;
     - parameter;
     - method;
     - collection;
     - sketch templates;
     - size kinds.
   - `docs/adding-hardware.md`, `adding-a-fitting.md`, `adding-a-parameter.md` (including when an entry takes
     `unsaved`), `adding-a-construction-method.md` and `adding-a-collection.md`.
   - `docs/business-studios.md`: the profile, the catalog, the active catalog, stamping (the new D3 wording) and
     features.
   - `tests/fixtures/businesses/README.md`.
   - The plan's B91 As built.

## Acceptance criteria

- [ ] The gate (`resolved-catalogs.test.ts`) passes unchanged from commit 1 to the end, for platform, furnidraw,
  joinery, kitchen-studio and minimal, all 54 creation paths each.
- [ ] Golden tests pass unchanged.
- [ ] Removing any one setting from `businesses/furnidraw/profile.json` fails the codec and the directory build with
  that setting's path. Checked for:
  - a collection's `declined`;
  - a slot default;
  - a parameter's `max`;
  - a parameter's default for one kind;
  - a feature's `staff`;
  - a method default;
  - the kitchen-presets `starting` default;
  - `studio.startingRoom` and `studio.accent`.
- [ ] Adding a platform item to a test registry fails every profile with `"<id>" is a new platform item; add it to
  allow or declined`. The directory build lists every business's gaps at once.
- [ ] After `npm run profile -- decline <collection> <id> --all`, nothing is offered differently. After
  `adopt ... --into furnidraw`, only furnidraw offers it.
- [ ] An `allow` entry with `*` or `layer:` is refused.
- [ ] Every profile in the repo passes `npm run profile -- gaps` with no gaps.
- [ ] `platformCatalog()` equals the resolve of `registryProfile`. `furnidraw-entry.test.ts` asserts furnidraw equals
  the gate's furnidraw fixture.
- [ ] No source under `src/` other than `platform-catalog.ts` imports `registry-profile.ts` (the `business-code.mjs`
  rule).
- [ ] The guard reports a new `savedField(` reader on an entry without `unsaved`, and reports nothing on the branch.
- [ ] Parse plus resolve of furnidraw's profile takes at most 40 ms in Node (`resolved-catalogs.test.ts` times it, best
  of 5).
- [ ] `catalog-boundary`, `check:architecture` and `check:boundaries` stay green. The architecture baseline is not
  raised.

## Tests to run

`node --import tsx --test` on:
- `resolved-catalogs.test.ts` (new), `profile-completeness.test.ts` (new), `golden.test.ts`;
- `furnidraw-entry.test.ts`, `collections.test.ts`, `stamp-joinery.test.ts`, `parameter-fronts-catalog.test.ts`;
- `end-panels-vent-grille-joinery.test.ts`, `business-material-limits.test.ts`,
  `business-material-limits-palette.test.ts`, `saved-stocks-joinery.test.ts`, `configurability.test.ts`.

Then:
- `npm run check:architecture`, `npm run check:boundaries`, `npm run typecheck`, `npm run typecheck:editor`;
- `node scripts/check-business-build.mjs`.

This change is broad. It touches the profile codec, every resolver, the stamp, every profile file and about 83 test
files. Run the whole `npm run check` before you open the PR, and say in the PR what it printed.

## Size and risks

- **Size:** this is an L task at its top end. One PR is feasible because:
  - most of the diff is generated: 4 profiles, about 2,000-2,500 lines each, joinery's with 421 declined ids;
  - the about 83 test edits are mechanical, as B87's 192 were.
  To keep it to one PR:
  - do not require the agreement in profiles (the directory record already requires it);
  - do not clean up the unreachable `??` arms; list them in the As built.
- **Risks:**
  - **The stamp.** The `unsaved` and stock-role rule is where saved files could drift. The gate and the measured
    0-difference result guard it. A new entry whose reader uses the saved field alone needs `unsaved`; the guard
    catches the known pattern only.
  - **Derived values.** A business that changes a material while stating a fixed thickness now sees the thickness
    held, as joinery does today. `"unsaved"` is how it says "follow the material". The docs must say this plainly.
  - **Page weight and startup.** About 5 KB gzipped on every page, plus about 15 ms of resolve, if the performance
    commits land. Without commits 3 and 4 it is 135 ms.
  - **Test churn.** About 83 files. A missed partial profile fails loudly, which is intended.
  - **Developer friction.** Every new hinge, decor or parameter now needs a line in each profile. The generator's
    `decline` and `adopt` modes and the directory's full gap list are what keep this workable.
