# Handoff: B07 Limits between settings from the hardware

You are picking up the seventh task of the business studios plan. Read this whole handoff before you start.

## Context in three sentences

A setting's range today is its platform range, narrowed by hand-written numbers (`WARDROBE_STOCK_MAX_MM = 28`), so
the editor offers values the platform's own hardware entries say cannot be built. This task makes the hardware the
source (D5): **a parameter's range on a piece is its platform range narrowed by every hardware entry that piece uses
and that fixes into the boards the parameter sizes**, and a business's ranges and defaults are checked the same way.
The owner decided that **the hardware wins on the public app too**: this is a declared behaviour change.

Background, in this order:
1. `CLAUDE.md`: commands, layers, guards, how we work.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D5 is this task), "Rules for every task", the B06 status line, the B07
   section, and B12, B13, B21 and B26, which build on what you build.
3. What B01–B06 built: `src/domain/construction/` (`parameter-registry.ts`, `parameters.ts`), `src/domain/catalog/`
   (`parameters-section.ts`, `resolve-catalog.ts`, `stamp.ts`), the guards (`scripts/architecture/`,
   `scripts/fixed-constants.json`), `docs/business-studios.md`.
4. The hardware registry: `src/domain/hardware/hardware-types.ts` (`HardwareRulesSpec.boardThicknessMm`,
   `mountsOn: MountTarget[]`), the entry files, `docs/adding-hardware.md`.
5. This handoff. Where it is more precise than the plan, follow this handoff.

**Verify, don't assume.** Every fact below was read from the code at B06's last commit (`7e304a9`), but code moves.
Before you rely on a fact, read the code. If the code disagrees with this handoff, follow the code, write down the
difference and report it.

**Set up.** The container may start without dependencies: run `npm ci` first.

## Branch

- Start from the plan branch: `git fetch origin claude/furnidraw-multitenant-saas-kchlnn && git checkout -b
  claude/biz-B07-hardware-limits FETCH_HEAD`. Before you begin, check that `tests/architecture/configurability.test.ts`
  exists.
- Commit on `claude/biz-B07-hardware-limits` and push there. Never push to `develop` or `main`. Open a pull request only
  if you are asked to.

## What it must not change, and what it changes

- **Unchanged:** golden output, the hashes in `tests/fixtures/editor-baseline.json`, `buildability.test.ts`,
  `assembly-plan.test.ts`, `engine.test.ts`, every B01–B06 test, and **every new piece**: each starts inside its new
  ranges, so nothing a person creates today changes.
- **Changed (behaviour change, own commit, named in it):** the ranges the editor offers narrow to what the hardware
  allows, and a saved board outside the hardware it uses gets a manufacturing finding. Saved files still open: the
  saved format keeps the platform ranges (`BOARD_MM` 18–40 mm, kitchen fronts 0.4–5 cm).

## What exists today (verified at `7e304a9`)

