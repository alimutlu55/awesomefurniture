# B72 handoff: saved stocks for drawer bottoms and parts

## Context

A board is made in several stocks (thicknesses) of one family: the same maker, code and surface. Where a design needs a
stock that it has not saved, the code picks one when the design is read, from every known item, retired ones included,
in catalog order. Two places still pick this way:
- a drawer's 6 mm bottom, cut from the backing board's family;
- a shelf or divider with its own thickness and no saved `decorId`, in the drawings.

So when a business adds a stock (earlier in its profile's order) or retires one, a saved design's drawer bottom or part
can change its stock without anyone choosing it. This task saves the chosen stock when it is assigned, as
`shelfDecorId` and a part's `decorId` already are, and reads the saved id back. The read-time pick stays only for
designs saved before.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D3 saved designs, D4 stocks), "Rules for every task", the sections B71
   (with its *As built* note) and B72.
3. `docs/millwork-precision.md` and `docs/drawer-assembly.md` (the drawer box and its bottom).
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B72-saved-stocks`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor 6226d0b4 HEAD` succeeds (`6226d0b4` is "Start B76").
- B76 (the editor's fields show the business's limit) runs beside this task on its own branch. It touches
  `presentation/editor/kitchen-construction-fields.ts`, `wardrobe-shelf-thickness.ts`, `editor-runtime.ts` and a new
  `domain/construction/field-choices.ts`. You should not need any of them; if you do, keep to your own lines.

## What must not change

- The public app: the golden tests, the baseline hashes, and every drawer box and drawing board's stock for every
  platform design. On the platform the offered stocks are the known ones (nothing is retired), so the saved bottom
  is the stock today's pick gives.
- Saved designs (D3): a design saved before this task has no saved bottom stock, and a part may have a thickness and no
  `decorId`. They open and keep today's pick (the read-time pick, now named as the legacy path in the code).
- B71's rule: an own item's values are fixed under its id.

## What exists today (verified by the orchestrator at `6226d0b4`)

**The drawer bottom.**
- `src/domain/make/drawer-box.ts:114–115`: `bottomDecor = m.backingDecorId ? stockAt(m.backingDecorId, 6, 'backing')?.id
  ?? m.backingDecorId : decor`. `stockAt` (`src/domain/materials/material-stocks.ts:21`) reads `stocksOf(knownDecors(),
  id, zone)`: every known item, retired ones included, sorted by thickness, the first at 6 mm.
