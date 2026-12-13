# Business studios

FurniDraw will serve many woodwork businesses from one app. A **business profile** is the configuration one business
enters for its studio settings, construction numbers and libraries. It will also hold the studio’s construction
methods and feature choices as those registries arrive. Everything that differs between businesses is configuration, never code written for one
business. The full plan is [multi-tenant-tasks.md](multi-tenant-tasks.md); the background is
[multi-tenant-investigation.md](multi-tenant-investigation.md).

## The five frameworks

The profile follows the registries and field descriptors in code. The admin will draw its forms from those same sources.

| What differs between businesses | Framework | Built |
|---|---|---|
| A number: board, back, front and shelf thickness, plinth or leg height, setbacks, reveals, rail drop, worktop thickness, unit sizes, size limits | **Parameter registry** (`src/domain/construction/`, [adding-a-parameter.md](adding-a-parameter.md)) | B01 (the ten kitchen settings and the two board stocks; more in B08–B17) |
| A library: materials, finishes, hardware, handles, interior fittings, unit types, presets, furniture kinds | **Collection registry** (`src/domain/catalog/`, [adding-a-collection.md](adding-a-collection.md)) | B02 (fifteen libraries registered; B24 adds wardrobe shapes, B23 ready-made sketches; own items and the other hardware in B19–B24, B63) |
| A way of building: joint method, back fixing, base, edge banding, drawer system, carcass layout | **Method registry** (`src/domain/construction/`, [adding-a-construction-method.md](adding-a-construction-method.md)) | B26 (the kit, no family yet; B28 base, B58 joints and backs) |
| A feature: Auto design, Sketch, Make and assembly, technical drawings, AI images, Studio rooms, the Design check | **Feature registry** | Not yet (B45; the server in B38) |
| Who the studio is: name, logo, accent colour, default units, language, support email | **Profile `studio` section** | B03, B35 |

## The profile

**Every profile is complete (B91).** A version 1 profile states every setting its sections cover: each business-level
parameter's limit and its default for every kind it applies to, each collection's offer (every platform item in `allow`
or `declined`, by exact id) and the slot defaults a new piece needs, each feature for `clients` and `staff`, and each
method family's `allow`, `declined` and defaults. Nothing is taken from code by omission: registry values only describe
what the app can build (the outer limits and the items that exist), and an absent setting is refused at its path by the
codec, `resolveCatalog` and the directory build (`profileGaps`, `catalog/profile-completeness.ts`). A new platform item
therefore reaches a studio, furnidraw included, only when someone adds it to that studio's profile. Version 1 means
complete: there were no stored profiles to migrate (B60 is deferred), and a migration could only fill values in from code.
The directory supplies the business identity and the namespace for its own items, so a profile can be copied to
another business. Features (B45) and construction methods (B26) have their own sections, `features` and `methods`.

Profiles are files in the repo, written and updated by the generator (`scripts/business-profile.ts`), each write a
reviewed diff:
- `npm run profile -- gaps` lists what any profile in the directories leaves out;
- `npm run profile -- decline <collection> <id> (--into <business> | --all)` states a new platform item declined;
- `npm run profile -- adopt <setting> (--into <business> | --all)` offers an item (`collections.<key>.<id>`,
  `methods.<family>.<method>`) or writes any other setting from the registries' own profile (`parameters.<key>`,
  `parameters.<key>.defaults.<kind>`, `features.<key>`, `collections.<key>.defaults.<slot>.<kind>`, a whole collection);
- `npm run profile -- new <id> --name <name> --agreement <keys>` starts a business from furnidraw's profile without its
  studio identity, every feature outside the agreement (and what requires one) off.

The registries' own complete profile (`registryProfile`, `catalog/registry-profile.ts`) is the tests' and scripts'
standard, which `platformCatalog()` resolves: never a studio's (`business-code.mjs` keeps it out of `src/` but for
`platform-catalog.ts`). Tests write theirs with `completeProfile(changes)` (`tests/helpers/complete-profile.ts`): the
registries' profile overlaid with what a test changes.

