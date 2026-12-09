# Handoff B13 · Front thickness and hinge choice

## Context in three sentences

A kitchen unit's front thickness is already a parameter (`frontThickness`, kitchens only), but a wardrobe's door
thickness comes from a constant (`DOOR.thickness` 1.6 cm in `carcass.ts`) or the front material, with no setting a
business can choose; and the hinge a door hangs on is picked by position only, so a door thicker than 25 mm never gets
the platform's thick-door hinge. B13 makes `frontThickness` one parameter for every piece with fronts (the front
material's stock, D4, as B12 did for the back), moves `DOOR` out of the code, and adds the thick-door rule to the hinge
rules. With 22 mm inset fronts a wardrobe builds, draws, sets out in Make and passes the live check, a 26 mm door hangs
on the thick-door hinge, and every default piece of the public app stays exactly as it is.

The rest of the old B13 (reveals as a range, the kitchen reveal, inner fronts, the door handle height) is now **B49**:
see the plan. It touches the same files, so it starts after B13 is merged.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md) for commands, layers, guards, and how we work.
2. [The plan](../multi-tenant-tasks.md): D1–D5, D7 and D10, **Rules for every task**, **B13** and **B49**, and the
   *As built* notes of B07, B08, B11 and B12.
3. [B12](B12-backs-setbacks-groove-lip.md): the closest model. A leaf values module, a stock-backed role chosen with
   materials (`withBackStock`, `chooseBacking`), the codec check, and readers moving off a constant.
4. [B21](B21-own-hardware.md) for hinges: the `hinges` collection, its slots (one for each `HINGE_RULES` entry) and own
   hinges with `boardThicknessMm`.
5. [Business studios](../business-studios.md), [Adding a parameter](../adding-a-parameter.md),
   [Doors](../doors.md).

## Branch

Start from `feature/business-studios`. Name the branch `claude/biz-B13-front-thickness`, and open the PR against
`feature/business-studios`. This handoff was verified against `cdcfebf` (B12 merged and marked done).

```sh
git fetch origin feature/business-studios
git checkout -b claude/biz-B13-front-thickness origin/feature/business-studios
git merge-base --is-ancestor cdcfebf HEAD && echo "base ok"
```

**Before coding:** trace every reader named below against the base commit, and run the baseline script in "What
exists today". Report any reader this handoff does not list.

## Scope and compatibility

- **In scope:** `frontThickness` for every piece with fronts; a `'front'` board-stock role; `DOOR` leaves the code;
  the thick-door hinge rule; the joinery sample studio's fixture.
- **Not in scope (B49):** `FRONT_REVEALS_MM`, `KITCHEN_REVEAL_MM`, `FRONT_GAP`, `INNER_FRONT_GAP`,
  `INNER_FRONT_REVEAL`, `HANDLE_HEIGHT_MM`, the inner drawer front's thickness. Do not touch their readers beyond what a
  signature change forces.
- **Not in scope (B20):** overlays. They are already a collection (`FRONT_OVERLAYS_COLLECTION`,
  `front-collections.ts:20`); B20 opens the styles' closed lists.
- **Not a parameter:** the door's standoff and bumper gap (`DOOR.standoff`, `DOOR.gap`). They are the hinge's
  clearances (`HINGE_ENTRY.rules.clearanceMm.standoff` and `.bumper`), not a business's choice (D5). They stay hinge
  data; see decision 4.
- **The public app does not change**, with one exception: a kitchen unit with a saved `frontThickness` now reports that
  thickness through `doorThickness` too (decision 3). No platform front material is thicker than 18 mm, so no public
  door reaches the thick-door hinge.
- **Saved files:** no new field. `frontThickness` is already saved on any cabinet, in centimetres
  (`project-codec.ts:149`); `stockBacked` gains `'front'`. Keep the key and the unit (D10).

## What exists today, verified at `cdcfebf`

**The constant** (`src/domain/wardrobe/carcass.ts:107-112`), in centimetres, all from the hinge entry:
`DOOR = { thickness: 1.6 (boardThicknessMm.min), standoff: 1.2 (clearanceMm.standoff), gap: .3 (clearanceMm.bumper) }`.

Its readers:

