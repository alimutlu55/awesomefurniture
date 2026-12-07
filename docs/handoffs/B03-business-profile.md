# Handoff: B03 Business profile

You are picking up the third task of the business studios plan. Read this handoff completely before you start.

## Context in three sentences

FurniDraw will serve many woodwork businesses, each with its own construction defaults, libraries and studio name. B01
built the registry of numbers (parameters) and B02 the registry of libraries (collections); this task defines **the
business profile**, the one document that holds a business's choices over both, and its codec, **generated from the
registries** so that a parameter or collection added later is valid in a profile with no codec change. Nothing in the
app reads a profile yet: B04 resolves it into a catalog, B05 installs it, B36 opens a studio from it.

Background, in this order:
1. `CLAUDE.md`: commands, layers, guards, how we work.
2. `docs/multi-tenant-tasks.md`: "How everything becomes configurable", "Decisions" (D1, D3, D10 and D12 shape this
   task), "Rules for every task", the B03 section, and B04, B05, B36, B42 and B45, which read what you define.
3. What B01 and B02 built: `src/domain/construction/` (`parameter-registry.ts`, `parameters.ts`,
   `field-descriptors.ts` with `checkField`), `src/domain/catalog/` (`collection-registry.ts`, `resolve-collection.ts`,
   `collections.ts`), `src/infrastructure/serialization/parameter-schema.ts`, `docs/adding-a-parameter.md`,
   `docs/adding-a-collection.md`.
4. This handoff. Where it is more precise than the plan, follow this handoff.

**Verify, don't assume.** Every fact below was read from the code at B02's last commit (`fb81d46`), but code moves.
Before you rely on a fact, read the code. If the code disagrees with this handoff, follow the code, write down the
difference, and report it.

**Set up.** The container may start without dependencies: run `npm ci` first.

## Branch

- Start from the plan branch, which holds B01, B02 and the plan:
  `git fetch origin claude/furnidraw-multitenant-saas-kchlnn && git checkout -b claude/biz-B03-business-profile FETCH_HEAD`.
  Check that `src/domain/catalog/resolve-collection.ts` exists before you begin.
- Commit on `claude/biz-B03-business-profile` and push there. Never push to `develop` or `main`. Open a pull request
  only if you are asked to.

## What it must not change

**Behaviour.** No visible change, no saved-file change. Except for the one move below, no existing reader changes.
These must pass **without re-recording**: `tests/architecture/golden.test.ts`, the hashes in
`tests/fixtures/editor-baseline.json`, `buildability.test.ts`, `assembly-plan.test.ts`, `engine.test.ts`,
`parameters.test.ts`' baseline comparison, `collections.test.ts`.

## What exists today (verified at `fb81d46`)

| Fact | Where | What it means for B03 |
|---|---|---|
| A parameter declares `levels: ('business' \| 'piece' \| 'part')[]` | `parameter-registry.ts:14,25` | The profile's parameters are the entries with `business` |
| **No parameter has the `business` level.** All twelve are `['piece']`, `shelfThickness` `['piece', 'part']`; `parameters.test.ts:39-40` asserts exactly that | `kitchen-parameters.ts`, `board-parameters.ts` | A profile derived from the registry would have no parameters at all, and the fixtures could not say "19 mm boards". This task adds the level where it belongs (below) |
| Defaults already differ per furniture kind: a new kitchen unit's plinth is 8 cm, a wardrobe has no `plinthHeight` today; B11 makes one `plinthHeight` for every kind | `kitchen-parameters.ts:22`, plan B11 | A business's parameter default is **per furniture kind**, as B02's collection defaults are (`defaults[slot][kind]`) |
| Where each parameter applies to a new piece of each kind (`FurnitureModule.newDesign()`, B02) | measured with `appliesTo` | kitchen: `plinthHeight` 8, `cornerStrip` 4, `frontThickness` 1.8, `worktopThickness` 4, left/right/end panels 0; wardrobe: `carcassThickness` 18, `shelfThickness` 18; `ventilationWidth`, `ventilationHeight`, `fridgeSplit` apply to no new piece (only where an appliance is fitted) |
| A business's choice over one collection: `CollectionChoice` `{ allow?, own?, defaults?, retired? }` | `resolve-collection.ts` | The profile's collection section **is** this type, per collection key. Do not redefine it |
| Field rules live once in `checkField(descriptor, value, lookup, path)`: number (range and step), text, code, choice, colour, asset | `field-descriptors.ts` | The codec calls it; it never restates a rule in zod (plan, B02) |
| A number field for a parameter: `numberField(parameter)` | `field-descriptors.ts` | Use it to check a profile's parameter values against the platform range and step |
| The saved-file rule per parameter, in zod: `parameterSchema(parameter)` | `infrastructure/serialization/parameter-schema.ts` | A **design's** rule (it raises old values). A profile is new data: refuse, never raise. Do not reuse it for profiles |
| Codec style: zod 4.6.6, `z.strictObject`, unknown versions rejected, never reset (`project-codec.ts:246`) | `infrastructure/serialization/` | Follow it |
| Length units: `LENGTH_UNITS` (`mm`, `cm`, `in`), `DEFAULT_LENGTH_UNIT` | `domain/geometry/length-units.ts` | Domain already: the studio's default unit is a choice from it |
| **Languages are in presentation:** `APP_LANGUAGES` (en, de, fr, es, pl, pt, tr), `AppLanguage`, `supportedLanguage`, `chooseLanguage` | `presentation/i18n/languages.ts:1` | Domain and infrastructure may not import presentation (`scripts/check-boundaries.mjs:7-11`). The list moves to the domain first (below) |
| The furniture kinds: `FURNITURE` (`wardrobe`, `kitchen`), each with `newDesign()` | `furniture/furniture.ts`, B02 | Kind keys in the profile are checked against it, never listed |
| Method registry (B26) and feature registry (B45) do not exist yet | — | Their profile sections are **not** created here (below) |

