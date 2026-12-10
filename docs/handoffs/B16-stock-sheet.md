# Handoff B16 · Stock sheet: sheet size, saw kerf and trim

## Context in three sentences

Every board is cut from one platform sheet today: `STOCK = { length: 2800, width: 2070, kerf: 4, trim: 10 }`
(`make/stock-sheet.ts:7`). The cut layout, the split of a long board over a partition, the manufacturing check and the
sheet counts all read that sheet. B16 makes the four numbers **business values stamped on each new piece** (D3), read
through one function from the piece, so a workshop that buys 3050 × 1300 sheets and cuts with a 3.2 mm blade sees its
own cut layout, sheet count and stock-size findings.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md): commands, layers, guards, how we work.
2. [The plan](../multi-tenant-tasks.md): D1, D3, D10 and D13, **Rules for every task**, then **B16** and the *As built*
   notes of B14 and B52.
3. [B52](B52-worktop-overhang.md): the model for a whole-mm value on `Construction` with no editor field, a leaf reader
   and a fixed-constants entry.
4. [Adding a parameter](../adding-a-parameter.md), [Business studios](../business-studios.md), [Make](../make.md),
   [Technical drawings](../technical-drawings.md).

## Branch

Start from `feature/business-studios` at `69478015` or later. Name the branch `claude/biz-B16-stock-sheet` and open the
PR against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor 69478015 HEAD && echo ok
npm run check:architecture   # passes: 926 files, 82 older entries
node --import tsx --test tests/architecture/make.test.ts tests/architecture/rule-stock-size.test.ts \
  tests/architecture/engine.test.ts tests/architecture/make-construction.test.ts \
  tests/architecture/construction-followup.test.ts tests/architecture/board-thickness-everywhere.test.ts \
  tests/architecture/business-materials-joinery.test.ts tests/architecture/parameters.test.ts \
  tests/architecture/parameter-limits.test.ts tests/architecture/business-profile.test.ts   # 452 pass
