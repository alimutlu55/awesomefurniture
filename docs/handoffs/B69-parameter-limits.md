# B69 handoff: setting limits are a range or a list, and they bind clients' edits

## Context

A business limits a setting (plinth height, front thickness, the reveal round a door) in its profile. Today that limit
can only be a range, and only the stamp of a new piece reads it: the commands that change a setting read the platform's
range, so under joinery a client sets a 20 cm plinth against the business's 10–16 cm. This task lets a limit be a range
**or a list of allowed values** (the owner: "sometimes it can be ranges sometimes it can be selections like 18mm, 25mm"),
resolves it in one place, and makes every command, the stamp, the spec and the agent guide keep to it.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D3 saved designs, D4 stocks, D13), "Rules for every task", and the
   sections B69, B76, B77.
3. `docs/adding-a-parameter.md` and `docs/business-studios.md` (parameters and the profile).
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B69-parameter-limits`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor 1b843158 HEAD` succeeds (`1b843158` is "Mark B63 done").
- No other task runs beside this one.

## What must not change

- The public app: the golden tests, the baseline hashes, B07's range table (`parameter-limits` tests), every command's
  answer for the platform. With no business choice, `limitFor` is the same range `parameterRange` gives today, so every
  reader you switch must behave exactly as before for the platform.
- Saved designs (D3): a value saved before the limit, or outside it, opens and stays. Only an edit must land inside.
- Today's messages for a value the piece cannot be built with (the hardware's limits: "Choose 1.6–2.8 cm here: anything
  else cannot be built with …", "No buildable value with …"). Only a value the piece could take but the business does
  not allow gets the new message.
- The editor's number fields (B76) and the material paths (`board-finish-command.ts`, `board-stock-selection.ts`,
  `front-stock.ts`: B77). Leave them reading the platform's range.

## What exists today (verified by the orchestrator at `1b843158`)

The profile and the resolver:
- `ParameterChoice { min?, max?, defaults? }` — `src/domain/catalog/business-profile.ts:25-29`.
- `checkParameterChoice(parameter, choice, kinds)` — `business-profile.ts:64-103`: checks `min`/`max` with
  `checkField(numberField(parameter), …)` (platform range and step, `field-descriptors.ts:86-97`), each default inside
  the business range, and that a kind whose new piece starts outside the range has a default.
- `checkParameterPairs` (`atMost`, B50) — `catalog/parameters-section.ts:24-45`, reads `choice.min` and `partner.max`.
- `checkEach` — `parameters-section.ts:53-80`: `unexpectedKeys(choice, ['min', 'max', 'defaults'])`, then
  `checkParameterChoice`, then for a board parameter each default against `rangeForParameter` with the hardware named.
- The codec: `parameterChoiceSchema` — `src/infrastructure/serialization/business-profile-codec.ts:44-50`, a
  `z.strictObject` of `min`, `max`, `defaults`; its `superRefine` calls the domain checks (`:92-93`).
- `ResolvedParameter { key, parameter, range, rangeFor(design), defaultFor(kind) }` — `parameters-section.ts:9-16`;
  `resolveParameters` — `:82-111`. `rangeFor` intersects the business range with `rangeForParameter(parameter,
  design)` (`construction/parameter-limits.ts:68-82`: the platform, the entry's `range` rule, the hardware;
  `LimitedParameterRange { min, max, limitedBy? }`, `:17-19`). `.range` is read nowhere outside this file.
- `defineParameter` wraps a board parameter's `assign` in the platform-and-hardware check
  (`construction/parameter-registry.ts:30-37`): an `assign` never sees the business's limit.

The readers:
- The stamp: `catalog/stamp.ts:83` (carcass slot), `:113` (drawer slot), `:163` (every default) read `rangeFor`.
- `createKitchenConstructionCommands(getScene, checkpoint, report, catalog: CatalogPort)` —
  `application/commands/kitchen-construction.ts:25-46`: `parameterRange(next.state, key)` at `:32`, with today's two
  messages at `:35-41`.
- `createMakeCommands(getScene, checkpoint)` — `application/commands/make-commands.ts:15`: the carcass `assign` (`:33`),
  `parameterRange(state, 'shelfThickness')` (`:36`), the shelf and drawer `assign` (`:67`, `:72`), and `:76`. It reads
  `activeCatalog()` for materials (`:16`; B70 removes that, leave it). Its only caller is
  `presentation/editor/editor-runtime.ts:229`.
- `frontRevealChoices(design)` — `domain/construction/front-reveal-choices.ts:8-9`: the platform's range by its step.
  Read by `setFrontReveal` (`application/commands/front-commands.ts:99-101`) and `syncDoorStyle(root, design)`
  (`presentation/editor/door-style-picker.ts:51-66`, called from `decor-picker.ts:99`).