## Decisions for this task

1. **Sections appear with their registries.** The plan listed a `methods` section "empty until B26". An empty section
   with no registry behind it is a key the codec cannot derive and B26 would have to reshape. So B03's profile has
   `studio`, `parameters` and `collections`; B26 adds `methods` and B45 adds `features`, each from its own registry,
   with no change to the rest. Correct the plan's B03 section to say so.
2. **Every section is optional, and so is the whole profile beyond `schemaVersion`.** `{ "schemaVersion": 1 }` is a
   valid profile: it changes nothing, and B04's first acceptance test resolves it to the platform exactly. Inside a
   section, what is given is checked strictly.
3. **The profile does not name its business.** Which business a profile belongs to is the directory's fact (B35, B37);
   the namespace of own items (`b:<business>:`) is passed to `resolveCollection` by B04. A profile can then be copied
   from one business to another for testing without editing it.
4. **B03 checks shape and field values; B04 checks meaning.** The codec refuses what is malformed: unknown keys, wrong
   types, a value off the platform's range or step, text with markup, a URL where an asset belongs, an own item on a
   collection that takes none, a slot or kind that does not exist. It does **not** decide whether an `allow` entry
   matches anything, whether a default is offered or whether a retired id is known: that is `resolveCollection`'s job,
   called by B04. Never implement those rules twice.
