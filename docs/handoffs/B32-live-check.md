# B32 handoff: the live check reads the piece

## Context

D6 makes the live check the guarantee: the engine's evaluation as the design is drawn, the assembly gate and the drawing
release must block any piece that cannot be built under the business's settings, naming the cause. Traced at `b20d9e6b`,
three things break that:
- a piece whose saved setting lies outside what its method or hardware can build passes all three. For example, a
  `joinery` wardrobe on Sockel 120 legs (100–150 mm) at a 16 cm plinth. This is B85's known gap;
- the release does not read the gate's blockers: a drilling defect closes the gate, but the drawings are still issued;
- under any studio with a styled front, the release refuses every set with a false "cutting list" finding.

B32 fixes the three, then proves the live check per fixture with tests.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: D3, D5 and D6, then the B32 section, then B28's and B85's "As built".
3. `docs/engine.md`, `docs/buildability.md` and `docs/technical-drawings.md` (the manufacturing check and the release).
4. `docs/handoffs/B85-leg-height-range.md` (decision 3, `methodLimitsFor`) and `docs/handoffs/B28-base-methods.md`
   (method limits, `off`).
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B32-live-check`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B85 done"` prints one
  line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B32 runs beside B66 (Parallel pairs). When `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- **A sound piece stays sound.** The golden wardrobes, the welcome designs, every kitchen unit and preset, and Auto
  design from 60 to 300 cm keep no blocking finding (`buildability.test.ts`, `engine.test.ts`, `golden.test.ts`). Do
  not re-record anything.
- **Saved designs open as they are (D3).** Nothing is saved and nothing is changed on a piece. The new finding reports
  a value; it never moves it.
- **A business's own ranges are not buildability.** A value outside the business's own limit, but inside what the
  method and hardware build, is not a finding. Example: a joinery plinth of 9 cm on a plinth frame. The business's limit
  binds new edits (`refusal`); a saved design keeps its value (D3).
- **`off` is always buildable.** A 0 cm plinth is never reported (`isOff`).
- **Existing findings keep their ids and text.** Today's manufacturing, drilling and buildability findings keep them,
  and the profile check's message "16 cm cannot be built on Sockel 120 (10–15 cm; 0 for none)" stays word for word.

## What exists today (traced by the orchestrator at `b20d9e6b`, "Mark B85 done")

- **The evaluation.** `inspect(input)` (`src/domain/engine/inspect.ts:30`) runs `evaluate(buildModel(input))` over
  `RULE_PACKS` (`engine/rules/rule-packs.ts:13`): `manufacturing`, `drilling`, `buildability`, `engineering`. The
  editor calls it through `createEngineService().refresh` (`application/engine/engine-service.ts`).
- **`manufacturingPack`** (`engine/rules/manufacturing-pack.ts:43`) is `validateForManufacture(model.input)` mapped to
  engine findings. A critical finding becomes `blocking`, and its id is `manufacturing:` + the finding's id.
- **The gate.** `assemblyGate(evaluation, piece)` (`engine/assembly-gate.ts:27`) is open when no blocking finding is
  about the piece or about no piece.
- **The release.** `releaseDrawings(scene, …)` (`presentation/drawings/drawing-release.ts:45`) calls
  `validateForManufacture(input, drawing)` only. `drawing` holds the findings only paper shows. It never reads the
  drilling or buildability packs.
- **`validateForManufacture`** (`domain/drawings/manufacturing-validation.ts:184`) runs, in order:
  - its geometry, assembly and corner-joint findings;
  - `listFindings(pieces, cuttingList(pieces))`;
  - `drawing`;
  - `RULES` (`drawings/manufacturing-rules/index.ts:21`). A rule is one module in that folder and one line in `RULES`.
- **`listFindings`** (`manufacturing-validation.ts:160`) counts the model by `makePlacedPiece(p, pieces).boards` and
  `b.name` (`Door`). `cuttingList` (`drawings/cutting-list.ts:35`) lists by `makePlacedPiece(...).parts` and
  `part.name`. Since B20 (`4921ad96`), a styled front's part is named with its style (`Door, Shaker 65/6`), so the two
  disagree.
- **Method limits.**
  - `methodLimitsFor(design, {key, unit}, registry, variantOf)` (`construction/piece-methods.ts`) lists each method's
    own limit, then its hardware's height (B85).
  - `rangeForParameter` (`construction/parameter-limits.ts:82`) narrows the platform range by the entry's rule, those
    limits, and the hardware's board thickness.
  - The board thickness is already checked board by board by the `hardwareThickness` rule
    (`manufacturing-rules/hardware-thickness.ts`).
  - Nothing checks a piece's saved values against `methodLimitsFor`.
- **The profile check.** `parameterDefaultsBuildOnMethods` (`catalog/catalog-checks.ts:316`) builds the breach and its
  text inline: `allows(rangeOf(limit), value)`, then
  `${value} ${unit} cannot be built on ${label} (${ends}${none})`. `rangeOf` is at `catalog-checks.ts:359`.
- **Values.** `PARAMETERS`, `param(design, key)` (saved, else fallback) and `parameter(key)` come from
  `construction/parameters.ts:16`. `isOff` is in `parameter-limits.ts:108`. `parameters.ts` does not reach
  `manufacturing-validation.ts`, so the drawings may import it without a cycle (checked with the reach script).

**Baseline, measured at `b20d9e6b`** (one piece `W1` at the origin, `inspect`, `assemblyGate`, `validateForManufacture`):

| Case | Evaluation and gate | Release |
|---|---|---|
| joinery wardrobe 200 × 230, Sockel 120, plinth 12 | open | ready |
| joinery wardrobe at plinth 16, or 30 | **open** | **ready** |
| joinery kitchen base unit at plinth 16 | **open** | **ready** |
| public wardrobe (plinth frame) at plinth 3 | closed: `drilling:W1:5:clash:0` … (Plinth rail holes run into each other) | **ready** |
| minimal wardrobe 100 wide, one bay, hinged doors | blocked by `manufacturing:list:W1:Door` | **not ready: "The cutting list has 0 × Door for W1; the model has 2"** |
| kitchen-studio own B45 unit at 45 | open | ready |
| kitchen-studio own B45 widened to 100 | closed: `manufacturing:shelf-span:K1:5` ("K1 Shelf spans 954 mm") | not ready |

The bold cells are the defects B32 fixes.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **The list check counts Make's parts.** `listFindings` counts `makePlacedPiece(p, pieces)?.parts`: each
   `part.name`, with `part.boards.length` boards. The cutting list already reads the same thing, so both name a styled
   front `Door, Shaker 65/6`. This is one rule, read the same way on both sides, so no name is stripped or rebuilt.
   `drawing-release.test.ts`'s "a cutting list that misses or doubles a board is caught, part by part" keeps passing.

2. **One breach function, shared.** Move the profile check's inline breach into `construction/parameter-limits.ts`:

   ```ts
   export interface MethodLimitBreach {
     /** What sets the limit: a method's label (`Plinth frame`) or a hardware variant's name (`Sockel 120`). */
     readonly label: string;
     /** The value against the limit, as the profile check writes it: "16 cm cannot be built on Sockel 120 (10–15 cm; 0 for none)". */
     readonly text: string;
   }
   export function methodLimitBreach(
     design: ParameterDesign, parameter: Pick<ParameterDefinition, 'key' | 'unit' | 'off' | 'platform'>, value: number,
     registry?: MethodRegistry, variantOf?: VariantOf,
   ): MethodLimitBreach | undefined
   ```

   - It returns `undefined` when `isOff(parameter, value)`, or when every `methodLimitsFor` limit allows the value.
   - The test for allowing a value is today's: a range as it is, a list by its lowest and highest (`rangeOf`).
   - The text is today's, character for character. A list gives `limitText`, an open range gives `5 cm or more`, and
     `; 0 for none` is added when the parameter has an `off`.
   - Move `rangeOf` with it.
   - `parameterDefaultsBuildOnMethods` calls `methodLimitBreach` and keeps its path and message. No message is built in
     two places.

3. **A manufacturing rule for a piece's settings: `methodLimits`.**
   - **Where.** `drawings/manufacturing-rules/method-limits.ts`, added to `RULES` after `hardwareThickness`. It sits in
     `validateForManufacture`, so the evaluation (through `manufacturingPack`), the gate and the release all read it.
     That is one rule and three readers.
   - **What it checks.** For each placed piece that is not a fixture, and for each `PARAMETERS` entry that
     `appliesTo(design)`:
     - `value = param(design, key)`;
     - `breach = methodLimitBreach(design, parameter, value)`, which uses the default registry and `pieceVariant`, so
       the installed catalog's own leg is read.
   - **The finding.** Each breach is one critical finding:

     ```ts
     { id: `method-limit:${mark}:${key}`, severity: 'critical', area: 'assembly', marks: [mark],
       message: `${mark} ${parameter.label} ${breach.text}`,
       rule: 'A setting stays within what the piece\'s methods and hardware can build' }
     ```

     Example: "W1 Plinth height 16 cm cannot be built on Sockel 120 (10–15 cm; 0 for none)". The finding has no `limit`
     or `measured`: those are millimetres, and this value is in the parameter's own unit.
   - **Why only `methodLimitsFor`.**
     - The board-thickness limits are `hardwareThickness`'s, board by board, so they are not repeated.
     - The platform and business ranges are not buildability (D3, "What must not change").
     - So the rule reports exactly what a method or a piece of hardware cannot build. No new list of parameters and no
       branch on `plinthHeight`: the registry walks itself.
   - **The public app.**
     - A public wardrobe on a plinth frame below 5 cm gets this finding beside its drilling clash.
     - A sound public piece gets nothing: every default lies inside its method limits (prove it with the golden,
       welcome and buildability designs).

4. **The release fails closed on every blocker the gate holds.**
   - **The function.** Add `src/domain/engine/release-blockers.ts`:

     ```ts
     export function engineBlockers(input: DrawingInput, packs: readonly RulePack[] = RULE_PACKS.filter(p => p.key !== 'manufacturing')): ManufacturingFinding[]
     ```

     It returns the blocking findings of `evaluate(buildModel(input), packs)` as manufacturing findings:
     `{ id: f.id, severity: 'critical', area: 'assembly', marks: f.mark ? [f.mark] : [], message: f.title, rule: f.why }`.
   - **The packs.** `manufacturing` is left out because it *is* `validateForManufacture`. Any future pack is included by
     default, with no change here.
   - **The release.** `releaseDrawings` passes `[...drawing, ...engineBlockers(input)]` to `validateForManufacture`.
     The check sheet then lists drilling and buildability blockers as `BLOCKING`, and the set is NOT FOR MANUFACTURE.
   - **Why it is in the engine.** It lives in `domain/engine`, not in `domain/drawings`, because the engine already
     imports the drawings and the reverse would be a cycle.
   - **The public app.** Only a set that holds a piece the gate already refuses changes: it is no longer issued.
     `drawing-release.test.ts`'s sound set stays released. Run it.

5. **The live check is proved per fixture.** One catalog is installed per process, so there is one test file per fixture.
   - **A shared helper.** `tests/architecture/live-check-fixtures.ts`: `liveCheck(input, piece)` returns
     `{ blockers: string[] /* evaluation blocking ids about the piece */, gate: boolean, ready: boolean, release: string[] /* critical messages */ }`.
     It runs `inspect`, `assemblyGate`, and `releaseDrawings` on a scene built from the input. Every file asserts all
     three.
   - **`live-check.test.ts`** (the platform):
     - a public wardrobe at a 3 cm plinth is blocked by `manufacturing:method-limit:W1:plinthHeight` ("W1 Plinth height
       3 cm cannot be built on Plinth frame (5 cm or more; 0 for none)") and by its drilling clash, in the gate and in
       the release;
     - at 0 and at the default, it passes all three;
     - a kitchen run of three base units passes.
   - **`live-check-joinery.test.ts`:**
     - a 200 × 230 wardrobe on Sockel 120 at 16 cm is blocked by "W1 Plinth height 16 cm cannot be built on Sockel 120
       (10–15 cm; 0 for none)" in all three, and at 12 it passes all three;
     - a joinery kitchen base unit at 16 cm is blocked the same way;
     - a run of three joinery base units at 12 cm passes all three;
     - a joinery wardrobe with hinged doors passes the release, with no `list:` finding (joinery's styled fronts). Make's
       hardware list names its own hinge (the `hinges` default, `Atelier 110° · ADB-H110`) and its own leg (`Sockel 120 · SK120`).
       This covers B48's hardware.
   - **`live-check-kitchen-studio.test.ts`:**
     - the own unit `b:kitchen-studio:b45` at 45 cm passes all three;
     - the same unit at 100 cm is blocked by `manufacturing:shelf-span:K1:5` ("K1 Shelf spans 954 mm") in all three;
     - a run of B45, base and base passes.
   - **`live-check-minimal.test.ts`:**
     - a 100 cm wardrobe, one bay, hinged doors, passes all three. It was blocked by the false list finding;
     - at a 3 cm plinth it is blocked by the method limit, naming Plinth frame, in all three.

6. **Out of scope.** Certification at publish (B59). Badging the field in the editor (the finding's Show fix is enough).
   A Design-check fix that sets the value. Business-range findings (D3).

## Ordered commits

1. **The list check counts parts.** `manufacturing-validation.ts` `listFindings`. Add the minimal test's hinged-door
   case first (it fails before the fix) in `live-check-minimal.test.ts`. Its other cases come in commit 5.
2. **`methodLimitBreach`.** `parameter-limits.ts`, `catalog-checks.ts`. No message changes: `leg-height-range*.test.ts`
   and `base-methods*.test.ts` pass as they are.
3. **The `methodLimits` rule.** `manufacturing-rules/method-limits.ts`, `manufacturing-rules/index.ts`.
4. **The release reads the gate's blockers.** `engine/release-blockers.ts`, `presentation/drawings/drawing-release.ts`.
5. **Tests and docs.**
   - The four live-check test files and their helper.
   - `docs/engine.md` and `docs/technical-drawings.md`: the release fails closed on every blocker; the method-limit
     rule.
   - `docs/business-studios.md`: the live check under a studio.
   - The `CLAUDE.md` row "What blocks issuing drawings for manufacture": add `engine/release-blockers.ts` and the
     `methodLimits` rule.
   - The plan's B32 "As built". Also remove B85's known gap "nothing flags it in the editor" from
     `docs/business-studios.md` if it is repeated there.

## Acceptance criteria

- [ ] **Joinery.** The 200 × 230 wardrobe on Sockel 120:
  - at 16 cm: the evaluation has blocking `manufacturing:method-limit:W1:plinthHeight` titled "W1 Plinth height 16 cm
    cannot be built on Sockel 120 (10–15 cm; 0 for none)", the gate is closed with it, and the release is not ready
    and lists it as BLOCKING;
  - at 12 cm: all three pass.
  - A joinery base unit at 16 cm is blocked the same way.
  - A run of three base units at 12 cm passes.
  - A hinged-door wardrobe has no `list:` finding, and Make's hardware list names `Atelier 110° · ADB-H110` and `Sockel 120 · SK120`.
- [ ] **Kitchen-studio.** B45 at 45 passes. B45 at 100 is blocked by "K1 Shelf spans 954 mm" in all three. The run passes.
- [ ] **Minimal.** The 100 cm hinged-door wardrobe passes all three. At 3 cm it is blocked naming Plinth frame.
- [ ] **Platform.**
  - A wardrobe at 3 cm is blocked by the method limit and by its drilling clash in the release too: no drawing set is
    issued for a piece the gate refuses.
  - At 0 and at the default it passes.
  - `buildability.test.ts`, `engine.test.ts`, `golden.test.ts`, `drawing-release.test.ts` and `technical-drawings.test.ts`
    pass without re-recording.
- [ ] **One source.** The breach text exists once (`methodLimitBreach`). `catalog-checks.ts` no longer builds it. No
  comparison with `'plinthHeight'`, `'leg'` or `'legs'` in `method-limits.ts` or `release-blockers.ts` (extend B85's
  grep test).
- [ ] **Layers.** `npm run check:boundaries` passes. `release-blockers.ts` is domain and imports no presentation.

## Tests to run

`node --import tsx --test` on:
- the new `live-check*.test.ts` files;
- `buildability.test.ts`, `engine.test.ts`, `golden.test.ts`;
- `drawing-release.test.ts`, `technical-drawings.test.ts`, `manufacturing-rules.test.ts`, `manufacturing-validation.test.ts`;
- `leg-height-range*.test.ts`, `base-methods*.test.ts`, `business-parameter-limits*.test.ts`;
- `configurability.test.ts`.

Then `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`. Do not
run the whole suite: CI does.

In the PR: each criterion with its evidence (numbers, test names), the differences from this handoff with reasons, and
what you did not verify.
