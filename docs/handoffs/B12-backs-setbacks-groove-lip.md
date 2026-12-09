# Handoff B12 · Backs, setbacks and the groove lip

## Context in three sentences

A carcass's back is 6 mm (`BACK_PANEL`) unless an old saved file overrides the whole piece's stock, a grooved back sits
6 mm in from the rear (`BACK_REAR_LIP`), partitions and the base stop 5 mm behind the front (`PARTITION_SETBACK`) and
shelves 14 mm (`FITTING_SETBACK`): all four are constants in `carcass.ts`, and many readers assume 6 mm without asking
the piece. B12 makes them four parameters read through the piece: `backThickness` (the backing material's stock, D4),
`backGrooveLip`, `partitionSetback` and `fittingSetback`. With an 8 mm grooved back, a 10 mm partition setback and a
20 mm fitting setback, a wardrobe builds, draws, sets out in Make and passes the live check, while every default piece
of the public app stays exactly as it is.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md) for commands, layers, guards, and how we work.
2. [The plan](../multi-tenant-tasks.md): D1–D5 and D10, **Rules for every task**, **B12**, and the *As built* notes of B07, B08
   and B11. Also B17 (the planner's depth literals), B26 (the grooved method takes over the lip and groove depth) and
   B30 (drawer bottoms).
3. [B08](B08-board-thickness-domain.md) for board stock: `stockBacked` roles, `resolveBoardStock`, and the codec's checks
   that a stock and its thickness match. [B11](B11-plinth-and-base-height.md) for the leaf values module and for how
   readers move off a constant.
4. [Business studios](../business-studios.md), [Adding a parameter](../adding-a-parameter.md) (see the correction in
   commit (e)), and [Millwork precision](../millwork-precision.md).

## Branch

Start from `feature/business-studios`, which is now the base branch for every task. This handoff was verified against
`929e56d` (B11 merged and marked done).

```sh
git fetch origin feature/business-studios
git merge-base --is-ancestor 929e56d FETCH_HEAD
git switch -c claude/biz-B12-backs-and-setbacks FETCH_HEAD
```

Open the PR against **`feature/business-studios`**. Never push to `develop`, `main` or `feature/business-studios`.
Run `npm ci` if the checkout has no `node_modules`.

**Before coding:** trace every reader named below against the base commit, and run the baseline script of
"What exists today" yourself.

## Scope and compatibility

- **Public app unchanged at the defaults.** These must stay green without re-recording:
  - `golden.test.ts`, `buildability.test.ts`, `assembly-plan.test.ts`, `engine.test.ts`;
  - the hashes in `tests/fixtures/editor-baseline.json`;
  - `parameter-baseline.json` and `parameter-saved.json`.

  `parameter-limits.json` only gains rows. The hash-locked files (`wardrobe-planner.js`, `editor.html`, `editor.css`)
  read none of these constants, so no hash changes.
- **One commit is a stated behaviour change, for grooved and old thick backs only.** Commit (d) makes readers that
  assume a 6 mm nailed back read the piece instead. A default nailed 6 mm piece gives identical numbers before and
  after, and a test proves it.
- **No new public controls.** All four parameters have `field: false`. The Make panel keeps its back-fixing choice as
  it is. The admin that edits business values is B42.
- **Do not widen into B26, B30 or B14.**
  - The groove's depth into the boards (`BACK_JOINERY.engagement`, 6 mm) stays fixed. It is classified `planned: B26`.
  - Drawer bottoms keep their 6 mm (B30).
  - Kitchen shelves keep `KITCHEN_SHELF` (B14).
- **Server Worker isolation.** `src/app/worker.ts` must still not reach `src/domain/catalog/active-catalog.ts`.

## What exists today, verified at `929e56d`

**The constants** are in `src/domain/wardrobe/carcass.ts`:
- `BACK_PANEL = .6` (:33)
- `BACK_REAR_LIP = .6` (:34)
- `PARTITION_SETBACK = .5` (:40)
- `FITTING_SETBACK = 1.4` (:44)

**The ratchet** (`scripts/architecture-baseline.json` `constantUses`):

| Constant | Files | Lines | Where |
|---|---|---|---|
| `BACK_PANEL` | 5 | 12 | carcass 8, construction-details 1, drawer-runners 1, home-figures 1, furniture-parts 1 |
| `BACK_REAR_LIP` | 2 | 3 | carcass 2, back-construction 1 |
| `PARTITION_SETBACK` | 2 | 7 | carcass 3, construction-details 4 |
| `FITTING_SETBACK` | 3 | 5 | carcass 3, construction-details 1, home-figures 1 |

All four are also in `plannedConstants`, and in `scripts/fixed-constants.json` as `{ planned: "B12" }`. The planner and
`catalog.js` use none of them, so all four can reach zero.

**How the back is built:**
- **Fixing:** `BACK_FIXINGS = ['nailed', 'grooved']` (`make-construction.ts:9`), default nailed.
  - It is saved as `construction.back`.
  - Nailed is the rebate: the back sits at z 0..back and the base is rebated.
  - Grooved puts the back at z lip..lip+back (`back-construction.ts:13-25`). Each board it crosses gets a groove as
    wide as the back, 6 mm deep (`BACK_JOINERY.engagement`, :9).
- **Thickness:** `wardrobeBackThickness` (:36-37) returns `panelThicknessMm / 10` when `hasLegacyWholePieceStock`
  (`board-values.ts:165-172`), and 0.6 otherwise.
  - The legacy case is an old file, or a Make-panel thickness edit without `stockBacked`, on a non-kitchen piece. It
    happens at 18 mm too.
  - A thickness over 8 mm turns the back grooved, through `supportsNailedBack` (:38), in the carcass assign
    (`board-parameters.ts:126`), `build-model.ts:51`, `make-commands.ts:58` and `make-panel-tabs.ts:93`.
- **Backing material:**
  - Zone `'backing'`, stored as `materials.backingDecorId`. It is set by `board-stock-selection.ts:351`, with no
    thickness check.
  - The platform's backing SKUs are `${id}-backing-6`, all 6 mm (`decor-catalog.ts:22-25`).
  - Without a backing material, the back is cut from the carcass SKU (`cabinet-boards.ts:153`, `make-parts.ts:68`), and
    the cutting list says "Back panel 6".
  - **Geometry never reads the backing SKU's thickness.** The joinery fixture's own 8 mm `b:joinery:oak-backing` still
    gives a 6 mm back board, labelled "Back panel 6 · ADB-OAK".
- **Board stock roles:** `BOARD_STOCK_ROLES = ['carcass','shelf','drawer']` (`make-construction.ts:11`); there is no
  `'back'` role yet. The codec's stock-match checks are at `project-codec.ts:165-186`.
- **No `construction.params` exists**, despite `adding-a-parameter.md`. B08 used fields on `Construction`; B11 used
  design fields. A new `Construction` field is silently dropped unless all four of these are updated:
  - `constructionOf` (`make-construction.ts:47-63`);
  - the carcass assign's explicit rebuild (`board-parameters.ts:116-125`);
  - the "defaults → delete construction" check in `make-commands.ts:21-24`;
  - the codec's strict object (`project-codec.ts:135-138`).

**Readers.** "Design in hand" means the reader can read the piece.

| Reader | Today | Design in hand |
|---|---|---|
| `carcass.ts` `backFaceOf` :39 | back + lip when grooved | yes |
| `partitionSetbackFor` :42-43 | 0 behind hinged or glass doors, else 0.5 | yes |
| `boardDepth(d, setback, rearFace = BACK_PANEL)` :74 | default rear face | numbers |
| `fittingDepth(d, inside, rearFace = BACK_PANEL)` :80 | `FITTING_SETBACK` | numbers |
| `besideInnerFrontDepth(…, rearFace = BACK_PANEL)` :93 | default rear face | numbers |
| `partitionDepthOf` :96-97 | rear 0 when grooved, else back | yes |
| `partitionDepth(d, inside, rearFace = BACK_PANEL)` :98 | `PARTITION_SETBACK` | numbers |
| `interiorDepth(d) = d - BACK_PANEL` :100 | ignores lip and legacy back | numbers |
| `depthForFitting(u) = u + BACK_PANEL + FITTING_SETBACK` :102 | ignores lip and legacy back | numbers |
| `cabinet-boards.ts:121-122,153,173,200` | back, base, partitions, beside inner fronts | yes |
| `door-layout.ts:69` `fittingDepthOf` | `fittingDepth(d, frontInside, backFaceOf)` | yes |
| `drawer-runners.ts:18` `drawerExtension(depth)` | `depth - BACK_PANEL - RUNNER_REAR_GAP` | numbers |
| Callers of `drawerExtension` | `plan-operations.ts:61,76`; `make-hardware.ts:361,382` (`drawerPull`); `door-renderer.ts:35`; `fitting-renderer.ts:219` | design available |
| `make/drawer-box.ts:95` | runner `face - backFaceOf - RUNNER_REAR_GAP` (correct) | yes |
| `back-construction.ts:9` | `BACK_JOINERY = { engagement: .6, lip: BACK_REAR_LIP }` | yes |
| `construction-details.ts:41,44` | D2: base stops `PARTITION_SETBACK` behind the front | numbers |
| `construction-details.ts:63,66,68` | D4: shelf at `FITTING_SETBACK + inside`; partition line at `PARTITION_SETBACK`, though partitions are flush behind hinged doors | numbers |
| `construction-details.ts:77` | D5: back drawn at `BACK_PANEL`, ignoring legacy and grooved backs | numbers |
| `unit-detail.ts:195,223` | depth stops `[0, back]` and legend `back + shelf + setback`; both wrong for a grooved back | yes |
| `appliance-setout.ts:27` | `interiorDepth(p.design.d)` | yes |
| `manufacturing-rules/hanging-depth.ts:18,23` | fix offered: `depthForFitting(MIN_HANGING_DEPTH)` | yes |
| `sliding-commands.ts:39-41`; `scene-measurements.ts:106` | `depthForFitting` (advice; the board-depth badge's inverse) | yes |
| `frame-geometry.ts:57,67-68` | depth-shaped path: back z 0..back, base `partitionDepth`; ignores the lip | yes |
| `furniture-parts.ts:78` | kitchen 3D drawer `rear: BACK_PANEL - depth/2` | caller `kitchen-fitting-renderer.ts:45` has it |
| `cabinet-layout-renderer.js:266`, `item-dimensions.js:50` | `fittingDepth(MIN_CABINET_DEPTH)` with the default rear face | active design available |
| `roof-divider.ts:7` | default `reach = fittingDepth(depth)` (only tests use the default) | numbers |
| `make-joints.ts:270` | literal `1.4`: a nail needs the board to reach 1.4 cm past the back. A nail rule, not the fitting setback. | — |
| `home-figures.ts:38,39` | `FIGURE_FACTS`: back 6 mm, setback 14 mm (static marketing copy) | no |

**Kitchens** share all of these paths:
- `backThickness`, the lip and `partitionSetback` (base boards; kitchen partitions, whose units are `doors: 'none'`)
  apply to kitchen cabinets.
- `fittingSetback` reaches real kitchen geometry nowhere: kitchen shelves use `KITCHEN_SHELF` (`cabinet-boards.ts:32`,
  B14).

**Baseline** (run `node --import tsx` on a script like this before you change anything):

| Piece | back | backFace nailed / grooved | partitionDepthOf nailed / grooved | fittingDepthOf nailed / grooved | interiorDepth | drawerExtension |
|---|---|---|---|---|---|---|
| `createInitialDesign()` d 60, no doors | 0.6 | 0.6 / 1.2 | 0.6..59.5 / 0..59.5 | 58 / 57.4 | 59.4 | 55 |
| kitchen base d 58 | 0.6 | 0.6 / 1.2 | 0.6..57.5 / 0..57.5 | 56 / 55.4 | 57.4 | 55 |
| legacy 19 mm wardrobe (saved `panelThicknessMm: 19`) | 1.9 | 1.9 / 2.5 | 1.9..59.5 / 0..59.5 | 56.7 / 56.1 | 59.4 | 55 |

In the legacy row, `interiorDepth` and `drawerExtension` still subtract 0.6 although the back is 1.9: commit (d) fixes
that.

## Decisions

### 1. One leaf module holds the values (acyclic)

Create `src/domain/wardrobe/back-values.ts`, re-exported by `carcass.ts` like `plinth-values.ts`.
- It imports only `constructionOf` (`make-construction`), `hasLegacyWholePieceStock` / `hasCarcass` (`board-values`) and
  `isKitchen`.
- It imports no registry, no `parameters` and no hardware limits. `parameters.ts → board-parameters.ts → carcass.ts` and
  `parameter-limits.ts → drawings/fronts.ts → carcass.ts` already exist, so `carcass.ts` must stay free of the registry.

```ts
/** Platform values when the piece saves none. Millimetres, as saved on Construction. */
export const DEFAULT_BACK_MM = 6;
export const DEFAULT_BACK_LIP_MM = 6;
export const DEFAULT_PARTITION_SETBACK_MM = 5;
export const DEFAULT_FITTING_SETBACK_MM = 14;

type BackDesign = PanelStockDesign & { product?: string; unit?: string; construction?: Construction };

/** Old whole-piece stock still sets the back (unchanged); otherwise the saved back, else 6 mm. Centimetres. */
export const wardrobeBackThickness = (d: BackDesign) => hasLegacyWholePieceStock(d)
  ? (constructionOf(d).panelThicknessMm ?? DEFAULT_BACK_MM) / 10
  : (constructionOf(d).backThicknessMm ?? DEFAULT_BACK_MM) / 10;
export const backLipOf = (d: BackDesign) => (constructionOf(d).backLipMm ?? DEFAULT_BACK_LIP_MM) / 10;
export const backFaceOf = (d: BackDesign) => wardrobeBackThickness(d) + (constructionOf(d).back === 'grooved' ? backLipOf(d) : 0);
export const partitionSetbackOf = (d: BackDesign) => (constructionOf(d).partitionSetbackMm ?? DEFAULT_PARTITION_SETBACK_MM) / 10;
/** Hinged and glass doors clip onto partitions on the 37 mm line, so door-bearing partitions stay flush (unchanged rule). */
export const partitionSetbackFor = (d: BackDesign & { doors?: string; fronts?: { style?: string } }) =>
  d.doors && d.doors !== 'none' && d.fronts?.style !== 'sliding' ? 0 : partitionSetbackOf(d);
/** Kitchen shelves follow KITCHEN_SHELF (B14), so a kitchen unit keeps the platform value. */
export const fittingSetbackOf = (d: BackDesign) =>
  isKitchen(d) ? DEFAULT_FITTING_SETBACK_MM / 10 : (constructionOf(d).fittingSetbackMm ?? DEFAULT_FITTING_SETBACK_MM) / 10;
```

- Classify the four defaults in `fixed-constants.json` as `{ "reason": { "parameter": "<key>" } }`. Add `back-values.ts`
  to the configurability guard's construction files, as B11 did for `plinth-values.ts`.
- `supportsNailedBack` stays in `carcass.ts` (it needs `NAIL_ENTRY`) and reads `wardrobeBackThickness`.
- Delete `BACK_PANEL`, `BACK_REAR_LIP`, `PARTITION_SETBACK` and `FITTING_SETBACK`. Remove their `planned: B12` entries,
  the `plannedConstants` rows and the `constantUses` rows.

### 2. Saved on `Construction`, in millimetres, through one place

- **New fields** on `Construction`: `backThicknessMm`, `backLipMm`, `partitionSetbackMm`, `fittingSetbackMm`.
  `constructionOf` keeps each one only when it is a finite number in the platform range.
- **One "is this the default construction?" helper** in `make-construction.ts`: `isDefaultConstruction(c)`.
  - `make-commands.ts` uses it instead of listing fields, so the next field cannot be forgotten.
  - The carcass assign rebuild (`board-parameters.ts:116-125`) spreads `now` and then overrides, instead of listing
    fields.
- **Codec** (`project-codec.ts:135-138`): accept the four fields through the parameters' own limits, as
  `construction('…')` does for kitchen fields.
- **Add `'back'` to `BOARD_STOCK_ROLES`.**
  - When `stockBacked` has `'back'`, the codec requires `materials.backingDecorId` to name a SKU allowed in
    `'backing'` whose `thicknessMm` equals `construction.backThicknessMm`. Mirror the carcass check at :176.
  - `normalizeStockBacked` keeps the order of `BOARD_STOCK_ROLES`.
- **Old files** have none of these fields and load with today's values. A legacy whole-piece file keeps its thick back
  (the fallback above is unchanged).

### 3. The four parameters

Put them in a new `src/domain/make/back-parameters.ts`, gathered in `PARAMETERS` **after** `drawerThickness` so the
existing order is unchanged.

| Key | Unit | Platform | Levels | Group / field | `boards` | `appliesTo` | `saved` | `fallback` |
|---|---|---|---|---|---|---|---|---|
| `backThickness` | mm | 3–40, step 1 | business, piece | `boards` / `field: false` | `['back']` | `hasCarcass && !hasLegacyWholePieceStock` | `construction.backThicknessMm` | 6 |
| `backGrooveLip` | mm | 4–20, step 1 | business, piece | `boards` / `field: false` | — | `hasCarcass` | `construction.backLipMm` | 6 |
| `partitionSetback` | mm | 0–30, step 1 | business, piece | `boards` / `field: false` | — | `hasCarcass` | `construction.partitionSetbackMm` | 5 |
| `fittingSetback` | mm | 0–50, step 1 | business, piece | `boards` / `field: false` | — | `hasCarcass && !isKitchen` | `construction.fittingSetbackMm` | 14 |

- **`backThickness` does not apply to a legacy whole-piece piece.** There the back follows the carcass parameter, as
  today, and may be thicker than a nail allows: an old file can hold an 18 or 19 mm back marked nailed. Giving such a
  piece a back range would mean a range (3–8 mm, from the nail) that cannot contain its own value. The platform max of
  40 is for grooved backs chosen through the parameter; the nail entry narrows a nailed back to 3–8 mm.
  - `parameterRange(design, 'backThickness')` on a nailed back is `{ min: 3, max: 8, limitedBy: { max: 'nail' } }`.
    That names the nail entry: this is the plan's "refused, naming the nail entry", through `limitedBy`.
  - On a grooved back the range is 3–40.
  - `assign` does not switch nailed to grooved. A thick back on a nailed piece is refused, and the business chooses
    grooved in Make. Only the legacy carcass path keeps its switch.
- **`backThickness.assign(design, mm, context?)`:**
  - **With `context.materials`** (stamping, or a business choice):
    - Resolve the backing stock with the existing `resolveBoardStock(context.materials, current, mm, 'backing')`
      (`board-stock-selection.ts:23`), where `current = backingDecorId ?? carcassDecorId`. Same maker, code and surface
      at that thickness: joinery's oak carcass gives `b:joinery:oak-backing` at 8 mm.
    - Set `backingDecorId`, `construction.backThicknessMm` and the `'back'` stock role.
    - When nothing is offered at that thickness, reject with the resolver's reason.
  - **Without materials** (a piece-level value, tests): save `backThicknessMm`, and drop the `'back'` role if the
    backing SKU no longer matches.
- **`backGrooveLip`** applies to every carcass piece, not only grooved ones. A business default then stamps new nailed
  pieces too, and takes effect once the client chooses grooved. It saves `backLipMm`. B26 moves the lip into the grooved
  method's own parameters, keeping the key (D10).
- **`partitionSetback` and `fittingSetback`** save their fields. They have no hardware limits.

### 4. Choosing a backing finish keeps the back's thickness true

`board-stock-selection.ts:351` sets `backingDecorId` with no thickness check. Today that is how a 6 mm back gets
labelled with an 8 mm SKU. Follow B08's carcass rule ("Reset board thickness with the cabinet finish"):
- When the chosen backing SKU's `thicknessMm` differs from `wardrobeBackThickness(design) * 10`, the same `PaintChange`
  either sets `backThicknessMm` to the SKU's thickness, if `parameterRange` allows it, and adds the `'back'` role,
  or refuses with the range's reason. That is one undo step.
- A platform 6 mm backing on a default piece changes nothing.

**Drawer bottoms** (`drawer-box.ts:113`) share `backingDecorId` but stay 6 mm (B30). The cutting list must never label
a board with a SKU of another thickness:
- Add `stockAt(id, thicknessMm, zone)` to `material-stocks.ts`, reading `installed-items.ts`, never `activeCatalog()`.
  It returns the same-stock sibling at that thickness.
- The drawer bottom uses `stockAt(backingDecorId, 6, 'backing')`, else today's decor.
- When none exists, the cutting list prints the cut thickness, not the SKU's, as "Back panel" does today.

### 5. Readers: every one asks the piece

**Numbers-only functions take the value, with no `BACK_PANEL` default left:**
- `boardDepth(d, setback, rearFace)`: `rearFace` is required.
- `fittingDepth(d, inside, rearFace, setback)`: both are required. `fittingDepthOf(design)` passes
  `backFaceOf(design)` and `fittingSetbackOf(design)`.
- `besideInnerFrontDepth(…, rearFace, …)`: `rearFace` is required.
- Replace `partitionDepth(d, inside, rearFace)` with `baseDepthOf(design)`, for the base board:
  `boardDepth(d, partitionSetbackOf(design), wardrobeBackThickness(design))`, exactly what `cabinet-boards.ts:122`
  passes today. Under a grooved back, `back-construction.ts` still runs the base on to z 0 afterwards: keep that step
  where it is.
- `interiorDepth(design) = d - backFaceOf(design)`.
- `depthForFitting(usable, design) = usable + backFaceOf(design) + fittingSetbackOf(design)`. This is the exact
  inverse of `fittingDepthOf` with no doors.
- `drawerExtension(depth, rearFace)`: callers pass `backFaceOf(design)`.

**Readers with the design in hand read it:**
- `cabinet-boards.ts:121-122,153,173,200`
- `back-construction.ts` (`lip: backLipOf(design)`)
- `construction-details.ts` D2, D4 and D5: values passed from `p.design`; D4's partition line uses
  `partitionSetbackFor(design)`.
- `unit-detail.ts:195,223`: the back's stops are `[lip, lip + back]` when grooved, and the legend adds the lip.
- `frame-geometry.ts`'s depth-shaped path: the back at lip..lip+back when grooved, and the base from `baseDepthOf`.
- `appliance-setout.ts`, `hanging-depth.ts`, `sliding-commands.ts`, `scene-measurements.ts`
- `furniture-parts.ts:78`: `createFrontParts` takes `rearFace`, and `kitchen-fitting-renderer.ts` passes
  `backFaceOf(design)`.
- `cabinet-layout-renderer.js:266` and `item-dimensions.js:50`: pass the active design's values.
- `roof-divider.ts`: no default `reach`.

**The rest:**
- **`make-joints.ts:270`:** the literal 1.4 is a nail rule. Add `minReachMm: 14` to `NAIL_ENTRY.rules` (registry data,
  B07 pattern) and read it. Do not reuse the fitting setback.
- **`home-figures.ts`:** `FIGURE_FACTS` uses the `DEFAULT_*` values (static marketing copy). The elevation reads the
  piece, as B11 did for the plinth.
- **`BACK_JOINERY.engagement` (0.6):** add it to `fixed-constants.json` as `{ planned: "B26" }`, note "groove depth
  becomes the grooved method's parameter". Removing `BACK_REAR_LIP` turns it into a bare numeric export that the guard
  will flag. *As built:* the guard refuses any new `planned` entry, so `BACK_JOINERY` is module-private in
  `back-construction.ts` instead; B26's text in `multi-tenant-tasks.md` names it there.

### 6. Kitchen units

- Kitchen cabinets take `backThickness`, `backGrooveLip` and `partitionSetback`, because they share these boards.
- `fittingSetback` does not apply to kitchens. `fittingSetbackOf` returns 14 mm for them, which only readouts use.
- `KITCHEN_SHELF` stays for B14.

## Work, in ordered commits

**(a) Leaf values and saved fields, no behaviour change.**
- Add `back-values.ts`. Point `carcass.ts` at it and re-export.
- Add the `Construction` fields, `constructionOf`, `isDefaultConstruction` (`make-commands.ts`), the carcass assign
  rebuild spreading `now`, the codec fields, and the `'back'` role with its codec check.
- Classify the defaults. The constants still exist in this commit.
- Keep `npm run check:architecture` and `parameters.test.ts` green.

**(b) The four parameters.**
- Add `back-parameters.ts` and gather it in `PARAMETERS`.
- Stamping needs no change (it iterates `PARAMETERS`).
- The backing finish edit (Decision 4); `stockAt` for drawer bottoms.
- `parameters.test.ts` key lists (the registry and the business-level list) and `business-profile.test.ts`'s list.
- Add rows to `parameter-limits.json`: wardrobes and kitchens get `backThickness` with `limitedBy: nail` on a nailed
  back, and the setbacks; kitchens do not get `fittingSetback`.

**(c) Readers ask the piece; the constants go.**
- Everything in Decision 5 except the five fixes listed under (d).
- Delete the four constants, and update the ratchet, `fixed-constants.json` and `constant-uses.mjs`.
- Update tests that import `BACK_PANEL` (`millwork-precision.test.ts:65`) to the `DEFAULT_*` values.
- At the defaults, every golden, hash, buildability and parameter-baseline fixture stays byte-identical.

**(d) Behaviour change: readers that assumed a 6 mm nailed back.** Grooved and legacy thick backs only:
- `drawerExtension` and its callers;
- `interiorDepth`;
- `depthForFitting`;
- the kitchen 3D drawer rear;
- D4's partition line behind hinged doors, D5 and `unit-detail` for grooved backs;
- `frame-geometry`'s lip.

State it as a behaviour change in the commit message. Add one test that runs each changed reader on a default nailed
6 mm wardrobe and kitchen base unit and gets exactly the values in the first two rows of the baseline table. The legacy
row changes on purpose: its `interiorDepth` becomes 58.1, and its `drawerExtension` reads the 1.9 cm back (still a 55 cm runner at d 60).

**(e) Tests and docs.**
- `tests/architecture/parameter-backs.test.ts`.
- `tests/architecture/parameter-backs-catalog.test.ts` (it installs a catalog, so it gets its own file).
- `docs/business-studios.md`, B12 *As built* in `docs/multi-tenant-tasks.md`.
- `docs/millwork-precision.md`: the values are now the piece's.
- `docs/adding-a-parameter.md`: replace `construction.params` with how saved fields really work: `Construction`
  fields with `constructionOf` and `isDefaultConstruction`, or design fields.

## Acceptance criteria

- [ ] `scripts/architecture-baseline.json` has no `BACK_PANEL`, `BACK_REAR_LIP`, `PARTITION_SETBACK` or
      `FITTING_SETBACK`, in `constantUses` or `plannedConstants`. No `planned: B12` entry is left in
      `fixed-constants.json`.
- [ ] `pieceConstruction(createInitialDesign())` gives `backThickness 6`, `backGrooveLip 6`, `partitionSetback 5` and
      `fittingSetback 14`. A kitchen base unit gives the first three and no `fittingSetback`. A legacy 19 mm file gives no
      `backThickness` (the parameter does not apply), and its geometry still uses a 1.9 cm back.
- [ ] **Default pieces unchanged:** the first two rows of the baseline table are reproduced exactly by test, before and
      after (d).
- [ ] **8 mm grooved back, lip 6, on a d 60 wardrobe:**
  - the back is at z 0.6..1.4, `backFaceOf` is 1.4, and `fittingDepthOf` is 60 − 1.4 − 1.4 = 57.2;
  - the base and partitions run from z 0 and are grooved 8 mm wide;
  - Make sets out the groove, and `verifyPiece` reports nothing;
  - the cutting list's back is 8 mm thick, labelled with an 8 mm SKU;
  - `interiorDepth` is 58.6;
  - `drawerExtension` picks a standard runner for the space left: at d 60 it stays 55 (60 − 1.4 − 1 = 57.6). At d 57 it
    falls from 55 (nailed 6 mm: 55.4 left) to 50 (grooved 8 mm: 54.6 left), and Make's drawer box agrees with it;
  - save and reload keeps it.
- [ ] **Nailed back:** `parameterRange(design, 'backThickness')` is `{ min: 3, max: 8, limitedBy: { max: 'nail' } }`, and
      assigning 10 is refused. On the same piece grooved, 10 is accepted and builds.
- [ ] **Setbacks:**
  - `partitionSetback` 10 on a wardrobe without doors puts the base and partitions at z1 = d − 1.0;
  - behind hinged doors, partitions stay flush and the base is at d − 1.0;
  - `fittingSetback` 20 makes a nailed d 60 wardrobe's `fittingDepthOf` 60 − 0.6 − 2.0 = 57.4;
  - D2 and D4 draw those values.
- [ ] **A business with joinery's oak** (profile: `backThickness` default 8 for wardrobe and kitchen, `partitionSetback`
      10, `fittingSetback` 20):
  - a new wardrobe is stamped with `backingDecorId: b:joinery:oak-backing`, `backThicknessMm: 8` and the `'back'` role;
  - it passes `verifyPiece` and the live check;
  - its drawer bottoms are cut 6 mm and never labelled with an 8 mm SKU.
- [ ] **Choosing an 8 mm backing finish** on a stock-backed 6 mm piece sets `backThicknessMm: 8` in one undo step. On a
      nailed piece that would exceed 8, it is refused with the nail as the reason.
- [ ] **The codec** refuses `stockBacked: ['back']` with a backing SKU whose thickness differs from `backThicknessMm`,
      and still loads every existing fixture.
- [ ] **Public app unchanged**, and the Worker still does not reach `active-catalog.ts`. That means:
  - goldens, editor-baseline hashes, buildability, assembly-plan and engine;
  - `parameter-baseline.json` and `parameter-saved.json`.

## Verify

```sh
node --import tsx --test tests/architecture/{parameter-backs,parameter-backs-catalog,parameters,parameter-assign,parameter-limits,configurability,business-profile,millwork-precision,construction-audit,door-geometry,technical-drawings,make,buildability,assembly-plan,golden,engine,kitchen}.test.ts
npm run check
```

`npm run check` is needed: this changes shared domain rules and Make.

## Report

Give the following:
- the exact tested commit SHA;
- the commands run;
- the remaining ratchet entries for the four constants (there should be none);
- the values of the baseline table before and after;
- every reader commit (d) changed, with one before and after number for a grooved piece;
- any deviation from this handoff, with its reason.