5. **Which parameters a business may set (the `business` level).** A business default is right where the value is a
   standard of the workshop, and wrong where it describes one piece's contents or would apply to every unit
   regardless of where it stands:

   | Parameter | `business` | Why |
   |---|---|---|
   | `plinthHeight`, `frontThickness`, `worktopThickness`, `cornerStrip` | yes | A workshop's standard |
   | `carcassThickness`, `shelfThickness` | yes | The board stock a workshop buys (D4 later ties it to the material's stocks) |
   | `leftPanelThickness`, `rightPanelThickness` | **no** | 0 means "no end panel" on that side: one value holds both whether a panel is there and how thick. A business default would put end panels on both sides of every new unit. If businesses need a standard end-panel thickness, B15 splits the two first |
   | `endPanelThickness` | **no** | The older "both sides" value, saved but without a field |
   | `ventilationWidth`, `ventilationHeight` | **no** | They follow the unit they sit in (their range narrows to the unit's width); a fixed business value would not fit narrower units. Revisit with B15 |
   | `fridgeSplit` | **no** | It follows the fridge fitted; B47's appliance models own it |

   Add `'business'` to those six entries' `levels` and update the assertion in `parameters.test.ts:39-40` (an intended
   change of a test, not a re-recording: say so in the commit). Nothing reads the level yet, so behaviour is unchanged.
6. **A parameter's business entry: one range, defaults per kind.** `parameters[key] = { min?, max?, defaults?: { [kind]:
   number } }`. The range is the workshop's capability, one per business; the defaults differ per kind (a kitchen
   plinth and a wardrobe plinth). A default per kind is accepted only for kinds whose new piece the parameter applies to
   (`appliesTo(module.newDesign())`), the same check B02 uses for slots. A test proves every `business`-level entry
   applies to at least one kind's new piece, so none is unusable.

## What to build

### 1. Move the language list to the domain (one move commit)

`APP_LANGUAGES`, `AppLanguage` and `supportedLanguage` move to a domain file (for example
`src/domain/language/app-languages.ts`); `presentation/i18n/languages.ts` re-exports them, so no importer changes.
`chooseLanguage`, `LANGUAGE_KEY` and `Messages` stay where they are. Same values, same order, same types. Nothing else
moves. (The profile only chooses among these languages; adding languages is outside the plan.)

### 2. `src/domain/catalog/business-profile.ts`

Types and the studio's fields, no parsing (the domain imports no packages):

```ts
interface BusinessProfile {
  readonly schemaVersion: 1;
  readonly studio?: StudioSettings;
  readonly parameters?: Readonly<Record<string, ParameterChoice>>;   // keys: parameters with the business level
  readonly collections?: Readonly<Record<string, CollectionChoice>>; // keys: COLLECTIONS; CollectionChoice from B02
}
interface ParameterChoice { readonly min?: number; readonly max?: number; readonly defaults?: Readonly<Record<string, number>> }
```

- `STUDIO_FIELDS: readonly FieldDescriptor[]`, declared with B02's descriptors so the admin (B42) draws the form from
  them: `name` (text, required in the section, about 80 characters), `logo` (asset, optional), `accent` (colour,
  optional: the page's own accent when absent), `lengthUnit` (choice from `LENGTH_UNITS`' keys, optional), `language`
  (choice from `APP_LANGUAGES`' codes, optional). The choice lists are built from those registries, never typed.
- `businessParameters(list = PARAMETERS)`: the entries with the `business` level, in registry order.
- `checkParameterChoice(parameter, choice, kinds)`: problems with paths, using `checkField(numberField(parameter), ...)`
  for `min`, `max` and each default; `min ≤ max`; each default inside `[min, max]` when they are given; each kind a
  furniture kind whose new piece the parameter applies to.
- `checkCollectionShape(collection, choice)`: problems with paths for what is malformed only (decision 4): `own` on a
  collection without `ownItem`; each own item's values through `checkField` for its descriptors plus the id's code rule
  (reuse `OWN_ID_FIELD` from `resolve-collection.ts`); `defaults` slots that the collection does not have, kinds that
  are not furniture kinds or that the slot does not apply to; `allow` and `retired` entries that are not non-empty
  strings.
- Keep each function taking the registries' lists as parameters with the platform's as defaults, so a test can pass a
  test-only parameter or collection.

### 3. `src/infrastructure/serialization/business-profile-codec.ts`

- `businessProfileSchema(registries = platform)`: zod, built from the registries: `z.strictObject` for the profile,
  the studio and every inner object; `schemaVersion: z.literal(1)`; one optional property per business-level parameter
  and per collection, so unknown keys fail. Inside, zod checks only types and shape; every value rule comes from the
  domain checks of section 2, attached with `superRefine` and reported at their paths (`parameters.plinthHeight.defaults.kitchen`,
  `collections.materials.defaults.fronts.kitchen`, `studio.logo`).
- `parseBusinessProfile(value): BusinessProfile` throws a zod error listing every problem with its path;
  `serializeBusinessProfile(profile): string` round-trips (`JSON.stringify` of the parsed value, two-space indent, as
  `serializeProject` does).
- A wrong or missing `schemaVersion` fails ("unknown profile version"), never reset. B04 adds migrations.
- Size guard: the parsed JSON text above 2 MB is refused with a clear message (a profile holds ids and settings; item
  details and pictures are separate files, D11). State the number in one named constant with its reason.

### 4. Fixtures: `tests/fixtures/businesses/`

`joinery.json`, `kitchen-studio.json`, `minimal.json`, placeholders as the plan's "Fixtures" table describes, holding
only what the registries can express **today**. Each later task adds the values it makes possible (8 mm backs in B12,
own hinges in B21...). Use values other than the public app's wherever a choice exists:
- `joinery`: studio name, a logo asset reference, an accent, length unit `mm`, language `fr`; parameters
  `carcassThickness` 19 (wardrobe), `frontThickness` 2.2 and `plinthHeight` 12 (kitchen), a range on each; materials
  narrowed by glob and ids with kitchen and wardrobe defaults that differ from the platform's; one retired item.
- `kitchen-studio`: kitchens only in the collections it can narrow today (`furniture-kinds`, `kitchen-units`,
  `kitchen-presets`); `plinthHeight` 10; a narrow material and handle selection.
- `minimal`: one material per zone it needs, one handle, one handle finish, one front style, defaults set on each.
- Add `tests/fixtures/businesses/README.md`: what each fixture exercises, that they are placeholders until B00 brings
  real sheets (`real-*.json`), and that a task registering something adds its values here.

The fixtures must also **resolve**: in the test, run each collection choice through `resolveCollection` and each
parameter choice through the checks, so a fixture that parses but cannot be used fails now rather than in B04.

### 5. Docs

- `docs/business-studios.md`: a "The profile" section: what it holds, the sections and which registry each comes from,
  decisions 1–6 in a few lines, an example, and where it is read later (B04, B05, B36, B42).
- `docs/adding-a-parameter.md`: when to give a parameter the `business` level (decision 5's rule, with the reasons).
- `docs/adding-a-collection.md`: that the profile's section for a new collection appears without code.
- Plan: correct B03 (sections, optional, no business name, shape versus meaning), and B04 if anything it assumed
  changed. Add a `CLAUDE.md` row only if a new place for changes appears (the profile's studio fields:
  `business-profile.ts`).

## Tests

New `tests/architecture/business-profile.test.ts`:
1. **The fixtures parse and resolve**, and round-trip byte-identical through `serializeBusinessProfile`.
2. **`{ "schemaVersion": 1 }` is valid** and has no sections.
3. **Every refusal names its path**: unknown top-level key, unknown parameter key, a parameter without the business
   level (`fridgeSplit`), unknown collection key, unknown slot, unknown kind, a kind the parameter or slot does not
   apply to (`carcassThickness` for a kitchen), `min > max`, a default outside the business range, a value outside the
   platform range, a value off the step (`carcassThickness` 18.5), markup in the name, `https://...` as a logo,
   `#fff` as an accent, an unknown length unit or language, `own` on a collection with no own items, a wrong
   `schemaVersion`, a profile over the size limit. Each with the exact path.