```

## Scope and compatibility

In scope:
- **Four parameters**: `stockLength`, `stockWidth`, `sawKerf`, `stockTrim`. Business and piece level, no editor
  field, saved on `design.construction`, stamped on every new piece that has boards.
- **One reader**, `stockSheetOf(design)`, and every reader of `STOCK` reads the piece's own sheet through it.
- **A fractional millimetre step** (the kerf's 0.1 mm), through one shared step rule.
- **Ratchet zero for `STOCK`**: the constant, its `constant-uses` task entry, its baseline counts and its `planned: B16`
  fixed-constants entry are gone.

Out of scope:
- **Sheet sizes per material** (a decor sold in 2800 × 2070 and 4100 × 2070): that belongs to the material's stock (D4,
  B19's stocks); write it in the plan as a later extension of the materials collection, not here.
- **A Size field**: none, as for B14's and B52's values (a business sets them; B42's admin will show them).
- **Free nesting or offcut reuse** (Make's Known limits): the layout stays strips.
- **joinery.json**: leave it as it is (its workshop cuts the platform sheet). The new behaviour is proven with inline
  profiles in their own test files.
- **Prices**: the quote keeps its prices; it only reads each sheet's own area (below).

What must not change: the public app. With no business value every piece reads 2800 × 2070, kerf 4, trim 10, and every
cut layout, split board, finding, passport, drawing and PDF is as today. Golden, buildability, assembly-plan, the
baseline hashes, B07's table rows for the existing parameters and the saved-file hash pass (a refreshed hash or table
needs a stated reason in the PR). A saved project with none of the new fields loads and lays out as today.

## What exists today (verified at `69478015`)

- **The constant**: `make/stock-sheet.ts:7` `STOCK = { length: 2800, width: 2070, kerf: 4, trim: 10 }`. The file is a
  leaf (it imports only `materials/decor-catalog.ts`) and holds `hasGrain` (line 10) and
  `fitsStock(length, width, decorId, stock = STOCK)` (line 14).
- **Readers of `STOCK`** (the ratchet counts them: `scripts/architecture-baseline.json` `constantUses`):
  - `make/make-cut-layout.ts:2,11,27`: imports it, re-exports it, and `cutLayout(parts, stock = STOCK, bandMm = 0)`
    lays every part on sheets of that one size. Each laid sheet is a `StockSheet` (line 14: `decorId`, `thickness`,
    `parts`, `used`) and does not say its size.
  - `drawings/cabinet-boards.ts:98-100`: `overPartitions` splits a board over the partition nearest its middle while
    `fitsStock(…, decor)` (the default `STOCK`) says it does not fit. `cabinetBoards(design, …)` (line 115) holds the
    design.
  - `drawings/manufacturing-rules/stock-size.ts:14-25`: the critical "larger than a … sheet" finding, per board of each
    placed piece (`p.design` is at hand); its rule text names `STOCK.length × STOCK.width`.
  - `engine/passport.ts:66-68`: one `cutLayout(allParts(model))` over every part of the scene, and
    `sheetArea = sheets × STOCK.length × STOCK.width` for the yield.
  - `engine/catalog/quote.ts:40,49`: `SHEET_M2` from `STOCK`, used for each laid sheet's board m².
  - `presentation/make/make-view.ts:136,370`: `cutLayout(piece.parts, undefined, band)` for the Cutting tab and the
    saved files. `st.piece` is a `MakePiece`, whose `piece.design` is the design.
  - `presentation/make/make-panel-tabs.ts:116,134`: `cuttingTab` scales every sheet by `STOCK` and writes
    "2800 × 2070 mm · ✂ 4 mm".
  - `presentation/make/make-export.ts:146-161`: the PDF's cut layout pages scale and caption every sheet by `STOCK`.
  - `drawings/cutting-list.ts:18,31`: a **different** local `const STOCK` (the board-stock labels: 'Board', 'Back
    panel'…). The guard counts it by name only.
- **Guards**:
  - `scripts/architecture/constant-uses.mjs:9` maps `STOCK: 'B16'`.
  - The baseline's `constantUses` lists `STOCK` in 9 files. `plannedConstants` lists `src/domain/make/stock-sheet.ts:
    STOCK` (line 160).
  - `scripts/fixed-constants.json:221-227` classifies it as `{ "planned": "B16" }`.
- **Whole-mm values on `Construction`** (B14's pattern):
  - The fields are declared at `make/make-construction.ts:18-61`. Their ranges sit in `*_CONSTRUCTION_MM` objects,
    gathered in `MM_RANGES` (line 126) and checked by `validMmField` (lines 130-133), which requires an integer.
  - The saved/assign helpers are `saveField` / `savedField` (`make/construction-fields.ts`).
  - The codec lists each field (`project-codec.ts:149-163`, `construction('<parameter key>')`) through
    `parameterSchema` (`parameter-schema.ts:12-15`). For a `'mm'` parameter, `parameterSchema` requires
    `z.number().int()` and `(v - min) % step === 0`.
- **The profile check already accepts a 0.1 step**: `checkField` (`construction/field-descriptors.ts:91-93`) tests "on
  the step's grid from the minimum" with a 1e-6 tolerance. That is the rule to share. Do not write a third one.
- **Which pieces have boards**: `pieceBoards` (`drawings/unit-detail.ts:70-74`). Sinks and hobs have none. A wall shelf
  is one shelf board (the stock-size rule skips it, but the cut layout places it). Everything else, fillers and end
  panels included, comes from `cabinetBoards`. `isFixture(design)` is at `kitchen/kitchen-units.ts:56`.
- **Measured** (probe at `69478015`; the Make parts of one piece, laid with today's `cutLayout`):

  | Piece | 2800 × 2070, kerf 4, trim 10 | 3050 × 1300, kerf 3.2, trim 10 |
  |---|---|---|
  | Wardrobe 120 × 200 × 60, one bay, 8 parts | 2 sheets (70 % / 38 %), no oversize | **3 sheets (62 % / 40 % / 56 %)**, no oversize |
  | Wardrobe 200 × 230 × 60, one bay | 3 sheets, no oversize | part 5 (the back, about 1964 wide) is oversize |
  | Base unit | 2 sheets (45 % / 8 %) | 2 sheets (65 % / 11 %) |
  | Chest 80 × 90 × 45 | 2 sheets | 2 sheets |

## Decisions

### 1. Four whole-number values on `Construction`, the kerf in tenths of a millimetre

- **Saved**: add `stockLengthMm`, `stockWidthMm`, `sawKerfMm` and `stockTrimMm` to `Construction`, with
  ```ts
  export const STOCK_CONSTRUCTION_MM = {
    stockLengthMm: { min: 1000, max: 6000, step: 1 },   // 2440, 2800, 3050, 4100, 5600 sheets
    stockWidthMm: { min: 600, max: 2200, step: 1 },     // 1220, 1300, 1830, 2070, 2100
    sawKerfMm: { min: 1, max: 10, step: 0.1 },          // a 3.2 mm panel saw blade
    stockTrimMm: { min: 0, max: 50, step: 1 },
  } as const;
  ```
  gathered into `MM_RANGES`, and add the four to the codec after `ventGrilleHeightMm`. Decided by the orchestrator
  (2026-12-10). These ranges always leave a trimmed sheet of at least 500 × 500 mm, so no pair rule is needed. Length
  may be shorter than width: the sheet's length is the grain direction, not the longer side.
- **One step rule**: export `onStep(value, min, step)` from `construction/field-descriptors.ts` (the grid test with the
  1e-6 tolerance that `checkField` has today). `checkField` uses it, and so do `validMmField` (`make-construction.ts`)
  and `parameterSchema`'s `'mm'` branch (`parameter-schema.ts`).
  - In both of those, drop the integer test, and test `onStep` and the range instead.
  - A whole-mm field with a whole step accepts exactly what it accepts today: `onStep` with step 1 or 10 is the
    integer and multiple test.
  - The schema message stays "Use a multiple of <step> mm from <min> mm."
- **The parameters**, in a new `make/stock-parameters.ts`, `STOCK_PARAMETERS`, registered right after
  `INTERIOR_PARAMETERS` in `construction/parameters.ts`. The generated groups (fitting heights, starting sizes, size
  limits) stay last.
  ```ts
  key: 'stockLength' | 'stockWidth' | 'sawKerf' | 'stockTrim', unit: 'mm',
  platform: STOCK_CONSTRUCTION_MM.<field>, levels: ['business', 'piece'], group: 'boards', field: false,
  label: 'Stock sheet length' | 'Stock sheet width' | 'Saw kerf' | 'Sheet trim (each edge)',
  saved: savedField('<field>', hasSheetParts), assign: saveField('<field>', hasSheetParts),
  fallback: () => PLATFORM_SHEET.<length|width|kerf|trim>,
  appliesTo: hasSheetParts,
  ```
  Generate the four from one table (`[key, field, sheet axis, label]`) rather than writing four near-identical
  definitions.
- **`hasSheetParts(design)`**: a piece with boards cut from the sheet, which is anything that is not a sink or a hob. It
  holds wardrobes, storage pieces, kitchen carcasses, fillers, end panels and wall shelves. Put it in
  `kitchen/kitchen-units.ts` beside `isFixture` (that file has no imports, so every reader can use it). Add
  `isWorktopFixture(design)` there too, for "a sink or a hob", and use it in `hasSheetParts`. Today's design-level
  checks of "sink or hob" are written out by hand; leave the `PlacedPiece` ones (`p.fixture === 'sink' || …`) alone.
- **`scripts/fixed-constants.json`**: the `STOCK` entry goes, and the platform sheet's new name is classified
  `{ "parameter": "stockLength" }`, with a note naming the four parameters it is the fallback of.

### 2. One reader, in the leaf `make/stock-sheet.ts`

- Rename `STOCK` to **`PLATFORM_SHEET`**, a `StockSheetSize`:
  `interface StockSheetSize { readonly length: number; readonly width: number; readonly kerf: number; readonly trim: number }`
  (mm). Do the rename as its own commit, with no behaviour change. After it, no file uses the identifier `STOCK` for the
  sheet.
- `stockSheetOf(design: StockSheetDesign): StockSheetSize`. `StockSheetDesign` is
  `{ readonly construction?: { stockLengthMm?, stockWidthMm?, sawKerfMm?, stockTrimMm? } | undefined }`. Each of the
  four is the saved value, else `PLATFORM_SHEET`'s. A piece saving only a kerf keeps the platform's size.
- The leaf keeps importing nothing but `decor-catalog.ts` and types. The server Worker graph reaches it (through
  `cabinet-boards.ts` and the stock-size rule), so it must never read the active catalog.
- `fitsStock(length, width, decorId, stock: StockSheetSize)`: **no default**. Every caller passes a piece's sheet.

### 3. Every reader reads the piece's own sheet

| Place | Today | B16 |
|---|---|---|
| `cabinet-boards.ts:100` | `fitsStock(…, decor)` | `fitsStock(…, decor, stockSheetOf(design))`: pass the sheet down from `cabinetBoards` into `overPartitions` |
| `stock-size.ts:15,25` | one `STOCK` for every piece | per piece `stockSheetOf(p.design)`. The message and rule text name that piece's trimmed and whole sheet |
| `make-cut-layout.ts:27` | `cutLayout(parts, stock = STOCK, band)` | `cutLayout(parts, stock: StockSheetSize, band)`: no default. Each laid `StockSheet` gains `readonly stock: StockSheetSize`. Drop the `STOCK` re-export |
| `passport.ts:66-68` | one layout, `STOCK` area | lay out the scene's parts in groups of pieces with an equal sheet (`stockSheetOf(p.piece.design)`, in model order), numbered once across the scene as `allParts` does. Join the groups with one `joinLayouts(layouts)` in `make-cut-layout.ts`: sheets and oversize concatenated, band metres summed per decor. `sheetArea` is the sum of each sheet's own `stock.length × stock.width`. With one sheet size, the result equals today's single layout |
| `quote.ts:40,49` | `SHEET_M2` from `STOCK` | each laid sheet's `stock.length × stock.width / 1e6`. Prices unchanged |
| `make-view.ts:136,370` | `cutLayout(piece.parts, undefined, band)` | `cutLayout(piece.parts, stockSheetOf(piece.piece.design), band)` |
| `make-panel-tabs.ts:116,134` | every sheet scaled by `STOCK` | each sheet scaled by its own `sheet.stock`. The caption names the piece's sheet: pass `stockSheetOf(…)` to `cuttingTab` |
| `make-export.ts:146-161` | every sheet scaled and captioned by `STOCK` | each sheet by its own `sheet.stock` (the caption already sits per sheet). The band notes go under the tallest sheet on the page |
| `cutting-list.ts:18,31` | a local `STOCK` (labels) | rename it to `STOCK_LABEL` (in the rename commit) |

- After these changes the identifier `STOCK` appears nowhere in `src`. Remove `STOCK` from `constant-uses.mjs`'s
  `tasks`, its nine `constantUses` baseline entries and its `plannedConstants` entry. The ratchet only goes down: no
  number is raised and no file is added.
- Tests that import `STOCK` from `make-cut-layout.ts` import `PLATFORM_SHEET` from `stock-sheet.ts`. Tests that call
  `cutLayout(parts)` pass a sheet.

## Work, in ordered commits

1. **Renames only**: `STOCK` → `PLATFORM_SHEET` (with the `StockSheetSize` type), `cutting-list.ts`'s `STOCK` →
   `STOCK_LABEL`, the fixed-constants entry and the baseline renamed to match. No behaviour change: the base-check
   tests pass unchanged apart from imports.
2. **`onStep`**, shared by `checkField`, `validMmField` and `parameterSchema`.
3. **The values**:
   - the `Construction` fields, `STOCK_CONSTRUCTION_MM` and the codec;
   - `stockSheetOf`, `hasSheetParts` and `isWorktopFixture`;
   - `make/stock-parameters.ts`, registered;
   - the fixed-constants entry, and B07's table rows for the four (`parameter-limits.json`, before = after = the
     platform range).
4. **The readers** in decision 3, the passport's grouping with `joinLayouts`, and the guard entries removed (ratchet
   zero).
5. **Tests and docs**:
   - `business-studios.md`: a B16 entry.
   - `make.md`: lines 37 and 92 say "the piece's stock sheet (2800 × 2070 mm, 10 mm trim, 4 mm kerf on the
     platform)".
   - `adding-a-parameter.md`, if it lists the value groups.
   - The plan's B16 *As built*, and B19's section: the later "sheet sizes per material" note.

## Acceptance criteria

- **Inline profile** `stockLength { wardrobe: 3050 }`, `stockWidth { wardrobe: 1300 }`, `sawKerf { wardrobe: 3.2 }`
  (new file `tests/architecture/stock-sheet-business.test.ts`, one catalog per file):
  - A new wardrobe has `construction` `stockLengthMm` 3050, `stockWidthMm` 1300, `sawKerfMm` 3.2 and no `stockTrimMm`.
    `stockSheetOf` gives `{ length: 3050, width: 1300, kerf: 3.2, trim: 10 }`.
  - Resized to 120 × 200 × 60, its Make parts are **deep-equal** to a public 120 × 200 × 60 wardrobe's (numbers, sizes,
    holes, boards). Its cut layout has **3 sheets** (62 % / 40 % / 56 %) where the public one has 2 (70 % / 38 %). No
    part is oversize, every sheet's `stock` is the business sheet, and its manufacturing findings equal the public
    one's. The passport's `sheets` is 3 and its yield comes from 3050 × 1300 sheets.
  - The same wardrobe at 200 × 230 × 60 with one bay has a critical `stock-size` finding for its back, naming the
    3030 × 1280 mm trimmed sheet. With two bays (`n: 2`), its back is split over the partition into two backs, and it
    has no stock-size finding. Write the board counts you measure in the PR.
  - In a kitchen profile with `stockWidth { kitchen: 1300 }`, a base unit, a filler, an end panel and a wall shelf are
    stamped, and a sink-top and a hob-top are not.
- **Mixed sheets**: a scene with a public piece and a stamped one gives a passport whose sheets are the two groups' sheets
  joined. Each sheet keeps its own `stock`, and the yield uses each sheet's own area.
- **Steps**: `sawKerf` 3.2 is accepted by the profile, the stamp and the saved file. 3.25 is refused by all three with
  the step message. `handleHeight` 805 is still refused, and 800 accepted (a whole step is unchanged).
- **A saved project**: a wardrobe carrying all four fields saves and loads them and re-saves byte for byte. One with none
  lays out exactly as today.
- **Public, in a test**: the 120 × 200 × 60 wardrobe lays out on 2 sheets as above. The Cutting tab's caption reads
  "2800 × 2070 mm · ✂ 4 mm". The existing make, engine, drawing and PDF tests pass unchanged apart from the imports and
  the sheet argument.
- **Guards**:
  - `PARAMETERS` grows by four (155 → 159).
  - `STOCK` is gone from `constant-uses.mjs`, the baseline's `constantUses` and `plannedConstants`, and
    `fixed-constants.json`.
  - `check:architecture` passes with no number raised, and `check:boundaries` passes.
  - No new runtime cycle through `parameters.ts`, shown by an esbuild metafile probe as in B53's PR.
  - The Worker graph (`src/app/worker.ts`) does not reach `active-catalog.ts`.
  - No `activeCatalog()` is added outside `src/app`.

## Tests to run and what to report

- Typecheck, `typecheck:editor`, `check:architecture`, `check:boundaries`.
- The base-check list above, plus:
  - your new files;
  - `golden.test.ts`, `buildability.test.ts`, `assembly-plan.test.ts`;
  - `technical-drawings.test.ts`, `professional-drawings.test.ts`, `manufacturing-rules.test.ts` and
    `manufacturing-validation.test.ts` (they run the stock-size rule);
  - `stamp-*.test.ts` and `parameter*.test.ts`.
- In the PR:
  - each criterion with its evidence;
  - the tests changed beyond imports and the sheet argument, and why;
  - what was not verified.
  - No browser run is needed; give the Cutting tab's markup from a test instead.