| Fact | Where | What it means for B07 |
|---|---|---|
| `parameterRange(design, key)` is the platform range narrowed by the entry's own `range` rule; nothing else narrows it | `construction/parameter-registry.ts:82-86` | The one place to add the hardware limit. Every reader (editor fields, stamping, assign) gets it for free |
| Every hardware entry declares `boardThicknessMm: { min, max, standard }` and `mountsOn: MountTarget[]` (`side`, `partition`, `top`, `base`, `back`, `shelf`, `door`, `front`, `drawer-box`, `plinth`, `worktop`, `wall`, `floor`) | `hardware/hardware-types.ts:24-37,166,357`; 32 entries in `hardware/*-hardware.ts` | The limit is per board role: an entry bounds the boards it fixes into. Connectors (confirmat, cam, dowel, bolt): 16–25 on carcass boards; hinge: 16–28 on doors, fronts, sides; runner: 16–25 on sides, drawer boxes, fronts; shelf pin: 16–25 on sides, partitions, shelves; nail: 3–8 on backs and drawer boxes; shelf bracket: 18–50 on shelves |
| **The joint systems are hardware keys:** `JOINT_SYSTEMS = ['confirmat', 'cam', 'dowel']` | `make/make-construction.ts:7` | `constructionOf(design).joints` names the connector entry directly |
| **Fittings declare their hardware:** `hardware: ['runners']`, `['rail']`, `['shelfSupports']`... mapped to entry keys by `FITTING_HARDWARE_KEYS` | `wardrobe/fittings.ts:57-81,128` | The hardware a piece's fittings use is read from the registry, never listed |
| **Hand-written limit:** `WARDROBE_STOCK_MAX_MM = 28` ("common carcass stock with the model's 40 mm plinth screws") caps the wardrobe carcass range and its `assign` | `make/board-parameters.ts:12-13,20,29` | Removed: the connectors (25) and the screw entry (`mountsOn` includes `side`, 12–25) bound it |
| `supportsNailedBack` already reads `NAIL_ENTRY.rules.boardThicknessMm.max` | `wardrobe/carcass.ts:24` | It already comes from the registry. There is no back-thickness parameter until B12, so the plan's "a back over 8 mm with nails is refused" criterion moves to B12 |
| An existing manufacturing rule already checks one case by hand: a hinged leaf thicker than `HINGE_ENTRY`'s max is a **critical** finding (`leaf-thickness:`), only when the piece set its own panel thickness and never for glass | `drawings/manufacturing-rules/leaf-size.ts:27-30` | The general rule (decision 4) covers it; keep that finding's id and wording so drawing tests stay green |
| **Glass fronts are 6 mm** (2 `glass_mirror` decors); every other front decor is 18 mm. A kitchen front's thickness falls back to its decor's (`kitchenFrontThickness`) | `materials/decor-catalog`, `kitchen/installation-parts.ts:25` | Glass leaves hang on glass hinges, which are not in the registry. The hinge entry must not bound a glass leaf, or every glass front would start outside its range (as `leaf-size.ts` already skips `leafGlass`) |
| Board roles in the cut list are `BoardStock = 'carcass' \| 'back' \| 'front' \| 'door' \| 'shelf' \| 'plinth'` | `drawings/cabinet-boards.ts:23` | One mapping from `MountTarget` to `BoardStock` (side, partition, top, base → carcass), written once |
| Ranges that narrow on the public app: wardrobe carcass 18–28 → 18–25 mm; wardrobe shelf 18–40 → 18–25 mm (pins, connectors); kitchen fronts 0.4–5 → about 1.6–2.5 cm where runners or screws fix into the front, up to 2.8 cm where only the hinge and handle do (the exact table is what the test records), unchanged where nothing fixes into the front | the entries above | The declared behaviour change. Record the exact table in the test (decision 5) |
| `joinery.json` offers kitchen fronts 1.8–2.6 cm with a 2.2 default and a 19 mm carcass; `kitchen-studio.json` sets no thickness | `tests/fixtures/businesses/` | A business range wider than the hardware is narrowed, not refused; only a default outside the limits fails (decision 3) |

## Decisions for this task

1. **The hardware a piece uses**, `pieceHardware(design): readonly HardwareEntry[]` in
   `src/domain/hardware/piece-hardware.ts`, derived from the design, never listed per product:
   - the connector named by `constructionOf(design).joints`; the nail when the back is nailed;
   - every fitting's hardware, through `fitting(kind).hardware` and `FITTING_HARDWARE_KEYS`;
   - hinge and mounting plate for hinged doors that are not glass; the handle entry unless the piece is handleless;
     the sliding entries for sliding doors;
   - the kitchen unit's own (legs and plinth clips where the unit has a plinth, the vent grille where it is set).
   **A consistency test** checks it against Make: for every golden design, kitchen unit and preset, every entry kind in
   the piece's Make buy list that has `boardThicknessMm` is in `pieceHardware`. Make is the truth; this is a fast
   summary of it for ranges, which are read on every keystroke.

2. **A parameter names the boards it sizes**, `boards?: readonly MountTarget[]` on `ParameterDefinition`
   (`carcassThickness`: side, partition, top, base; `shelfThickness`: shelf; `frontThickness`: front, door). The
   limit for a piece, in `src/domain/construction/parameter-limits.ts`, intersects `boardThicknessMm` of every entry
   in `pieceHardware(design)` whose `mountsOn` meets `boards`, converted to the parameter's unit. `parameterRange`
   intersects platform, the entry's `range` rule and this limit, and returns **which entry set each bound**
   (`limitedBy: { min?: key, max?: key }`), so the editor, the admin and errors can name it. A parameter without
   `boards` is not limited by hardware. If the intersection is empty, the range is empty and its `limitedBy` names
   both entries: callers treat that as "cannot be built", never clamp silently.

