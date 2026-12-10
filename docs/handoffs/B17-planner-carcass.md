# Handoff B17 · Auto design reads the piece's carcass: board thickness and base

## Context in three sentences

Auto design has two planners: the numerical engine `planner/wardrobe-planner.js` (cm) and the selection planner
`planner/selection-*.ts` (mm). Both still plan every piece on the platform's 18 mm board and 8 cm plinth, through
`PANEL` and `PLINTH` in `wardrobe/catalog.js`. B08–B11 made both values per piece everywhere else, so on a 15 cm plinth
Auto design overfills each bay by 7 cm (see "What exists today"). B17 makes both planners read the piece's own board
thickness and interior floor from the planner configuration, and retires `PANEL` and `PLINTH`.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md): commands, layers, guards (golden tests, baseline hashes, buildability), how we work.
2. [The plan](../multi-tenant-tasks.md): D1, D3, D13, **Rules for every task**, then **B17** and **B55** (the planner's
   interior, after this task), and the *As built* notes of B08, B09 and B11.
3. [B11](B11-plinth-and-base-height.md) for the plinth and base readers, and the known overflow this task fixes.
4. `src/domain/planner/README.md`, [Business studios](../business-studios.md), [Millwork precision](../millwork-precision.md).

## Branch

Start from `feature/business-studios` at `2f6e15f0` or later. Name the branch `claude/biz-B17-planner-carcass` and
open the PR against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor 2f6e15f0 HEAD && echo ok
npm run check:architecture   # passes: 928 files, 74 older entries
node --import tsx --test tests/architecture/golden.test.ts tests/architecture/buildability.test.ts \
  tests/architecture/wardrobe-shapes.test.ts tests/architecture/roof-divider.test.ts tests/architecture/plinth*.test.ts
