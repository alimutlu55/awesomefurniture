# B26 handoff: the method registry kit

## Context

A business builds in its own way: on a plinth or on legs, with dowels or cams, with a nailed or a grooved back. Today
each of those is a branch in the code. The plan replaces them with **method families**. A family is one choice about
how a piece is built. Each way of making that choice is one **method** entry, and a business allows some and picks a
default. B26 builds the kit only, with no real family: B28 (plinth and legs) is the first family, and B58 moves joints
and backs onto it. The kit must take a family with nothing but entries: registry, profile section, stamp, saving,
parameters, 3D model key, a consumer walk and a certification hook.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D3 stamping, D9 builder profiles name methods by key, D10 parameter
   keys), "Rules for every task", and the sections B26, B28, B58 and B27.
3. `docs/business-studios.md` (profile sections, the stamp, collections) and `docs/adding-a-parameter.md` (B01).
4. The precedents in "What exists today".

## Branch

- Branch: `claude/biz-B26-method-registry-kit`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: B79 is merged. `git log --oneline origin/feature/business-studios | grep "Mark B79 done"`
  prints one line, and `git merge-base --is-ancestor <that SHA> HEAD` succeeds.
- B47 runs at the same time on its own branch (a listed parallel pair). In shared files (`CLAUDE.md`,
  `docs/business-studios.md`, `scripts/closed-lists.json`) only add your own lines. If the orchestrator tells you the base
  moved, merge `origin/feature/business-studios` in before your next push.

## What must not change

- The public app, byte for byte: goldens, baseline hashes (`editor.html`, `editor.css`, `wardrobe-planner.js` are not
  touched), buildability, assembly-plan and Make tests. No expected output is re-recorded.