- Writers of `materials.backingDecorId` (each must save the bottom's stock too):
  - `withBoardFinish` (`src/domain/materials/configured-materials.ts:65–73`, `materials[materialZoneFields[zone]] = id`):
    the materials panel's plain board finish, room-piece commands, and the collection slot's `assign`
    (`material-collections.ts:18`, through `withOwnBoardFinish`).
  - `withBackStock` (`src/domain/make/board-stock-selection.ts:55–61`), called by `chooseBacking` (`:77`) and the back
    thickness parameter (`back-parameters.ts:41`).
  - `chooseBacking`'s "same thickness" case (`board-stock-selection.ts:68`).
  - `applyDesignerPalette` (`src/application/commands/appearance-commands.ts:90–147`): the stock-backed branch writes
    `resolved.backingDecorId` (`:123`), the other branch writes `combined` wholesale (`:143`); the palettes' data
    (`designer-palettes.ts:16,20`) names 6 mm backings.
- The saved shape: `ConfiguredMaterialsState` (`configured-materials.ts:15–31`), `materialsSchemaFor`
  (`src/infrastructure/serialization/materials-schema.ts:14–30`, with a refine that a `shelfDecorId` is the carcass's
  family), `project-codec.ts:194–201` (a stock-backed back must match its saved thickness). `material-items.ts:9`
  `DECOR_FIELDS` lists the ids `materialItemIds` checks against the offer (B68).

**A part's stock in the drawings.**
- `src/domain/drawings/cabinet-boards.ts:127–134` `partStockDecorId`: a part's `decorId` when saved; else, when the
  carcass or shelf role is stock-backed, the shelf's or carcass's stock at that thickness, else
  `stocksOf(knownDecors(), carcass, 'carcass')` at that thickness (the read-time pick).
- Writers of a part's `thicknessMm`: only `setPanelThickness` (`src/application/commands/make-commands.ts:50–62`), which
  saves `decorId` when the carcass or shelf role is stock-backed. A part gets a thickness and no `decorId` when it was
  set before the role became stock-backed. The role becomes stock-backed in `CARCASS_THICKNESS.assign` and
  `SHELF_THICKNESS.assign` (`src/domain/make/board-parameters.ts:71–125, :160–175`, with `context.materials`) and in
  `applyBoardMaterial` (`board-stock-selection.ts:277`), which already saves every part's stock through
  `resolveCarcassFamilyUpdate` (`:239–248`) and `updatePartDecors` (`:257`).

## Decisions

**1. The bottom's stock is saved.** `ConfiguredMaterialsState` gains `drawerBottomDecorId?: string`: the backing family's
6 mm stock in the `backing` zone, saved beside `backingDecorId`.
- One domain function sets both, in `src/domain/make/board-stock-selection.ts` (or a new leaf beside it if that file
  would pass the line limit):
  `withBacking(materials, backing: BoardDecorSKU, items: readonly BoardDecorSKU[]): ConfiguredMaterialsState` sets
  `backingDecorId` and `drawerBottomDecorId` (`stocksOf(items, backing.id, 'backing')` at 6 mm, the first in that
  order; absent when the family has none, so the bottom then follows the backing as today).
- `items` is what the writer chooses from: `offeredMaterials()` in a command, `context.materials` in a parameter
  assign, the installed known items (`knownDecors()`) only where a writer has nothing else today (`withBoardFinish`);
  say in the PR which writer uses which.
- Every writer listed above calls it. `backingDecorId` is written nowhere else: a test reads the source (as the
  architecture checks do) and fails on an assignment to `backingDecorId` outside `withBacking`, the schema, the types
  and the palette data.
- Retiring or adding a stock does not move a saved `drawerBottomDecorId` (D3).

**2. Reading the bottom.** `drawer-box.ts` reads `m.drawerBottomDecorId` when saved; else today's pick, in a function
named for what it is (`legacyDrawerBottomStock`) with a comment "designs saved before B72".

**3. The saved shape.** `materialsSchemaFor` accepts `drawerBottomDecorId: decorId('backing').optional()` and refines it
like `shelfDecorId`: it must be a stock of the backing's family (`sameBoardStock`). Add it to `DECOR_FIELDS` in
`material-items.ts` only if the other ids there are checked the same way for a saved design (D3: a retired saved stock
still opens); say which you chose and why.

**4. A part's stock is saved when its role becomes stock-backed.** `CARCASS_THICKNESS.assign` and
`SHELF_THICKNESS.assign`, when they make the role stock-backed (`context.materials` given), save each part's stock as
`applyBoardMaterial` does: every divider and item with a `thicknessMm` and no `decorId` gets the carcass family's stock
at that thickness from `context.materials` (reuse `updatePartDecors` or one shared helper; no second copy of the loop).
A missing stock refuses the assign through `context.onReject`, as the carcass stock does.

**5. Reading a part.** `partStockDecorId` keeps its order (saved `decorId`, shelf, carcass); its last line, the
read-time pick, moves into a function named `legacyPartStock` with the same comment.

## Work, in ordered commits

1. `withBacking` and its tests.
2. Every backing writer calls it (decision 1), with the source test.
3. The drawer box reads the saved bottom (decision 2) and the schema (decision 3).
4. A part's stock saved when its role becomes stock-backed (decision 4), and the legacy part path (decision 5).
5. Docs: `docs/drawer-assembly.md` (the bottom's stock is saved with the backing), `docs/business-studios.md` where it
   lists what a design saves of a stock (one line), and `docs/millwork-precision.md` only if it describes the pick.

## Acceptance criteria

1. **A stock added or retired does not move the bottom.** A test with a profile built in the test (its own file): a
   backing family with a 6 mm stock; a design gets its backing by `setDecor('backing', …)` (or the command the panel
   uses), by a designer palette, and by the back thickness; each saves `drawerBottomDecorId`. Then, with a profile that
   adds another 6 mm stock of the family before it, and with one that retires the saved stock, the drawer box's
   bottom part keeps the saved id, and the design opens (`project-codec`) with it.
2. **A part keeps its stock.** A wardrobe with a shelf at 25 mm set before the carcass becomes stock-backed, then made
   stock-backed through `CARCASS_THICKNESS.assign` with `context.materials`: the shelf has a saved `decorId`, and its
   drawings board keeps that id when the profile adds another 25 mm stock of the family before it or retires it.
3. **Old designs.** A design saved without `drawerBottomDecorId` (and a part with a thickness and no `decorId`) opens and
   gives today's bottom and board stock: the legacy functions run, and a test names them.
4. **Only one writer.** The source test of decision 1 passes, and fails when an assignment to `backingDecorId` is added
   elsewhere (show it failing once in the PR, then remove the probe).
5. **The public app is unchanged.** The golden tests, the drawer and drawing tests, the cutting list tests, and
   `editor-baseline.json` pass unchanged; for every platform design in `tests/fixtures/parameter-designs.ts` the drawer
   bottoms' and boards' decor ids are the same as before (a test walks them).

## Tests to run

- The new tests, the drawer box tests (`drawer-box*`, `drawer-assembly*`), the drawings tests (`cabinet-boards*`,
  `cutting-list*`, `material-schedule*`), `board-stock-selection*`, `parameter-board-thickness*`, the palette and paint
  command tests, the materials schema and project codec tests, `golden.test.ts`, the joinery fixture tests.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Not the full suite: CI runs it.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (commands and output lines).
- Every writer of `backingDecorId` you changed, with the `items` it passes.
- Differences from the handoff, with reasons, and what was not verified.
