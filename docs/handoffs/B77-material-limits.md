# B77 handoff: choosing a material keeps the business's thickness limit

## Context

B69 made every command that sets a business-limited parameter ask `ParameterLimits.refusal` first. One route still sets
board thicknesses without asking: choosing a material. A stock-backed board takes its thickness from the material
chosen for it (D4), and that path checks only the platform's and the hardware's range (`rangeForParameter`). So under a
business whose fronts are 18–22 mm, a client can choose an offered 25 mm front material, and the fronts become 25 mm.
This task makes a material choice keep to the business's limit, with the studio's message.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D3 saved designs, D4 stocks), "Rules for every task", the sections B69,
   B72 and B76 (with their *As built* notes) and B77.
3. `docs/business-studios.md`, section "Limits bind clients' edits".
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B77-material-limits`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor d9735929 HEAD` succeeds (`d9735929` is "Mark B72 done").
- This task runs alone. If the orchestrator tells you the base moved, merge `origin/feature/business-studios` in before
  your next push.

## What must not change

- The public app: with no business choice, `limits.refusal` refuses only what the piece cannot be built with, which the
  stock selection already refuses. Every material choice the public app takes today is still taken, with the same
  result. The golden tests and baseline hashes stay as they are.
- Saved designs (D3): a piece saved with a thickness outside the business's current limit opens, and can still take a
  new material that keeps its thickness (a refinish). Only a choice that **changes** a limited thickness is checked.