| Reader | What it does | Design in hand |
|---|---|---|
| `door-layout.ts:28-34` `leafThickness` | the thickness when the piece has no `materials`, and for `doors: 'glass'` over a wooden front decor | yes |
| `door-layout.ts:62` `doorFit` | `standoff = inset ? -t/2 : max(DOOR.standoff, t/2 + DOOR.gap)` | yes |
| `presentation/marketing/door-swing.ts:13` | a static figure: `DOOR.thickness` | no (static) |
| `tests/architecture/door-geometry.test.ts:30,49`; `hardware.test.ts:17,238` | assert the standoff | — |

The ratchet (`scripts/architecture-baseline.json`):
- `constantUses`: `DOOR` in carcass 1, door-layout 2, door-swing 1.
- `plannedConstants`: `carcass.ts` lists `DOOR`.
- `fixed-constants.json:274`: `DOOR` is `planned: "B13"`.
- `scripts/architecture/constant-uses.mjs:9` maps `DOOR` to B13.

**A wardrobe's door thickness** (`door-layout.ts:28-35`):
- `leafThickness(design, leaf)` checks, in order:
  - a legacy whole-piece stock (`panelThicknessMm`), unless the leaf is glass, gives the carcass thickness;
  - else the leaf's own decor;
  - else the front decor's thickness, when the piece has `materials` and its doors are not glass over a wooden decor;
  - else `DOOR.thickness` (1.6).
- `doorThickness(design)` is `leafThickness(design, {})`.
- A wardrobe has no saved front thickness that the domain reads. The codec accepts `frontThickness` on any cabinet
  (`project-codec.ts:149`), and only `cabinet-materials.ts:51` reads it, in 3D. No command or spec writes it on a
  wardrobe.

**A kitchen's front thickness:**
- `FRONT_THICKNESS` (`kitchen/kitchen-parameters.ts:103-112`): key `frontThickness`, unit cm, `business`/`piece`,
  group `kitchen`, platform 0.4–5 step 0.1, `boards: ['front', 'door']`, `belowMin: 'raise'`.
  - `assign` sets `design.frontThickness` and ignores `context`.
  - `fallback` is `kitchenFrontThickness` with the saved value cleared.
  - `appliesTo` is `cabinet(d) && installationKind(d) !== 'end-panel'`, where `cabinet` (`:21`) means a kitchen
    product that is not a fixture.
  - Its field is in the kitchen Size panel (`kitchen-construction-fields.ts:15`, hidden unless `product === 'kitchen'`,
    `:46`).
- `kitchenFrontThickness` (`kitchen/installation-parts.ts:26`): the saved value, else the front decor's thickness, else
  `DEFAULT_BOARD_MM` (1.8). About 15 readers (corner widths, corner sweep, panel clearance, `cabinet-boards.ts:230`,
  the material schedule, corner joints and details, construction details).
- `doorThickness(kitchen)` ignores the saved value: a kitchen with `frontThickness: 2.2` still says 1.8 there.
- The command: `setKitchenConstruction` (`application/commands/kitchen-construction.ts:22`) refuses non-kitchens and
  passes no materials.

**Front materials and stock:**
- Platform front materials: 205 at 18 mm and 2 glass at 6 mm. **No front material is 22 mm.**
- `applyBoardMaterial`, `'fronts'` zone (`make/board-stock-selection.ts:353-384`): sets `frontDecorId`, `doors`
  (glass ↔ hinged) and `frontProfile`. It never checks or sets a thickness.
- `BOARD_STOCK_ROLES` (`make/make-construction.ts:11`) is `['carcass', 'shelf', 'drawer', 'back']`: no `'front'`.
- B12's pattern is in the same file: `withBackStock`, `chooseBacking`, `backThicknessRange`. The codec's back check is
  at `project-codec.ts:168-175`.

**Hinge choice** (`wardrobe/hinges.ts`):
- `HINGE_RULES` (`:134-173`) picks a role by position only: corner (kitchens), glass, zero (pull-outs behind), wide (by
  a wall), else standard.