- With no family registered (the platform's list is empty after B26) nothing is stamped, saved, drawn or gated.
- A saved design without `methods` opens and saves exactly as before.
- `pieceConstruction`'s keys stay exactly the applicable parameters (`parameters.test.ts:167`).
- Joints and backs keep their lists and `closed-lists.json` entries: they move in B58.

## What exists today (verified by the orchestrator at `99c4c01c`, "Start B47")

Precedents to copy:
- **Registries.** `defineFeature` (`src/domain/features/feature-registry.ts:46`) checks and freezes an entry;
  `featureRegistry(list)` (`:88`) checks unique keys. `defineParameter` (`src/domain/construction/parameter-registry.ts:20`) and
  `parameterRegistry(list)` (`:58`) let a test bind its own list.
- **Profile sections.** `defineProfileSection` (`src/domain/catalog/profile-sections.ts:50`), the list at `:119-121`,
  `ProfileRegistries` and its defaults at `:16-27`; the schema in `PROFILE_SECTION_SCHEMAS`
  (`src/infrastructure/serialization/business-profile-codec.ts:90-104`); the `Catalog` typing per key
  (`resolve-catalog.ts:20-30`) and the `registries` option (`:42`, `:55`). The codec, migrations and `resolveCatalog`
  loop over the sections. `profile-sections.test.ts:10` checks the schema keys equal the section keys.
- **Section logic.** `checkFeatures` / `resolveFeatures` (`features-section.ts:63`, `:112`); a default required when
  `allow` drops the registry's default (`resolve-collection.ts:283-290`); `hasBusinessDefault` (`resolve-collection.ts:310`).
- **Test-only entries.** `features.test.ts:179-198` (a test-only feature through schema, `resolveCatalog` and
  `featureOn`); `parameter-admin-ready.test.ts:49-90` (profile → `resolveCatalog` with `registries` → `stampNewPiece` →
  schema).
- **The stamp.** `stampNewPiece` (`stamp.ts:10`) → `applyDefaults` (`stamp-defaults.ts:45`). Slots are written only when
  the business set a default (`:112`), parameters only when `defaultFor(kind)` is set (`:142`), so the public app writes
  nothing. `StampCatalog` (`:43`); `catalogPort` builds `.stamp` (`catalog-port.ts:21,33`).
- **Construction on a piece.** `Construction` (`src/domain/make/make-construction.ts:26-30`), `constructionOf`
  (`:220-241`) rebuilds it field by field (a new field is dropped unless added), `isDefaultConstruction` (`:245`). Saved
  as a strict object in `project-codec.ts:151-167`. `editor-mapper.ts:44,105` copies `construction` shallowly.
  `pieceConstruction` (`piece-construction.ts:7-12`) returns parameter numbers only.
- **Walks.** Inline loops with numbered steps and messages `` `${entry.key}: <step>` ``: `hardware.test.ts:52-66`,
  `fittings.test.ts:21`, `possessions.test.ts:26`. No shared helper. Nothing named certify or sweep exists;
  `buildability.test.ts:55-70` runs `makePiece` and `verifyPiece` over every joint × back.
- **3D.** No model-key map: `hardwareModel3d` (`viewport/hardware.ts:190-254`) branches on a closed `model3d.family`.
  Reusable builders: `cabinetLegMesh` (`viewport/hardware-models.ts:148`), `buildEntryPrimitivesGroup` (`:307`). The piece
  frame is drawn from `cabinet-layout-renderer.js:141`.
- **Guards.** `REGISTRY_FILES` (`scripts/check-architecture.mjs:34-35`); files ≤ 400 lines, lines ≤ 240 characters;
  hardware keys are scraped from `src/domain/hardware/` (`:44-46`), so methods live elsewhere; every `z.enum`/`z.literal`
  in serialization needs a `closed-lists.json` entry, so use `z.string().refine` (`collection-id.ts:34`).

## Decisions (decided by the orchestrator, 2026-12-10)

**1. The registry.** `src/domain/construction/method-registry.ts`:
- `defineMethodFamily({ key, label, appliesTo, default })`: `appliesTo` is the furniture kinds the family is chosen for
  (asked of the furniture module, never a hand-written list); `default` is the method a piece of that kind gets when no
  business chose one (one key, or one per kind).
- `defineMethod({ family, key, label, picture?, model3d, parameters?, hardware?, limits? })`: `parameters` names keys
  in the parameter registry (B01), `hardware` keys in `HARDWARE` (B21), `limits` parameter limits (B07).
- `methodRegistry(families, methods)` checks unique keys, that each family has its default among its methods, and
  returns `{ families, family(key), method(family, key), methodsOf(family) }`. The platform's registry is
  `src/domain/construction/methods.ts` with empty lists. Both files are in `REGISTRY_FILES`.

**2. A piece's methods.** Saved as `construction.methods: { [family]: method }`, optional, written only when present
(`...(methods ? { methods } : {})`). `constructionOf`, `isDefaultConstruction` and `editor-mapper.ts` carry it. The
project codec reads it with `methodsSchema(registry)` (new `serialization/methods-schema.ts`, `z.string().refine`
against the registry's known keys); a key the registry does not know is dropped with the piece kept (as an unknown
collection id is). `pieceMethods(design, registry)` beside `pieceConstruction` (not inside it) gives each applicable
family's method: the saved one, or the family's default. The plan's "pieceConstruction carries the piece's methods"
becomes this (the orchestrator updates the plan).

**3. The profile section `methods`.** `{ [family]: { allow?: string[], defaults?: { [kind]: method } } }`, a section
like features (`checkMethods`, `resolveMethods` in `src/domain/construction/methods-section.ts`), registered in
`PROFILE_SECTIONS`, `PROFILE_SECTION_SCHEMAS` and `ProfileRegistries.methods`. Errors: an unknown family or method; a
default not allowed; `allow` dropping the family's default for a kind it applies to with no business default for that
kind (the same rule as `resolve-collection.ts:283-290`). The catalog's port gives `offeredMethods(family)` and
`defaultMethod(family, kind)`.

**4. The stamp.** `StampCatalog` gains `methods`. `applyDefaults` stamps a family's method only when the business set a
default for that kind (mirror `hasBusinessDefault`), and before the parameter loop, so a method's parameters are stamped
after it.

**5. Parameters follow their method.** A parameter that a method declares applies to a piece only while that method is
the piece's (`pieceMethods`). Gate it where applicable parameters are decided, so `pieceConstruction`, the stamp and the
parameter fields follow with no other change. With no family registered nothing is gated. `hardware` and `limits` are
declared, checked by the walk and exposed by `methodHardware(design, registry)` and `methodLimits(...)`; wiring them
into the hardware lists and limit checks is B28's (say so in `docs/adding-a-construction-method.md`).

**6. The 3D model key.** `src/presentation/viewport/method-models.ts`: `METHOD_MODELS`, a map from a method's `model3d`
key to a builder (reuse the `hardware-models.ts` builders, never new meshes for the same thing), and
`renderPieceMethods(design, group, models)`, called once from `cabinet-layout-renderer.js` after the frame. It draws
each of the piece's methods through its key, with no branch on a method, and does nothing when the piece has none.

**7. The walk and the certification hook.**
- `tests/architecture/method-walk.ts`: `walkMethodFamily(registry, family, models)` takes every method of the family
  through numbered steps, with messages `` `${family}/${method}: <step>` ``:
  1. a profile offers it;
  2. the stamp writes it;
  3. the codec saves and reads it;
  4. `pieceMethods` reads it;
  5. its parameters exist and apply only with it;
  6. its hardware keys exist in `HARDWARE`;
  7. its `model3d` key is in `models`;
  8. `certifyMethod` passes.
- `src/domain/construction/method-certify.ts`: `certifyFamily(registry, family, designs)` builds each design with each
  method (`makePiece`, `verifyPiece`) and returns the critical findings by method. It is the function B59's sweep calls;
  B28 passes its designs (the buildability set).

**8. Guards.** No `z.enum` for families or methods. Add `methods` to the configurability guard's known collection ids
only if the guard needs it to accept the new section; the `joint-methods` and `back-methods` closed lists stay assigned
to B58. Nothing under `src/domain/hardware/`.

## Work, in ordered commits

1. The registry (decision 1), with its unit tests.
2. A piece's methods: `construction.methods`, `constructionOf`, `isDefaultConstruction`, `editor-mapper.ts`, the codec
   and `pieceMethods` (decision 2).
3. The `methods` profile section and the port (decision 3).
4. The stamp, and parameters gated by their method (decisions 4 and 5).
5. The 3D model key path (decision 6).
6. The walk, the certification hook and `methods.test.ts` with a test-only family (decision 7).
7. Docs: `docs/adding-a-construction-method.md` (new: how to add a family and a method, what B28 wires), a `CLAUDE.md`
   "Where a change goes" row, `docs/business-studios.md` (the `methods` section), and B26's criteria ticked in
   `docs/multi-tenant-tasks.md`.

## Acceptance criteria

1. **A test-only family with two methods**, each with a 3D model key and one with its own parameter, is offered by a
   profile, stamped, saved and read back, drawn through its key, walked through every step and certified by the kit
   alone, with no code naming it outside the test (`methods.test.ts`).
2. **Profile errors** for an unknown family or method, a default not allowed, and an allow list dropping a needed
   default, each with its path.
3. **The public app is unchanged:** goldens, baseline hashes, buildability, assembly-plan, Make, `parameters.test.ts`,
   `profile-sections.test.ts`. No expected output re-recorded; a design saved before B26 round-trips byte for byte.
4. `npm run check:architecture` and `npm run check:boundaries` pass with the new files in `REGISTRY_FILES`.

## Tests to run

- The new and changed tests; `parameters.test.ts`, `parameter-admin-ready.test.ts`, `profile-sections.test.ts`,
  `features.test.ts`, `configurability.test.ts`, `golden.test.ts`, `buildability.test.ts`, `assembly-plan.test.ts`, the
  project codec tests.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Not the full suite: CI runs `npm run check` on every push.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (test names, commands and output lines).
- Differences from the handoff, with reasons, and what was not verified.