- The spec: `frontsProblems` checks a reveal against the platform's steps (`domain/wardrobe/front-styles.ts:197`); a
  saved design goes through it too, so it stays the platform's check. `buildFromSpec` and `specOffer(catalog)` —
  `application/spec/build-from-spec.ts:44-56`, `:156`, `:160`.
- The agent guide: `agentGuide({ priceEstimates, known })` — `src/app/agent-api.ts:81`; the reveal line at `:157`
  lists `frontRevealSteps(parameter('frontReveal').platform)`; its caller at `:223` passes `knownItems(activeCatalog())`.

The ports:
- `CatalogPort { offered, known }` and `catalogPort(catalog: CatalogForPort)` — `domain/catalog/catalog-port.ts:9-31`;
  `CatalogForPort` holds only `collections`. Built in `app/audience.ts:19` (`activeCatalog()`), `app/main.ts:16`
  (`platformCatalog()`) and `build-from-spec.ts:51`.
- `DesignCommandOptions { fittings?, items }` — `application/commands/design-commands.ts:24-31`; callers:
  `scene-commands.ts:48,57`, `cabinet-piece-commands.ts:97,173`, `paint-commands.ts:80`, `ceiling-commands.ts:56`,
  `build-from-spec.ts:156,160`, `editor-runtime.ts:140`.
- The studio's name: `studioOf(catalog).name` — `catalog/platform-catalog.ts:16-20` ("FurniDraw" on the platform,
  "Atelier du Bois" under joinery).

The fixtures, at the base:
- joinery: `plinthHeight { min 10, max 16 }`, `frontThickness { min 1.8, max 2.6 }` (cm), `carcassThickness
  { min 19, max 22 }` (mm), `frontReveal { min 2, max 4 }`; studio "Atelier du Bois", `lengthUnit: 'mm'`.
