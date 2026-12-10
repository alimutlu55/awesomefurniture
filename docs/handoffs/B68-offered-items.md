# B68 handoff: per-door pickers and item-setting commands keep to the offer

## Context

The per-door popovers (a chosen door's Style, Handle and Material) list every item the platform knows, not what the
business offers, and the commands behind them set any id they are given. Under minimal the material popover lists 207
front materials where 1 is offered, and the handle popover 6 handles where 1 is offered; joinery's own handle never
appears. This task gives the popovers the business's `CatalogPort` and puts one shared rule, "offered (and so not
retired)", behind every command that sets an item id, with a test that walks those commands.

Read first, in this order:
1. `CLAUDE.md` ("Doors on a wardrobe…", "The Finish panel…", "Guards that must stay green").
2. `docs/multi-tenant-tasks.md`: decisions D3 and D13, rules 1–15, the B68 section, B19's and B21's "As built".
3. `docs/business-studios.md` (known, offered, retired) and `docs/doors.md`.
4. `src/presentation/editor/leaf-popovers.ts`, `front-actions.ts`, `src/application/commands/front-commands.ts`,
   `appearance-commands.ts`, `sliding-commands.ts`, `board-finish-command.ts`, `design-commands.ts`.

## Branch

- Branch: `claude/biz-B68-offered-items`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor 3a1243e4 HEAD` succeeds (`3a1243e4` is "Mark B67 done").
- This task runs after B67, not beside it (decided by the orchestrator, 2026-12-10): it needs B67's `KnownItems.offered`
  and `SpecOffer.known` inside `build-from-spec.ts`, which B67 rewrites. If the orchestrator tells you the base moved,
  merge `origin/feature/business-studios` (never rebase) and post `Merged base <SHA>`.

## What must not change

- The public app: on the platform every item is offered, so every popover lists what it lists today, in the same order,
  and every command accepts what it accepts today. Golden output, the baseline hashes, the editor's Playwright door
  checks.
- D3: a saved design that holds an item no longer offered (or retired) still opens, draws and shows that item as the
  current choice. Only *setting* an id is refused; reading never is.
- The door-style picker, the handles panel and the sliding-doors panel (B20 reuses this task's rule there).

## What exists today (verified by the orchestrator at `2b16386a` and rechecked at `3a1243e4`, after B67)

- `leaf-popovers.ts` (377 lines) lists platform registries: `FRONT_STYLES` (line 105, style cards), `HANDLES` (173),
  `HANDLE_FINISH_DEFS` (11, 174, 186), and `knownDecors()` (every known material, retired and not offered included) in
  `leafStylePopover` (75, glazing), `leafMaterialPopover` (270, 277, 283) and `drawerMaterialPopover` (343, 349). It has
  no catalog.
- `front-actions.ts:72–74` opens those popovers with `ports.commands.setLeafStyle / setLeafHandle / setLeafDecor`, and
  line 106 the drawer one with `commands.editItem(b, i, { decor })`. `LeafActionPorts` (15–26) has no catalog. Its one
  caller is `mount-editor-bindings.js:389` (`doorToolAction(key, { selectionState, model, commands, openControls, $,
  frontMotion, redraw })`); `mountEditorBindings` already receives `catalog` (line 39) and passes it to
  `bindFinishSwatches` (62).
- Commands that set an item id, and what they check today:

  | Command | File | Collection | Checks today |
  |---|---|---|---|
  | `setFrontStyle`, `setLeafStyle` | `front-commands.ts:81, 93` | `front-styles` | `frontStyle(style)` (platform registry) |
  | `setFrontOverlay` | `front-commands.ts:85` | `front-overlays` | `withFrontOverlay` (the style's overlays) |
  | `setLeafHandle` (`kind`, `finish`) | `front-commands.ts:104` | `handles`, `handle-finishes` | nothing |
  | `setLeafDecor` | `front-commands.ts:114` | `materials` | nothing |
  | `setDecor`, `setOwnDecor` | `appearance-commands.ts:48, 57` | `materials` | `resolveCabinetBoardDecor` (`board-finish-command.ts`): retired → "Material … is retired", not offered → "Material … is not offered", through `activeCatalog()` |
  | `setHandle` | `appearance-commands.ts:152` | `handles` | `findHandleKind` (known) |
  | `setHandleFinish` | `appearance-commands.ts:146` | `handle-finishes` | `HANDLE_FINISHES` (platform list) |
  | `setAccessoryFinish` | `appearance-commands.ts:158` | `accessory-finishes` | `ACCESSORY_FINISHES` (platform list) |
  | `setSlidingLeafDecor`, `setSlidingPanelDecor` | `sliding-commands.ts:69, 92` | `materials` | nothing |
  | `editItem(b, i, { decor })` | `item-commands.ts:341` | `materials` | nothing |
  | cabinet piece material | `cabinet-piece-commands.ts:157` | `materials` | `resolveCabinetBoardDecor` |

- `createDesignCommands(getDesign, effects, options: DesignCommandOptions)` (`design-commands.ts:29`) builds the
  appearance (47), sliding (43) and front (48) commands; `DesignCommandOptions` holds only `fittings` (24–27). The editor
  creates it at `editor-runtime.ts:140–153` and has `catalog` (the business's `CatalogPort`) in scope (it passes it to
  `createSceneCommands`, 138). `build-from-spec.ts:153, 156` also creates design commands (B67's file).
- In `resolve-collection.ts:239` `offered` already leaves out retired ids, so "offered and not retired" is "offered".
- Fixture counts (front items): minimal offers 1 front style (`shaker`), 1 handle (`knob`), 1 handle finish
  (`matte_black`) and 1 front material (`kronospan-k7166-bs`) against 4, 6, 4 and 207 known; joinery offers its own
  handle `b:joinery:oak-bar` and own front materials (`b:joinery:oak`, `b:joinery:oak-19`, `b:joinery:oak-22`).

## Decisions

1. **One rule, in the domain** (`src/domain/catalog/offered-item.ts`):

   ```ts
   /** The rule every command that sets an item id keeps (D3: reading a saved id never uses it). */
   export type ItemOffer = Pick<CatalogPort, 'offered'>;
   export function offeredItem<K extends CollectionKey>(items: ItemOffer, collection: K, id: string):
     { ok: true; entry: CollectionEntry<CollectionItem<K>> } | { ok: false; message: string };
   ```

   The message is `"<label or id> is not offered here."` (the known entry's label when `items` can name it, else the id).
   It takes `Pick<CatalogPort, 'offered'>` so a `CatalogPort` and B67's `KnownItems` (which has `offered`) both fit.
   `resolveCabinetBoardDecor` uses it for its offered test (keep its drawer-thickness and stock checks; its two messages
   become the one above) and takes the port instead of reading `activeCatalog()`.
2. **The commands get the items**: `DesignCommandOptions.items: ItemOffer`, **required** (B23's rule: no "absent:
   everything"). `createDesignCommands` passes it to the front, appearance and sliding commands and to the item commands'
   `editItem` decor path. Every creator passes the items of the catalog it works for: `editor-runtime.ts:140` its
   `catalog`; `scene-commands.ts:49, 58`, `cabinet-piece-commands.ts:94, 170` (`CabinetCommandOptions` gains it from the
   scene commands' `catalog`), `paint-commands.ts:46` (`PaintOptions` gains it), `ceiling-commands.ts:55` and
   `scene-measurements.ts:26` the scene commands' `catalog`; `build-from-spec.ts:153, 156` `offer.known` (B67); tests
   `defaultCatalogPort()`. Each command in the table calls `offeredItem`
   before it changes anything and, on refusal, reports the message (`report` / `effects.report`) and returns false.
   Clearing (`null`) is never refused. `setLeafHandle` checks `kind` and `finish` when given.
3. **The popovers list what is offered**: `LeafActionPorts.catalog: CatalogPort` (required), passed from
   `mount-editor-bindings.js:389`; the four popover functions take it. Style cards: `catalog.offered('front-styles')`;
   handles: `catalog.offered('handles')` (an own handle drawn with its picture as the handles panel does); finishes:
   `catalog.offered('handle-finishes')`; materials: `browseMaterials(offered materials, …)` instead of `knownDecors()`.
   The current item is always shown and marked chosen, even when it is not in the offered list (D3), as the handles
   panel does for a retired handle.
4. **The walk test** (`tests/architecture/item-setting-commands.test.ts`): a table, kept in the test, of every command
   above with how to call it with an id; for each, under a fixture where that id is known but not offered (minimal), it
   asserts the command returns false and the design is unchanged; then that the offered id is taken. A guard in the same
   test lists the methods of `createDesignCommands(...)` and `createSceneCommands(...)` whose names match
   `/^set.*(Decor|Style|Overlay|Handle|Finish)$|^applyDesignerPalette$/` and fails, naming it, when one is not in the
   table. So a new item-setting command must join the table, and with it the check.

## Work, in ordered commits

1. **`offeredItem`** (`domain/catalog/offered-item.ts`) with a unit test (platform: every id offered; minimal: `slab`
   refused with "Slab is not offered here.", `shaker` taken).
2. **`resolveCabinetBoardDecor` uses it and takes the port** (behaviour on the platform unchanged; the board-finish
   tests pass).
3. **The commands take the port and keep to it** (decision 2), every caller updated.
4. **The popovers list what is offered** (decision 3).
5. **The walk test** (decision 4) and a minimal-fixture popover test
   (`tests/architecture/business-leaf-popovers-minimal.test.ts`, its own file: it installs a catalog).
6. **The spec keeps to it too**: `buildFromSpec` refuses a front style, overlay, hinge, handle, handle finish or leaf
   decor that is known but not offered, through `offeredItem(offer.known, …)`, with the path of the value.
   The codec keeps accepting a known id (`business-agent-guide-minimal.test.ts` asserts `parseDesignSpec` takes
   `slab` under minimal; that stays): only the build refuses it, so `checkSpec` and every `buildFromSpec` caller do.
7. **Docs**: `docs/business-studios.md` (the rule and where it is kept), `docs/doors.md` (the popovers list what is
   offered).

## Acceptance criteria

- [ ] Under minimal: the per-door Material popover lists 1 front material (`kronospan-k7166-bs`), the Handle popover 1
      handle (`knob`) and 1 finish (`matte_black`), the Style popover 1 style card (`shaker`). Under joinery the Handle
      popover shows `b:joinery:oak-bar`.
- [ ] Under minimal `setLeafDecor('0.0.0', 'egger-h3170-st12')` (known, not offered) returns false, reports
      "… is not offered here.", and leaves the design unchanged; `setLeafDecor('0.0.0', 'kronospan-k7166-bs')` is taken.
      A retired material is refused the same way (joinery or a test profile that retires one).
- [ ] D3: a saved design under minimal whose leaf holds `egger-h3170-st12` opens (`deserializeProject` succeeds), draws,
      and its Material popover shows it as the chosen one beside the offered one.
- [ ] The walk test covers every command in the table; deleting the `offeredItem` call from any one of them makes it
      fail naming that command (try one, report it); adding a method named `setFooDecor` to the front commands makes the
      guard fail naming it (try it, report it, undo).
- [ ] Under minimal a spec with `fronts.style: 'slab'` is refused at `wardrobes.0.fronts.style` (paths are dotted, as B67's) naming
      `shaker`; on the platform every spec test passes unchanged.
- [ ] Platform unchanged: golden, `front-commands.test.ts`, `glass-leaves.test.ts`, the board-finish and paint tests,
      `hinge-choice.test.ts`, `business-*` tests pass with no expected value changed.
- [ ] `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture` pass;
      `grep -n "knownDecors()\|HANDLES\b\|HANDLE_FINISH_DEFS\|FRONT_STYLES" src/presentation/editor/leaf-popovers.ts` shows
      no list built from them (a lookup by key kept is named in the PR).
- [ ] The per-door Playwright check that opens these popovers (`grep -l "leaf-style\|leaf-handle\|leaf-material" scripts/check-*.cjs`;
      Vite on 4173, `PLAYWRIGHT=/opt/node-tools/node_modules/playwright`) passes.

## Tests to run

The new test files, the tests named in the criteria, the four checks, and the one Playwright script that covers the
popovers. Not the full suite: CI runs it.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (commands and output lines), the two mutation results, and the table of commands as
  built (file:line of each `offeredItem` call).
- Differences from the handoff with reasons; what was not verified.