```
Write the pass count you get in the PR.

## Scope and compatibility

In scope:
- **One carcass view for the planners**: the board thickness and interior floor of the piece being planned, carried in
  the planner configuration, with the platform's as the fallback for a partial configuration.
- **Every planner read of `PANEL`, `PLINTH`, their sum and the interior height** goes through that view:
  - `wardrobe-planner.js`: `BASE`, `PANEL` and the hard-coded `11.6` in `height`;
  - `selection-config.ts`: `SELECTION_RULES.panel`, `.base` and `.shelfSpan`, and every `R.panel` / `R.base` reader;
  - `bay-ceilings.ts`, `daily-storage-composer.ts` and `wardrobe-composer.ts`.
- **`PANEL` and `PLINTH` leave `wardrobe/catalog.js`.** This takes the ratchet to zero for both, and removes their
  `constant-uses` task entries and fixed-constants entries.

Out of scope (B55, the next task):
- The rail drop (`RAIL_DROP`, `rail = top - 6`, the `+ 6` in `bound`).
- The depth rules (`d - 10`, `d - 8`, `c.d < 55`, `c.d < 35`, `rearDepth`, `minDepth`, `< 500`, `< 550`).
- The long-hang minimum (`longMin`, `FLOOR_CLEAR`, `sizes.js:24`) and the fitting heights (`plannerLimits`, `MODS`,
  `validate`).
- `LIFT_TRAVEL`, `FOLD_T` and `DEFAULT_BOX`. Leave every one of these exactly as it is.

Also out of scope:
- The fold thickness `foldThickness: 30` in `SELECTION_RULES` (B55).
- Kitchen units: Auto design plans wardrobes and storage pieces only.

What must not change: the public app. With no business value every piece has an 18 mm board and an 8 cm plinth, and
every Auto design proposal is as today:
- golden output is unchanged, with no re-record;
- buildability and assembly-plan pass;
- the saved-file hash is unchanged.

The one intended change is `wardrobe-planner.js`'s baseline hash. Refresh it in `tests/fixtures/editor-baseline.json`
(`"planner"`) in the commit that edits the file, and give the reason in the commit message and the PR.

## What exists today (verified at `2f6e15f0`)

- **The constants**: `wardrobe/catalog.js:20` `export const PANEL = 1.8, PLINTH = (LEG_ENTRY…bottomGap ?? 80) / 10`
  (8 cm). The only readers in `src` are the planner files:

  | File | Uses |
  |---|---|
  | `planner/wardrobe-planner.js:4,14` | imports them; `PANEL = CATALOG_PANEL`, `BASE = PLINTH + CATALOG_PANEL` (9.8). `BASE` at lines 96, 113, 115, 137, 143, 157, 158; `PANEL` at 97 (`seasonalHeight`), 121 (folded inner height), 238 (`widthSets`), 307–308 (fixed widths, `maxN`). Line 86: `height = c => round(c.h - 11.6)`, which is plinth + two boards written as a number |
  | `planner/selection-config.ts:17,19` | `SELECTION_RULES.panel: PANEL*10`, `base: (PLINTH+PANEL)*10`, `shelfSpan: shelfSpanFor(PANEL)*10`; `buildContext` (line 46) takes `height` from them |
  | `planner/bay-ceilings.ts:14-18` | a shaped wardrobe's bay heights: `x = PANEL`, `top - PLINTH - PANEL` |
  | `planner/daily-storage-composer.ts:5` | `const base = PLINTH + PANEL` |
  | `planner/wardrobe-composer.ts:40,71` | `ceiling = h - PLINTH - 2*PANEL`; `upperShelfHeight … + PLINTH + PANEL` |

  The readers of `R.panel` / `R.base`:
  - `board-schedule.ts:10,14,22,24,26`;
  - `design-hero-metrics.ts:14`;
  - `layout-score.ts:24,67,68`;
  - `selection-finalize.ts:14,20`;
  - `design-archetypes.ts:79`.

  `SELECTION_RULES` is frozen and module-level, so it cannot differ per piece.
- **Guards**:
  - `scripts/architecture/constant-uses.mjs:5-6` maps `PANEL: 'B08, B09'` and `PLINTH: 'B11'`.
  - The baseline's `constantUses` lists `PANEL` / `PLINTH` in the five planner files and in `wardrobe/catalog.js`.
  - `scripts/fixed-constants.json` classifies `wardrobe/catalog.js` `PANEL` (`parameter: carcassThickness`) and
    `PLINTH` (`parameter: plinthHeight`).
- **The piece's values**:
  - `wardrobe/carcass.ts` has `wardrobePanelThickness(design)` (cm) and `interiorFloorOf(design)` (plinth + carcass
    board, cm).
  - On the platform they read 1.8 and 9.8. `sizes.js:15` already reads the board per piece for the editor's own `maxN`.
- **How Auto design gets its configuration**: `geometry/wardrobe-rules/planner-config.js` `plannerConfig()` builds
  `{ w, h, d, budget, finFactor, doors, ...design.profile, … }` from the design. `layout-commands.ts`,
  `section-change-plan.ts` and `planCfg()` pass that object to `selectStorageLayouts`, `scoreLayout`,
  `WardrobePlanner.generate/analyze`. Tests and the goldens call the planners with **partial** configurations (no
  design), so a missing value must fall back to the platform.
- **Caches**: `wardrobe-planner.js` `NORM` (a WeakMap on the raw config) and `selection-config.ts` `CONTEXTS` (a WeakMap
  on the config) are per configuration object, so a value carried in the configuration is safe. Check every other
  cache in `planner/` (search for `Map(` / `WeakMap(`) for a key that leaves it out.
- **The overflow** (B11 *As built*, ORCHESTRATOR "Where things stand"): Auto design plans every bay as if the interior
  started at 9.8 cm and stopped at `h - 1.8`. Two examples:
  - On a 15 cm plinth the editor's interior starts at 16.8 cm, so a plan that fills the bay rises 7 cm above its ceiling.
  - On a 25 cm plinth it rises 17 cm above.

  The live check did not catch it in B11.

## Decisions

### 1. One carcass view, carried in the planner configuration

- A new leaf `src/domain/planner/planner-carcass.ts` (cm):
  ```ts
  export interface PlannerCarcass { readonly panel: number; readonly floor: number }
  /** The piece's board thickness and interior floor (plinth + base board), read through carcass.ts. */
  export const plannerCarcass = (design: PanelStockDesign & { plinthHeight?: number | undefined; unit?: string | undefined }): PlannerCarcass =>
    ({ panel: wardrobePanelThickness(design), floor: interiorFloorOf(design) });
  export const PLATFORM_CARCASS: PlannerCarcass = plannerCarcass({});
  /** The carcass a planner configuration plans on: the piece's, else the platform's (partial configurations in tests). */
  export const carcassOf = (cfg: { readonly carcass?: PlannerCarcass | undefined }): PlannerCarcass => cfg.carcass ?? PLATFORM_CARCASS;
  ```
  Adjust the design type to what `wardrobePanelThickness` and `interiorFloorOf` accept.
- The interior top: the planners assume a top board as thick as the carcass board, so the interior height is
  `h - floor - panel`. That is 218.4 on the platform, today's `h - 11.6`. If `carcass.ts` has a top-board reader, use
  it. Otherwise this is the rule; write it once in `planner-carcass.ts` as `interiorHeightOf(cfg)`, and do not repeat it.
- `PlannerConfig` (`wardrobe-planner.d.ts`) gains `carcass?: PlannerCarcass | undefined`.
- `plannerConfig()` (`planner-config.js`) adds `carcass: plannerCarcass(design)`. Every Auto design call from the
  editor carries the piece's carcass through it.
- Decided by the orchestrator (2026-12-10): the configuration carries the values. Neither planner reads a design or the
  active catalog.
  - The planners stay pure functions of their configuration, so their caches stay correct and the goldens stay valid.
  - The server Worker never reaches the catalog through them.

### 2. Every reader asks the configuration

| Place | Today | B17 |
|---|---|---|
| `wardrobe-planner.js:4,14` | `PANEL`, `BASE` from the catalogue | `normalize` sets `c.panel` and `c.base` (= `floor`) from `carcassOf(raw)`. Every use of `PANEL` / `BASE` reads `c.panel` / `c.base` from the normalized config at hand. Where a helper has no `c`, pass it. No module-level `PANEL` or `BASE` is left |
| `wardrobe-planner.js:86` | `round(c.h - 11.6)` | `round(interiorHeightOf(c))` (the same rule as decision 1) |
| `selection-config.ts:17,19,46` | `SELECTION_RULES.panel`, `.base`, `.shelfSpan` | removed from `SELECTION_RULES`. `buildContext` adds `panel` and `base` (mm) and `shelfSpan` (`shelfSpanFor(panel)*10`) from `carcassOf(cfg)`, and takes `height` from them |
| `R.panel` / `R.base` / `R.shelfSpan` readers | the frozen rule | `selectionContext(cfg).panel` / `.base` / `.shelfSpan`. Every listed reader has `cfg` at hand; pass it where a helper lacks it |
| `bay-ceilings.ts` | `PANEL`, `PLINTH` | `carcassOf(cfg)`: `x = panel`, `top - floor` (the rest as today) |
| `daily-storage-composer.ts:5` | `PLINTH + PANEL` at module level | `carcassOf(cfg).floor` inside the functions that take `cfg` |
| `wardrobe-composer.ts:40,71` | `h - PLINTH - 2*PANEL`, `+ PLINTH + PANEL` | `interiorHeightOf(cfg)`, `+ carcassOf(cfg).floor` |

- `wardrobe/catalog.js` loses `PANEL` and `PLINTH`, and its `LEG_ENTRY` import if nothing else uses it.
- In `scripts/architecture/constant-uses.mjs`, remove `PANEL` and `PLINTH` from `tasks`. Remove their baseline
  `constantUses` entries and the two `catalog.js` entries in `scripts/fixed-constants.json`. The new
  `PLATFORM_CARCASS` is no literal: it is read through `carcass.ts`.
- **Tests** that import `PANEL` or `PLINTH` from `catalog.js` read the platform values from one fixture instead:
  `tests/fixtures/platform-carcass.ts`, exporting `PANEL` and `PLINTH` from `carcass.ts`'s readers on `{}`. About 20
  test files import them; `grep -rn "catalog.js'" tests`. The `configurability.test.ts:102` string is source text
  under test; leave it unless that test needs a real import.
- The baseline hash: edit `wardrobe-planner.js` in one commit, and refresh `editor-baseline.json`'s `"planner"` there.

## Work, in ordered commits

1. **`planner-carcass.ts`**, `PlannerConfig.carcass`, and `plannerConfig()` carrying it. No reader changes yet.
2. **The selection planner**:
   - `SELECTION_RULES` loses `panel`, `base` and `shelfSpan`, and the context gains them;
   - every reader changes;
   - `bay-ceilings`, `daily-storage-composer` and `wardrobe-composer` change.
   - Goldens unchanged.
3. **`wardrobe-planner.js`** reads `c.panel`, `c.base` and `interiorHeightOf`, with the baseline hash refreshed and
   the reason given. Goldens unchanged.
4. **Retire `PANEL` and `PLINTH`**:
   - out of `catalog.js`;
   - the test fixture;
   - the guard entries removed (ratchet zero).
5. **Tests and docs**:
   - The new test file (below).
   - `business-studios.md`: a B17 entry, and the line 199 note ("retired in B17") made true.
   - The planner README, if it names `PANEL`.
   - `CLAUDE.md` "Known gaps" if it mentions the plinth.
   - The plan's B17 *As built*, and the plan's and `business-studios.md`'s "until B17" plinth notes (leave
     `ORCHESTRATOR.md` and the Overview table to the orchestrator).

## Acceptance criteria

New file `tests/architecture/planner-carcass.test.ts` (no catalog installed: it plans designs with saved construction
values, so it needs none):

- **Goldens unchanged at the defaults**: `golden.test.ts` passes with no re-record.
  - `plannerConfig()` of a public wardrobe carries `{ panel: 1.8, floor: 9.8 }`.
  - A partial configuration with no `carcass` plans exactly as one with `PLATFORM_CARCASS` (deep-equal proposals for the
    six golden wardrobes).
- **19 mm and a 120 mm base**: a wardrobe with `construction.panelThicknessMm: 19` and `plinthHeight: 12` (cm), a 12 cm
  plinth (interior floor 13.9 cm), from 60 to 300 cm wide in 20 cm steps at 230 × 60.
  - Auto design returns at least one proposal for each width.
  - The first proposal, applied as `buildability.test.ts` applies it, passes the live check (the editor's
    `sectionLayoutValid` / `overflow` on every bay).
  - It passes `verifyPiece`.
- **Raised plinths, geometry asserted**: the same wardrobe at 200 × 230 × 60 with a 15 cm and with a 25 cm plinth.
  - For each bay of the first proposal, assert the tallest fitting top in the editor's coordinates against the
    section's clear ceiling (`h` − top board): `interiorFloor + stack height ≤ h - panel + 0.05`.
  - Give the margins you measure in the PR.
  - The same assertion on today's code (`2f6e15f0`) fails by about 7 and 17 cm. Show that once in the PR (a one-off
    script is enough), so the test is known to catch it.
- **Shaped wardrobes**: a sloped wardrobe on a 15 cm plinth keeps every bay under its top (`bayClearHeights` from the
  piece's floor). The existing shape tests still pass.
- **Guards**:
  - `PANEL` and `PLINTH` appear nowhere in `src`.
  - Their `constant-uses` tasks, baseline `constantUses` entries and fixed-constants entries are gone. No `planned:
    "B17"` entry is added.
  - `check:architecture` passes with no number raised. `check:boundaries` passes.
  - `editor-baseline.json` changes only in `"planner"`, with the reason.
  - The Worker graph (`src/app/worker.ts`) does not reach `active-catalog.ts`.
  - No new runtime cycle: show it with an esbuild metafile probe on `planner/selection-planner.ts`, as in B16's PR.

## Tests to run and what to report

- Typecheck, `typecheck:editor`, `check:architecture`, `check:boundaries`.
- The base-check list, your new file, `assembly-plan.test.ts`, every `planner*`, `selection*`, `auto-design*`,
  `layout*` and `wardrobe-planner*` test there is, and every test file you changed an import in.
- **Then the full `npm test`.** B16 missed two files outside its list. Report its total and any failure that also
  fails on the base.
- In the PR:
  - each criterion with its evidence;
  - the overflow on the base (the one-off script);
  - the hash refresh and its reason;
  - what was not verified.