3. **A business is checked the same way.** `resolveCatalog`'s parameters section:
   - a business range wider than the limits is narrowed to them (choose and narrow, never widen);
   - a default outside the limits of **the new piece of that kind** (the collection registry's new designs, as
     `platformDefault` reads them) fails with a problem naming the parameter, the value and the limiting entry, e.g.
     `parameters.carcassThickness.defaults.wardrobe: 27 mm cannot be built with confirmat (16–25 mm)`.
   Stamping already checks `parameterRange`, so it follows.

4. **Saved boards outside their hardware** get a manufacturing finding: a new rule
   `drawings/manufacturing-rules/hardware-thickness.ts` checks every board of every piece against the entries in
   `pieceHardware` that mount on its role (glass leaves exempt, as above). It is **critical**, as the existing hinged-leaf
   check is (can't be built), and names the entry and its range. Fold `leaf-size.ts`'s thickness check into it,
   keeping that finding's id and wording for hinged leaves. Saved files keep opening; the editor field shows the value
   and offers only the new range.

5. **Remove the hand-written limit.** `WARDROBE_STOCK_MAX_MM` goes, from the range and from `assign`
   (`assign` refuses a value outside `parameterRange`). Its 40 mm plinth-screw reason is the screw entry's to carry: if
   the screw entry's 25 mm is not that reason, say so in the report rather than inventing a rule.

6. **Commits, in order:** (a) `pieceHardware` and its consistency test (no behaviour change); (b) `boards`, the limit
   and `limitedBy` in `parameterRange`, the business check, the manufacturing rule and the removal of
   `WARDROBE_STOCK_MAX_MM`: **behaviour change**, named in the commit with the range table; (c) docs.

## Tests

1. `piece-hardware.test.ts`: the consistency test against Make (decision 1), plus: a confirmat wardrobe uses
   `confirmat`; switching to dowels uses `dowel`; a drawer adds `runner`; glass doors add no `hinge`.
2. `parameter-limits.test.ts`:
   - the recorded table: for a new wardrobe, a wardrobe with drawers, every kitchen unit and every preset, each
     parameter's old range, new range and `limitedBy`. Every new range lies inside the old one; **every new piece's
     own value lies inside its new range**;
   - a wardrobe's carcass range is 18–25 with `limitedBy.max` a connector, and 26 is refused by `assign`;
   - an empty intersection is reported, not clamped (build one with a test registry).
3. `resolve-catalog.test.ts`: a wardrobe carcass default of 27 fails naming confirmat; `joinery`'s 1.8–2.6 cm fronts
   resolve narrowed to the limits of each kitchen kind; its 2.2 default resolves.
4. `manufacturing-validation` tests: a saved 28 mm wardrobe gets one critical finding naming the connector; an 18 mm
   one gets none; a glass front gets none; the hinged-leaf finding keeps its id.
5. The guards: `npm run check:architecture` and the configurability test pass. `WARDROBE_STOCK_MAX_MM` was never
   exported, so no classification changes; if you add an exported number, classify it.

## Docs

- `docs/business-studios.md`: "Limits from the hardware": how a range is formed (platform ∩ rule ∩ hardware), `boards`,
  `limitedBy`, what the business check refuses, and the manufacturing finding.
- `docs/adding-a-parameter.md`: declare `boards` for a setting that sizes boards; never a hand-written cap.
- `docs/adding-hardware.md`: `boardThicknessMm` with `mountsOn` now limits the settings of every piece that uses the
  entry; a new entry can narrow ranges.
- `docs/multi-tenant-tasks.md`: B07's status line "As built", with the range table and any place the code disagreed.

## Verify

`node --import tsx --test tests/architecture/{piece-hardware,parameter-limits,parameters,resolve-catalog,stamp,make-construction,hardware}*.test.ts`,
the manufacturing-validation tests, the typecheck, `npm run check:architecture`, then `npm run check` once. For the
editor, `scripts/check-add-item-flow.cjs` and the one Playwright script that covers the Size panel's thickness field.

## Report

In the pull request: the range table (old, new, limiting entry) for every parameter and piece; the saved designs among
the tests' fixtures that now get a finding; whether the screw entry carries the plinth-screw reason; what you did not
verify.
