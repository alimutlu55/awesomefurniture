# B84 handoff: one own material, several stock thicknesses

## Context

A joinery stocks its oak in several thicknesses: 18 and 19 mm for carcasses, 22 mm for fronts, 8 mm for backs. Today a
business enters each thickness as a separate own material and repeats every field. B84 lets it enter the oak once, with
every thickness it stocks. The collection expands that entry into one stock per thickness, so `stocksOf` and B08's
choice of stock work unchanged. The owner added this for the First customer milestone (2026-12-10). It was part of B20
and moved out by the orchestrator on 2026-12-11.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/adding-a-collection.md` (own items, `checkField`, the admin fields).
3. `docs/multi-tenant-tasks.md`: the sections B08, B19 (with its As-built note) and B84.
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B84-material-thicknesses`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Split B20"` prints one line,
  and that commit is an ancestor of `HEAD`.
- **B84 runs beside B81** (dressings), on its own branch. Both edit `tests/fixtures/businesses/joinery.json`, but
  different parts of it: B84 its materials, B81 its category and room labels. Only add or change your own lines there.
  When B81 merges, the orchestrator tells you the base moved. Then merge `origin/feature/business-studios` into your
  branch (never rebase).

## What must not change

- The platform's materials, the public app's output, the goldens and the baseline hashes.
- Every id a saved design or a profile can name keeps resolving to the same stock: `b:joinery:oak`,
  `b:joinery:oak-19`, `b:joinery:oak-22` and `b:joinery:oak-backing`, with the same thickness, zones, name, edge band
  and description. A material entered the old way (one `thicknessMm`) is still accepted.
- `stocksOf`, `stockAt` and B08's stock choice are not changed. They see the same items as before.

## What exists today (traced by the orchestrator at `d1417060`, "Split B20")

- **The own material.** `MATERIALS` (`src/domain/materials/material-collections.ts`) has `ownItem.fields =
  OWN_MATERIAL_FIELDS`. One of those fields is `thicknessMm`, a number from 3 to 60 mm in 1 mm steps. `ownItem.build`
  makes one `BoardDecorSKU`.
- **The registry.** `OwnItemDefinition<T>` (`src/domain/catalog/collection-registry.ts:46-53`) has `fields`,
  `build(values, id, context) → T` and an optional `check`. One own entry makes exactly one item.
  `src/domain/catalog/resolve-collection.ts` resolves the own entries, checks their fields with `checkField`, and
  rejects duplicate ids.
- **Field kinds.** They are in `src/domain/construction/field-descriptors.ts:72`: number, text, code and choice, plus
  colour, asset and layout. There is no list-of-objects kind.
- **Stocks.** `stocksOf(items, id, zone?)` (`material-stocks.ts:11`) returns the items that share maker, code and
  surface, sorted by thickness.
- **`joinery.json:148-231`.** Four own items share code `ADB-OAK`:
  - `oak`: 18 mm; carcass, fronts and drawers.
  - `oak-19`: 19 mm; the same zones.
  - `oak-22`: 22 mm; fronts only.
  - `oak-backing`: 8 mm; backing.

  They differ in name, description, zones, edge band and edge banding text. Defaults name `b:joinery:oak` (`:233`).
  The profile codec (`infrastructure/serialization/*`) and `business-profile*.test.ts` round-trip the fixture.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **One entry, several stocks.** An own material may give `thicknesses` instead of `thicknessMm`: a list of stocks,
   each with a `thicknessMm`. It may also override the material's own fields for that stock: `id`, `name`,
   `description`, `zones`, `edgeBandMm` and `edgeBanding`. Each stock becomes one item, built by the same
   `ownItem.build`. An entry gives `thicknessMm` or `thicknesses`, never both.
2. **Ids.** A stock's id is its own `id` when it gives one. Otherwise it is the entry's id followed by `-<thickness>`
   (`oak-19`). The business prefix (`b:<business>:`) is added as for any own item. A derived id that clashes with
   another item is refused, as any duplicate id is.
3. **Generic, not materials-only.** The expansion is an optional step on `OwnItemDefinition`: one entry gives the
   values of one or more items, with their ids. It runs before `build` and `checkField`, so every stock is checked like
   a separate entry, and a problem names its stock (`own[0].thicknesses[2].thicknessMm`).
   - Only `MATERIALS` declares the step. `resolve-collection.ts` gains no materials code.
   - The list field is a new field kind in `field-descriptors.ts`, checked by `checkField` (rule: one place), with
     admin-ready metadata (label, help, the fields of one row, at least one row).
4. **Rules.** In one entry:
   - a thickness appears at most once;
   - each thickness keeps the platform's 3–60 mm limits;
   - each stock's zones come from the zone options.

   A refused entry names the field and the limit.
5. **The fixture.** `joinery.json`'s oak becomes one entry with four stocks. Each stock names its old id, so every id
   resolves as before. Their names, descriptions, zones and edge bands are the ones the four items have today.
6. **Docs.** `docs/adding-a-collection.md` (the expansion step and the list field) and the fixtures README (joinery's
   oak).

## Ordered commits

1. The list field kind, with `checkField`'s rules and their tests.
2. The registry's expansion step in `OwnItemDefinition` and `resolve-collection.ts`, with a test-only collection. No
   behaviour change for existing collections.
3. Materials declare `thicknesses`. Tests: one entry with four stocks gives four items that `stocksOf` returns sorted.
   Also tested: derived and named ids, a repeated thickness refused, a thickness out of range refused, both
   `thicknessMm` and `thicknesses` refused.
4. `joinery.json`'s oak as one entry, with every test that reads it.
5. Docs.

## Acceptance criteria

1. `joinery`'s oak is one entry with its four thicknesses. Every saved design and test that names `oak`, `oak-19`,
   `oak-22` or `oak-backing` resolves to the same stock as before. Evidence: a test compares the four resolved items
   with the old four items, field by field.
2. A repeated thickness, or a thickness outside the platform's limits, is refused with the field named.
3. The expansion is generic: a test-only collection uses it, and `resolve-collection.ts` names no collection.

## Tests to run

- The material collection and stock tests (`git grep -l "stocksOf\|OWN_MATERIAL\|material-collections" tests`).
- `resolve-collection` and `collection-registry` tests, `catalog-codec.test.ts`, `business-profile*.test.ts`, every
  `business-*joinery*` test, `field-descriptors` / `check-field` tests.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Not the whole suite: CI runs it.