4. **Shape, not meaning**: an `allow` entry that matches nothing **parses** (B04 refuses it); a test says so.
5. **Generated from the registries**: with a test-only parameter (business level) and a test-only collection (with a
   slot and an `ownItem`) passed to `businessProfileSchema`, a profile using them parses, and one misusing them fails
   with paths, with no codec change.
6. **Business levels**: exactly the six entries of decision 5 have `business`; each applies to the new piece of at
   least one kind.
7. **Languages**: `APP_LANGUAGES` from the domain equals what the presentation exported before (codes and names, in
   order).

Update `parameters.test.ts:39-40` for the new levels (decision 5).

Run, in proportion (CLAUDE.md "How we work"):
- `node --import tsx --test tests/architecture/business-profile.test.ts tests/architecture/parameters.test.ts tests/architecture/collections.test.ts`
- any test that imports `presentation/i18n/languages` (find them with `grep -rl "i18n/languages" tests`)
- `npm run typecheck:editor`, `npm run check:architecture`, `npm run check:boundaries`
- `npm run check` once at the end: the move touches the editor's language start-up.

## Acceptance criteria

- [ ] `BusinessProfile` with `schemaVersion: 1` and optional `studio`, `parameters`, `collections`; no `methods` or
      `features` yet.
- [ ] The six entries of decision 5 have the `business` level; the others do not, each with its reason in
      `adding-a-parameter.md`.
- [ ] Parameter defaults are per furniture kind with one business range; collection choices are B02's
      `CollectionChoice`, not a copy.
- [ ] The codec is generated from the registries; every value rule is a domain check (`checkField` and the two
      section checks), none restated in zod.
- [ ] Every refusal in the test list names its path.
- [ ] Three fixtures parse, resolve and round-trip; their README says what each exercises.
- [ ] `APP_LANGUAGES` lives in the domain; the editor's languages are unchanged.
- [ ] Golden, baseline hash, buildability, assembly-plan, engine and collections tests pass without re-recording.
- [ ] `npm run check` passes.
- [ ] Docs and the plan updated.

## Commits

Small commits in this order; each builds and its tests pass:
1. Move: `APP_LANGUAGES` to the domain.
2. The `business` level on the six parameters, with the test assertion updated.
3. `business-profile.ts` and its domain checks, with tests.
4. The codec, the fixtures and their README, with tests.
5. Docs and plan corrections.

Commit messages say what changed and why, in plain words.

## Not in this task

- No resolution into a catalog, no platform-defaults profile, no migrations (B04).
- No `installCatalog`, no `param()` change, no stamping of new pieces (B05).
- No `methods` (B26) or `features` (B45) sections.
- No business name or id in the profile; no directory (B35, B37).
- No admin form (B42); `STUDIO_FIELDS` is only declared.
- No new parameters and no change to what a parameter means. No new languages.

## When you finish

Report:
- what you built, file by file;
- which tests and checks you ran, with their results;
- anything you could not verify;
- every place where the code disagreed with this handoff, or where you had to choose differently, and why.