- `hingeFor(leaf, design: Pick<'w'|'secs'>, glass, room)` (`:180`) and `resolveHinge` (`:189`) read it.
- The `hinges` collection makes one slot per rule (`front-collections.ts:48-55`), so a new rule adds a slot by itself.
- The platform `'thick'` variant (`hardware/hinges-hardware.ts:46-54`, "Thick-door hinge, 95°", `use: 'Doors thicker
  than 25 mm'`) is never picked by a rule. It has no `boardThicknessMm`; the entry's limits are 16–28 mm
  (`HINGE_BOARD_LIMITS`, `:5`). Variants and own hinges may carry `boardThicknessMm` (`hinges.ts:44,74`).
- The live check per leaf (`drawings/manufacturing-rules/hardware-thickness.ts:33-44`) refuses a door thicker than its
  resolved hinge's `boardThicknessMm.max`, else the entry's 28.

**Business profiles:**
- `checkParameterChoice` (`catalog/business-profile.ts:87-97`) requires a default for each kind whose new piece starts
  outside the business range.
- A new wardrobe (`FURNITURE` `newDesign()`) has no `materials`, so its door thickness is 1.6. A new kitchen unit has
  materials and gets 1.8.
- `tests/fixtures/businesses/joinery.json`:
  - `frontThickness` has min 1.8, max 2.6 and defaults `{ kitchen: 2.2 }`.
  - The fronts defaults are `{ wardrobe: 'egger-h3170-st12', kitchen: 'egger-u708-st9' }`, both 18 mm.
  - Own materials: `oak` 18 and `oak-19` (carcass, fronts, drawers), `oak-backing` 8.
  - `stamp-joinery.test.ts:38` expects a stamped kitchen at 2.2.

**Baseline** (from `b13-trace/inset22.ts`; run a script like it before you change anything):

```ts
const base = () => ({ ...createInitialDesign(), w: 100, n: 2, wt: [1, 1, 1, 1, 1, 1], doors: 'hinged' as const });
```

| Case | Result today |
|---|---|
| `base()`, no materials | `doorThickness` 1.6; `doorFit` `{ reveal .2, inset false, showing 0, standoff 1.2, inside 0 }`; 10 × 110° hinges, cranking full |
| `createEditorState()` (has materials) | `doorThickness` 1.8; standoff 1.2 |
| `base()` with `fronts: { overlay: 'inset', reveal: 2 }` | t 1.6, standoff −0.8, inside 1.6; leaves x 2–48.9 and 51.1–98, y 10–228, z 58.4–60; cranking inset |
| Kitchen base (`createKitchenDesign('base')`) | `frontThickness` 1.8, range 1.6–2.8 limited by the hinge; front z 58–59.8 |
| Kitchen base, `frontThickness: 2.2` | front z 58–60.2; `doorThickness` still 1.8; one 110° hinge per door (2 in all), cranking full, `doorThicknessMm` 22 |

## Decisions

### 1. One leaf module holds the front values (acyclic)

`parameter-registry` imports `parameter-limits`, which imports `drawings/fronts`, `door-layout` and `carcass`, so none of
those may import the registry. Add **`src/domain/wardrobe/front-values.ts`**, a leaf like `back-values.ts`:

```ts
/** A front's thickness when the piece saves none and has no material to say: the hinge's thinnest door. Cm. */
const NO_MATERIAL_FRONT_CM = HINGE_ENTRY.rules.boardThicknessMm.min / 10;      // module-private, 1.6
/** The front thickness this piece saved, in cm; none on an old whole-piece stock, whose carcass sets its doors. */
export const savedFrontThickness = (d: FrontDesign): number | undefined =>
  hasLegacyWholePieceStock(d) ? undefined : d.frontThickness;
/** The front thickness when the piece saves none: today's rules, per kind, unchanged. Cm. */
export function frontThicknessFallback(d: FrontDesign): number { … }
/** The piece's front thickness: saved, else the fallback. Cm. */
export const frontThicknessOf = (d: FrontDesign) => savedFrontThickness(d) ?? frontThicknessFallback(d);
/** The door's standoff: how far its middle stands in front of the carcass (behind it when inset). The hinge's
 *  clearances, never a setting (D5). Cm. */
export const doorStandoff = (t: number, inset: boolean) => inset ? -t / 2 : Math.max(HINGE_STANDOFF_CM, t / 2 + BUMPER_CM);
```

