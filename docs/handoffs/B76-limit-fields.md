# B76 handoff: the editor's fields show the business's limit

## Context

B69 made a business's limit on a setting a range or a list (`ParameterLimit`) and made every command refuse a value
outside it. The editor's number fields still offer the platform's range: under joinery a client can drag the plinth
slider to 20 cm, and the command then refuses it. This task makes the fields offer only what the business allows: a range
as today's number field and slider with the business's ends, and a list as choice buttons.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D3 saved designs, D4 stocks), "Rules for every task", the sections B69
   (with its *As built* note) and B76.
3. `docs/business-studios.md`, section "Limits bind clients' edits".
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B76-limit-fields`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor 30f06d7a HEAD` succeeds (`30f06d7a` is "Mark B69 done").
- B72 (saved stocks for drawer bottoms and parts) may run beside this task on its own branch. It touches
  `board-stock-selection.ts`, `drawer-box.ts`, `drawings/cabinet-boards.ts` and `make-commands.ts`, not the fields. If
  you need to touch one of those, keep to your own lines.

## What must not change

- The public app: with no business choice, `limits.limitFor(key, design)` is the platform's range for the piece
  (B69 checks this for every parameter), so every field must show exactly the ends, titles and disabled state it shows
  today. The golden tests and baseline hashes stay as they are.
- Saved designs (D3): a value saved outside the current limit opens and stays; the field shows it and lets the client
  move to an allowed value.
- The commands and their messages (B69). This task changes only what the fields offer and say.
- The material paths (`board-finish-command.ts`, `board-stock-selection.ts`, `front-stock.ts`): B77.

## What exists today (verified by the orchestrator at `30f06d7a`)

- `src/presentation/editor/kitchen-construction-fields.ts` (75 lines). `bindKitchenConstruction` makes one
  `sizeControlMarkup` row (number field plus slider) for each length parameter that has a field (`FIELDS`: plinth height,
  corner strip, front and worktop thickness, end panels…), keyed `data-construction="<key>"`. `syncKitchenConstruction`
  (called from `resize-fields.js:28`, `syncCabinetSizeLimits`) reads `parameterRange(d, key)` at `:63` for the ends, the
  `limitedBy` title and the disabled state. The slider's `preview` steps back by 0.1 until `setKitchenConstruction`
  takes a value. The root and model are kept per `dom` in a `WeakMap` (`mounted`). Called from `editor-runtime.ts:271`
  with `BindCabinetDimensionsPorts`.
- `src/presentation/editor/wardrobe-shelf-thickness.ts` (84 lines). `bindWardrobePanelThickness` makes three
  millimetre fields (the wardrobe's carcass in `#sliders`, the item's and the divider's shelf thickness in `#pop3`,
  `#pop4`). `limits(inspector, state)` at `:20` reads `parameterRange(state, 'carcassThickness' | 'shelfThickness')`.
  `commit` checks `validShelfThickness` and the range and reports "Enter a whole number from <min> to <max> mm (<entry>)";
  otherwise it calls `apply` and reports "That panel thickness does not fit the current layout" when `apply` returns
  false. "Apply to all panels" commits the field's value.
- `src/presentation/editor/editor-runtime.ts:229–235`. B69 left a `limitSaid` flag: `createMakeCommands`'s `report`
  toasts the studio's refusal and sets the flag, and the field's own `report` is dropped when the flag is set, so a
  refused thickness is said once.
- `tests/architecture/stamp-creators.test.ts:29` lists the line
  `presentation/editor/wardrobe-shelf-thickness.ts:const { min, max } = limits(inspector, createInitialDesign());` as
  `'check only'`. If you change that line, change the entry to the new line in the same commit.
- `src/presentation/editor/door-style-picker.ts`: `gapChoices(design, limits)` is B69's pattern for a list with a saved
  value outside it (the saved value is added, in order, and shown chosen). The reveal's buttons are a `door-hang-seg`
  segmented control (`appendDoorStyle`, `seg`).
- `src/domain/construction/parameter-limit.ts`: `ParameterLimit` (`range` with `min`, `max`, `step`, `limitedBy`; or
  `list` with `values`, `limitedBy`), `allows`, `limitValues`, `limitEnds`, `limitText`.
- `src/domain/catalog/parameter-limits-port.ts`: `ParameterLimits { studio, limitFor, refusal }`; `catalog.limits` in
  `editor-runtime.ts`.
- Kitchen fields are length parameters in centimetres, shown in the studio's length unit (`lengthWithUnit`,
  `syncResizeFields`); joinery shows millimetres. The wardrobe fields are board stock in whole millimetres
  (`data-fixed-unit`).
- No DOM library is installed for unit tests: test the choices as pure functions, and the DOM with Playwright.
- Playwright scripts that open the kitchen construction fields: `scripts/check-zero-separator.mjs`,
  `scripts/check-automatic-installation.mjs`, `scripts/check-installation-clearance.mjs`. Joinery's editor opens at
  `joinery.localhost:<port>` (`scripts/check-businesses.cjs`). In cloud sessions run Playwright with
  `/opt/node-tools/node_modules/playwright` (CLAUDE.md, Known gaps).

## Decisions

**1. One pure helper for what a field offers.** In `src/domain/construction/field-choices.ts` (new):

```ts
export type FieldChoices =
  | { readonly kind: 'range'; readonly min: number; readonly max: number; readonly title: string; readonly disabled: boolean }
  | { readonly kind: 'list'; readonly values: readonly number[]; readonly title: string; readonly disabled: boolean };
/** What a field offers on this piece for `limit`, with `saved` shown (D3). */
export function fieldChoices(limit: ParameterLimit, saved: number): FieldChoices;
```