- The stock selection's own rules and messages in `src/domain/make/board-stock-selection.ts` and `front-stock.ts`
  (sibling stocks, missing stock, the piece's buildable range). This task adds the business's check; it does not
  rewrite them.

## What exists today (verified by the orchestrator at `d9735929`)

- `src/application/commands/board-finish-command.ts` (78 lines). `resolveCabinetBoardDecor(design, group, id, items,
  { own })` refuses a material the business does not offer (`offeredItem`). For the drawers zone on a carcass it checks
  the chosen thickness against `parameterRange(design, 'drawerThickness')` at `:38`. It then either writes the finish
  (`withBoardFinish` / `withOwnBoardFinish`) or sends the choice through `applyBoardMaterial`. Callers:
  `appearance-commands.ts` (`setDecor` `:72`, `setOwnDecor` `:82`) and `cabinet-piece-commands.ts:163`. The paint
  commands (`paint-commands.ts:83`) reach it through `createDesignCommands(...).appearance`.
- `src/application/commands/appearance-commands.ts` (213 lines). `createAppearanceCommands({ getDesign, effects, run,
  items })` has no `limits`. `applyDesignerPalette` (`:89`) runs `applyBoardMaterial` zone by zone on a stock-backed
  piece and writes the palette's materials whole. `design-commands.ts:56` builds it; `design-commands.ts` already has
  `limits` (`:34`, `:38`).
- `src/domain/make/board-stock-selection.ts` (399 lines). `applyBoardMaterial(design, zone, decorId, offered)`:
  - carcass (and fronts linked to the carcass): `resolveCarcassFamilyUpdate` resolves the carcass, shelf and inherited
    drawer stock **at the piece's current thicknesses** (sibling stocks of the chosen family), checking each against
    `rangeForParameter` (`:213`, `:231`, `:103`);
  - drawers: with a saved drawer thickness, a sibling at it; otherwise the chosen material's own thickness, checked
    against `rangeForParameter` (`:322`), and the drawer role becomes stock-backed when it is not 18 mm;
  - backing: `chooseBacking` (`:67`) takes the material's thickness as the back's when it differs, within
    `backThicknessRange`;
  - fronts: `keepFrontStock` (`front-stock.ts:41`) sets stock-backed fronts to the material's thickness within
    `frontThicknessRange`.
- `src/domain/catalog/parameter-limits-port.ts`: `ParameterLimits { studio, limitFor, refusal }`. `refusal(key,
  design, value)` takes the value in the parameter's own unit (frontThickness in cm, the board stocks in mm) and gives
  "<studio>: <label> is <limit> here." when the business leaves it out.
- The parameter registry (`src/domain/construction/parameters.ts`): `PARAMETERS`, `param(design, key)` (saved value or
  fallback), `applies`. A parameter whose value is a material's stock names its role in `stock`: today
  `carcassThickness`, `shelfThickness`, `drawerThickness`, `backThickness` and `frontThickness`.
- `resolveDrawerStockForFitting` / `resolveDrawerStockForItems` (`board-finish-command.ts`, called from
  `item-commands.ts` and `layout-commands.ts`) give a new drawer the carcass family's stock through `ensureDrawerStock`
  at the drawer's current thickness.
- B69's tests build a business profile in the test with its own materials: `tests/architecture/business-parameter-limits-list.test.ts`
  (an own 25 mm front material) and `business-parameter-limits-joinery.test.ts` (joinery from
  `tests/fixtures/businesses/joinery.json`: carcass 19–22 mm, fronts 1.8–2.6 cm, studio "Atelier du Bois").

## Decisions

**1. One check, by what the choice changes (decided by the orchestrator, 2026-12-10).** The plan's Do list said to swap
`rangeForParameter` for the limit inside `applyBoardMaterial` and `front-stock.ts`. Instead, the business's check runs
once, in the application, on the piece before and after the choice:

```ts
/** Why choosing a material that turns `before` into `after` is refused by the business: the first parameter with a
 * material `stock` role (asked of PARAMETERS, never listed) that applies to `after` and whose value changed, refused by
 * `limits.refusal(key, after, value)`. Undefined when every changed stock thickness is allowed. */
export function stockLimitRefusal(limits: Pick<ParameterLimits, 'refusal'>, before: ParameterDesign, after: ParameterDesign): LimitRefusal | undefined;
```

- In a new `src/application/commands/stock-limits.ts`. "Changed" is `|param(after) - param(before)| > 1e-9`, or the
  parameter applies to `after` but not to `before`.
- Why: it covers every zone and every writer (drawers, backing, fronts, a linked carcass change, a palette) without a
  list of zones; a refinish that keeps every thickness is never refused (D3); the domain stock selection stays free of
  the catalog; and the piece's buildable range keeps its existing checks and messages.

**2. Where it is asked.**
- `resolveCabinetBoardDecor` takes `limits: Pick<ParameterLimits, 'refusal'>` (a required argument, before `options`)
  and asks `stockLimitRefusal(limits, design, next)` on the result of both branches (the plain finish and
  `applyBoardMaterial`). A refusal returns `{ ok: false, message }`.
- `createAppearanceCommands` takes `limits` in its ports; `design-commands.ts` passes its own. `setDecor` and
  `setOwnDecor` pass it on; `cabinet-piece-commands.ts:163` passes its `limits`.
- `applyDesignerPalette` asks once, on the design before and the whole result after (stock-backed and plain paths
  alike). A refused palette changes nothing and reports the one message.
- `resolveDrawerStockForFitting`: first write a test showing whether `ensureDrawerStock` can change `drawerThickness`.
  If it can, ask the check there with the limits its callers have; if it cannot, leave it and say so in the PR.
- The `parameterRange(design, 'drawerThickness')` check at `board-finish-command.ts:38` stays: it is the piece's own
  range, and its message is today's.

**3. Out of scope.** Sheet sizes per material (D4, later); a part's own thickness (`part.thicknessMm`, not a parameter);
the editor's fields (B76).

## Work, in ordered commits

1. Tests that show the problem before the fix (they fail on the base): one per route that changes a thickness
   (drawers, backing, fronts, a palette). In the PR, list for each zone whether it changed a limited thickness before the
   fix, including the carcass and shelf.
2. `stock-limits.ts` and its unit tests.
3. The wiring (decision 2), with the routes' tests now passing.
4. Docs: `docs/business-studios.md` "Limits bind clients' edits" (a material choice is checked too), and the B77 line in
   `docs/multi-tenant-tasks.md` only if you differ from this handoff.

## Acceptance criteria

1. **The routes refuse with the studio's name.** In a test of its own, a business profile built in the test whose limits
   sit inside the platform's and the hardware's range, with its own materials (as B69's list test):
   - fronts `{ min: 1.8, max: 2.2 }` (cm): on a wardrobe and on a kitchen base unit with stock-backed fronts, an offered
     25 mm front material is refused with exactly "<studio>: Front thickness is 1.8–2.2 cm here."; a 22 mm one is taken
     and the fronts are 2.2 cm. Use the message's unit exactly as `limitText` writes it.
   - drawers (`drawerThickness`) and the back (`backThickness`): a material that would set the value outside the
     business's range is refused with the studio's message, one inside it is taken.
   - a palette whose front or drawer stock falls outside is refused whole: the design is unchanged (materials and
     construction) and one message is reported.
2. **A list.** With `frontThickness: { values: [1.8, 2.5], ... }`, a 22 mm front material is refused and a 25 mm one is
   taken.
3. **The carcass.** Under joinery (`carcassThickness` 19–22 mm) with an offered 30 mm carcass material on a stock-backed
   wardrobe, choosing it never leaves the carcass at 30 mm: it is refused (by the stock selection when no sibling exists,
   or by the studio). The test asserts the panel thickness before and after.
4. **A refinish is allowed.** A piece saved with fronts at 2.5 cm, under fronts 1.8–2.2 cm, takes another 25 mm front
   material (thickness unchanged).
5. **The public app is unchanged.** Under `PLATFORM` limits, a test walks every offered platform material through
   `resolveCabinetBoardDecor` for every zone on every new design of each kind, and gets the same result (`ok`, state,
   message) with `stockLimitRefusal` as without. Golden tests and baseline hashes unchanged.

## Tests to run

- The new tests; `business-parameter-limit*`, `business-materials*.test.ts`, `saved-stocks-*.test.ts`,
  `backing-stock.test.ts`, `paint-all.test.ts`, and the appearance or board-finish tests you touch
  (`grep -ln "resolveCabinetBoardDecor\|applyDesignerPalette\|createAppearanceCommands" tests`).
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Not the full suite: CI runs it.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (commands and output lines).
- The per-zone list from commit 1 (which choices changed a limited thickness before the fix).
- Differences from the handoff, with reasons, and what was not verified.