- `frontThicknessFallback` keeps every current answer:
  - a kitchen piece: the front decor's thickness, else `DEFAULT_BOARD_MM` (today's `kitchenFrontThickness` without
    the saved value);
  - a legacy whole-piece wardrobe: the carcass thickness;
  - another piece with `materials`: the front decor's thickness, unless its doors are glass over a wooden decor;
  - else 1.6.
- Leaf glass is not decided here: `leafThickness` keeps the glass rule (decision 3).
- `HINGE_STANDOFF_CM` and `BUMPER_CM` are module-private (`clearanceMm.standoff / 10`, `clearanceMm.bumper / 10`).
- Add `front-values.ts` to `constructionFiles` in `scripts/architecture/configurability.ts:7-9`, as B12 did for
  `back-values.ts`.
- `kitchenFrontThickness` becomes `frontThicknessOf`. Keep the name as a one-line re-export in `installation-parts.ts`
  only if removing it would make the PR much larger; say which you chose.
- `FrontDesign` is the narrowest type the fallback needs:
  `product`, `unit`, `materials`, `doors`, `frontThickness`, `construction`.

### 2. One `frontThickness` parameter for every piece with fronts

Extend `FRONT_THICKNESS` in `kitchen-parameters.ts`; keep its key, unit (cm), platform range, `boards`, `belowMin`,
group `kitchen` and its kitchen field. B11 set the precedent with `plinthHeight`: the kitchen Size panel only shows on
kitchens.

| Field | Value |
|---|---|
| `saved` | `savedFrontThickness` |
| `fallback` | `frontThicknessFallback` |
| `appliesTo` | today's kitchen rule, **or** a piece that is not a kitchen, has a carcass and is not a legacy whole-piece stock (`!isKitchen(d) && hasCarcass(d) && !hasLegacyWholePieceStock(d)`) |
| `assign` | decision 5 |
| `range` | none; `boards: ['front', 'door']` already narrows it to the piece's hinges (a wardrobe with hinged doors: 1.6–2.8, limited by the hinge) |

- **A legacy whole-piece wardrobe** gets no `frontThickness`: its doors follow the carcass, as today and as B12 did for
  its back. `assign` refuses it with `onReject('does-not-fit', 'frontThickness follows the carcass stock on this
  piece')`.
- **Glass doors:** the parameter applies, but a glass leaf keeps the glass's own thickness (decision 3). Say so in its
  `help`.
- **Doorless pieces** keep the parameter: their drawer fronts and flaps are fronts too, and a business default must reach
  a piece before its doors are added.

### 3. Readers ask the piece; `DOOR` goes

