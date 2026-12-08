# Handoff: B06 Guards: no business code, nothing left hardcoded

You are picking up the sixth task of the business studios plan. Read this whole handoff before you start.

## Context in three sentences

B01–B05 built the frameworks: parameters, collections, the business profile, the catalog, and stamping new pieces.
This task adds the **guards that keep them honest**: code never names a business, the catalog is installed and read
only where it may be, and every construction number and closed list left in the code is **counted or classified** so
it can only go down while Parts 2–4 turn it into a parameter, a collection or a method. It also takes two small fixes
left over from B05.

Background, in this order:
1. `CLAUDE.md`: commands, layers, guards, how we work.
2. `docs/multi-tenant-tasks.md`: "Rules for every task" (rules 3 and 4 are what this task enforces), the B05 status
   line, the B06 section, and Part 2 (B08–B17), Part 3 (B18–B25) and Part 4 (B26–B32), which bring your counts to zero.
3. The guards that exist: `scripts/check-architecture.mjs` (92 lines) with `scripts/architecture-baseline.json`, and
   `scripts/check-boundaries.mjs` (53 lines, already parses imports with `typescript`).
4. What B05 built: `src/domain/catalog/active-catalog.ts`, `stamp.ts`, `docs/business-studios.md` ("The active
   catalog", "Stamping").
5. This handoff. Where it is more precise than the plan, follow this handoff.

**Verify, don't assume.** Every fact below was read from the code at B05's last commit (`0964b9d`), but code moves.
Before you rely on a fact, read the code. If the code disagrees with this handoff, follow the code, write down the
difference and report it.

**Set up.** The container may start without dependencies: run `npm ci` first.

## Branch

- Start from the plan branch, which holds B01–B05 and the plan:
  `git fetch origin claude/furnidraw-multitenant-saas-kchlnn && git checkout -b claude/biz-B06-guards FETCH_HEAD`.
  Before you begin, check that `src/domain/catalog/stamp.ts` exists.
- Commit on `claude/biz-B06-guards` and push there. Never push to `develop` or `main`. Open a pull request only if you
  are asked to.

## What it must not change

**On the public app, nothing.** The guards read code; they change none of it except the two B05 fixes and the edits
the guards force (named below). These pass **without re-recording**: `golden.test.ts`, the hashes in
`tests/fixtures/editor-baseline.json` (do not edit `wardrobe-planner.js`, `editor.html` or `editor.css`),
`buildability.test.ts`, `assembly-plan.test.ts`, `engine.test.ts`, and every B01–B05 test. One behaviour change is
allowed, for businesses only, in its own commit and named in it: fix A below.

## What exists today (verified at `0964b9d`)

| Fact | Where | What it means for B06 |
|---|---|---|
| **One business comparison in `src/`:** `if (catalog.business === PUBLIC_BUSINESS) return { design, skipped };` | `domain/catalog/stamp.ts:21` | It is redundant: the public profile has no explicit defaults, so `hasBusinessDefault` is false for every slot and every parameter's `defaultFor` is `undefined` (`parameters-section.ts:42`). Fix B removes it |
| **A kitchen branch in the generic stamp:** `if (installationKind(design)) return { design, skipped };` skips every parameter for a standalone filler or end panel | `domain/catalog/stamp.ts:32-33` (added by `0964b9d`) | Under `kitchen-studio`, a filler added first stays 86 cm with an 8 cm plinth while every base unit after it is 88 cm with 10 cm. Removing the line gives filler 90 / base 90 under `joinery` and leaves the end panel at 86 (its unit has no plinth; nothing is reported skipped). All 14 stamp tests still pass without it except the one that asserts the platform height. Fix A |
| Other `business` comparisons are not about a business: `business === undefined` in `resolve-collection.ts:182-183` (a local holding the chosen item id) and `problem.path !== 'business'` in `collections-section.ts:139` (a field path) | those files | The business-code rule must not flag them (decision 2) |
| `b:` ids are built only by `ownItemId` | `domain/catalog/resolve-collection.ts:60` | Already inside `src/domain/catalog/` |
| `installCatalog(` is called in `src/app/editor.ts:52`, `presentation/editor/planner-worker.ts:12`, `presentation/experience/spec-worker.ts:11`; `activeCatalog()` only in `domain/catalog/stamp.ts:16` (a default parameter) | `grep -rn "installCatalog(\|activeCatalog(" src` | Both rules pass today |
| The server Worker (`src/app/worker.ts`, which imports `api-router.ts`) **does not reach** `active-catalog.ts` through imports | an import walk from `src/app/worker.ts` | A direct-call rule would miss a call two imports away (`stampNewPiece`'s default argument is one). The rule is about reachability (decision 3) |
| **Construction constants**, counted as identifier tokens in code (comments, strings and import lines left out) across `src/`: `PANEL` 132 lines in 58 files, `PLINTH` 17/14, `STOCK` 13/8, `BACK_PANEL` 12/5, `RAIL_DROP` 7/6, `PARTITION_SETBACK` 7/2, `FRONT_REVEALS_MM` 6/3, `FITTING_SETBACK` 5/3, `DOOR` 4/3, `MIN_HANGING_DEPTH` 4/3, `BACK_REAR_LIP` 3/2, `INNER_FRONT_GAP` 3/1, `INNER_FRONT_REVEAL` 3/2, `SYSTEM_LINE` 1/1; and `wardrobe-planner.js` line 14's own `LIFT_TRAVEL` 3/1, `FLOOR_CLEAR` 3/1, `FOLD_T` 2/1 (its `RAIL_DROP = 6` shadows `carcass.ts`'s and is counted under `RAIL_DROP`) | `catalog.js:18`, `carcass.ts`, `make-hardware.ts:40`, `front-styles.ts:37`, `stock-sheet.ts:7`, `wardrobe-planner.js:14` | The plan's "about 140 lines in 66 files" counted comments and imports. Count with the `typescript` scanner (decision 4) |
| **54 exported numbers** (a numeric literal, arithmetic on one, `x ?? 60`-style fallbacks, or an array/object of only those) in 22 files of the construction modules: `carcass.ts` 10, `make-timeline.ts` 9, `front-styles.ts` 4, `drawer-box.ts` 4, `make-fixings.ts` 3, two each in `catalog.js`, `cargo-pullout.ts`, `kitchen-fronts.ts`, `kitchen-runs.ts`, `kitchen-units.ts`, `bore-clearance.ts`, `hardware/fit-time.ts`, and one each in `board-stock.ts`, `drawer-film.ts`, `make-fixing.ts`, `make-hardware.ts`, `pax-assembly.ts`, `stand-up.ts`, `stock-sheet.ts`, `piece-envelope.ts`, `planner/layout-dna.ts`, `hardware/handles-hardware.ts` | an AST walk over `domain/wardrobe/carcass.ts`, `catalog.js`, `front-styles.ts`, `domain/kitchen/`, `make/`, `furniture/`, `planner/`, `hardware/` | Each gets a classification (decision 5). Some are not construction at all (animation timings, the scene's extent, a planner search threshold) |
| No parameter names a constant: the fallbacks are functions (`plinthOf`, `kitchenFrontThickness`, `() => DEFAULT_BOARD_MM`...) | `kitchen-parameters.ts`, `board-parameters.ts` | "Is a parameter's fallback source" cannot be read off the code; it is declared in the classification and checked against `PARAMETERS` (decision 5) |
| **61 `z.enum(`/`z.literal(` calls** in `src/infrastructure/serialization/` (none in `src/domain/`, which has no zod). Some are literal (`frontProfile: z.enum(['slab', 'micro_shaker'])`, `materials-schema.ts:14`; `f: z.enum(['Oak', ...])`, `project-codec.ts:60`), some derived from a registry (`z.enum(HANDLE_KINDS)`, `z.enum(FRONT_STYLES.map(...))`, `z.enum(JOINT_SYSTEMS)`, `z.enum(KITCHEN_UNIT_KEYS)`), some the platform's own geometry (`hinge: z.enum(['left', 'right'])`, `axis: z.enum(['v', 'h'])`, `units: z.literal('cm')`) | `project-codec.ts`, `materials-schema.ts`, `fronts-schema.ts`, `design-spec-codec.ts`, `sketch-schema.ts`, `fixture-schema.ts`, `business-profile-codec.ts` | Both literal and registry-derived enums close the saved format to a business's own items (B18 opens it). Every one is classified (decision 6) |
| Closed lists in the domain that the plan names: `BoardManufacturer`, `DecorCategory` (`materials/decor-types.ts:1-2`), `JOINT_SYSTEMS`, `BACK_FIXINGS` (`make/make-construction.ts:7,9`), `HANDLE_FINISHES` (`wardrobe/handles.ts:14`), `ACCESSORY_FINISHES` (`materials/configured-materials.ts:13`), `HANDLE_KINDS` (`handles.ts:43`), `LegacyFinish` (`configured-materials.ts:38`) | those files | Seeded in the closed-list classification with the task that opens each (decision 6) |
| `check-architecture.mjs` reads `architecture-baseline.json` as `{ rule: { file: count } }`: the main loop compares a number per file (`:73-80`) and the closing loop fails on any listed key that is not a file (`:82-85`); a rule whose name starts with `_` is skipped. It reports at most 3 hits per failure | `scripts/check-architecture.mjs:71-87` | That file is **the one ratchet store**. The new ratchets go into it, and both loops learn their shapes (decision 1) |
| `resetCabinetState` keeps the piece's own values where the fresh defaults have no key (`{ ...current, ...defaults, w, h, d, shape }`), so a reset filler or cover keeps its plinth; a regular unit is restamped and keeps its height | `application/projects/editor-state.ts:18-30` | Fix A changes creation only. A reset standalone filler keeps what it was stamped with |

## Decisions for this task

1. **Where each guard lives.**
   - `scripts/check-architecture.mjs` gets the token rules: business code (2) and the constants ratchet (4). It stays
     under 400 lines; put the scanning in `scripts/architecture/` modules it imports if it grows (one per rule).
   - `scripts/check-boundaries.mjs` gets the reachability rule (3): it already walks imports.
   - `tests/architecture/configurability.test.ts` gets the rules that need the registries at runtime: coverage (5) and
     closed lists (6). It imports `PARAMETERS` and `COLLECTIONS` and reads the two classification files.
   - Every failure message says what to do, as the existing rules do.
   - **One ratchet store.** Everything that may only go down is recorded in `scripts/architecture-baseline.json`, as
     the existing rules are: `constantUses` (`{ file: { NAME: count } }`), `plannedConstants` (`{ file: [NAME, ...] }`)
     and `collectionLists` (`{ file: [key, ...] }`). Teach the main loop and the closing loop (`:73-85`) these shapes;
     the closing loop still fails on a file that no longer exists. The two classification files say *why*; the baseline
     says *how many may remain*. Do not keep a second recorded list in a test.

2. **No business code.** Flag, in `src/`:
   - a comparison (`===`, `!==`, `==`, `!=`, `switch`/`case`) where one side is a business: the identifier
     `PUBLIC_BUSINESS`, or a string literal equal to a known business id (`PUBLIC_BUSINESS`'s value and the file names
     in `tests/fixtures/businesses/`, read when the check runs), or where one side ends in `.business` and the other is
     a string literal. `business === undefined` and `path !== 'business'` do not match, and neither does comparing two
     businesses (`design.catalog.business !== catalog.business`, which B18 and B36 will need);
   - a string or template literal starting `b:` outside `src/domain/catalog/`;
   - `installCatalog(` outside `src/app/`, `presentation/editor/planner-worker.ts` and
     `presentation/experience/spec-worker.ts`.
   No baseline: after fix B the tree has none.

3. **The server never reads the active catalog.** In `check-boundaries.mjs`: nothing reachable by value imports
   (`import type` excluded) from `src/app/worker.ts` may be `src/domain/catalog/active-catalog.ts`. The message names
   the import chain and says to pass the catalog as a parameter. Also flag a direct `activeCatalog(` call in
   `src/infrastructure/`.

4. **Constants ratchet.** A rule `constantUses` counts, per file, the lines on which each listed name appears as an
   identifier token in code (use `ts.createScanner`; skip comments, strings and import/re-export lines). The names:
   `PANEL`, `PLINTH`, `BACK_PANEL`, `BACK_REAR_LIP`, `PARTITION_SETBACK`, `FITTING_SETBACK`, `INNER_FRONT_GAP`,
   `INNER_FRONT_REVEAL`, `DOOR`, `RAIL_DROP`, `MIN_HANGING_DEPTH`, `SYSTEM_LINE`, `FRONT_REVEALS_MM`, `STOCK`,
   `LIFT_TRAVEL`, `FLOOR_CLEAR`, `FOLD_T`. The baseline is `"constantUses": { "<file>": { "<NAME>": count } }`, recorded
   once in this task. A count may only go down; a file or name not listed allows zero. The failure names the Part 2
   task that removes the constant (keep the name → task map next to the list: `PANEL` B08–B10, `PLINTH` B11,
   `BACK_PANEL`/`BACK_REAR_LIP`/`PARTITION_SETBACK`/`FITTING_SETBACK` B12, `INNER_FRONT_*`/`DOOR`/`FRONT_REVEALS_MM`
   B13, `RAIL_DROP`/`MIN_HANGING_DEPTH` B14, `STOCK` B16, `SYSTEM_LINE` B31, the planner's B17).

5. **Coverage of exported numbers.** The test walks the construction modules (the list in the facts table) with the
   TypeScript AST and finds every exported `const` whose initializer is numeric as defined there. Each must be listed in
   `scripts/fixed-constants.json`, `{ "<file>": { "<NAME>": { "reason": ..., "note": "..." } } }`, with one reason:
   - `{ "parameter": "<key>" }`: it is a parameter's fallback source; the key must be in `PARAMETERS`;
   - `{ "planned": "<task id>" }`: Part 2 or Part 4 turns it into a parameter or method rule; the id must be a `### Bxx`
     heading in `docs/multi-tenant-tasks.md`. This is the ratchet: a `planned` entry may be removed, never added after
     this task (`plannedConstants` in the baseline, decision 1);
   - `maths`, `physics`, `unit`, `platform-proven-limit`, or `not-construction` (animation timings, the scene's extent,
     a search threshold: things no woodwork company chooses). The plan's rule 4 and B06 section name all six reasons.
   A `note` is required for every reason but `parameter`. An entry whose constant no longer exists fails. When you are
   unsure, classify it `planned` with the task that owns the concern and list it in your report.

6. **Closed lists.** `scripts/closed-lists.json` classifies:
   - every `z.enum(`, and every `z.union` of `z.literal`s, in `src/infrastructure/serialization/`, keyed
     `"<file>#<property or variable name>"` (the nearest enclosing property assignment or variable; add `@n` when a name
     repeats in a file);
   - the domain lists named in the facts table, keyed `"<file>#<name>"`;
   - any string-literal array or union type of two or more members in `src/domain/` or the serialization folder whose
     members are all item ids of one registered collection (`COLLECTIONS`, at runtime).
   Each entry is `{ "collection": "<key>", "opens": "<task id>" }` (a list that a business could narrow or extend; the
   ratchet that Parts 3 and 4 bring to zero; B20's acceptance reads "no finish, front style, overlay, glass or family
   entry left", so `opens` must name the task whose section lists that library) or `{ "platform": "<reason>" }` (the platform's own geometry or format:
   sides, axes, units, versions, `TargetZone`). An unclassified list fails, naming both ways to fix it. A `collection`
   entry may be removed, never added after this task (`collectionLists` in the baseline, decision 1).

7. **Fix A: standalone fillers and end panels take parameter defaults too** (*behaviour change, businesses only*, own
   commit). Remove the `installationKind` early return and its import from `stamp.ts`, so a standalone filler stands as
   high as the units a business adds next to it. Update `stamp-kitchen-studio.test.ts`'s standalone test (the filler's
   height and plinth now follow `kitchen-studio`'s 10 cm; the end panel's do not, as its unit has no plinth), and the
   Stamping text in `docs/business-studios.md`, the B05 handoff and the plan's B05 status line.

8. **Fix B: no public-business check in `stampNewPiece`** (refactor, own commit, before the business-code rule). Remove
   `if (catalog.business === PUBLIC_BUSINESS)` and its import. `stamp.test.ts`'s public test (a new wardrobe, kitchen
   unit, filler, cover and end panel deep-equal to the fallback) proves it unchanged.

## Tests

1. Each rule has a failing sample in `configurability.test.ts` (run the scanners on in-memory text or a temp tree,
   never by editing `src/`): a business comparison; `'b:acme:oak'` outside the catalog folder; `installCatalog` in a
   presentation file; `worker.ts` reaching `active-catalog.ts` through two imports; a new `PANEL` use in a counted file;
   `export const NEW_GAP = 3` in `carcass.ts` (the failure names both ways to fix it: a parameter, or
   `fixed-constants.json` with a reason); an unclassified `z.enum(['slab', 'shaker'])`.
2. The samples that must not fail: `business === undefined`, `problem.path !== 'business'`, `PANEL` in a comment or a
   string, an `import { PANEL }` line, `export const X = OTHER` (no literal).
3. The current tree passes with the recorded counts and classifications.
4. `fixed-constants.json`: every `parameter` key exists; every `planned`/`opens` id is a task heading; every listed
   constant and list still exists.
5. Fix A: under `kitchen-studio`, a standalone filler and a base unit added after it have the same `h` and plinth.
6. Fix B: the public test in `stamp.test.ts` passes unchanged.

## Docs

- `docs/business-studios.md`: a "Guards" section: the four rules, the two classification files, how to classify a new
  constant or list, and that `planned` and `collection` entries only go down.
- `CLAUDE.md`: in "Guards that must stay green", one bullet for the configurability guards (what fails, where to
  classify). In "Where a change goes", a row: "A construction number or a closed list that stays in code" →
  `scripts/fixed-constants.json` / `scripts/closed-lists.json`, see `docs/business-studios.md#guards`.
- `scripts/check-architecture.mjs`'s header lists the new rules.
- `docs/multi-tenant-tasks.md`: B06 status line "As built" with the recorded totals (constant uses, planned
  constants, collection lists) and any place where the code disagreed with this handoff.

## Verify

`npm run check:architecture`, `npm run check:boundaries`, `node --import tsx --test tests/architecture/configurability.test.ts tests/architecture/stamp*.test.ts`,
the typecheck, then `npm run check` once.

## Report

In the pull request: the recorded totals per rule; every constant classified other than `planned` or `parameter`,
with its reason; every list classified `platform`; anything you were unsure about; what you did not verify.