| Section | Source and choices |
|---|---|
| `studio` | `STUDIO_FIELDS` in `src/domain/catalog/business-profile.ts`. Required for a business served by address (the directory refuses one without). It states a name, a length unit, an accent and a starting room (B91); the accent and the starting room take `null` for none (the app's own colours; no starting room), which the resolved studio leaves out, so readers see what they saw before. The logo, the title, the language and the support email are optional: absent means the name, the letter icon, the visitor's language, no address, none of them a code value. The logo is an `asset:` reference. Choices come from `LENGTH_UNITS` and `APP_LANGUAGES`. |
| `studio.title` | Optional (B66): the page title, up to 80 characters. Without it the page title is the studio's name. The editor sets it for every studio (`setDocumentTitle(studio.title ?? studio.name)`), and `language.ts` translates it: FurniDraw's title is one of the app's messages, so it follows the visitor's language; a business's title or name is not a message and shows as written. |
| `studio.startingRoom` | Optional (B81): a built-in room (`STUDIO_TEMPLATES`, its ids read by the field's choices, so the codec refuses any other at `studio.startingRoom`). A session with nothing in it starts in that room, its first piece against the room's wardrobe wall (placed as `placeStudio` places a room; a business that offers no category of its first kind's own but storage pieces of that kind starts with the first of them, `furnitureOffer(...).firstPreset`), and Reset, an empty project and starter links start in it (`startingScene(room)`). An untouched starting room, and the session's own untouched start in it (`untouchedStart`, compared by `isUntouchedStart` without the ids a saved design is given), is no work for the welcome's fresh check and `hasDesignWork`. It is passed down as a value (`StudioSettings`, `appStudio()`): domain and application never read the profile. `null`, sessions start as on the platform: a wardrobe with no room, a kitchen in the bedroom (stating `bedroom` is not the same: it places a wardrobe's room). Not a collection: no piece takes a room. A room's sizes are not parameters (parameters apply to pieces); a client sizes the room in Studio. |
| `parameters` | Every parameter with the `business` level in `PARAMETERS`. A workshop standard has one limit, a range (`min`, `max`) or a list of allowed values (`values`, rising, each once; never both; B69), and a default for every kind it applies to: a number, or `"unsaved"` on an entry whose unsaved piece follows a rule of its own (`Parameter.unsaved`: the stock-backed thicknesses, the worktop thickness, the end panel thickness and the vent grille sizes; new pieces then save nothing and follow their material, carcass or grille rule). Values use the parameter's registered unit and must fit its platform range and step. |
| `collections` | Every entry in `COLLECTIONS`. Each uses `CollectionChoice`: `allow` and `declined` (exact platform ids, together every platform item once; a glob or a `layer:` is refused), own item values, defaults by slot and kind (every kind whose new piece has an item in the slot; an optional slot's only where the business offers an item it accepts; the kitchen's `starting` preset among them), and retired IDs. A collection with no offer (`material-families`) states none. |
| `methods` | Every family in `METHODS` (B26). Each takes `allow` and `declined` (every method of the family once) and a default for every kind the family applies to. See [Construction methods](#construction-methods). |

**The parameters a business fills in (B56).** Each parameter sits in one group of `PARAMETER_GROUPS`
(`construction/parameter-groups.ts`: carcass boards, backs and setbacks, plinth, fronts, interior, kitchen units, worktop,
stock sheet, fitting heights, starting sizes, size limits; a form shows them by `order`), has a label no other parameter
uses and one sentence of help. Its `measure` says how its value is shown: a board stock thickness (`carcassThickness`,
`shelfThickness`, `drawerThickness`, `backThickness`, and `endPanelDefaultThickness`, which is not yet checked against its
material's stocks) stays in whole millimetres in every length unit (D4); every other value is a length in the studio's `lengthUnit`. `presentation/editor/parameter-display.ts`
converts a value for display and back, rounded to the parameter's step; the profile keeps each value in the parameter's
registered unit, so groups, labels, help and measure are never saved.

`business-profile-codec.ts` limits JSON to 2 MB in UTF-8. It migrates the input to the current version and keys,
then checks the shape and field values. Problems carry their field paths. B35 uses the studio settings when opening
the editor. B42 uses the field descriptors to build the admin form.

An excerpt (a complete profile is about 2,300 lines, one setting per line):

```json
{
  "schemaVersion": 1,
  "studio": {
    "name": "Atelier du Bois",
    "accent": null,
    "lengthUnit": "mm",
    "language": "fr",
    "startingRoom": null
  },
  "parameters": {
    "plinthHeight": { "min": 10, "max": 16, "defaults": { "wardrobe": 8, "kitchen": 12 } },
    "frontThickness": { "min": 1.6, "max": 2.5, "defaults": { "wardrobe": "unsaved", "kitchen": "unsaved" } }
  },
  "collections": {
    "hinges": { "allow": ["standard", "wide-angle"], "declined": ["push-open"], "defaults": { "hinge": { "wardrobe": "standard" } } }
  }
}
```

[The three sample profiles](../tests/fixtures/businesses/README.md) cover business settings and collection selections.

## Adding a section

Add one entry in `src/domain/catalog/profile-sections.ts` and its shape schema in
`PROFILE_SECTION_SCHEMAS` in `business-profile-codec.ts`. The entry supplies `check`, `resolve` and optional
`renames`. Use paths relative to the section. The codec, catalog and migration runner walk the registry, and
`BusinessProfile` and `Catalog` derive their section types from it. Keep section keys permanent.

Return a plain Zod schema when the section can be checked as one choice, as `studio` does. For a section containing
independent keyed choices, return `{ checkedEntries: schema }` and attach the supplied check to each entry with
`checkEntry`, as `parameters` and `collections` do. This keeps errors in one entry visible when another entry is malformed.

## The catalog

`resolveCatalog(profile, { business })` resolves a profile against the registries. It returns a catalog or problems
at full paths such as `collections.materials.defaults.fronts.kitchen`. The profile must use the current schema version.

- `catalog.collections.get(key).known` includes platform and supplier items and the business's own items, including
  retired items. Saved designs can still find them with `get(id)`. `offered` contains what clients can pick.
- `defaultFor(slot, kind)` gives the offered item a new piece starts with, as the profile states it (B91: never the
  platform's by omission).
- An own item's choice field may reference another collection. That collection resolves first. Lookups use known
  items, including retired ones, and enforce the target slot's acceptance rule when the field names a slot.
- `catalog.parameters.get(key)` gives a parameter's chosen `limit` and its buildable `limitFor(design)`, each a
  `ParameterLimit` (`construction/parameter-limit.ts`): a range (`min`, `max`, the platform's `step`) or a list
  (`values`). For business-level parameters, a profile may narrow either bound, or list the values it allows, and set
  per-kind defaults. `defaultFor(kind)` returns the number a new piece is stamped with, and `undefined` for `"unsaved"`
  (the piece uses the parameter's fallback); `stated(kind)` gives what the profile says. A limit that leaves out what a
  new piece of a kind starts at (8 cm plinth, 18 mm board) must give a number in it for every kind the parameter applies
  to (`"unsaved"` is no number), or a new piece of that kind would start outside the studio's own limit
  (`checkParameterChoice`).
  A list's defaults must be among its values; a value read at creation takes a range only.
- `limitFor(design)` cuts a range to the piece's own range (its entry's rule and hardware) and keeps the listed values
  inside it, naming the hardware at an end that removed one. With no choice it is `parameterRange` with `kind` and
  `step`. `allows`, `limitValues` (a list's values, or a range's steps) and `limitText` ("10–16 cm", "1.8 or 2.5 cm")
  read either form.
- `platformCatalog()` resolves the registries' own complete profile (`registryProfile`) on first use and caches it under the public business ID `PUBLIC_BUSINESS` (`furnidraw`).

The catalog freezes its studio copy, resolved parameter ranges and defaults, collection wrappers and lists, and the
entries in those lists. Registry objects, platform items and the caller's profile retain their original mutability.

## Limits bind clients' edits

A business's limit binds every edit, not only the stamp of a new piece (B69). `ParameterLimits`
(`catalog/parameter-limits-port.ts`, built by `parameterLimits(catalog)` and carried on `CatalogPort` as `limits`)
answers `limitFor(key, design)` and `refusal(key, design, value)`: first the piece (no buildable value, or a value it
cannot be built with: "Choose 1.8–2.6 cm here: anything else cannot be built with …"), then the business ("Atelier du
Bois: Plinth height is 10–16 cm here."). Who asks it:
- the kitchen unit's construction command (`setKitchenConstruction`), through its `CatalogPort`;
- the Make commands (carcass, shelf and drawer thickness), `createMakeCommands(getScene, { checkpoint, limits, report })`;
- the reveal: `setFrontReveal` and the door-style picker (`frontRevealChoices`, `gapChoices`), through the required
  `DesignCommandOptions.limits`; the picker still shows a saved reveal the business no longer allows;
- the stamp (`limitFor` and `allows`), the spec (`SpecOffer.limits`: a `fronts.reveal` the business does not allow is
  refused at `wardrobes[i].fronts.reveal`) and the agent guide (it lists the business's reveals);
- choosing a material (B77): a stock-backed board takes its thickness from the material (D4), so the Finish panel
  (`setDecor`, `setOwnDecor`, the scene's `setCabinetFinish`, all through `resolveCabinetBoardDecor`), a designer
  palette (`applyDesignerPalette`, asked once on its whole result) and adding a drawer (`resolveDrawerStockForFitting`,
  whose drawer sibling can be 18 mm) ask `stockLimitRefusal` (`application/commands/stock-limits.ts`). It compares the
  piece before and after the choice and asks `refusal` for each parameter with a material `stock` role whose value
  changed, unless the role's material is glass, which keeps its own thickness (`cutFromBoardStock`,
  `make/stock-role-material.ts`). A palette writes the front thickness its stock selection cut the fronts at. Only the business's refusal counts ("Bench and Board: Front thickness is 1.8–2.2 cm here."): a thickness the
  piece cannot be built with stays the stock selection's to refuse, with its own messages, so the public app takes every
  material it took before. A refinish that keeps every thickness is never refused, so a piece saved outside the limit
  still takes a new finish.

A saved value outside the limit opens and stays (D3); only an edit must land inside. A listed thickness of a stock-backed
parameter must be a stock an offered material comes in for its zone (`listedStocksAreOffered` in `catalog-checks.ts`,
D4); a range is not checked.

The editor's fields offer the limit, so a client never picks a value the command refuses (B76). One pure helper,
`fieldChoices(limit, saved)` (`construction/field-choices.ts`), says what a field offers: a range keeps today's number
field and slider with the limit's ends (the "Limited by …" title and the disabled state as before; a saved value outside
it shows in the number field and the slider sits at its nearest end); a list is a row of `door-hang-seg` buttons, one per
value, the piece's own marked chosen, with a saved value the list leaves out shown among them in order (D3). The kitchen
unit's construction fields (`kitchen-construction-fields.ts`, `bindKitchenConstruction` takes `limits`) label the buttons
in the studio's length unit; the wardrobe's carcass and shelf thickness fields (`wardrobe-shelf-thickness.ts`) label
them "<n> mm" and ask `limits.refusal` before the Make command (`commitPanelThickness`), so a refused thickness is said
once, in the port's words; "Enter a whole number…" stays for a value that is not a whole millimetre.

## Limits from the hardware

A piece's parameter range is the intersection of its platform range, its own `range` rule and the thicknesses
allowed by its hardware. The parameter's `boards` lists the board roles it sizes. Any entry in `pieceHardware(design)`
whose `mountsOn` overlaps those roles contributes its `boardThicknessMm`, converted to the parameter's unit.
`parameterRange` gives the hardware key for each narrowed bound in `limitedBy`. When the minimum exceeds the
maximum, the piece has no buildable value and the editor disables the field. Glass fronts use their own fittings.
Since B48 the records are those of the variants the piece uses (`pieceHardwareLimits`: one per entry from
`pieceVariant`, hinges by their rule table), so an own product with a board range narrows the range and names itself.

A business's `limitFor(design)` intersects its choice with the same piece range. The profile may offer a wider
range than a particular piece can build. Resolution refuses a default outside the hardware range of the furniture
kind's new design and gives the full setting path, value and limiting entry. Stamping checks the actual new design
after materials have been applied, so a preset with tighter limits can skip a default approved for its kind.

Saved values still use the platform range. The editor displays the saved thickness, with buildable limits for
edits. Manufacturing checks actual board thicknesses and reports a critical finding when a board is outside the
range of its hardware. The finding identifies the board, limiting entry and supported thickness. The existing
hinged-leaf thickness finding keeps its identifier and wording.

## The active catalog

`installCatalog({ business, profile })` takes the caller's parsed and migrated profile. Resolution errors include the
problem paths. A runtime keeps its first successful installation. Repeating the same business and profile is a no-op,
and changing either throws. `installCatalog` returns the installed catalog (on the same source again, the one already
installed), the object `activeCatalog()` returns from then on.

**Nothing installed is an error (B87).** There is no platform fallback: before an install `activeCatalog()` and every id
lookup (`findDecor`/`getDecor`, `knownDecors`, `findHinge`/`hinge`, `findHandleKind`/`handleKind`, `frontStyle`,
`findHandleFinish`, `findAccessoryFinish`, an own `piecePreset`, `unitTypeOf`'s own type, an own hardware variant)
throw `No studio catalog is installed.` (`NO_CATALOG`, `installed-items.ts`). Each lookup reads `known ??
installedItems()` and nothing after it: `known` is a server request's items (B90), and `installedItems()` throws when
nothing is installed. `hinge()` and `handleKind()` throw `Unknown hinge: <id>` / `Unknown handle: <id>` for an id the
catalog does not know, never the first registry item; `handleFinishDef`, `accessoryFinishDef` and `styleOrSlab` keep their
draw defaults for an id the catalog does not know. The editor exposes `window.furnidraw` (and `window.wardrobeForge`) only
after a successful install: `installPage(document, window, createAgents)` (`src/app/page-install.ts`) installs the page's
entry, then makes the agent API, before the editor mounts, so agents keep working when WebGL fails and a page whose install
throws has none. Resolving a catalog never reads the installed one: `resolveCatalog` and the profile codec's section checks
run inside `withRegistryItems` (`registry-items.ts`), where every lookup the sections and checks reach (stamping a new piece,
its hardware limits, an own preset's layout) answers from the registries' own items, which is what the fallback answered
while installing; a slot's `platformDefault(design, known)` reads the items being resolved. Nothing is installed during a
resolve, so a catalog resolves in a process with nothing installed (`installCatalog`, the server's `entryCatalog`,
`siteEntry()`, the build). The guard (`platform-defaults.mjs`) reports `installedItems()` optional-chained, tested or on the
left of `??`/`||`, and a `.get(<collection>, id)` lookup followed by `??`, `||` or a ternary naming a registry
(`REGISTRY_NAMES`); `business-code.mjs` keeps `whileResolving` to `registry-items.ts`. The server proves it needs no catalog
(`server-without-catalog.test.ts`). Tests install what they mean: `import '../helpers/install-platform'` (a `.test.cjs`:
`require('./helpers/install-platform.cjs')`) installs the profile `platformCatalog()` resolves, first in the file; a test
that installs a business, or proves nothing is installed, does not import it. Scripts install the entry they serve:
`scripts/lib/platform-mount.mjs` installs the page's entry when a page imports it, `scripts/marketing-site.ts` and the Node
scripts that build or draw designs install `(await siteEntry()).source`.

The editor installs the page's entry before startup creates any pieces.

**FurniDraw's studio is its profile (B66), and FurniDraw is a directory entry (B86).** The public app is one configured
studio, one record in `businesses/directory.json` like any business: `{ "id": "furnidraw", "pilot": false, "agreement":
[…], "profile": "furnidraw/profile.json" }`, with no assets folder. Its profile (`businesses/furnidraw/profile.json`) is
complete like every profile (B91): its studio (name, title, support email, `cm`, no accent, no starting room) and every
setting, each the registries' own, so its catalog is the registries' own and a new public design saves as before (D3).
`resolved-catalogs.test.ts` holds furnidraw, the platform and the three fixtures to what they resolved and created before
B91 (every collection, parameter, feature and method, and all 54 creation paths' stamped pieces), and times parse plus
resolve of furnidraw's profile (at most 40 ms in Node; about 20 ms). The page embeds the whole profile as `#fd-business`:
about 30 KB compact, 5 KB gzipped. Its agreement lists every key in `FEATURES`, in registry order: operator data, and
`furnidraw-entry.test.ts` fails when a new feature is not listed, so the operator decides. The page is the only source in
the browser: `src/app/editor.ts` and `src/app/main.ts` install `readBusinessCatalogSource(document)`, and a page without
`#fd-business` fails closed ("This page has no studio entry.", the editor's start-up error; the marketing client logs it
and starts nothing). Every reader takes the studio from the installed profile: `appStudio()`
returns `activeCatalog().studio` and throws when the installed profile has none; the menu title is always the studio's
name with the version; a refusal by the business is named with the catalog's studio (`parameterLimits`), and a catalog
with no studio (the registries', in a test or a script) gives the message alone. The marketing site (`app/main.ts`)
installs the same entry from its page, and `scripts/marketing-site.ts` builds its figures and `/llms.txt` under it through
`siteEntry()` (`scripts/lib/site-entry.ts`: the record that agrees `marketing-site`, validated with
`loadValidatedBusiness`), the one way Node scripts and tests read furnidraw's entry; `src/` never reads `businesses/`.
`platformCatalog()` stays the registries' catalog from an empty
profile, for tests and build scripts, and has no studio. The guard (`scripts/architecture/business-code.mjs`) refuses
`isPlatform`, `PLATFORM_STUDIO` and `StudioIdentity` by exact name. What tells furnidraw's page from a business's is
its features (B88): analytics, cloud saving and the `/llms.txt` lines ask `appAgrees(key)` (`src/app/audience.ts`), the
installed catalog's agreement, never the page; the guard refuses `platformOnly` and `hasBusinessScript` by exact name.
What a host serves is its directory entry's, by its agreement (B89, [the studio by address](#the-studio-by-address)). The planner and spec clients use
`installedCatalogSource()` to send the same business and profile in their first worker message. The workers refuse jobs
until that installation completes. B35 supplies the business's profile at editor startup. The spec worker keeps the catalog
`installCatalog` returns and builds each spec with `specOffer(catalog)`, as the page builds with its own spec offer, so
both paths have the same inputs (B79); the planner worker installs for the id lookups only.

The editor takes one spec offer (B79): `createDesignWorkspace` and `mountEditor` take `specOffer`, `features` and `studio`,
all required, and the catalog the editor's lists read is `specOffer.port`, so the lists and the welcome never read two
catalogs. `src/app/editor.ts` passes `appSpecOffer()`, `appFeatures(session)` and `appStudio()`. Nothing in `src/`
hands the platform's ports to a caller that left them out: tests name `catalogPort(platformCatalog())`,
`featuresPort(platformCatalog(), 'clients')`, `specOffer(platformCatalog())` and furnidraw's studio from `siteEntry()`, and
Playwright scripts that mount the editor spread `platformMount()` from `scripts/lib/platform-mount.mjs`, which takes the
studio from the page's entry, as the two examples do.

## Stamping

`stampNewPiece(design, catalog)` applies the business's stated defaults to new wardrobes and kitchen units. D3, as B91
words it: **the stamp writes a stated default only where the piece would not already read it**, so a complete profile
stating what a new piece already reads changes nothing in its saved file. Presets,
starter links, design specs and new Sketch pieces use these creation paths. Reset reapplies the defaults to these pieces
while keeping the existing envelope and shape.

The port gives the stamp (B78): `CatalogPort.stamp` holds the catalog's `parameters` and `collections`
(`StampCatalog`), built by `catalogPort(catalog)`, so one object reaches every factory. The four stamp functions
(`stampNewPiece`, `kitchenUnitStart`, `storagePieceStart`, `storagePieceSize`) take it with no default;
`createEditorState(catalog, preset?)`, `emptyCabinet(catalog)`, `resetCabinetState(current, initialDesign, catalog)`,
`createEditorModel(catalog, …)`, the scene commands (`options.catalog`, required; their kitchen, design, piece, paint and
ceiling commands get the same catalog and its `fittingLimit`), the sketch commands and `newSketchPiece(catalog, preset?)`
take the port from their caller. `buildFromSpec` reads it from `SpecOffer.port`. No function in `src/domain` or
`src/application` falls back to the platform's catalog (the platform-defaults rule, docs/architecture.md).

1. The collection slots apply the business's stated defaults for the piece's kind; their assigns leave a piece that
   already has the item as it is. Materials are set before thickness parameters so a parameter can depend on the material.
   The business's default method in each family for the piece's kind follows, written only where it differs from the
   method the piece reads (B26, [Construction methods](#construction-methods)).
2. Parameters apply in registry order (`catalog.parameters.list`, the registry the catalog was resolved with) when they apply to the piece. `"unsaved"` writes
   nothing; a number on an entry with `unsaved` is always written, with its stock role (a stated 1.8 cm front makes the
   fronts stock-backed); any other number is skipped where it equals what the piece reads at that point
   (`saved ?? fallback`). A preset's own starting values are written as before. Defaults outside the piece's range or refused by
   its assignment leave the piece's value in place. The result lists their keys, values and reasons in `skipped`.

Duplicates, pulled arrays and narrowed copies retain the source's choices. Corner covers, fillers and end panels also
inherit from their neighbour so their height, finish and, where applicable, plinth match the installation. Reset keeps
these inherited settings. A standalone filler or end panel takes the business's finish defaults and any applicable
parameter defaults. A plinth default changes the height of a standalone filler. An end panel has no plinth. A
`plinthHeight` default applies to wardrobes and storage pieces as well as kitchen floor units (keyed by kind), and
`plinthSetback` sets how far a kitchen run's plinth stands back from the fronts. The public
catalog states what every new piece already reads, so it returns the original design unchanged. A saved piece supplies its own values to the editor and model, so later
profile default changes affect future pieces.

## Saved designs and their catalog

Saved designs stay at `schemaVersion: 1` with no catalog metadata recorded in the file. Instead, the domain builds a
read-only `KnownItems` lookup (`knownItems(catalog)` in `src/domain/catalog/known-items.ts`, or the memoized
`platformKnownItems()` for the public app) over every resolved collection's `known` items — platform, supplier and
own items, including retired ones.

- **What the codec checks against.** The serialization codecs (`project-codec.ts`, `materials-schema.ts`,
  `fronts-schema.ts`, `design-spec-codec.ts`) and `frontsProblems` take `known` (defaulting to `platformKnownItems()`)
  and validate every collection-bound ID through `collectionId(known, collection, { zone? })`, memoizing the built
  Zod schemas per lookup. Infrastructure never calls `activeCatalog()`; `src/app` passes `knownItems(activeCatalog())`
  into the persistence repositories, browser drafts, guest handover, share links and agent API. An ID no catalog knows
  is refused with its field path.
- **Why a design is never opened under another business (D13, B38).** Businesses are isolated. `SupabaseProjectRepository`
  takes the installed business (`activeCatalog().business`, passed by `session-bootstrap.ts`; infrastructure never reads
  the catalog): a new design is inserted with its `business_id`, and listing, loading, saving, deleting and sharing
  filter it, so a business's library and the restore on return list only its designs. A refused insert (an unknown or
  suspended business) reads "This studio is not taking new designs right now." Browser drafts are kept per origin, not
  per business key: every business is served on its own host (B35, B89), so its own browser origin and storage; the
  draft keys keep their names, so furnidraw's existing drafts stay where they are. A shared link opens only on its own
  business's host: when `open_shared_session` returns nothing, `shared_session_elsewhere(id, business)` (true for a
  public design under another business, with no business id or document) chooses between "This design belongs to
  another studio. Open it from the link that studio gave you." and "This shared design is private, removed, or
  unavailable." A design is therefore only ever parsed under the business catalog it was made with.
- **What the database knows (B37).** `public.businesses` holds each business's id (the same pattern as
  `BUSINESS_ID_PATTERN`, checked by `business-database.test.ts`) and status (`active` or `suspended`), with the row
  `furnidraw`; clients never read it. Every row of `design_sessions` has a `business_id`, `furnidraw` unless the insert
  names another, refused when unknown or suspended, and never changed afterwards, not even by `account_merge`; a
  suspended business's designs cannot be changed. A table read is owner-only: someone else's shared design is read only
  through `open_shared_session(id, business)`, which returns nothing for another business's design, the same as for a
  private, removed or unknown one. The app asks as the installed catalog's business (`session-bootstrap.ts`), so the
  public app's links open as before. Since B38 the app saves and lists with the installed business, and
  `shared_session_elsewhere` (`20261211130000_shared_session_elsewhere.sql`) tells another studio's link apart. Following
  a design or a creator is not limited to one business: the follow policies check `session_follows` and
  `creator_follows` rows, which carry no business to compare with. See `supabase/migrations/20261210120000_businesses.sql` and `supabase/tests/business_sessions.sql`.
- **Retirement.** Retired items remain in `known` (so saved designs keep loading, rendering and drawing) while being
  removed from `offered` (so pickers stop offering them). `checkRetirement(previous, next)` in
  `src/domain/catalog/retirement.ts` compares two resolved catalogs and reports any previously offered or retired item
  that was dropped without being retired; B37/B41 call it before publishing a new profile version.
- **An own item's values are fixed under its id (B71).** A saved design keeps only an item's id and reads its values
  (a material's thickness, a hinge's cup) from the catalog, so once a version is published an item's values never change
  under its id. To change one, keep the old item and retire it, and add the new values under a new id (`oak` retired,
  `oak-22` added). `checkRetirement` refuses an item whose values differ under an id the previous version knew (offered
  or retired), at `collections.<key>.own`. For an own item it compares the field values the business wrote, kept on
  the entry as `values`, except the asset fields (pictures, textures, swatches); for a platform or supplier item, the
  item. So a rename through `labels`, a new picture or texture, and a move of the asset host pass.

## Own materials

`MATERIALS.ownItem` (`src/domain/materials/material-collections.ts`) lets a business declare its own boards alongside
the platform's catalog, built as normal `BoardDecorSKU` values with IDs `b:<business>:<id>`:

- **Fields.** `name`, `code`, `supplier` (free text — `BoardManufacturer` is open), optional `surface`, `category`
  (a `material-families` id: a platform family or the business's own, B82; the material is made as the family's
  `basedOn`, see [own finishes and material families](#own-finishes-and-material-families)), `construction` (from
  `CONSTRUCTIONS` in `decor-types.ts`, including `plywood`), `zones` (a multiple choice over `TargetZone`, checked as a
  non-empty list of unique values), `thicknessMm` (3–60 mm, step 1), `edgeBandMm` (0–3 mm, step 0.5),
  `edgeBandMatching` (`matching` or `contrasting`), `edgeBanding` (display text), `grain` (`vertical`, `horizontal`,
  `none`), `colour` (`#rrggbb`), optional `texture` and `swatch` (`asset:` references), and `description`
  (`aiPromptDescriptor`). PBR defaults come from `CATEGORY_PHYSICS` (`decor-factory.ts`), and `check` refuses glass or
  mirror constructions outside `fronts`.
- **Stocks grouped by code.** Each stock thickness stays its own item (preserving existing derived IDs such as
  `-worktop-38` and `-backing-6`). `stocksOf(items, id, zone?)` (`src/domain/materials/material-stocks.ts`) groups items
  sharing `manufacturer`, `code` and `surfaceStructure` (`sameBoardStock`), sorted by `thicknessMm`. A business offers one board in several
  thicknesses by declaring several own items with the same supplier, code and surface, or adds a thickness to a platform
  board by matching its maker, code and surface.
- **Stock-backed board thicknesses (B08).** `carcassThickness`, `shelfThickness` and `drawerThickness` (`src/domain/make/board-parameters.ts`)
  apply to wardrobes, storage pieces and kitchen cabinets (excluding fixtures and installation slabs), saved in whole millimetres
  under `construction.panelThicknessMm`, `construction.shelfThicknessMm` and `construction.drawerThicknessMm`, with
  per-role `construction.stockBacked` (`['carcass' | 'shelf' | 'drawer']`) recording explicit opt-in so older designs
  preserve their prior back, inner-front, carcass and drawer geometry on reopen and shelf-only edits never alter legacy backs.
  When offered material items are supplied (`ParameterAssignContext.materials`, passed by `stampNewPiece`, `make-commands.ts`,
  `appearance-commands.ts` and `src/domain/make/board-stock-selection.ts`), assigning a thickness, changing a material
  (including linked fronts) or applying a designer palette swaps the affected zones' SKUs within the same board family (`stocksOf`)
  after B07 hardware-range and fit checks pass, or rejects with `missing-stock`, `outside-range` or `does-not-fit` leaving the
  original piece intact. Retired SKUs are refused as new choices while remaining readable through `known` / `installedItems()`.
  A shelf thickness that differs from the carcass saves its SKU in `materials.shelfDecorId` (checked by `materialsSchemaFor` with
  `collectionId(known, 'materials', { zone: 'carcass' })` and `sameBoardStock`), attaches it to `Board.decorId`, and is
  preserved (alongside per-part overrides) when carcass thickness is reapplied. Carcass stock swaps keep `frontDecorId` and
  `backingDecorId` unchanged (unlinking `linkedDecors` when carcass and front SKUs differ); changing a material on a piece
  with saved thicknesses validates every affected board role together (`applyBoardMaterial`).
  A design also saves its drawers' 6 mm bottom stock with the backing (`materials.drawerBottomDecorId`, written only by `withBacking`) and a part's stock when its role becomes stock-backed (B72); designs saved before keep the read-time pick (`legacyDrawerBottomStock`, `legacyPartStock`).
- **Board thickness across every layer (B09).** All non-planner readers across core domain geometry, shapes, doors,
  kitchen modules, engine structure checks, technical drawings (D1–D5, cutting list, appliance setout, elevations),
  Studio ceiling fit, Sketch (including `SketchDrawing.boardThickness` and zero-drift horizontal-divider datum helpers
  `horizontalDividerUnderside`, `horizontalDividerOrdinate` and `horizontalDividerCenterOffset`), application commands,
  serialization, 3D viewport renderers, editor gestures/guides, and marketing figures now read resolved piece board
  thicknesses (`wardrobePanelThickness`, `wardrobeShelfThickness`, `wardrobeDividerThickness`, `drawerBoxWallThickness`).
  `scripts/architecture/constant-uses.mjs` also counts aliased named imports (`import { PANEL as T }`), and `PANEL`
  is down to zero everywhere outside `src/domain/planner/*` and `src/domain/wardrobe/catalog.js`; B17 retired it (and
  `PLINTH`) from both.
- **Backs and setbacks (B12).** `backThickness`, `backGrooveLip` and `partitionSetback` apply to every carcass piece;
  `fittingSetback` to wardrobes and storage pieces (kitchen shelves keep their own). They are saved in whole millimetres on
  `Construction` (`backThicknessMm`, `backLipMm`, `partitionSetbackMm`, `fittingSetbackMm`) and read through
  `src/domain/wardrobe/back-values.ts` (`backFaceOf`, `partitionSetbackOf`, `fittingSetbackOf`). The back's thickness is
  its backing stock: with offered materials, assigning it picks the backing of the carcass's board family at that
  thickness (`resolveBoardStock` in the `backing` zone) and adds the `'back'` stock role, or skips with `missing-stock`.
  Choosing a backing finish of another thickness on a stock-backed piece moves `backThicknessMm` with it in one undo
  step. A nailed back stops at the nail's 8 mm (`limitedBy.max: 'nail'`); a thicker back needs the grooved method, chosen
  in Make. A grooved back stands `backGrooveLip` in from the rear, and the base and partitions run to the rear, grooved
  for it. Drawer bottoms stay 6 mm and never take an 8 mm backing's label.
- **Fronts and hinge choice (B13).** `frontThickness` (centimetres, saved on the piece as before) applies to every piece
  with fronts: kitchen units (not end panels) and wardrobes and storage pieces with a carcass (not an old whole-piece
  stock, whose doors follow its carcass). It is read through `src/domain/wardrobe/front-values.ts` (`frontThicknessOf`,
  `doorStandoff`), its fallback today's answer per kind. It is the front material's stock (D4): with offered materials,
  assigning it picks the front material of the same board at that thickness (`resolveBoardStock` in the `fronts` zone) and
  adds the `'front'` stock role (`withFrontStock`, `src/domain/make/front-stock.ts`), or skips with `missing-stock`; the
  codec refuses a `'front'` role whose front material is not that thickness. Choosing a front finish on a piece with the
  role moves the thickness with it within the hinges' range; glass drops the role. Without the role the kitchen Size field
  sets the thickness alone, as before. A door at least as thick as the piece's thick-door hinge takes hangs on it
  unless it is over a pull-out or at a wall (`HINGE_RULES`, slot `thick-doors`, after zero and wide): 26 mm on the platform's, the minimum of a business's own thick-door hinge otherwise.
  A business whose range starts above 1.6 cm gives wardrobes a default, as a new wardrobe without materials starts there.
- **Front fit (B49).** `frontReveal` (mm, 2–4, step 1) is saved at `fronts.reveal` (D10); unsaved it is the hinge entry's
  3 mm on a kitchen unit and 2 mm on any other piece. It applies to every piece with fronts, old whole-piece stocks
  included (`hasFronts(d, { legacy: true })` in `make/board-values.ts`; `frontThickness` uses `legacy: false`, since such a
  piece's doors follow its carcass while its reveal is its own). `savedFronts` leaves out a reveal only when it is the
  piece's own fallback, so a business's 2 mm kitchen reveal survives a save, and a front style alone never writes one.
  The door-style picker and `setFrontReveal` offer `frontRevealChoices(design)` (`construction/front-reveal-choices.ts`).
  Wardrobes and storage pieces also take four whole-millimetre `Construction` fields (ranges in `FRONT_CONSTRUCTION_MM`):
  `innerFrontGapMm` (`innerFrontGap`, 1–10, unsaved 3), `innerFrontRevealMm` (`innerFrontReveal`, 2–6, unsaved the
  hinge's 3), `innerFrontSideGapMm` (`innerFrontSideGap`, 1–5, unsaved 2) and `handleHeightMm` (`handleHeight`, 800–1200
  in 10 mm steps, unsaved `HANDLE_HEIGHT_MM`, 1000). Kitchen units always take the 1000 mm handle height. All five are
  `make/front-parameters.ts`, with no editor field, and are read through `src/domain/wardrobe/front-values.ts`
  (`frontRevealOf`, `innerFrontFit`, `handleHeightOf`, `innerFrontThickness`: a drawer's own front behind the doors has
  one thickness in drawings, Make and 3D, never glass). The joinery sample studio stamps kitchens at 2 mm.
- **Interior (B14).** Five whole-millimetre `Construction` fields, ranges in `INTERIOR_CONSTRUCTION_MM`, registered in
  `make/interior-parameters.ts` with no editor field. Wardrobes and storage pieces (`isCabinetPiece`): `railDropMm`
  (`railDrop`, 40–100 in 5 mm steps, unsaved the rail entry's 60) and `minHangingDepthMm` (`minHangingDepth`, 450–600 in
  10 mm steps, unsaved the rail entry's 530), read through `src/domain/wardrobe/interior-values.ts` (`railDropOf`,
  `minHangingDepthOf`). Add item faces a new fixed rail front where the clear fitting depth is short of the hanging
  depth (`railFacesFront`). A rail already in the piece (a resize, a new `minHangingDepth`) is faced by `railFacing` /
  `faceRails`: front only where `railFacesFront` says so and it is at least `frontRailNeeds().width` wide; otherwise it
  stays side-facing and the manufacturing check reports it. Re-facing never removes a rail; a side-facing rail short on
  clear depth needs the fitting entry's own 55 cm, as before B14 (`fittingDepthNeed`). What a front-facing rail
  needs (55 cm wide, 35 cm deep) is the rail entry's `rules.frontFacingMm` (`frontRailNeeds`), and the 3D rail's radius is
  its model's (`railRadius`). Kitchen units with a carcass
  (`isKitchenCarcass`): `kitchenShelfBackGapMm` (0–50, unsaved 14, from the back's face), `kitchenShelfFrontInsetMm`
  (0–80, unsaved 40) and `kitchenShelfSideGapMm` (0–10, unsaved 5), read through `src/domain/kitchen/kitchen-shelves.ts`
  (`kitchenShelfSpan`, one span for the drawings and 3D). A cargo frame's tier counts, tall-frame height, tier pitch and
  bracket heights are not parameters but the mechanism's own (`CARGO_MECHANISM_ENTRY.rules.cargo`, D5, D7), so a
  business's own frame brings its own. The joinery sample studio sets a 500 mm hanging depth (500–560). The planner keeps
  its own 6 cm rail drop and front-facing rule until B55.
- **Fitting heights (B50).** Each fitting kind's lowest and highest height is a pair of parameters generated from the
  fitting entries (`make/fitting-size-parameters.ts`, `FITTING_HEIGHT_PARAMETERS`): `<kind>MinHeight` and
  `<kind>MaxHeight` for every kind with height settings (`hasHeightSettings`: an Add item `menu` and no `appliance` trait,
  20 kinds today, so 40 parameters), registered last in `parameters.ts`, lowest before highest. Whole mm on a 5 mm step,
  platform the entry's `min`–`max` × 10, unsaved the entry's; `business` and `piece` levels, no editor field. Saved as one
  record, `Construction.fittingHeightsMm` (`{ drawer: { min: 180, max: 250 } }`, FITTINGS order, `min` before `max`,
  min ≤ max), read through the leaf `src/domain/wardrobe/fitting-size-values.ts` (`fittingHeightsOf`, which imports no
  registry: `sizes.js` and `kitchen-fit.ts` read it). A kitchen kind applies to kitchen units with a carcass, a wardrobe
  kind to wardrobes and storage pieces, never per kitchen unit. The lowest height's range stops at the piece's highest
  and the other way round; `assign` refuses a value an item of that kind in the piece would fall outside (a new base
  unit's 74.4 cm cupboard under a 60 cm highest is skipped by stamping with `does-not-fit`). The pair check is the
  generic `atMost` on a parameter: the profile refuses a lowest default or range minimum above its highest's. The wardrobe
  rules' `effectiveMin` and `effectiveMax`, Add item, the top-edge drag, the height field, kitchen fit, Sketch, the
  kitchen cover and the carcass refit read the piece's heights; the move and fit checks read only the lowest. Widths and
  depths stay entry data, appliances and free space keep their entry heights (B57 for appliances), and Auto design plans
  on the entries' heights until B55. The joinery sample studio stamps wardrobe drawers at 18–25 cm and cutlery drawers at
  12–18 cm.
- **Unit size limits (B15).** The narrowest and widest width, height and depth of each **size kind** are parameters
  generated from the size kinds (`furniture/size-kinds.ts`, `SIZE_KINDS`): the wardrobe, each `KITCHEN_UNITS` entry
  with neither `fixture` nor `installation` (base, wall and tall units today, keys `baseUnit`, `upperUnit`, `tallUnit`),
  and each storage piece in `PIECE_PRESETS` (B53: `chestPiece`, `sideboardPiece`, `tvUnitPiece`, `shoeCabinetPiece`).
  Six per kind (`furniture/size-limit-parameters.ts`, `SIZE_LIMIT_PARAMETERS`, 48 today: `wardrobeMaxWidth`,
  `baseUnitMinWidth`, `tallUnitMaxHeight`…), registered after the fitting heights, each axis's minimum before its
  maximum. Whole mm, platform the kind's own range × 10 (the wardrobe's height from 60 cm, the lowest a resize allows),
  unsaved the platform's end (a wardrobe's lowest height what its resize allows); `business` and `piece` levels, no editor
  field, `atMost` on each minimum, the B50 pair rule for ranges. Saved as one record that names its kind,
  `Construction.sizeLimitsMm` (`{ kind: 'baseUnit', w: { min: 300, max: 900 } }`), so a record never binds a piece of
  another kind, and read through the leaf `furniture/size-limit-values.ts` (`narrowSizes`, which imports no parameter or
  catalog). `furnitureModule(d).sizes(d)` narrows today's range with it, so typing, the size fields and sliders, the
  on-model pills, Fill the gap and placement follow; a cover unit keeps its 5 cm minimum. The design spec and Sketch
  narrow their own wardrobe ranges with the same function and keep their messages. A limit only narrows. `assign`
  refuses a limit the piece's own size falls outside (`does-not-fit`: stamping skips it). Fillers, end panels, sinks, hobs
  and wall shelves have no size kind and keep their sizes (B51). Two general rules came with it: a business default for a kind is accepted when
  the parameter applies to one of the kind's `newDesigns()` (each kitchen unit), and "needs a default" checks each; and
  `resolveCatalog` runs catalog-wide checks once every section has resolved (`catalog/catalog-checks.ts`), the first
  refusing an offered kitchen preset outside its kind's business limits. kitchen-studio stamps base units at 30–90 cm
  wide, joinery wardrobes at most 300 cm wide and 260 cm tall.
- **Default unit sizes, preset sizes and the wall unit's height (B51).** What size a new piece starts at, generated in
  `furniture/starting-size-parameters.ts` (35 today), whole mm, `business` level only, no editor field, never saved:
  - `<kind>DefaultWidth|Height|Depth` for each size kind (24: `wardrobeDefaultWidth`, `baseUnitDefaultHeight`,
    `chestPieceDefaultWidth`…), fallback today's new wardrobe, the unit's registry size or the storage preset's size,
    **stamped** on a new piece. Their `assign` is
    `FurnitureModule.startAt(design, size)`: an axis outside `sizes(design)` or a shaped piece is refused; a kitchen unit
    refuses a width wider than what it holds is made in (`widestKitchenWidth` in `kitchen/kitchen-fit.ts`: a dishwasher
    60.6, a hood 90.6, a corner 120.6) and re-shares its first bay over a new height in the proportions it has
    (`reshareKitchenContents`, held to the piece's own fitting heights), refusing a height its contents do not fit in
    (an oven, dishwasher or fridge unit 70 cm high: the stamp skips it with `does-not-fit` and the unit keeps its height). They are registered after everything that
    changes a unit's height or boards (the plinth, board thickness, B50's heights) and before B15's limits, so the size
    is the business's on its own plinth, laid out for its real inside, and the limits are stamped against it.
  - `<preset>PresetWidth|Height` for each axis a kitchen preset declares its own size on (10: `liftPresetWidth`,
    `cargoTallPresetWidth`, `fridgeTallPresetHeight`…) and `upperUnitElevation` (1000–2000 mm, today 1420) are
    **read at creation** (`readAtCreation`: business level only, no `assign`, no field). The kitchen command reads them
    through `kitchenUnitStart` (`catalog/stamp.ts`, the scene commands' catalog) and `catalog/starting-values.ts`
    (`presetStartingValues`, `startingElevation`, `presetStartingSize`): a new wall unit hangs at the business height, and
    a preset's own size goes to the stamp as the piece's own value for its unit's starting size (`stampNewPiece`'s third
    argument, `own`), so it wins over the unit's. A wall shelf keeps its own 142 cm.
  - A placed kitchen unit keeps its own height: `placeNearKitchenRun` reads the cabinet's `y`, so a duplicate of a wall
    unit moved to 160 cm lands at 160 (before B51 it dropped to 142).
  - A second catalog check, `startingSizesFitSizeLimits`, refuses a starting size (the business's, else today's) outside
    the business's own limits; the preset check reads `presetStartingSize` and reports a preset only where it differs
    from its unit's start. joinery starts wardrobes at 240 × 240, base units 92 cm high and corner units 90 wide, and
    hangs wall units at 150 cm. Fillers, end panels, sinks, hobs and shelves keep their registry sizes and heights; the
    welcome and the Add cards their own.
- **Storage piece sizes and limits (B53).** Each `PIECE_PRESETS` entry is a size kind (`${camelCase(id)}Piece`, with its
  `preset`), generated after the kitchen units, so B15 and B51 give it six limits and three starting sizes (36
  parameters, 155 in all), set under `defaults.wardrobe` (a storage piece is wardrobe furniture). Its platform is the
  wardrobe's from the lower of 60 cm and the preset's own height, so a TV unit (made 50 cm high) may be resized back
  down to 50; a storage piece over 180 cm keeps 180 as its lowest, as a wardrobe does (`lowestHeightOf`, read by
  `WARDROBE_MODULE.sizes` and the limits' fallback). One creation path: `createPresetDesign(id)` makes the piece a
  storage piece before the one stamp (`createEditorState(catalog, preset)`, the scene commands' `initialDesign(preset)`), the
  creators pass only the preset (`presetChoice`), the stamped size is the size placement keeps exact, and Reset stamps
  the piece as itself. A new storage piece starts at its kind's starting size (the business's, else the preset's), given
  to the stamp as its own values (`storagePieceStart` in `catalog/stamp.ts`, `storageStartingValues` in
  `catalog/starting-values.ts`), as a kitchen preset's own size is, so a business's plinth does not raise it.
  `WARDROBE_MODULE.newDesigns()` holds a new piece of each preset, so the catalog checks and the profile checks cover
  the kinds. joinery starts chests 100 cm wide and holds them to 120, and starts TV units 55 cm high. Which storage
  pieces a business offers, own storage presets (they need a kind: B23) and the Sketch catalogue's storage templates are
  B23's; the Add cards no longer name a size.
- **Worktop overhang (B52).** `worktopOverhang` (`kitchen/kitchen-parameters.ts`, after `worktopThickness`): how far the
  worktop stands out past the carcass front, whole mm 0–60 (0 a flush worktop, 60 a deep stone edge), `business` and
  `piece` levels, no editor field. Saved as `Construction.worktopOverhangMm` (range in `KITCHEN_CONSTRUCTION_MM`), stamped
  on each new cabinet whose unit carries a worktop (the same predicate as `worktopThickness`; sinks, hobs and wall units
  take none), unsaved `WORKTOP.overhang` (2 cm). Every reader asks the leaf `kitchen/worktop-values.ts`
  (`worktopOverhangOf`, cm): the run's worktop depth, the corner allowance and join reach, the plan's front chain (the
  deepest front plus the largest overhang of the worktop units on the wall) and end depth, the unit section, D3 (its
  title names the overhang only when the worktops use more than one) and the 3D sink and hob fittings, set half the
  overhang forward. Units with different overhangs split a run into two worktops, as unequal thicknesses do.
  `worktopThickness`'s fallback is `WORKTOP.thickness`. A sink or hob stands on the worktop under it
  (`worktopTopAt` in `kitchen/worktop-solids.ts`: the highest worktop span whose footprint holds its centre) when added,
  duplicated (`placeNearKitchenRun`) and moved (`WorktopPiece`'s `aim` and `move`: onto a worktop at another height it
  goes up first or down last, never through the slab); off any worktop it keeps its height. A plinth or worktop
  thickness change on the unit under it carries it (`setKitchenConstruction`); resizing the unit's height does not
  (`docs/furniture.md`, Known limits). The joinery sample studio sets 30 mm, so its 92 cm base units
  carry a worktop 61 deep whose top, at 96, is where a sink or hob stands.
- **End panel thickness and the vent grille (B54).** Values that size what a person adds; they never add a panel or a
  grille themselves. All whole mm, `business` and `piece` levels, no editor field, in `kitchen/kitchen-parameters.ts`:
  - `endPanelDefaultThickness` (1–100 mm, after `endPanelThickness`): how thick an end panel is when it is added with no
    thickness of its own. A kitchen carcass saves it as `Construction.endPanelThicknessMm`; on an End/Separator pane unit
    it is the pane's own width `w` (a pane's thickness is its width), so a standalone pane is stamped at it. Unsaved, the
    carcass board (1.8 cm), as before. The leaf `kitchen/panel-values.ts` holds the one panel-side reading
    (`sidePanelThickness`, `panelAtSide`, `endPanelThickness`; `kitchen-runs.ts` calls `panelAtSide`) and
    `endPanelWidthOf`, which replaces the carcass-board fallback of a legacy `endPanelSides` side and of `endPanelDesign`.
    A pane added beside a kitchen carcass takes that unit's value (its saved one, else its board, so a unit made before
    the business set a value still matches the panels it derives itself) and keeps none of its panel or grille values.
    Beside a unit the value does not apply to (a filler, sink, hob or shelf) it is as thick as a standalone pane, stamped
    with the business value (`addKitchenUnit`, `kitchen-commands.ts`). A typed side width
    (`leftPanelThickness`, `rightPanelThickness`) still wins, and the shared-panel syncing is unchanged.
  - `ventGrilleWidth` (450–600 mm, the range of the grille entry's `sizesMm`, read from `VENT_GRILLE_ENTRY`) and
    `ventGrilleHeight` (10–300 mm; the entry gives no height, so the vent height field's 30 cm), after
    `ventilationHeight`, saved as `Construction.ventGrilleWidthMm` / `ventGrilleHeightMm` on every kitchen carcass (so a
    unit given a fridge later has them). When a person switches a grille on (one size typed above 0 on a unit with
    neither), the other takes the unit's saved size, no wider than the unit and no taller than its plinth
    (`grilleSwitchedOn` in `kitchen/ventilation.ts`, called by `setKitchenConstruction`). Their fallbacks (600 and 100 mm)
    are never applied: a unit that saves none sets only the size typed, as before.
  The joinery sample studio sets 22 mm panels and a 600 × 80 mm grille: a pane added beside a base unit is 2.2 cm at
  x 31.1, and a width of 45 typed on a fridge unit gives a 45 × 8 grille. Known gap: a panel's thickness is not checked
  against the stocks its carcass material comes in (D4); a panel takes the carcass material at any width up to 10 cm,
  as the Size field allows.
- **Stock sheet (B16).** Four values in `make/stock-parameters.ts` (generated from one table, after the interior ones):
  `stockLength` (1000–6000 mm, the sheet's grain direction, so it may be shorter than the width), `stockWidth`
  (600–2200), `sawKerf` (1–10 mm in **0.1 mm** steps, a 3.2 mm blade) and `stockTrim` (0–50, off each edge). `business`
  and `piece` levels, no editor field, saved as `Construction.stockLengthMm`, `stockWidthMm`, `sawKerfMm` and
  `stockTrimMm` (ranges in `STOCK_CONSTRUCTION_MM`), stamped on every new piece with sheet parts (`hasSheetParts` in
  `kitchen/kitchen-units.ts`: anything but a sink or hob, `isWorktopFixture`). Unsaved, each is `PLATFORM_SHEET`'s
  (2800 × 2070 mm, kerf 4, trim 10). Every reader asks the leaf `make/stock-sheet.ts` (`stockSheetOf(design)`; it never
  reads the active catalog, because the server Worker reaches it): the split of a long board over a partition
  (`cabinetBoards`, `fitsStock` with no default sheet), the stock-size check (each piece against its own trimmed sheet,
  named in the message and rule), `cutLayout` (a sheet with no default; each laid `StockSheet` carries its `stock`), the
  passport (pieces with an equal sheet laid out together in model order and joined by `joinLayouts`; the yield sums each
  sheet's own area), the quote's board m² (each sheet's own area; prices unchanged), and Make's Cutting tab, saved
  files and PDF (`pieceCutLayout`; each sheet drawn by its own size). One step rule, `onStep`
  (`construction/step-grid.ts`), is shared by the profile check, the saved format
  (`validMmField`) and the saved-file schema, so a fractional step saves; a whole step accepts what it did. Sheet sizes
  per material (a decor sold in 2800 × 2070 and 4100 × 2070) are a later extension of the materials collection (D4).
- **Auto design reads the piece's carcass (B17).** Both planners plan on the piece's carcass and shelf board thicknesses
  and interior floor (plinth + base board), carried in the planner configuration as `carcass`
  (`planner/planner-carcass.ts`: `plannerCarcass`, `carcassOf`, `interiorHeightOf`) and put there by `plannerConfig()`.
  A configuration without one (tests, partial configurations) plans on the platform's 1.8 cm boards and 9.8 cm floor.
  Shelves and other horizontal boards are planned at the shelf thickness, as the editor makes them; sides, partitions,
  base and top at the carcass board. The planners never read a design or the active catalog, so the server Worker does
  not reach it through them. On a raised plinth or another board Auto design now fills each bay up to its top board, no
  higher. `PANEL` and `PLINTH` are gone from `wardrobe/catalog.js`. The planner's interior (rail drop, depth rules,
  long-hang minimum, fitting heights) is still the platform's until B55.
- **Offered choices vs saved-design reads.** New choices and stamping read only the studio's `offered` materials.
  Reading already-saved designs uses `known` / `installedItems()` (`findDecor`), so retired stocks continue to open
  with their own board geometry and later changes to studio defaults never restamp saved pieces.
- **Where files live (`assets`).** `CatalogSource.assets` supplies the business's URL prefix (ending in `/`, set by B35
  from the profile folder and B43 from storage). `resolveCollection` passes `{ asset(ref) }` into `ownItem.build`,
  mapping `asset:textures/oak.webp` to `<assets>textures/oak.webp` so every texture and swatch reader works unchanged.
  Using an `asset:` field on an own item without `assets` on the catalog source is reported as a profile problem at that
  field's path.
- **Lookups, lists and the server.** Presentation pickers read offered items through `CatalogPort` (`catalog-port.ts`),
  built in `src/app` from `activeCatalog()` and passed down alongside `FeaturesPort`. Domain lookups (`getDecor`,
  `findDecor`) read the installed catalog through the leaf module `src/domain/catalog/installed-items.ts`, which only
  `installCatalog` sets (enforced by `scripts/architecture/business-code.mjs`). Because the server Worker never calls
  `installCatalog` and may not reach `active-catalog.ts`, server-side material lookups see only the platform's items
  until B38 threads the request's lookup in.
- **Setting an item id keeps to the offer (B68).** One rule, `offeredItem(items, collection, id)`
  (`src/domain/catalog/offered-item.ts`): an id is taken only when the business offers it (an offered item is never
  retired), else refused with "<label> is not offered here.". It takes `ItemOffer` (`offered`, and `known` or `get` to name
  an item), so a `CatalogPort` and the codec's `KnownItems` both fit. A command that writes a whole materials state (a
  designer palette, a legacy finish) checks every id it would write, listed by `materialItemIds`
  (`catalog/material-items.ts`: its decors, handle kind and finish, accessory finish, and the front style its
  `frontProfile` means where the design has no style of its own), with `offeredItems`. Every command that sets an item id calls it before changing
  anything and, on refusal, says the message and returns false; clearing a choice (null) is never refused, and reading a
  saved id never comes here (D3). The commands get the items through `DesignCommandOptions.items` (required:
  `createDesignCommands(getDesign, effects, { items })`), from the editor's catalog, the scene commands' `catalog` (and so
  the cabinet piece, paint, ceiling commands and scene measurements) and the spec build's `offer.known`:
  `setFrontStyle`, `setFrontOverlay`, `setLeafStyle`, `setLeafHandle` (kind and finish), `setLeafDecor`, `setDecor`,
  `setOwnDecor`, `applyDesignerPalette`, `setFinish`, `setHandle`, `setHandleFinish`, `setAccessoryFinish`,
  `setSlidingLeafDecor`, `setSlidingPanelDecor`, `editItem`'s decor, `setCabinetFinish` (`resolveCabinetBoardDecor`,
  which takes the items) and the paint commands (`paintPiece`, `paintSomePieces`, `paintEveryPiece`, `paintAllDecor`,
  `paintAllPalette`, `setAllHandleFinish`, `setAllHandles`, `setAllAccessoryFinish`), which check once for all pieces.
  `tests/architecture/item-setting-commands.test.ts` walks a table of them under minimal, and its guard fails, naming
  it, when a design or scene command whose name matches
  `/^(set|paint).*(Decor|Style|Overlay|Handles?|Finish|Palette)$|^applyDesignerPalette$|^paint(Piece|SomePieces|EveryPiece)$/`
  is not in the table (every command in the table matches it, `editItem`'s decor aside): a new item-setting command joins the table, and with it the check.
  `buildFromSpec` refuses a front style, overlay, hinge, handle, handle finish or leaf or sliding decor that is known but
  not offered, at its path (`wardrobes[0].fronts.style`: "Slab is not offered here: use shaker."); the spec codec keeps
  accepting a known id.

## Furniture kinds, categories, rooms and shapes

B24. A business offers furniture kinds (`furniture-kinds`), categories (`furniture-categories`), rooms (`rooms`) and
wardrobe shapes (`wardrobe-shapes`, `wardrobe/shape/shape-collections.ts`, reading `SHAPE_TEMPLATES`; `room`, the shape
that follows a ceiling, is the code's own and not an item).

- **Rename.** A collection declared `renamable: true` takes `labels: { [id]: name }` (plain text, at most 40 characters,
  `LABEL_FIELD`). Categories, rooms and shapes are renamable; nothing else. The resolved entries carry the name in
  `known` and `offered`; `item` stays the registry's. `joinery` names its categories and rooms in French.
- **One answer.** `furnitureOffer(port)` (`furniture/furniture-offer.ts`) gives the offered kinds, categories, rooms and
  shapes with their names, the tiles (an offered category that holds an offered kind's module or a preset of an offered
  kind), `tilesIn(room)`, `firstKind`, `offersKind`, `offersShape`, `offersPreset`, `categoryLabel` and `categoryPath`.
  `editor-runtime.ts` builds it once from its `CatalogPort` (`offered`, and `known` so a renamed category the business
  does not offer keeps its name in a path); `src/app` builds it from `appCatalog()`.
- **Only creating reads it.** The Add sheet (`add-menu-presenter.js`, `furniture-catalog.ts`): the wardrobe and shape
  cards and `#padd-shapes` only when wardrobes are offered, with the offered shapes; piece preset cards where their kind
  is offered; kitchen cards where kitchens are. The Shape tool's chips are the offered shapes, plus the piece's own
  shape where it is no longer offered (shown as on, under the registry's name). The toolbar's `new` opens the piece's own kind while it is offered,
  else Add furniture. Starter links (`starterDesignFromUrl(url, offer)`) refuse a kind, shape or preset's kind not
  offered, and the session opens as if there were no starter. Where the editor builds a scene itself (no scene given,
  or a design replaced by nothing) it starts with one new piece of `offer.firstKind` (`createEditorModel(scene, newId,
  firstKind)`: a wardrobe as today, or the base unit a kitchen starter link makes); an empty draft still opens an empty
  room, as on the platform. The welcome runs only where wardrobes are offered.
- **What a profile must offer.** At least one kind of furniture, and with wardrobes the regular shape they all start
  from (`offeredFurnitureCanStart`, `catalog-checks.ts`).
- **Everything else works on known items.** `contextual-actions.js` toolbars, duplication, Reset, `furnitureModule` and
  the taxonomy lookups serve every known kind, so a saved design of a kind or shape no longer offered opens, edits,
  duplicates and saves. Known equals the registries: a kind is a module and a shape a generator, both code, so a
  business narrows them but cannot add one. The project and design-spec codecs keep `product`, `template` and `shape`
  compiled for that reason (classified `platform` in `scripts/closed-lists.json`).
- **Known limits.** The marketing pages' starter buttons are the platform's; editing a wardrobe's top by hand makes it
  `custom` even where `custom` is not offered. (The design spec and the agent API read the offer since B23.)

## Fittings, kitchen presets, storage pieces and ready-made sketches

B23. A business offers interior fittings (`fittings`), kitchen unit types (`kitchen-units`), kitchen presets
(`kitchen-presets`), storage pieces (`piece-presets`) and ready-made sketches (`sketch-templates`,
`sketch/sketch-collections.ts`, reading `SKETCH_CATALOG`, the seventeenth collection). Own storage presets are B63 (below);
own kitchen unit types are B73.

- **One answer.** `furnitureOffer(port)` grows: `fittings`, `offersFitting` (free space, `void`, is never refused),
  `fittingLimit` (the offered kinds only when the business narrows them, else undefined), `kitchenPresets` /
  `offersKitchenPreset` (allowed, its unit offered and every fitting in its `parts` offered: derived through
  `kitchenPresetOffered`, `kitchen/kitchen-preset-offer.ts`, never an error), `offersPreset` (a storage preset now needs
  `piece-presets` too) and `offersSketchTemplate`. A storage preset whose fittings are not all offered is still offered:
  a piece that takes fewer.
- **Who reads it.** Add item, wardrobe and kitchen (`add-suggestions.js`, `kitchen-suggestions.ts`; the Divider is a
  board and stays; shelf possessions only where shelves are offered). A fitting's type menu and the toolbar's
  replacements (`offersItemType`, `editor/item-type-choices.ts`: the fitting's own kind stays, offered or not). The add
  command (`createDesignCommands(getDesign, effects, { fittings })`: "<name> is not offered here"; absent, every kind).
  **Auto design**: `PlannerConfig.fittings`, given only when the business narrows them (`createWardrobeGeometry(getDesign,
  getBudget, { fittings })`, `plannerConfig()`), asked by one predicate with the storage preset's rule, `plannerTakes`
  (`planner/planner-fittings.ts`), for a candidate module and a finished plan; the platform's configuration has no new
  key. The Cabinets panel (`kitchen-panel.ts`, `offer.kitchenPresets`) and `addKitchenUnit` (refused, with a message,
  through `SceneCommandOptions.catalog`). The Add sheet and starter links (`offersPreset`). Sketch (below). The design
  spec and the agent API: `buildFromSpec(spec, id, { offer })` refuses wardrobes not offered (`wardrobes[i]`), a shape
  not offered (`wardrobes[i].shape`) and a drawn layout holding a fitting not offered (`wardrobes[i].layout`), and its
  Auto design keeps to the offered fittings; `checkSpec` and the welcome's spec worker pass the installed catalog's offer.
- **Sketch.** A ready-made sketch shows when the business offers it, its piece's kind, a storage template's preset and
  every fitting of the piece it builds (`offeredSketchTemplates`, `sketch/sketch-catalog-offer.ts`); a group with none
  is not drawn, and with none at all the bar says "Nothing ready-made here: draw your own." Storage templates start at
  the size a new piece of their preset starts at under the business (`sketchCatalog(startOf)`, wired from
  `storagePieceSize`, `catalog/stamp.ts`). A space's Inside shows only offered fittings (`fittingChoices(design,
  offersFitting)`, `quickFills`; Hanging when `railKind` can pick an offered rail); a space keeps the fill it has. The
  sketch is built and read with the offer too (`sketchToDesign(s, offersFitting)`, `sketchProblems`, `designToSketch`):
  a Hanging space takes the tallest offered rail it fits, and a saved rail it would not build again reads as kept
  fittings, so redrawing a piece keeps what it holds.
- **No fallback.** Every reader takes the offer, or its `offersFitting`, as a required parameter or port; there is no
  "absent: everything is offered". The offer's `offersFitting` reads its offered `fittings` entries (B47); the rule
  over a limit is `fittingOffered(limit, kind)` (`wardrobe/fitting-offer.ts`), which `plannerTakes`, the add command and
  the catalog checks ask. Both answer alike for every registry fitting.
- **What a profile must offer.** With kitchens, the preset a kitchen starts from: the kitchen-presets `starting` slot's
  stated default (B91, read by `startingKitchenPreset(catalog)`, `kitchen/kitchen-collections.ts`; furnidraw and the
  fixtures state `base`, the slot's platform default), which the business offers with its unit and its fittings
  (`offeredFurnitureCanStart`, at `collections.kitchen-presets`).
- **Not readers.** Saved-design codecs, `fitting()`, `kitchenPreset()`, `kitchenUnit()`, `piecePreset()`,
  duplication, Reset, `fittingFit` and `addKinds` (`furniture/fitting-fit.ts`: what a piece **can** take, on every known kind), the
  drawings, Make and the engine. A saved design holding what is no longer offered opens, edits and saves as before.
  The fixed lists of per-kind rules (the planner's, `costing.js`, `ANGLE_CUT_KINDS`, the presets' `fittings`, the codecs'
  kind lists, the kitchen fittings' `units`) are the platform's (`scripts/closed-lists.json`): a fitting kind and a unit
  type are code, which a business narrows but cannot add. A business's own unit type (B73, below) is a platform unit
  under its own name, so it adds no unit to these lists.
- **Known limits.** Auto design narrows by dropping plans: a need that no offered fitting holds still drives the search,
  so a business offering few fittings can get no plan (a 300 cm wardrobe with only rails, shelves and drawers); recorded
  for B55.
- **Appliances (B47).** There is no `appliances` collection: a business's appliances are its offered fittings with the
  `appliance` trait (sink, hob, oven, fridge, microwave, dishwasher, hood today), so one oven has one answer. A business
  offers a subset with `fittings.retired` (`kitchen-studio` retires the microwave and dishwasher) or `fittings.allow`;
  the presets that hold a retired one drop out (`kitchenPresetOffered`). A worktop fixture is offered only with its
  appliance: a kitchen unit whose `fixture` is a fitting with the `appliance` trait (`unitAppliance`,
  `kitchen/kitchen-design.ts`: `sink-top` and `hob-top`; the wall shelf is not one) is offered only when that fitting is,
  passed to the leaf as `KitchenPresetChoices.appliance`, so the Sink or Hob card, its refusal and an own unit type based
  on it follow. Add item's intent line names the worktop fittings the unit allows and the business offers ("a sink or
  hob"; none, no clause). A saved design holding an appliance no longer offered opens, edits and duplicates with it.
  Appliance models (makes, niche sizes, a fridge's dimensions) are B57.

## Own storage presets

B63. A business adds storage pieces of its own to `piece-presets` (`PIECE_PRESETS_COLLECTION.ownItem`,
`furniture/furniture-collections.ts`): its "Oak chest", a chest of drawers 100 cm wide that it files under Chests.

- **What one is.** A platform preset (`basedOn`) under the business's own id (`b:<business>:<id>`), name, description
  (absent: the base's), category (a choice of `furniture-categories`) and starting size (`widthCm`, `heightCm`,
  `depthCm`, each optional, whole cm). It keeps its base's holds, fittings, doors and look. `basedOn` is a fixed list of
  the platform's presets read from `PIECE_PRESETS`, not a collection reference: a piece-preset field cannot point at its
  own collection, and an own preset is never a base. `build` gives `{ ...base, id, name, description, category, basedOn,
  size, ownSize }`, `ownSize` holding the axes the business set, and the layout, front style and handle below when
  given. Own presets in Sketch are B75 (below).
- **Lookups.** `piecePreset(id)` reads the registry, else the installed catalog's known items (`installed-items.ts`),
  retired ones included, so a saved design of an own preset keeps opening after the business retires it (D3).
  `createPresetDesign(id)` returns `undefined` for an id nothing knows: Reset then resets the piece as a plain design and
  keeps its preset, size and kind; `presetChoice` gives `{}`.
- **Sizes.** An own preset has no size kind or parameter of its own: `sizeKindOf` gives it its base's
  (`basePresetOf`, `storageKindOf`). It starts, on each axis, at the size the business gave it, else the base kind's
  business starting size, else the base's size (`storageStartingValues`, `catalog/starting-values.ts`), so its own size
  wins over the business's starting size for its base, as a kitchen preset's does.
- **Catalog checks.** `offeredStoragePresetsFitSizeLimits` holds every offered own preset's starting size inside its
  base kind's business limits, and `ownStoragePresetsAreFiled` refuses one filed under a category the business does
  not offer; both at `collections.piece-presets`. The fields hold a size to the widest storage range
  (`STORAGE_PLATFORM`, `furniture/size-kinds.ts`) and `check` to its base kind's (a chest no lower than 60 cm).
- **Who reads it.** `furnitureOffer(port).storagePresets`: the offered `piece-presets` entries whose kind is offered,
  in collection order (the platform's, then the business's own); `offersPreset` and the Add sheet's tiles read it. The
  Add sheet draws a card per entry at the size it starts at (`piecePresetButtons(presets, startOf)`, `startOf` being
  the stamp's `storagePieceSize`). A starter link passes any preset id to the offer
  (`?starter=piece&preset=b:joinery:oak-chest`), which decides.
- **Saved designs.** `piecePreset` stays the saved field, now a string; a platform design saves what it saved before.
- **A layout (B74).** An own preset may carry what a new one opens with: `layout`, the boards, fills and fronts in the
  design spec's `layout` form (a `SketchNode`; joinery's Oak chest: `{ "fill": "drawers", "count": 4, "front": "open" }`),
  and `frontStyle` (`front-styles`) and `handle` (`handles`), all optional; platform presets have none. `layout` is a
  `sketch` field: `checkField` holds its shape to `sketchNodeShapeProblems` (`sketch/sketch-shape.ts`), the spec's own
  rule (`sketch-shape.test.ts` holds it to `sketchNodeSchema`), and the profile codec takes it as `z.unknown()`. The
  item's `check` builds the layout on the piece the preset makes (its base's design at the own starting size, through
  `sketchToDesign`) and refuses each `sketchProblems` entry and each shelf or drawer fill its base does not take at
  `layout.<step>` (`layout.a.b`; the frame at `layout`) (`furniture/preset-layout.ts`). The catalog check
  `ownStoragePresetsOpenWithOffered` holds an offered own preset to what the business offers: its layout on a new one as
  the business makes it (stamped as `createEditorState` stamps it, through `applyDefaults` in `catalog/stamp-defaults.ts`:
  the business's starting size, boards and plinth) with the fittings it offers (`fittingOffered`), its front style and its
  handle, at `collections.piece-presets.own[<i>].<field>`. A layout is applied once, when a piece is
  created (`createEditorState`, after the stamp, at the stamped size, with the offer's fittings; then `withFrontStyle` and
  `withHandle`), so Add furniture, starter links and reset all open with it; reset lays it out at the size the piece
  keeps, and is refused with the reason where it does not fit there. A saved piece keeps its own sections (D3), whatever
  the business later does with the preset; a changed layout under the same id is refused by `checkRetirement` (B71),
  which compares it as data. A new piece that the layout does not fit throws rather than opening empty; the catalog
  check builds the same piece, so a profile it accepts does not reach that.
- **In Sketch (B75).** Each offered own preset is a storage template in Sketch's "Start from", after the platform's
  templates and in the collection's order (`sketchCatalog(startOf, presets)`, the sheet passing
  `offer.storagePresets`; only those `basedOn` a platform one become templates there): its id and name, at the size it starts at, drawn with its layout
  (`presetLayoutSketch`, the one way a layout is drawn out, shared with `presetLayoutDesign`) or else its base preset's
  (`STORAGE_LAYOUTS`). It is offered when the preset is (`offersPreset`) and its kind and fittings are; the
  `sketch-templates` collection lists the platform's templates only and narrows only those. Built, it makes a piece of
  the preset ("Oak chest 2"), as every storage template now makes its own preset's piece (see [Sketch](sketch.md)).

## Own kitchen unit types

B73. A business adds kitchen unit types of its own to `kitchen-units` (`KITCHEN_UNITS_COLLECTION.ownItem`,
`kitchen/kitchen-collections.ts`): kitchen-studio's "Base 45", code B45, a base unit 45 cm wide.

- **What one is.** The collection holds `KitchenUnitType` (`kitchen/kitchen-unit-types.ts`): the platform's units, made
  once from `KITCHEN_UNITS` (`KITCHEN_UNIT_TYPES`, `id === unit`), and a business's own: `id` (`b:<business>:<id>`),
  `unit` (the platform unit it is based on), `name`, `code` (optional, a maker's catalogue code, 12 characters),
  `description` (absent: the base unit's) and `ownSize` (the axes the business set). The fields are `name`, `code`,
  `description`, `basedOn` (a fixed list of `KITCHEN_UNITS`, read from the registry, never copied) and `widthCm`,
  `heightCm`, `depthCm` (optional, held by the fields to the widest unit range and by `check` to the base unit's `sizes`,
  by path; a unit with no size kind, a filler, end panel, sink, hob or shelf, takes no own size). Own kitchen presets
  with parts of their own are not offered.
- **Saved designs.** `unit` stays the platform key (`KitchenUnitKey`), and the codec refuses any other id there by
  path. A piece of an own type saves its id beside it as `unitType` (`collectionId(known, 'kitchen-units')`), refused by
  path on anything but a kitchen, as a platform id, or under a `unit` other than its `basedOn`. Everything that builds,
  fits, sizes or checks the piece (fittings, rules, drawings, Make, the engine) reads `unit`, so an own unit takes
  exactly its base unit's fittings. A retired own type stays known, so its designs keep opening (D3).
- **Names.** `unitTypeOf(design)` is the one reader of a piece's unit name and code: the own type among the installed
  catalog's known items (`installed-items.ts`, retired included), else the platform unit (also when no catalog is
  installed, as on the server). `unitTypeName` gives `<code> <name>`. `pieceName` (the drawings' schedule and sheet
  titles, plan and appliance notes), the kitchen command's piece names and the Add item intent read it.
- **The Cabinets panel.** `furnitureOffer(port).kitchenPresets` holds `CabinetPreset` entries: the offered platform
  presets, then a card per offered own type whose base unit and that unit's plain preset are offered, made as a plain
  preset of it (`ownUnitPreset`: `{ key: <own id>, unit: basedOn, name, parts: [], unitType, ownSize }`). The panel
  draws it at its own size, described by its unit type. `addKitchenUnit` takes its key (the scene commands' `presetOf`:
  a platform preset, else a card the offer holds): the piece is its base unit with `unitType` set, starts at the own
  size through the stamp's `own` (`unitTypeStartingValues`, `catalog/starting-values.ts`: the base unit's starting-size
  keys, not `presetSizeKeyOf`, which only a registered preset has) and is named by `unitTypeOf` ("B45 Base 45 1").
- **`kitchenUnit()`** reads platform units only: no key is the first unit, and a key nothing defines throws
  (`Unknown kitchen unit: <key>`) rather than becoming a base unit.
- **Catalog check.** `offeredUnitTypesFitSizeLimits` holds every offered own type's own size inside its base unit's
  business limits (at `collections.kitchen-units`), on each axis it sets to other than the base unit's starting size, as
  `offeredStoragePresetsFitSizeLimits` does for own storage presets.

## Own hinges and handles

`HINGES_COLLECTION` and `HANDLES_COLLECTION` (`src/domain/wardrobe/front-collections.ts`) build their `ownItem`
definitions from `OWN_PRODUCT_FIELDS` (`src/domain/hardware/own-product-fields.ts`) and each entry's `ownVariant`
(`HINGE_ENTRY`, `HANDLE_ENTRY`). See [adding-an-accessory-for-a-business.md](adding-an-accessory-for-a-business.md)
for the datasheet fields and rules.

- **Hinge rules and slots.** `HINGE_RULES` (`src/domain/wardrobe/hinges.ts`) defines the ordered roles (`corner`,
  `glass`, `zero`, `wide`, `standard`) and their slots (`corner`, `glass`, `pull-outs`, `by-a-wall`, `doors`).
  A business's new pieces stamp explicit slot defaults into `fronts.hinges[role]`; `resolveHinge` returns a leaf's
  explicit `hingeKind`, else `fronts.hinges[role]`, else the role's platform hinge. A business that narrows
  `hinges.allow` must keep the platform hinges for the roles it does not replace: leaving any rule slot with no
  offered hinge fails `resolveCatalog` naming the slot.
- **Handle roles.** An own handle names a platform `role` (`bar`, `knob`, `edge`, `recessed`, `profile`, `full`)
  for its placement, fixing, 3D geometry and fallback card art. `Doors & handles` lists `catalog.offered('handles')`
  through `CatalogPort`, showing each own handle's picture (or role art), name and code.
- **Lookups, Make and limits.** `hinge(id)` and `handleKind(id)` read `installed-items.ts` before falling back to
  the platform registries. Make records `item` on hinge and handle fittings so the hardware list, Make panel and 3D
  view resolve them by id rather than size text. `pieceHardwareLimits` expands `HINGE_ENTRY` to each distinct
  resolved hinge on the piece's hinged leaves so own hinge board-thickness ranges narrow front/carcass limits and
  name the hinge in the hinged-leaf finding.

## Other hardware types (B48)

Every `HARDWARE` entry has variants and declares `variantChoice`. The twelve `'alternatives'` entries whose collection
holds their variants declare `collection` and get it from one generator, `HARDWARE_COLLECTIONS`
(`src/domain/hardware/hardware-collections.ts`): `drawer-runners`, `wardrobe-rails`, `shelf-supports`, `pull-down-rails`,
`trouser-racks`, `pull-out-baskets`, `legs`, `wall-unit-hangers`, `wall-brackets`, `shelf-brackets`, `corner-mechanisms`,
`lift-fittings`, listed in `COLLECTIONS` after the others. Their keys are branded (`HardwareCollectionKey`,
`hardwareCollectionKey(entry)`) so `COLLECTIONS` keeps its literal keys. Own products: see
[adding-an-accessory-for-a-business.md](adding-an-accessory-for-a-business.md#own-products-of-the-other-types-b48).

- **The piece's choice.** `construction.hardware` (entry key → item id), saved only where it differs from the
  platform's variant, read by `pieceVariant(design, entry)` (installed items first, else the entry's variants, else its
  default) and written by `withHardwareVariant` (`hardware/piece-variants.ts`). The project codec checks it with
  `hardwareSchema(known)` (`infrastructure/serialization/hardware-schema.ts`). A design saved before B48 has none and
  reads every entry's platform variant. The design spec takes no hardware choice: the stamp gives a spec-built piece
  the business's defaults.
- **An optional slot.** Each generated collection has one slot, `pieces`, with `optional: true`
  (`CollectionSlot.optional`): a business may offer no item for it, and then the slot needs no default and
  `resolveCollection` raises no problem. When it offers an item the slot accepts, it states a default as for any slot
  (B91: one left out is a gap, `collections.legs.defaults.pieces.wardrobe: is not stated`).
- **The offer rule.** A fitting is offered only when every alternatives entry it names that has a collection offers
  an item: `fittingHardwareOffered` (`wardrobe/fitting-offer.ts`), asked by `furnitureOffer` before `fittingLimitOf` and
  `offersFitting`, so every reader of the offer follows. `kitchen-studio` offers no lift fittings, so its flap drops. A
  cargo pull-out without its mechanism cannot be said: `cargoMechanism` is a `parts` entry with no collection; leave
  `cargo` and `pantry` out of `fittings`.
- **Sliding systems** take no slot: the gear follows the person's carriage and track choice (`slidingSystem`), narrowed
  by `sliding-systems` (B83).
- **Known limits.** An own product draws as the platform model in 3D; an own rail uses the platform rail's front-facing
  needs; the parts entries take no own products.

## Own front styles

`FRONT_STYLES_COLLECTION` (`src/domain/wardrobe/front-collections.ts`) takes a business's own front styles (B20): its
`ownItem` is built in `front-style-items.ts`. A style is a geometry from `FRONT_GEOMETRIES` and its numbers (see
[doors.md](doors.md#front-styles-b20)); only the geometries are code.

- **Fields.** `OWN_PRODUCT_FIELDS` (name, code, supplier, picture), `geometry` (a choice of `FRONT_GEOMETRIES`), every
  geometry's number fields, each shown and accepted only for its geometry (`when: { key: 'geometry', values }`, see
  [adding-a-collection.md](adding-a-collection.md#a-field-for-some-values-of-another-when)), `decors` (the material families
  it is made in), and optionally `overlays` (narrowing the overlays its geometry hangs with, from `front-overlays`),
  `fallback` (a platform style whose geometry fits every leaf: today the slab) and, for a geometry that holds one, `infill`
  (a material accepted on fronts, so glass stays a filter over materials).
- **Check.** `frontStyleProblems`: its numbers are exactly its geometry's, each within the platform limits (the problem
  names the field and the limit: `own[0].stileMm: must be between 20 and 150`); a field of another geometry is refused
  (`is not a field of a shaker geometry`); it hangs with some overlay; its fallback and infill are allowed. The limits are
  wide until sourced. A client picks a style whole, so a business narrows a style's numbers by the values it gives its own
  styles; there is no per-design style number for a `ParameterLimit` to bind.
- **Lookups.** `frontStyle(id)` reads the installed catalog's known items (as `piece-presets.ts` does), so an own style
  (`b:<business>:<id>`) resolves in `resolveFronts`, `withFrontStyle`, `madeStyle` and every reader; the platform's list
  only where no catalog is installed. A style id the catalog does not know is made as the platform slab.
  `LeafSettings.style` and `DesignFronts.style` are catalog ids; the saved form is unchanged.
- **Offer.** It is fixed under its id (B71), offered per piece and per leaf (`offeredItem`, B68), has defaults per
  `fronts` slot and retires and renames like any collection item. The Doors & handles picker
  (`door-style-picker.ts`) lists `catalog.offered('front-styles')` and `('front-overlays')`, each card drawn from the
  style's geometry and numbers (`front-style-art.ts`): minimal's shows only Shaker.
- **Make and the cut list** name an own style by `styleLabel` (joinery's `Door, Shaker 80/8`).
- **Fixtures.** joinery offers Shaker 80/8, Slatted oak and Glazed frame (`front-styles.own`); minimal offers Shaker
  alone (`tests/fixtures/businesses/README.md`).

## Own finishes and material families

B82 opens the handle finishes, the accessory finishes (the fittings inside) and the material families as collections
with own items (`src/domain/materials/material-collections.ts`). Every lookup by id reads the installed catalog.

- **Own finishes.** `handle-finishes` and `accessory-finishes` take `name`, `code`, `colour`, `sheen` (`matte`, `satin`
  or `polished`: `FINISH_SHEENS` in `hardware/handles-hardware.ts`, a fixed platform list because it is how a metal takes
  light in 3D) and an optional `swatch` picture; a handle finish also an optional `frameColour`, the aluminium frame of a
  sliding leaf (absent: `#242426`). The platform entries carry the same fields, so each draws as before: matte black is
  `matte`, the other handle metals `satin`, champagne's frame `#c2b69c`; the three accessory finishes are `satin`, the
  one look the fittings always had.
- **One lookup each.** `findHandleFinish(id)` (`wardrobe/handles.ts`) and `findAccessoryFinish(id)`
  (`materials/configured-materials.ts`) read the installed catalog's known items, then the platform list;
  `handleFinishDef` / `accessoryFinishDef` draw an unknown id as the platform's first finish and never throw.
  `HandleFinish` and `AccessoryFinish` are string ids. `withHandleFinish` / `withAccessoryFinish` accept a known id; the
  3D view (`cabinet-materials.ts`, a leaf's own handle, the trouser rack), `handleLabel`, the hardware and accessory
  descriptions (material schedule, image prompt) and the panels read the item. Lists print a finish by its name in lower
  case with an own finish's code (`smoked bronze (ADB-SB)`); a platform accessory finish keeps the words it always had
  (`brushed steel`).
- **Push to open** stays the platform finish `handleless_tip_on` (`PUSH_TO_OPEN`), compared through
  `resolveHandle(...).none`. Doors & handles and a leaf's handle popover show its card only where it is offered (a piece
  already on it keeps it); an own finish is always a colour.
- **Material families.** `material-families` holds the eight platform families, each `{ id, name, basedOn: id }`, and a
  business's own: `name` and `basedOn`, a fixed choice of the platform families because it chooses physics. An own
  material's `category` and an own front style's `decors` ("Made in") choose from it; an unknown family is refused at
  its field. The material's build reads the family through `OwnItemBuildContext.item` and sets `category` to its
  `basedOn` (physics, zones, glass behaviour and the browser's filters all read `category`, unchanged) and `family` to
  the own family's id. `madeIn(style, decor)` (`front-styles.ts`) is the one rule for whether a style is made in a
  material: the style names the decor's `family` or its `category`.
- **Glass** stays a filter over materials. A sketch's `glass: 'glass' | 'mirror'` is a kind of door: `glassDecor` takes
  the first glass or mirror front among the business's offered materials, and `isMirror` (`decor-types.ts`: made as a
  mirror, or a mirror `glassStyle`) tells them apart, never a name.
- **Fixtures.** joinery offers Smoked bronze (`ADB-SB`, its wardrobes' handle-finish default), the family Oiled wood
  (based on real wood veneer) and an oiled walnut in it (`business-finishes-joinery.test.ts`).

## Sliding-door choices

B83 makes what a business offers of sliding doors collections (`src/domain/wardrobe/front-collections.ts`; see
[doors.md](doors.md#sliding-doors-what-a-business-offers-b83)).

- **`sliding-leaf-builds`**: Plain and Aluminium frame, platform items only (a build is a geometry in code), no slot.
  A business narrows them with `allow`.
- **`panel-layouts`**: One, Two, Three and Five panels, and own items: `name` and `transoms` (a `list` of
  `heightPercent`, 10 to 90 %, each once), built as shares of the leaf's height and checked by `panelLayoutProblems`.
- **Gear through `sliding-systems`**: a carriage and a track count name one system, so the offered systems say both
  (`offeredSlidingGear`); there is no carriage collection.
- **Start and refusal.** `slidingStart` decides the build and gear a piece starts sliding on from the offer, read by
  `setSlidingDoors` and `buildFromSpec`; a profile that offers sliding systems must offer a two-track one and a build
  (`offeredSlidingCanStart`). A new build, system or layout goes through `offeredItem`; a saved one is kept (D3).
- **Fixtures.** minimal offers board leaves only; joinery offers its own layout Low rail (one transom at 30 %)
  (`business-sliding-doors-minimal.test.ts`, `business-sliding-doors-joinery.test.ts`).

## Features

The feature registry (`src/domain/features/feature-registry.ts`) classifies every optional tool, panel, link, agent tool and endpoint into sixteen features, with everything else recorded in `CORE_ACTIONS` and `CORE_PANELS`:

| Feature key | Requires | Applies to | Main surfaces |
| --- | --- | --- | --- |
| `auto-design` | — | `module.autoDesign` | `auto` action, `#wizard` |
| `sketch` | — | `module.sketch` | `sketch` action, Draw your own, spec `layout`, Sketch sheet |
| `make` | — | all pieces | `make` action, Make mode toolbar and Parts panel |
| `assembly` | `make` | all pieces | `make-assembly` action, Assembly Studio |
| `credits` | — | all | Credit wallet, balance, buy sheet, `?checkout=` / `?order=`, `/api/credits*` |
| `drawings` | `credits` | all | `drawings` action, technical drawings viewer, Make PDF and cut-list exports |
| `ai-images` | `credits` | all | AI image button and dialog, `/api/design-images` |
| `studio` | — | all | Studio view mode, walls/openings/ceilings/fixtures/furnishings tools and panels |
| `design-check` | — | all | Design check panel (findings, passport, changes) and menu entry, `inspect_design` agent tool |
| `price-estimates` | — (operator-granted) | all | Design check Price tab, Make estimate card, `inspect_design` prices (not agreed for a business in the pilot directory, D9) |
| `marketing-site` | — (operator-granted) | all | No editor surface: the console line and the WebGL error page point agents to `/llms.txt`; the build writes its one holder's entry into every page it makes (B86); B89 serves the marketing pages, `/llms.txt`, the sitemap and an indexable robots.txt from it |
| `welcome` | — | all | Welcome setup, "Plan from what I own", `?welcome=`, fit reveal |
| `moods` | — | all | Look panel, time-of-day lighting dial |
| `sharing` | — | all | Share menu entry, `#design=` links |
| `account` | — | all | Account sign-in / sign-up sheet and keep-work offer; agreed, the editor saves to the cloud; `/api/account/merge` |
| `analytics` | — (needs a business id) | all | First-party product analytics, `/api/analytics` ([analytics.md](analytics.md)) |

Each feature resolves under `profile.features["<key>"]: { clients, staff }`, both stated in every profile (B91: a feature left out is refused, never `defaultFor`, which only the registries' own profile and `npm run profile -- adopt features.<key>` read), rejecting unknown keys and rejecting switching a feature on when something in `requires` is stated off. `CatalogSource.agreement` carries the operator's allowed feature keys outside the business profile; switched-on features outside `agreement` resolve off and record notes in `catalog.notes`. Features marked `operatorGrant: true` (`price-estimates`, D9, and `marketing-site`) are granted by the operator only: an agreement may list one, and it is agreed only when listed by name; with no agreement (`platformCatalog()`) every feature is agreed. The pilot directory (`checkPilotAgreement`) refuses them beside `credits` and what requires it, so a pilot record has neither until B61; furnidraw's own record (`pilot: false`, B86) lists every feature, the grants included.

What tells furnidraw from a business is these agreements, not the page (B88). `appAgrees(key)` (`src/app/audience.ts`) is `false` while nothing is installed, otherwise the installed catalog's `features.get(key).agreed`: the operator's agreement, not the audience's switches, so a business's choice for clients never switches off cloud saving. Product analytics asks `appAgrees('analytics')` each time it tracks or sends, cloud saving `appAgrees('account')` (`prepareSession`), and the console line and the WebGL error page name `/llms.txt` when `appAgrees('marketing-site')`.

**The server checks them too (B90).** Every `/api/*` endpoint belongs to one feature: `featureForEndpoint(path)` finds the feature that lists the path or a listed path it lies under (`/api/credits/orders/<id>` is under `/api/credits/orders`, so it is `credits`'); `account` lists `/api/account/merge`, `credits` its endpoints and the test-mode checkout pages (`/api/payments/test/checkout`, `/api/payments/test/complete`). `handleApi` (`src/app/api-router.ts`) asks `featureRefusal` (`src/app/api-features.ts`) before any handler runs, so a refused request never reaches auth, Gemini or the ledger: a feature that is off for the request business's catalog (`featureOn(catalog, key, sessionAudience(...))`, `'clients'` until B39) answers 403 `{ "error": "feature-off", "feature": "<key>" }`, whatever the page sends. `POST /api/credits/spend` is also refused when the feature whose `paidAs` is the body's `feature` is off (`technical-drawings` while `drawings` is off); `/api/design-images` is `ai-images`', which requires `credits`. The endpoints that belong to no feature are listed once, in `UNOWNED_ENDPOINTS`: the payment webhooks (`/api/payments/<provider>/webhook`: a payment allowed at checkout is credited even if credits are since switched off) and the CSP report (`/api/security/csp-report`). `feature-endpoints.test.ts` walks every route the API answers.

`featureOn(catalog, key, audience, piece?)` (`src/domain/features/feature-on.ts`) checks platform existence, `appliesTo(piece)`, operator `agreement`, business audience choice and transitive `requires` purely from the resolved catalog. `src/app/audience.ts` builds the editor's `FeaturesPort` via `sessionAudience(session)` (`'clients'` until B39). Switching a feature off hides ways in and avoids mounting panels, listeners and credit/agent surfaces while keeping any existing room, sketch or drawing data in saved designs intact.

## Construction methods

A method family is one choice about how a piece is built (on a plinth or on legs; how the carcass is joined), and each
way of making it is one method entry (`src/domain/construction/method-registry.ts`, the platform's list in
`methods.ts`; [adding-a-construction-method.md](adding-a-construction-method.md)). B26 built the kit; B28 added the
platform's first family, `base` (`construction/base-methods.ts`): `plinth` (a plinth frame, wardrobes' and storage
pieces' default, not offered for kitchen units, whose run's plinth board is the kitchen's) and `legs` (adjustable legs
with a clip-on plinth board, kitchen units' default, on any piece). The public app states each kind's platform default
(`familyDefault`), which every new piece already reads, so it saves no method. B58 adds the joints and backs.

A business chooses under `profile.methods["<family>"]: { allow, declined, defaults }`, every method of the family in one
of the lists and a default for every kind the family applies to (B91):

```json
{
  "methods": {
    "base": { "allow": ["legs"], "declined": ["plinth"], "defaults": { "kitchen": "legs", "wardrobe": "legs" } }
  }
}
```

`checkMethods` (`construction/methods-section.ts`) refuses, each at its path: an unknown family (`methods.<family>`), an
unknown method (`methods.<family>.allow[<i>]`, `.declined[<i>]` or `.defaults.<kind>`), a method listed twice, a default
for a kind the family does not apply to or that `allow` leaves out, and a default whose method does not apply to the kind
(`methods.base.defaults.kitchen`: "plinth does not apply to Cabinets"). A family, list or default left out is a gap (`profileGaps`). `resolveMethods` gives `offered(family)` and
`defaultFor(family, kind)`, the business's; the port gives `offeredMethods(family)` and `defaultMethod(family, kind)`.

The stamp writes a family's default method for the piece's kind only where it differs from the method the piece reads (`stampMethods`),
after the collection slots and before the parameters, so a method's own parameters, which apply only while it is the
piece's (`gateByMethods`), are stamped after it. A piece saves its methods as `construction.methods`; domain code reads
them with `pieceMethods(design)`. A saved method the registry no longer knows is dropped by the codec and the piece kept.

What a method builds reaches every consumer through the kit (B28): its boards and Make fittings through its `parts`
builder (`METHOD_PARTS`, `make/method-parts.ts`), its hardware through `methodHardware` (the piece's hardware limits,
Make's buy list), its 3D model through `METHOD_MODELS`, and its limits through `rangeForParameter`, which narrows a
piece's range by them and names the method (`Plinth frame`). A parameter's `off` (`plinthHeight`: 0, no plinth) is
buildable on every piece; whether a business offers it is its own limit's. So on a plinth frame `plinthHeight` takes 0
and 5–30 cm and refuses 3 cm ("Choose 5–30 cm here: anything else cannot be built with Plinth frame."); on legs it takes
3 cm. A business default its own default method cannot build is refused by `parameterDefaultsBuildOnMethods`
(`parameters.plinthHeight.defaults.wardrobe`: "3 cm cannot be built on Plinth frame (5 cm or more; 0 for none)").

The `corner` family (`construction/corner-methods.ts`) is how a rounded carcass corner is made: `butt` (square, every
kind's default), `kerfed` and `laminated`. A workshop that declines both rounded methods shows nothing about corners and
its commands refuse them; the `cornerRadius` range is narrowed by the offered method's least bend. FurniDraw allows all
three; the `rounded` front style is a `front-styles` item. See [rounded-corners.md](rounded-corners.md).

There is no per-piece base picker in the editor yet: a business sets the base per kind and the stamp writes it. The
`joinery` fixture puts its wardrobes on its own Sockel 120 legs (`methods.base.defaults.wardrobe: "legs"`).

### An own leg's height

An adjustable leg winds only between its lowest and highest height. A business's own leg (the `legs` collection) may give
them, `heightMinMm` and `heightMaxMm` (20–400 mm, both or neither, the lowest first), built into the variant's `heightMm`
(B85). The `legs` method names the leg as the hardware that limits the plinth (`hardwareLimits: { plinthHeight: 'leg' }`),
so on a piece that stands on that leg `plinthHeight` is limited to the range, named by the leg, in the same
`rangeForParameter` step as the method's own limits (`methodLimitsFor`). The platform leg gives no range, so the public app
keeps its ranges, and an own leg with none changes nothing. `off` (0, no plinth) is never refused by a leg; whether a
business offers it is its own limit's.

`joinery`'s Sockel 120 is 100–150 mm. A joinery base unit or wardrobe, stamped on it, takes 10–15 cm: 9 or 16 is refused
with "Choose 10–15 cm here: anything else cannot be built with Sockel 120.", and the kitchen plinth field offers 10–15 cm
(joinery's own 10–16 cm is wider). The profile check stamps the business's default leg for each kind and looks it up in
the profile itself, so a default of 16 cm for wardrobes is refused at `parameters.plinthHeight.defaults.wardrobe`: "16 cm
cannot be built on Sockel 120 (10–15 cm; 0 for none)". A plinth saved outside the leg's range opens as it is (D3); only
new values are refused.

### The live check under a studio

The live check (D6) is the engine's evaluation, the assembly gate and the drawing release, and all three read each piece
as the installed catalog builds it: its methods, its own hardware and its own fronts (B32). A saved setting the piece's
methods or hardware cannot build is the critical finding `method-limit:<mark>:<key>` (the `methodLimits` manufacturing
rule, the profile check's `methodLimitBreach` text): a joinery wardrobe saved at 16 cm on Sockel 120 is blocked in all
three with "W1 Plinth height 16 cm cannot be built on Sockel 120 (10–15 cm; 0 for none)", and keeps its value (D3). A
value outside the business's own range but inside what the method and hardware build (a joinery 9 cm plinth on a plinth
frame) is not a finding: the business's limit binds edits only. The release also fails closed on every blocker the gate
holds (drilling, buildability), and an own front style's parts (`Door, Shaker 80/8`) are counted as the cutting list
names them. `live-check-joinery`, `live-check-kitchen-studio` and `live-check-minimal.test.ts` prove it per fixture.

## The studio by address

A business's studio is selected by the request host through `BusinessDirectory` (`src/application/business/business-directory.ts`). B35 provides the file adapter (`src/infrastructure/business/file-business-directory.ts`); B38 swaps in the database adapter behind the same port.

- **Hosts (B89).** Every host is served from a directory entry, looked up in the built index by `hostEntry(host, table, baseDomain)` (`src/domain/business/business-host.ts`), in this order: a record's own `hosts` (furnidraw's lists `furnidraw.com` and `www.furnidraw.com`); the development mapping (`localhost`, `127.0.0.1`, `[::1]` and any host under `.workers.dev`, mapped to furnidraw); a single label before `BUSINESS_BASE_DOMAIN` or `localhost` that names a record without hosts. A record that lists hosts is served on them only, never on a label, so `furnidraw.localhost` and `furnidraw.<base>` are unknown hosts. Anything else (nested labels like `a.joinery.<base>`, unknown ids) is unknown (404). The file adapter reads the index for every host and a missing or unreadable index answers unknown for all of them, furnidraw.com included; it remembers the index and each profile once read well (a missing or unreadable read, a transient ASSETS failure included, answers unknown on that request and is read again on the next), and the Worker keeps one directory per ASSETS binding, so an isolate reads them once. `HostAnswer` is `entry` (the entry), `unavailable` (a suspended record: 503 with a plain noindex page naming the business and no FurniDraw branding) or `unknown`. There is no platform kind: the guard (`hostRuleIssues`) refuses a `kind` compared with `'platform'`, `PLATFORM_HOSTS` and a fixed host list in `src/` and `scripts/business-directory.ts`.
- **One path, by agreement (B89).** `entryRoute(path, entry)` (`src/infrastructure/business/entry-serving.ts`) decides for every entry, from its agreement and never its id; the Worker (`serveEntry`) and the dev middleware only adapt the request and the response. `/_businesses*` answers 404, `/business-assets/*` comes from the entry's own assets (404 when it has none), then `protectRequest`. With `account`, `/api/*` goes to the API and the CSP carries `report-uri`; without it `/api*` answers 404 and the CSP does not report. Each endpoint is then checked against its feature (B90, [Features](#features)). With `marketing-site`, the built pages, `/robots.txt`, `/sitemap.xml`, `/llms.txt` and `/manifest.json` are served as built (in dev, Vite and `marketingSite()` serve them); without it `/llms.txt` and `/sitemap.xml` answer 404, robots disallows everything, the manifest and the editor page (at `/`, `/editor`, `/editor/` and `/editor.html`) are rewritten for the entry, and any other HTML answers 404. The marketing site's canonical origin is `https://` and its entry's first host (`siteEntry().origin`, passed to `seoHead`).
- **Folder format.** `businesses/directory.json` (furnidraw's own record, B86) and `tests/fixtures/businesses/directory.json` (the pilot fixtures plus `closed`) list `{ id, status, name, pilot?, agreement, profile, assets?, hosts? }`. `businesses/directory.json` also holds the development mapping, `"development": { "entry": "furnidraw", "hosts": ["localhost", "127.0.0.1", "[::1]"], "hostSuffixes": [".workers.dev"] }`, the only place those hosts are written; a source without one serves no development host (B89). A record id is `BUSINESS_ID_PATTERN` alone (`isBusinessRecordId`), so `furnidraw` is a record; `furnidraw.<base>` and `furnidraw.localhost` stay unknown hosts because furnidraw's record lists its own hosts (B89). `pilot` is optional and true unless the record says `false`: B35's pilot limits (`checkPilotAgreement`) hold only pilot records, and furnidraw's says `false`, so its agreement may list `credits` and the operator grants. Since B38 a pilot record may agree `account`, `sharing` and `analytics` (its designs belong to its business); `pilot` stays, holding only `credits` (with `drawings` and `ai-images`) and the operator grants, until B61. `assets` is optional: a record without it may reference no `asset:` file, nothing is copied, and the normalized record still says `<id>/assets/`, so `/business-assets/*` answers 404 on its host.
- **Build check.** The `businessDirectory()` Vite plugin (`scripts/business-directory.ts`) validates every entry before copying into `dist/_businesses/` (`index.json`, `<id>/profile.json`, `<id>/assets/**`): it parses each profile with `parseBusinessProfile`, requires `studio.name`, resolves with `resolveCatalog` against the entry's `agreement` and `/business-assets/`, refuses agreement keys the pilot cannot hold (`checkPilotAgreement`: operator-granted `price-estimates` and `marketing-site`, and `credits` with every feature that requires it, "requires per-business credits (B61)"), and checks that every `asset:` reference exists on disk. `WORKERS_CI_BRANCH === 'main'` omits the fixture folder so production carries furnidraw's record only. Only one entry may hold the marketing site: the build refuses a second record that agrees `marketing-site`, across all source dirs ("only one entry may hold the marketing site: <a>, <b>"); the fixtures never agree it. The build also checks hosts (`directoryHosts`, B89): each is an exact lowercase host name (no scheme, port, path or wildcard), none is listed twice in a record or across records, no development host (exact or under a development suffix) is a record's own, only a record with `pilot: false` lists hosts (a pilot business is served on its label only, until B61), one source directory at most maps the development hosts and never a pilot directory (one that holds a pilot record: the fixtures), and the mapping's `entry` is an active record. `index.json` carries `hosts` on every record (empty for a label record) and the `development` mapping. A `main` build fails without an active `marketing-site` entry that lists hosts, since production would answer 404 everywhere, and `check-business-build.mjs` asserts the built index maps `furnidraw.com` and `www.furnidraw.com` to the marketing-site entry and carries the mapping. The Worker (`src/app/worker.ts`) resolves an entry's profile only for an API request (B90, below); `wrangler.jsonc` sets `run_worker_first: ["/*", "!/assets/*"]`.
- **The entry's catalog on the server (B90).** This replaces B35's "the Worker never parses a profile". For an `/api/*` request the Worker turns the entry into its resolved catalog with `entryCatalog(entry)` (`src/infrastructure/business/entry-catalog.ts`): `parseBusinessProfile` of the profile text, then `resolveCatalog` with the entry's id, agreement and assets, as the page installs it. It is resolved once per isolate for each id and profile text (and agreement), so a new deploy's profile is resolved again. The catalog is passed to `handleApi` as `business: { entry, catalog }` (`RequestBusiness`, required) and never installed: `active-catalog.ts` stays out of the Worker (B06, `catalog-boundary`). A profile that does not resolve (the build has already refused one) logs `business_catalog_failed` with the business id and the request answers 500 with its request id; the entry's pages are still served. The dev server (`designImageDev()`) looks the host up with `resolveDevBusinessHost`, as the dev middleware does, and passes the same. `/api/design-images` reads the design with `knownItems(catalog)`: its materials, fronts, leaf decors and swatches are checked against the request business's items (`parseDesignImageRequest(value, known)`), and the prompt names its own materials, front styles, handles and finishes; a design with another business's own item is refused (400). Analytics events carry the entry's id ([analytics.md](analytics.md#the-pieces)).
- **The page entry on every page (B86).** One `transformIndexHtml` hook in `businessDirectory()` inserts the marketing-site record's entry (`marketingSitePageEntry`) before `</head>` in `index.html`, `editor.html` and `examples/multiple-editors.html`, in build and in dev; the marketing pages inherit it from the built `dist/index.html` and `dist/editor/index.html` from `dist/editor.html`. `pageEntryScript(entry)` writes the one `<script type="application/json" id="fd-business">` (`{ id, agreement, assets, profile }`, `<` escaped), and `withPageEntry` inserts it. `check-business-build.mjs` asserts the built editor page carries that record's entry verbatim, and skips the record's rewrite.
- **Page and branding.** `businessEditorPage` and `businessManifest` (`src/infrastructure/business/business-page.ts`) rewrite the built editor HTML and manifest for both the Worker and Vite dev middleware (title, description, `noindex,nofollow`, logo or generated letter SVG icon, `--acc` on `<html>`, and the business's `#fd-business` in place of the page's one, so there is still exactly one). `editor.ts` reads `#fd-business` (`src/app/business-entry.ts`), installs the catalog (failing closed on error or without an entry), applies first-visit `lengthUnit` and `language` without overwriting a visitor's own choice, and passes `appStudio()` (`src/app/audience.ts`) into the editor for menu title, support email, shadow-host `--acc`, document title and PDF producer.
- **Off until B38, and what is still off.** These are the limits of a pilot record (`pilot`, true unless the record says `false`; B86). Until B38 a business host ran browser-only, switched product analytics off, answered 404 on `/api/*`, and its agreement could not hold `credits`, `account`, `sharing` or what depends on them. Since B38 its designs carry its `business_id` (see "Why a design is never opened under another business"), so a pilot record may agree `account` (cloud saving and `/api/*`, B89, each endpoint checked by B90), `sharing` and `analytics` (events tagged with the business by B90); the fixtures `joinery` and `kitchen-studio` agree `sharing` and `account` (and `joinery` `analytics`), `minimal` and `closed` do not. Still off until B61: `credits`, and `drawings` and `ai-images`, which require it ("requires per-business credits (B61)"), and the operator grants `price-estimates` and `marketing-site`. The build and Vite use the same registry-based check (`checkPilotAgreement`); the editor reads each feature from the agreement (`appAgrees`).
- **Human steps for a record's own hosts (B89).** A host listed in a record's `hosts` needs a DNS record and TLS certificate pointing at the Worker and a Worker route (`<host>/*`), as the base domain does; furnidraw.com and www.furnidraw.com have them today.
- **Human steps to enable a pilot domain.** Set `BUSINESS_BASE_DOMAIN` on the Worker, add a wildcard DNS record and TLS certificate for `*.<base domain>`, attach the Worker route `*.<base domain>/*`, and deploy a non-`main` build so the fixture businesses are present.

## Guards

`npm run check` enforces five configurability rules.

- **Feature surfaces.** `scripts/architecture/features.mjs` checks that every action key in `src/domain/wardrobe/contextual-actions.js` and every static panel in `editor.html` or mobile-sheet / dialog in `src/presentation/` is classified in a feature's `surfaces` or in `CORE_ACTIONS` / `CORE_PANELS`.

- **Studio isolation.** Business choices come from the profile and resolved catalog. Construct own item IDs with
  `ownItemId` in the catalog module. Install the active catalog at app or design-worker entry points. Pass the
  catalog explicitly to server and infrastructure code so each request can use its own catalog.
- **Legacy construction constants.** The architecture check counts lines naming each tracked identifier per file.
  A read that exceeds its allowance fails and names the task that moves it to piece construction.
- **Exported construction numbers.** Register a parameter for a business choice and record its fallback source
  with `{ "reason": { "parameter": "<key>" } }` in `scripts/fixed-constants.json`. For a fixed number, give its reason
  and a note. The supported reasons are `maths`, `physics`, `unit`, `platform-proven-limit` and `not-construction`.
  Existing values awaiting migration record the plan task under `reason.planned` and explain the choice in a note.
- **Closed lists.** A list a business could narrow or extend belongs in a registry. Read choices from the registry
  and let saved designs carry catalog item IDs. For a list that describes platform geometry or a format
  discriminator, explain its purpose under `platform` in `scripts/closed-lists.json`. Legacy lists awaiting migration
  record `collection` and the plan task under `opens`. The guard verifies the collection key against the registry
  or its recorded migration task.

`scripts/architecture-baseline.json` holds the allowances for all three ratchets. Lower or remove an allowance
as a use disappears. Planned constants and closed collection entries can only be removed. Remove stale
classifications when the export or list goes away.