- A range: its ends; `disabled` when `min > max`; `title` exactly as today ("No buildable thickness (<names>)",
  "Limited by <names>", or ""), names from `limitedBy`, each once, joined by ", " (today's text).
- A list: its values, plus `saved` in order when the list does not allow it (as `gapChoices`); `disabled` when the list
  is empty; the same `title`.
- A range does not widen to a saved value outside it: the number field shows the saved value and the slider sits at its
  nearest end. Widening would offer the refused values this task removes.
- `gapChoices` may use it; not required.

**2. The kitchen fields.** `bindKitchenConstruction` takes `limits: Pick<ParameterLimits, 'limitFor'>` in its ports (a
type of its own next to it, or `BindCabinetDimensionsPorts` intersected; `editor-runtime.ts:271` passes
`catalog.limits`) and keeps it in `mounted`, so `syncKitchenConstruction(dom, d)` keeps its signature.
`syncKitchenConstruction` reads `fieldChoices(limits.limitFor(key, d), param(d, key))`:
- `range`: today's number field and slider with those ends and title.
- `list`: the row's number field and slider are hidden and a `door-hang-seg` group of buttons shows in the row, one per
  value, labelled with `lengthWithUnit(value)`, the chosen one marked `on` and `aria-pressed="true"`. A click calls
  `sceneCommands.setKitchenConstruction(key, value)` and refreshes, as `commit` does. Rebuild the buttons only when the
  values change (as `syncDoorStyle` does), with one click handler on the group. No new control or CSS class.

**3. The wardrobe fields.** `bindWardrobePanelThickness` takes `limits: Pick<ParameterLimits, 'limitFor' | 'refusal'>`.
- `render` reads `fieldChoices(limits.limitFor(key, state), value)`; a `list` shows buttons in the row as in decision 2,
  labelled "<n> mm", each committing its value through the same `commit`; the number input stays (hidden) as the
  value "Apply to all panels" applies.
- `commit`: after `validShelfThickness`, ask `limits.refusal(key, state, value)`; when it refuses, `report` its message
  and do not call `apply`. Otherwise call `apply`, and report "That panel thickness does not fit the current layout"
  only when it returns false. For a value the piece cannot be built with, `refusal` gives B69's "Choose … here: anything
  else cannot be built with …", which replaces "Enter a whole number from <min> to <max> mm"; keep "Enter a whole
  number…" only for a value that is not a whole millimetre (`validShelfThickness`). Say the changed message in the PR.
- Remove `limitSaid` from `editor-runtime.ts`: the field asks first, so a refused thickness never reaches the command
  from the field, and the command's own `report` (toast) stays for its other callers.

**4. Nothing else reads the platform range for a field.** After this task `grep -rn "parameterRange(" src/presentation`
finds nothing.

## Work, in ordered commits

1. `field-choices.ts` and its tests.
2. The kitchen fields (decision 2) and `editor-runtime.ts`'s call.
3. The wardrobe fields and the `limitSaid` removal (decision 3), with the `stamp-creators` entry if the line changed.
4. The Playwright check (acceptance 3) and docs: `docs/business-studios.md` "Limits bind clients' edits" (the fields
   now show the limit; a list is buttons), and one line in `CLAUDE.md` "Where a change goes" only if a new place was
   made (`field-choices.ts`).

## Acceptance criteria

1. **The helper.** `tests/architecture/field-choices.test.ts`:
   - Joinery's limits (built from `tests/fixtures/businesses/joinery.json` in a test file of its own, as the other
     `*-joinery.test.ts` do): on a base unit `plinthHeight` gives `range` 10–16, `frontThickness` gives `range` 1.8–2.6;
     on a wardrobe `carcassThickness` gives `range` 19–22.
   - A profile built in the test with `frontThickness: { values: [1.8, 2.5], defaults: { kitchen: 1.8, wardrobe: 1.8 } }`
     (and an own 25 mm front material, as B69's list test has) gives `list` [1.8, 2.5] on a kitchen unit; with a saved
     2.0, `list` [1.8, 2.0, 2.5].
   - On the platform, for every field parameter and every new design of each kind, `fieldChoices` gives the same ends,
     title and disabled state as today's code (`parameterRange` with today's title text): a test walks them.
2. **The wardrobe field's words.** A test of `commit`'s decision without the DOM (export the decision as a pure function
   if needed): under joinery 18 mm on the carcass reports exactly "Atelier du Bois: Panel thickness is 19–22 mm here."
   once and does not call `apply`; 20 calls `apply`; 19.5 reports "Enter a whole number…".
3. **In the browser.** A step in `scripts/check-businesses.cjs` (joinery): add a base kitchen unit; the plinth field's
   `min`/`max` and its slider's show 10–16 cm in joinery's unit (100–160 mm), and the front thickness field 18–26 mm;
   on a wardrobe the carcass field shows 19–22. The public app: `scripts/check-zero-separator.mjs` and
   `scripts/check-automatic-installation.mjs` pass unchanged.
4. **The platform range is gone from the fields.** `grep -rn "parameterRange(" src/presentation` and
   `grep -rn "limitSaid" src` find nothing.

## Tests to run

- The new tests, `tests/architecture/parameters.test.ts`, `stamp-creators.test.ts`, the B69 limit tests
  (`business-parameter-limit*`), the kitchen field and make command tests you touch.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- The three Playwright scripts in acceptance 3 (each starts its own Vite server; run them one at a time).
- Not the full suite: CI runs it.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (commands and output lines).
- The wardrobe field's changed message, with an example before and after.
- Differences from the handoff, with reasons, and what was not verified.