- Baseline (orchestrator's probe): on a raw base unit the platform's plinth range is 0–22 cm and front thickness
  1.6–2.8 cm; joinery's are 10–16 and 1.8–2.6.
- The platform's offered materials come in these stocks (mm): carcass 18; fronts 6, 18; drawers 18, 19; backing 6.
  So a listed front thickness of 2.5 cm needs an own 25 mm front material in the test's profile.

## Decisions

**1. The limit.** In `src/domain/construction/parameter-limit.ts` (new, a leaf: it imports only types):
```ts
export type ParameterLimit =
  | { readonly kind: 'range'; readonly min: number; readonly max: number; readonly step: number;
      readonly limitedBy?: { readonly min?: string; readonly max?: string } }
  | { readonly kind: 'list'; readonly values: readonly number[];
      readonly limitedBy?: { readonly min?: string; readonly max?: string } };
/** Whether `value` is inside the limit (1e-9 tolerance, the commands' own). */
export function allows(limit: ParameterLimit, value: number): boolean;
/** Every value a client may pick: a list's values, or a range's steps from its minimum (the reveal's 2, 3, 4). */
export function limitValues(limit: ParameterLimit): number[];
/** "10–16 cm", "1.8 or 2.5 cm", "19, 22 or 25 mm". */
export function limitText(limit: ParameterLimit, unit: string): string;
```
An empty range (`min > max`) or an empty list means nothing can be built. `limitedBy` names hardware, as today.

**2. The profile.** `ParameterChoice` gains `values?: readonly number[]`. `checkParameterChoice` is the one check, used by
the profile section and the codec:
- `values` beside `min` or `max`: problem at `values`, "a limit is a range (min, max) or a list (values), not both".
- `values` on a parameter with `readAtCreation`: "a value read at creation takes a range".
- `values` empty: "needs at least one value". Each value goes through `checkField(field, value, …, \`values[${i}]\`)`
  (platform range and step). Not rising, or repeated: problem at `values[i]`, "must be above the value before it".
- A default not among the values: "must be one of the listed values". The "needs a default" rule treats a list like a
  range: a new piece's value not among the values needs a default.
- `checkParameterPairs` takes a list's first value as its minimum and its last as its maximum.
- `checkEach`: `unexpectedKeys` allows `values`; the hardware check of each default is unchanged.
- The codec's `parameterChoiceSchema` adds `values: z.array(z.number()).optional()`; no rule in the codec.

**3. The resolver.** `ResolvedParameter` replaces `range` and `rangeFor` with:
```ts
/** The business's choice within the platform, before a piece is chosen. */
readonly limit: ParameterLimit;
/** On this piece: the business's choice within `rangeForParameter` (the entry's rule, the hardware). */
limitFor(design: ParameterDesign): ParameterLimit;
```
A range intersects as `rangeFor` does today (same `limitedBy` rule); `step` is the platform's. A list keeps the values
inside `rangeForParameter(parameter, design)`; `limitedBy` names the hardware at an end that removed a value. With no
choice, `limit` is the platform range and `limitFor` equals `rangeForParameter` plus `kind` and `step`.

**4. The port.** In `src/domain/catalog/parameter-limits-port.ts` (new):
```ts
export type LimitRefusal = {
  readonly reason: 'nothing-buildable' | 'cannot-be-built' | 'not-offered';
  readonly limitedBy?: string;
  readonly message: string;
};
export interface ParameterLimits {
  readonly studio: string;
  limitFor(key: string, design: ParameterDesign): ParameterLimit;
  /** Why `value` may not be set on this piece, or undefined when it may. */
  refusal(key: string, design: ParameterDesign, value: number): LimitRefusal | undefined;
}
export function parameterLimits(catalog: { readonly parameters: ResolvedParameters; readonly studio?: StudioSettings | undefined }): ParameterLimits;
```
`refusal` first checks the piece (`rangeForParameter`): empty → `nothing-buildable`, "No buildable value with A and B.";
outside → `cannot-be-built`, "Choose <limitText of limitFor> here: anything else cannot be built with A." (or ending
"cannot be built." with no hardware). These are today's kitchen texts, moved here. Then the business: not allowed →
`not-offered`, "<studio>: <label> is <limitText of limitFor> here." (e.g. "Atelier du Bois: Plinth height is 10–16 cm
here."). Values and units are the parameter's own (cm or mm), as today's messages are; the studio's length unit in
messages comes with B76's fields.

`CatalogPort` gains `readonly limits: ParameterLimits`; `CatalogForPort` gains `parameters` and `studio?`; `catalogPort`
builds `limits` with `parameterLimits(catalog)`. Every place that builds a `CatalogPort` stub in tests builds it with
`catalogPort(...)` instead, or adds `limits`.

**5. The commands.** Each checks `refusal` before it assigns, reports the message (where it has a `report`) and returns
false:
- `setKitchenConstruction`: `catalog.limits.refusal(key, next.state, requested)` replaces `:32-42`. Keep the plinth's
  own ending ("… while the unit stays a height it is made in.") for `cannot-be-built` on `plinthHeight` with no
  `limitedBy`, as today.
- `createMakeCommands(getScene, { checkpoint, limits, report })`: `carcassThickness` before `:33`, `shelfThickness` at
  `:36` and before `:67` and `:76`, `drawerThickness` before `:72`. `editor-runtime.ts:229` passes the editor's catalog
  port's `limits` and `shell.toast`.
- `DesignCommandOptions.limits: ParameterLimits`, required. `frontRevealChoices(design, limit)` takes
  `limits.limitFor('frontReveal', design)` and returns `limitValues(limit)`; `setFrontReveal` reports the refusal's
  message. Every caller of `createDesignCommands` passes `limits` (from its `CatalogPort`, or the spec's offer).
- `syncDoorStyle(root, design, limits)`: the buttons are `frontRevealChoices`; a saved reveal not among them is added
  as one more button, in order, shown chosen. `decor-picker.ts` passes its catalog port's `limits`.

**6. The stamp.** `stamp.ts:83,113,163` read `limitFor(design)` and `allows(...)`; nothing else changes. A default is
already among a list's values (decision 2), so a list stamps its default.

**7. The spec and the agent guide.** `SpecOffer` gains `limits` (from `specOffer(catalog)`), and `buildFromSpec`
passes it to `createDesignCommands`. Before it builds a wardrobe, it refuses a `fronts.reveal` the business does not
allow on that piece: path `wardrobes[<i>].fronts.reveal`, the refusal's message. `frontsProblems` keeps the platform's
check. `agentGuide` takes `limits` and lists `limitValues` of the business's `frontReveal` limit (`limits.limitFor` on
a new wardrobe, `FURNITURE`'s first design); `:223` passes `parameterLimits(activeCatalog())` (`src/app` may read the
active catalog).

**8. D4: a listed stock is a real stock.** A new catalog check in `catalog-checks.ts`, added to `CATALOG_CHECKS`:
`listedStocksAreOffered`. For each parameter with `stock` (its role) and a `values` choice, each value in mm
(`toMillimetres`) must be the `thicknessMm` of an offered material whose `allowedZones` hold the role's zone. The zones,
one map next to `BOARD_STOCK_ROLES` (`make/make-construction.ts:14`): carcass → `carcass`, shelf → `carcass`, drawer →
`drawers`, back → `backing`, front → `fronts` (the zones `board-stock-selection.ts` already passes to
`resolveBoardStock`). Path `parameters.<key>.values[<i>]`, message "<mm> mm is not a stock any offered material comes in
for <zone>". A range is not checked (stocks are chosen at read time; known gap).

## Work, in ordered commits

1. `parameter-limit.ts`, the profile's `values` and its checks (decision 2), the codec. Tests for every refusal path.
2. The resolver (decision 3), the stamp (decision 6). The goldens and `parameter-limits` tests stay green.
3. The port (decision 4) and `CatalogPort.limits`; test stubs move to `catalogPort(...)`.
4. The commands and the door-style picker (decision 5).
5. The spec and the agent guide (decision 7).
6. The D4 check (decision 8).
7. Docs: `docs/business-studios.md` (a limit is a range or a list; where it is read), `docs/adding-a-parameter.md`
   (a new command asks `ParameterLimits.refusal`), `CLAUDE.md` "Where a change goes" (one line), and the B69 "As built"
   note is the orchestrator's.

## Acceptance criteria

1. **Joinery, range.** A test that installs joinery (its own file: `business-parameter-limits-joinery.test.ts`):
   - `setKitchenConstruction('plinthHeight', 20)` on a base unit returns false and reports "Atelier du Bois: Plinth
     height is 10–16 cm here."; `14` is taken.
   - `frontThickness` 2.8 and 1.6 are refused with the studio's message; 2.9 keeps today's "cannot be built" message.
   - `setPanelThickness` on a wardrobe refuses an 18 mm carcass (joinery's 19–22) with the studio's message.
   - `setFrontReveal(5)` is refused, `setFrontReveal(3)` taken.
2. **A list.** A test with a profile built in the test (its own file) holding `frontThickness: { values: [1.8, 2.5],
   defaults: { wardrobe: 1.8, kitchen: 1.8 } }`, an own 25 mm front material, and `frontReveal: { values: [2, 4] }`:
   - `limitFor('frontThickness', baseUnit)` is `{ kind: 'list', values: [1.8, 2.5] }`; 2.2 is refused with "…: Front
     thickness is 1.8 or 2.5 cm here."; 2.5 is taken.
   - A saved kitchen unit at 2.0 cm opens with 2.0 and keeps it through save and reload.
   - `syncDoorStyle` on a wardrobe with a saved 3 mm reveal shows 2, 3, 4 with 3 chosen; with no saved reveal, 2 and 4.
   - `buildFromSpec` with `"fronts": { "reveal": 3 }` fails at `wardrobes[0].fronts.reveal` with the studio's message;
     `4` builds.
   - The agent guide lists "2, 4 mm".
3. **The profile check** refuses, each at its path: `values: [1.85]` on `frontThickness` (off the 0.1 step),
   `values: [5.5]` (outside the platform's 0.4–5), `values: [2.5, 1.8]`, `values: [1.8, 1.8]`, `{ min: 1.8, values: [1.8] }`,
   `values: []`, `defaults: { kitchen: 2.0 }` with `values: [1.8, 2.5]`, `values` on a `readAtCreation` parameter, and
   (catalog check) `carcassThickness: { values: [18, 25] }` with no 25 mm carcass material:
   `parameters.carcassThickness.values[1]`.
4. **The public app is unchanged.** The golden tests, `editor-baseline.json`, the B07 range table, and every command
   test pass unchanged. On the platform `limitFor(key, design)` equals `parameterRange(design, key)` (plus `kind` and
   `step`) for every parameter and every new design of every kind: a test walks them.
5. **The port is the only path.** `grep -rn "parameterRange(" src/application src/domain/catalog` finds nothing;
   `rangeFor(` and `.range` of a resolved parameter are gone. (The editor fields and the material paths still read it:
   B76, B77.)

## Tests to run

- `tests/architecture/parameters.test.ts`, the profile codec tests (`business-profile*.test.ts`), the catalog check
  tests, the joinery and kitchen-studio fixture tests, `golden.test.ts`, the B07 range table tests, the front command
  and door-style picker tests, the spec tests (`build-from-spec*`, `design-spec*`), the agent API tests, plus the new
  ones.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- The reach script (`docs/handoffs/ORCHESTRATOR.md` has it): `src/app/worker.ts` must not reach
  `src/domain/catalog/active-catalog.ts`.
- Not the full suite: CI runs it.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (commands and output lines).
- Every caller you changed to pass `limits`, by file.
- Differences from the handoff, with reasons, and what was not verified.