- **`leafThickness(design, leaf)`** (`door-layout.ts:28`) becomes:
  - a glass leaf: as today (its glass decor's thickness, or 1.6 for glass doors over a wooden decor);
  - a legacy whole-piece stock: the carcass;
  - a leaf with its own decor: that decor's thickness, as today;
  - else `frontThicknessOf(design)`.

  So a saved `frontThickness` now reaches every non-glass leaf without its own decor, on any kind.
- **`doorThickness`** is unchanged in form, and now reads a kitchen's saved value. This is the stated behaviour change:
  a kitchen with `frontThickness` 2.2 gets 2.2 from `doorThickness`, where it got 1.8. Find what reads
  `doorThickness` on kitchens, and say in the PR whether any output changes; `doorFit`'s standoff is not used for
  kitchen fronts, which sit at `z0 = d`.
- **`doorFit`** (`door-layout.ts:62`) reads `doorStandoff(t, inset)`.
- **`door-swing.ts:13`**, the static marketing figure, reads `frontThicknessOf({})`: a new piece's door. The value stays
  16 mm.
- **Tests:**
  - `door-geometry.test.ts:49` asserts `standoff: doorStandoff(1.6, false)`.
  - `hardware.test.ts:238` checks `doorStandoff(1.6, false) * 10 === HINGE_ENTRY.rules.clearanceMm.standoff`.
- **The guards:**
  - Remove `DOOR` from `carcass.ts`, its `fixed-constants.json` entry, `constant-uses.mjs:9` and the baseline's
    `constantUses` and `plannedConstants` rows.
  - No new `planned` entry (the guard refuses one); the module-private values in `front-values.ts` need none.

### 4. Hinge choice: the thick-door rule

**Data:**
- Give the platform `'thick'` variant `boardThicknessMm: { min: 26, max: 28 }` (`hinges-hardware.ts:46-54`). That is
  "thicker than 25 mm" in whole millimetres, up to the entry's 28.
- `hingeFromVariant` already copies it (`hinges.ts:74`).
- No other variant changes.

**Rule:**
- Add to `HINGE_RULES`, **after wide and before the standard rule** (corrected in review: an earlier version of this
  handoff said after glass and before zero, which hangs a thick door over a pull-out on the 95° hinge):
  `{ role: 'thick', slot: 'thick-doors', label: 'Doors thicker than the others take', kinds: () => true, applies }`.
- `applies` is true when the leaf's thickness in mm is at least the minimum of the piece's thick-door hinge:
  `hinge(design.fronts?.hinges?.thick ?? 'thick').boardThicknessMm?.min`. With no minimum the rule never applies.
- A business's own thick-door hinge therefore sets its own threshold (D7).
- The order puts a corner first (it is a mechanism, not a door choice), and glass next (it is clamped, whatever its
  thickness). Zero-protrusion and by-a-wall come before thick: their hinges take doors up to 28 mm
  (`HINGE_BOARD_LIMITS`), and the thick-door hinge would lose what they are for (a pull-out clearing the door, a door
  opening against a wall). So the thick-door hinge replaces only the standard 110° hinge.

**The leaf's thickness:**
- `applies` needs it, so `HingeRule.applies` and `hingeFor` take a wider design:
  `Pick<EditorDesign, 'w' | 'secs' | 'fronts' | 'materials' | 'doors' | 'product' | 'construction' | 'frontThickness' | 'unit'>`.
- The leaf's own decor matters: pass the leaf's `decorId` where callers have it (`HingeLeaf` gains an optional
  `decorId`) and compute `leafThickness(design, leaf)`.
- Check for an import cycle between `hinges.ts` and `door-layout.ts`. If there is one, read `frontThicknessOf` plus the
  leaf decor directly, and say so.

**Effect:**
- The new rule gives the `hinges` collection a new slot `thick-doors` automatically. Check that B21's slot tests and the
  business profile codec accept it; the joinery fixture names only the `doors` slot.
- The live check per leaf already reads the resolved hinge's `boardThicknessMm.max`, so a 26–28 mm door passes on the
  thick hinge.
- No platform door reaches 26 mm today, so no public piece changes hinge.

### 5. Assigning a thickness keeps the front material's stock true (D4)

As B12 did for the back, in `board-stock-selection.ts`:

- **`withFrontStock(design, sku)`** sets, in one step:
  - `materials.frontDecorId = sku.id`;
  - `frontThickness = sku.thicknessMm / 10`;
  - `'front'` in `construction.stockBacked`.

  `'front'` joins `BOARD_STOCK_ROLES` after `'back'`.
- **`FRONT_THICKNESS.assign(design, cm, context)`:**
  - **With `context.materials`** (the stamp, a business choice): `resolveBoardStock(context.materials,
    resolveMaterials(design).frontDecorId, mm, 'fronts')`.
    - Found: `withFrontStock`.
    - Not found: `onReject(reason, message)` and `null`; the piece keeps its thickness, as B12 does for a missing
      backing.
  - **Without materials** (the kitchen Size field today): set `frontThickness` alone, as today. If the piece has the
    `'front'` role and the front decor is not that thickness, drop `'front'` from `stockBacked`.
- **The kitchen command:** `setKitchenConstruction` passes `{ materials: offered }` for `frontThickness` when the piece
  has the `'front'` role, so a stock-backed front keeps its stock, as `make-commands.ts` does for the carcass. Without
  the role, nothing changes.
- **Choosing a front finish** (`applyBoardMaterial`, `'fronts'` zone) on a piece **with the `'front'` role**:
  - a glass material: today's path, and drop the `'front'` role (glass keeps its own thickness);
  - otherwise, if the chosen stock's thickness differs from `frontThicknessOf(design)`: set it through `withFrontStock`
    when the piece's `frontThickness` range allows it, else refuse with the range and its `limitedBy`, as
    `chooseBacking` does.
  - **Without the role, nothing changes**: the public app's kitchens keep today's behaviour, where the saved thickness
    and the decor are independent.
  - `board-finish-command.ts` must send such a choice through the stock flow (compare its `zone === 'backing'` line,
    added in B12).
- **The codec** (`project-codec.ts`, beside the back check):
  - `stockBacked: ['front']` requires `frontDecorId` to name a known material allowed in `'fronts'` whose
    `thicknessMm === Math.round(frontThickness * 10)`;
  - otherwise it fails with "Front stock must be a front material that matches the saved front thickness."
- **Cutting list:** a door or front whose decor's thickness differs from its cut is named by its cut alone. This is
  B12's rule for the back (`cutting-list.ts:27-33`); extend it to `'door'` and `'front'` stock.

### 6. The joinery sample studio

Two fixture changes in `tests/fixtures/businesses/joinery.json`, both because the rules above now apply to it:

- **`frontThickness.defaults.wardrobe: 1.8`.** A new wardrobe starts at 1.6 (no materials), outside joinery's 1.8–2.6,
  so `checkParameterChoice` would refuse the profile without it. This is B11's lesson. At stamp time the default
  resolves the wardrobe's 18 mm `egger-h3170-st12` to itself and marks the role.
- **A 22 mm front stock for the kitchen default.** No platform front material is made in 22 mm, so joinery's kitchen
  default of 2.2 has no stock to come from. Add an own material:
  - `oak-22`: "Atelier Oiled Oak 22mm", code `ADB-OAK`, zones `["fronts"]`, `thicknessMm` 22, the same supplier,
    surface and texture as `oak`.
  - Set `materials.defaults.fronts.kitchen` to `b:joinery:oak`.
  - At stamp time, 2.2 resolves to `b:joinery:oak-22`.

  Find every test that expects a joinery kitchen's front to be `egger-u708-st9` and update it in the same commit; at
  `cdcfebf`, `parameter-board-thickness-catalog.test.ts` builds its own catalog and is not affected. Keep
  `egger-u708-st9` in `allow`: it is still the kitchen carcass.

  `stamp-joinery.test.ts:38` keeps expecting 2.2, and now also checks the stamped front material.

## Work, in ordered commits

**(a) Leaf values, no behaviour change.**
- Add `front-values.ts` (decision 1) and the configurability entry.
- `kitchenFrontThickness`, `leafThickness`'s fallback and `doorFit`'s standoff read it.
- `'front'` joins `BOARD_STOCK_ROLES`, with the codec check.
- Golden, baseline hashes and every drawing unchanged.

**(b) `DOOR` leaves the code.**
- `door-swing.ts`, the two tests, the guards (decision 3).
- Ratchet down; no `planned: B13` left for `DOOR`.

**(c) `frontThickness` for every piece with fronts.**
- `appliesTo`, `saved` and `fallback` (decision 2), `assign` with stock (decision 5), the kitchen command's context,
  choosing a front finish, the cutting list.
- The joinery fixture (decision 6).

**(d) Behaviour change: readers of a saved front thickness.**
- `leafThickness` reads `frontThicknessOf` (decision 3): a kitchen's `doorThickness` follows its saved value.
- Say what changed, by number, in the commit message.

**(e) The thick-door hinge rule** (decision 4).
- The variant's data, the rule, the wider `hingeFor` design and the new slot.

**(f) Tests and docs.**
- A new `tests/architecture/parameter-fronts.test.ts`. A second file only for tests that install a catalog (one catalog
  per process).
- Docs:
  - `docs/doors.md`: thickness and hinge choice.
  - `docs/business-studios.md`: the `'front'` role.
  - `docs/multi-tenant-tasks.md`: B13's *As built* and deviations.
  - `CLAUDE.md` "Where a change goes": the hardware row already covers hinges; add front thickness to the Board
    thickness row.

## Acceptance criteria

All in `parameter-fronts.test.ts` unless named.

- **Defaults unchanged.**
  - `pieceConstruction(createInitialDesign()).frontThickness` is 1.6, and `createEditorState()`'s is 1.8.
  - The kitchen base gives 1.8.
  - A legacy whole-piece wardrobe gives no `frontThickness`, and its doors follow the carcass.
  - Golden tests and `tests/fixtures/editor-baseline.json` are unchanged.
  - The default drawings of every kitchen preset and of the default wardrobe are byte-identical before and after.
- **22 mm inset fronts, 2 mm reveal, on a wardrobe.** Take `base()` from the baseline with `fronts: { overlay: 'inset',
  reveal: 2 }`, a nailed back, and `frontThickness` assigned 2.2.
  - Leaves at x 2–48.9 and 51.1–98, y 10–228, z 57.8–60, cut thickness 2.2.
  - `doorFit` standoff −1.1, inside 2.2; `fittingDepthOf(design).depth` 55.8 (60 − 0.6 back − 1.4 setback − 2.2).
  - 10 hinges at 110°, cranking inset, `standoffMm` −22.
  - `verifyPiece` gives `[]`. `validateForManufacture` has no critical finding. The assembly gate is open.
  - The back stays 6 mm: the doors no longer need the carcass to be 22 mm, which closed the gate with a nailed back.
- **26 mm doors hang on the thick-door hinge.** `base()` with `frontThickness` 2.6:
  - every leaf's `hingeFor` is `'thick'`, and Make's buy list has 10 "95° thick door" hinges;
  - `doorFit` standoff is 1.6 (2.6 / 2 + 0.3);
  - `verifyPiece` gives `[]`.

  At 2.5 they stay on the standard 110° hinge. A glass leaf stays on the glass hinge whatever the thickness.
- **The range.**
  - `parameterRange(base(), 'frontThickness')` is `{ min: 1.6, max: 2.8 }`, limited by the hinge.
  - 3.0 is refused with the hinge named.
- **Stock (D4)** (catalog test file). Stamping the joinery fixture:
  - a kitchen base unit gets `frontDecorId: 'b:joinery:oak-22'`, `frontThickness` 2.2 and `stockBacked` containing
    `'front'`;
  - a wardrobe gets `egger-h3170-st12` at 1.8 with the role;
  - the joinery profile passes `checkParameterChoice`.
- **Choosing a front finish.** On a piece with the role, choosing an 18 mm front for a 22 mm stock-backed kitchen front sets 1.8.
  Choosing a 6 mm glass drops the role and keeps the leaf's glass thickness.
- **The kitchen field.** Without the role, `setKitchenConstruction('frontThickness', 2.2)` behaves as today
  (`no-cabinet-cascade.test.ts`, `installation-layout.test.ts` unchanged).
- **The codec.**
  - `stockBacked: ['front']` with a matching material saves and reloads.
  - A mismatching one is refused with the message in decision 5.
  - A legacy file with `frontThickness` on a wardrobe still loads.
- **Guards.**
  - Ratchet: no `DOOR` row in `constantUses` or `plannedConstants`; the totals go down.
  - No `planned: B13` entry left. In commit (b), retarget everything that names B13 for B49's values to `"B49"`:
    - `fixed-constants.json` (`HANDLE_HEIGHT_MM`, `FRONT_GAP`, `KITCHEN_REVEAL_MM`, `INNER_FRONT_GAP`,
      `INNER_FRONT_REVEAL`, `FRONT_REVEALS_MM`);
    - `constant-uses.mjs:7,8,13`;
    - `closed-lists.json:345` (`front-reveals` `opens`);
    - `migrationOwners` in `configurability.ts:212`;
    - `configurability.test.ts:152-153`.

    The guard accepts a planned entry that already exists, so only the task name changes. Say if it does not.
  - The Worker does not reach `active-catalog.ts`.

## Verify

```sh
npm run typecheck && npm run typecheck:editor && npm run check:architecture && npm run check:boundaries
node --import tsx --test tests/architecture/parameter-fronts*.test.ts tests/architecture/door-geometry.test.ts \
  tests/architecture/hinge-choice.test.ts tests/architecture/hardware.test.ts tests/architecture/door-styles-3d.test.ts \
  tests/architecture/stamp-joinery.test.ts tests/architecture/business-profile.test.ts tests/architecture/parameters.test.ts \
  tests/architecture/golden.test.ts tests/architecture/buildability.test.ts tests/architecture/manufacturing-validation.test.ts
npm run check   # once, before the PR; the joinery.localhost test fails in cloud sessions (network), as at the base
```

## Report

In the PR description:
- what changed for users, with numbers;
- the readers you found that this handoff did not list;
- the deviations, each with its reason;
- the ratchet before and after;
- the `npm run check` result.

Also add B13's *As built* to `docs/multi-tenant-tasks.md`.
