# B28 handoff: base methods, plinth and legs

## Context

A wardrobe or storage piece stands on a plinth frame (two rails and bearers under its base). A kitchen floor unit stands
on four adjustable legs, with one plinth board along its run, clipped to the legs. Today that difference is a branch on
`isKitchen` in about six files, so a business cannot put its wardrobes on legs. B28 makes it the platform's first method
family, `base`, with two methods: `plinth` (the frame) and `legs` (adjustable legs with a clip-on plinth board). Each
method brings its own boards, fittings, parameters, limits, hardware and 3D model through the B26 kit, with no branch on
a method. A plinth frame can no longer be set lower than it can be built (5 cm, with 0 still meaning no plinth).

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/adding-a-construction-method.md` (the kit you complete), `docs/adding-a-parameter.md`, `docs/adding-hardware.md`.
3. `docs/multi-tenant-tasks.md`: the sections B11 (with "What that broke"), B26 (with its "As built"), B48, B28, then
   B85, B32 and B58, which build on it.
4. `docs/handoffs/B26-method-registry-kit.md` (the kit's design) and `docs/handoffs/B48-hardware-types.md` (the leg's
   collection and `pieceVariant`).
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B28-base-methods`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B48 done"` prints one
  line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B28 runs alone. If `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- **The public app.** Wardrobes and storage pieces default to `plinth` and kitchen units to `legs`, so every platform
  design builds the same boards (cutting list, shop sheets), the same Make fittings and buy lines, the same hardware list
  and the same assembly steps. One intended change only: the 3D view now draws a kitchen floor unit's legs (behind its
  run's plinth; Make's 3D already draws them). Say so in the PR with a screenshot.
- **Saved designs.** A design saved before B28 has no `construction.methods.base` and reads its kind's default.
  `serializeProject` of a platform design is byte-identical: nothing is written unless a business stamped a method.
- A plinth already saved below 5 cm on a wardrobe opens as it is (D3); only new values are refused.
- Golden tests, baseline hashes (`wardrobe-planner.js`, `editor.html`, `editor.css`), buildability, assembly-plan, Make,
  B07's thickness range table and the kitchen plinth field's range (0–30 cm, narrowed by the unit's heights).
- The kitchen run's plinth (`kitchen-runs.ts`, `kitchen-run-renderer.ts`, the cutting list's run plinth) is the run's,
  as today.

## What exists today (traced by the orchestrator at `c858f89d`, "Mark B48 done")

The kit (B26):
- `construction/method-registry.ts`: `defineMethodFamily({ key, label, appliesTo(module), default })`,
  `defineMethod({ family, key, label, picture?, model3d, parameters?, hardware?, limits? })`, `methodRegistry`,
  `familyDefault`. A method has no `appliesTo`; a family's `appliesTo` takes the furniture module, not the piece.
- `construction/methods.ts:6`: `METHODS = methodRegistry([], [])`, empty.
- `construction/piece-methods.ts`: `pieceMethods(design)` (saved, else the family default for the kind; families whose
  `appliesTo(module)` is false are left out), `withMethod`, `withEachMethod`, `methodHardware`, `methodLimits` (exposed,
  wired into nothing).
- `construction/method-parameters.ts`: `gateByMethods`. A parameter a method declares applies only while that method is
  the piece's.
- `construction/methods-section.ts`: the profile's `methods` section (`allow`, `defaults` per kind), `stampMethods`
  (called first in `catalog/stamp-defaults.ts:139`).
- `construction/method-certify.ts:31-44`: `certifyMethod` / `certifyFamily` build each design with the method and
  run `verifyPiece`. Line 36 filters designs by the family's `appliesTo`.
- `presentation/viewport/method-models.ts`: `METHOD_MODELS = {}` and `renderPieceMethods(design, group)`, called once at
  `viewport/cabinet-layout-renderer.js:139`. `MethodModelContext` is `{ design, method }` only.
- `tests/architecture/method-walk.ts` (`walkMethodFamily`), `methods.test.ts`, `method-models.test.ts`.

Where the base is decided today (every place is an `isKitchen` or `kitchenUnit(...).plinth` branch):
- `wardrobe/plinth-values.ts`: `DEFAULT_PLINTH_CM` (8, from the leg's `bottomGap`), `DEFAULT_PLINTH_SETBACK_CM` (6),
  `hasPlinth` (every floor-standing piece), `hasPlinthSetback` (`isKitchen(d) && hasPlinth(d)`), `plinthOf`,
  `plinthSetbackOf`.
- `kitchen/kitchen-parameters.ts:36-78`: `PLINTH_HEIGHT` (platform 0–30 cm, `range` keeps the piece a height it is made
  in, `appliesTo: hasPlinth`) and `PLINTH_SETBACK` (0–15 cm, at most half the depth, `appliesTo: hasPlinthSetback`).
- `drawings/cabinet-boards.ts:131-176`: `sidesFrom` is the plinth on a kitchen floor unit and 0 otherwise (line 134). The
  frame (`Plinth rail` front and rear, `Plinth bearer`s, set back 4 cm, or behind the track grooves with custom stock) is
  built when `!kitchen && lift > 0` (lines 165-176).
- `make/make-hardware.ts:341-347`: four legs, 5 cm in from each corner (`LEG_ENTRY.rules.edgeInsetMm`), under the base,
  when `unit?.plinth && plinthOf(design) > 0`; size `String(plinthOf * 10)`. No plinth clip is set out anywhere.
- `hardware/piece-hardware.ts:86`: `LEG_ENTRY` and `PLINTH_CLIP_ENTRY` join a kitchen floor unit's hardware for the
  limits when its plinth is above 0.
- `hardware/legs-brackets-hardware.ts`: `LEG_ENTRY` (alternatives, `legs` collection, own products since B48),
  `PLINTH_CLIP_ENTRY` (parts, mounts on `plinth`).
- `make/make-joints.ts:37`: `FittingKind` has `leg`, not `plinthClip`. `make/make-fixing.ts:48` places a leg;
  `presentation/make/make-fittings-3d.ts:101` draws one with `cabinetLegMesh`; `drawings/hardware-list.ts:116` names it.
- `viewport/frame-geometry.ts:40-71`: `renderCabinetFrame(..., { sidesFrom, plinth, base })` draws the `plinth`-stock
  boards when `plinth` is true, or a block `w - 2·stock × lift × d - 6` for a piece with a shaped back.
  `cabinet-layout-renderer.js:135-138` passes `{ sidesFrom: plinth, plinth: false }` for a kitchen unit.
- `kitchen/kitchen-runs.ts:111` and `viewport/kitchen-run-renderer.ts`: one plinth board per run of floor units, set back
  by `plinthSetbackOf`; `drawings/cutting-list.ts:15` `plinthBoardThickness` and `:71` its cutting-list line.
- The limits: `construction/parameter-limits.ts:68-82` `rangeForParameter` (platform ∩ the entry's `range` ∩ hardware
  board-thickness limits, naming the hardware in `limitedBy`); `catalog/parameter-limits-port.ts:52-80` `refusal` (the
  piece first, then the business's limit); `catalog/parameters-section.ts:66-84` checks a business's thickness defaults
  against the new piece of the kind.
- The editor's only plinth field is the kitchen Size panel's (`editor/kitchen-construction-fields.ts`, hidden for any
  other piece; command `kitchen-construction.ts:35`). Wardrobes take their plinth from the business's default.
- `tests/fixtures/businesses/joinery.json`: `plinthHeight { min 10, max 16, defaults { wardrobe 12, kitchen 12 } }`, own
  leg `sockel-120` (Sockel 120, SK120, 18–22 mm), `legs.defaults.pieces.kitchen = b:joinery:sockel-120`, no `methods`.

Measured at `c858f89d` (`plinthHeight` assigned, then `verifyPiece(makePiece(...))`, in all three joint systems, both
backs, 18 and 25 mm carcass): the frame fails at 4.7 cm and below (bores break out of the rails and bearers, or run into
each other) and builds at 4.8 cm and above, for the wardrobe (hinged and sliding), chest, sideboard and TV unit. 0 builds
(no frame).

## Decisions (decided by the orchestrator, 2026-12-11)

### 1. The `base` family and its two methods

`src/domain/construction/base-methods.ts` (it imports only `method-registry.ts`, `wardrobe/plinth-values.ts` and types;
listed in `methods.ts` and in `REGISTRY_FILES`). `plinth-values.ts` will import `piece-methods.ts` (section 3), which
makes an import cycle through `methods.ts`: it is safe only while nothing in those modules calls another at load time
(the predicates run when called). If a load-order error appears, have `methods.ts` pass the predicates in instead:

```ts
export const BASE = defineMethodFamily({
  key: 'base', label: 'Base',
  appliesTo: () => true,        // every kind has floor-standing pieces; `builds` leaves out a wall unit or a fixture
  builds: design => hasPlinth(design) && plinthOf(design) > 0,
  default: { wardrobe: 'plinth', kitchen: 'legs' },
});
export const BASE_METHODS = [
  defineMethod({ family: 'base', key: 'plinth', label: 'Plinth frame', model3d: 'plinth-frame', parts: 'plinth-frame',
    appliesTo: module => !module.sharedPlinth,
    limits: { plinthHeight: { kind: 'range', min: PLINTH_FRAME_MIN_CM, max: Infinity, step: .1 } } }),
  defineMethod({ family: 'base', key: 'legs', label: 'Adjustable legs', model3d: 'legs', parts: 'legs',
    parameters: ['plinthSetback'], hardware: ['leg', 'plinthClip'] }),
];
```

- `plinthHeight` stays one parameter for both (D10: same key, same saved field). The leg's height is the plinth height;
  an own leg's height range is **B85**.
- `PLINTH_FRAME_MIN_CM = 5`: the lowest frame that builds, measured above (4.8 cm), rounded up to a whole centimetre. It
  is the method's own number: classify it in `scripts/fixed-constants.json` as fixed with that reason.
- `plinthSetback` becomes the legs method's parameter. Its `appliesTo` becomes `hasPlinth` (any floor-standing piece);
  `gateByMethods` makes it apply only on legs. A kitchen floor unit (legs) keeps it; a wardrobe on a frame keeps none,
  as today; a wardrobe on legs gets 6 cm.
- Keys are permanent (D10). Method labels are what the person and the business read.

### 2. The kit gains three general fields (each for every later family)

In `method-registry.ts`, documented in `adding-a-construction-method.md`:
- **`MethodFamily.builds?: (design) => boolean`**: whether the piece builds the family's part now (a wall unit, a
  fixture or a piece on a 0 cm plinth has no base). Default: always. `pieceMethods` still gives the method (its limits
  and parameters apply while the piece could set them), but `methodHardware`, `renderPieceMethods` and the parts step
  (below) leave out a family the piece does not build.
- **`Method.appliesTo?: (module) => boolean`**: the kinds the method can build. Default: every kind the family applies
  to. A frame under a kitchen unit is not offered: the run's plinth board is the kitchen's. `pieceMethods` reads a saved
  method that does not apply to the kind as the default; `methodRegistry` refuses a family default (per kind) that does
  not apply to that kind; `checkMethods` refuses `defaults.<kind>` with a method that does not apply
  (`defaults.kitchen: plinth does not apply to Kitchen cabinets`); `withEachMethod`, `certifyMethod` and the walk skip
  the kinds a method does not apply to.
- **`Method.parts?: string`**: the key of its builder in `METHOD_PARTS`, the domain twin of `METHOD_MODELS`, in
  `src/domain/make/method-parts.ts`. A builder adds what the method builds to a piece; the board and Make code call it
  once and never branch on a method:

```ts
export interface MethodParts {
  /** Where the sides start: the floor (a frame stands between them) or the plinth (legs stand under the base). */
  sidesFrom(design): number;
  /** Boards added to the piece (`cabinetBoards`): the frame's rails and bearers, the legs' own plinth board. */
  boards(context: BaseBoardContext): MountedBoard[];
  /** Fittings set out by Make (`make-hardware.ts`): legs and their clips. */
  fittings(context: BaseFittingContext): Fitting[];
}
export const METHOD_PARTS: Readonly<Record<string, MethodParts>>;
/** The piece's sides start (the most any built method asks), its method boards and fittings, in family order. */
export function pieceSidesFrom(design): number;
export function pieceMethodBoards(context): MountedBoard[];
export function pieceMethodFittings(context): Fitting[];
```

`FurnitureModule.sharedPlinth: boolean` (new, generic): its floor units stand in runs that share one plinth board
(kitchen `true`, wardrobe `false`). Fill it in both modules.

### 3. The parts, moved, not rewritten

- **`plinth-frame`**: `sidesFrom` 0; `boards` is today's frame code from `cabinet-boards.ts:165-176`, moved as it is
  (the 4 cm setback, the track-groove case, the bearers under split rails). `fittings`: none (the frame is joined by the
  piece's joints, as today).
- **`legs`**: `sidesFrom` = `plinthOf(design)` (today's kitchen rule, now for any piece on legs).
  - `fittings`: legs in a front and a rear row, `LEG_ENTRY.rules.edgeInsetMm` (50 mm) in from the front and the back, at
    each end (50 mm in from each side) and under each partition's centre line, screwed under the base (`boards:
    [base]`), size `String(plinthOf * 10)`, `withPieceItem` as today. A kitchen unit has one bay, so it keeps its four
    legs exactly. Then one `plinthClip` per front leg on the piece's own plinth board, where the piece has one.
  - `boards`: a piece whose kind does not share its plinth (`!sharedPlinth`) gets one `Plinth board` (stock `plinth`,
    role `plinth`): the full width `w`, from the floor to the base (`0..plinthOf`), its front face `plinthSetbackOf`
    behind the front, as thick as `plinthBoardThickness(design)` (`cutting-list.ts:15`, the run plinth's rule, shared).
    A kitchen unit gets none: its run's board is drawn and listed by the run, as today.
  - A new `FittingKind` `plinthClip`, wired wherever `leg` is (`make-fixing.ts`, `make-assembly.ts` (stage `plinth`),
    `make-fittings-3d.ts` with `buildEntryPrimitivesGroup(PLINTH_CLIP_ENTRY)`, `hardware-list.ts` names from
    `PLINTH_CLIP_ENTRY.display.listLine`). Known gap: a kitchen run's clips stay out of a unit's Make, as its plinth board
    does.
- `cabinet-boards.ts` replaces line 134's `sidesFrom` with `pieceSidesFrom(design)` and lines 165-176 with
  `pieceMethodBoards(...)`. `make-hardware.ts:341-347` becomes `pieceMethodFittings(...)`. `plinth-values.ts`:
  `hasPlinthSetback(d)` becomes "a method of the piece declares `plinthSetback`" (`methodDeclares(design, key)` in
  `piece-methods.ts`, which reads `METHODS` only, never the parameter registry). A kitchen run asks a new
  `sharesRunPlinth(d)` (`sharedPlinth && hasPlinth`) where it means the run.
- **No `isKitchen` or `kitchenUnit(...).plinth` is left** in `cabinet-boards.ts`, `make-hardware.ts`, `piece-hardware.ts`,
  `frame-geometry.ts` or `cabinet-layout-renderer.js` for the base. The guard is a test that greps those files.

### 4. Hardware and limits, wired once for every family

- **Hardware.** `piece-hardware.ts:86` becomes `methodHardware(design).map(hardware)`. `methodHardware` leaves out a
  family the piece does not `build`, so a kitchen unit at 0 cm and a wall unit list no leg, as today.
- **Limits.** `rangeForParameter` (it now needs the parameter's `key`) narrows the piece's range by `methodLimits(design)`
  for that key, after the entry's rule and before the hardware: a range limit's ends, a list limit's lowest and highest.
  `limitedBy` names the method by its label (`Plinth frame`), as hardware is named today. Messages read "cannot be
  built with Plinth frame".
- **The value that leaves the part out.** A generic `ParameterDefinition.off?: number` (`plinthHeight`: `off: 0`, "no
  plinth"). On every piece the parameter applies to, `off` is buildable whatever the rule, the methods and the hardware
  say (when the platform range holds it). Whether the business offers it is its own limit: `refusal` checks `off` against
  the business's chosen limit, not the piece-narrowed one. So a wardrobe on a frame takes 0 and 5–30 cm and refuses 0.1
  to 4.9 cm (`Choose 5–30 cm here: anything else cannot be built with Plinth frame.`).
- **The business's defaults.** A new `CatalogCheck`, `parameterDefaultsBuildOnMethods` in `CATALOG_CHECKS`: for every
  kind and every parameter default the business sets for it, the kind's new piece, stamped with the business's default
  methods (`stampMethods`), must take that value (the method limits, `off` allowed). Path
  `parameters.<key>.defaults.<kind>`, message `3 cm cannot be built on Plinth frame (5 cm or more; 0 for none)`.
- The editor: the kitchen plinth field reads `limitFor` as today, and legs carry no plinth limit on the platform, so it
  is unchanged. No other plinth field exists. A field that shows `off` beside a range is not needed yet: write it as a
  known gap for B42 (the generated admin).

### 5. The 3D view draws the base through the model keys

- `MethodModelContext` gains what builders need: `{ design, method, box, prism, materials }` (the same builders and
  materials `renderCabinetFrame` gets). `renderPieceMethods` skips a family the piece does not `build`.
- `METHOD_MODELS['plinth-frame']`: the `plinth`-stock boards from `cabinetBoards(design)`, or the shaped-back block, moved
  out of `renderCabinetFrame` as they are.
- `METHOD_MODELS['legs']`: one `cabinetLegMesh` per leg from `pieceMethodFittings` (the same positions as Make), and the
  piece's own `Plinth board`, when it has one.
- `renderCabinetFrame` loses its `plinth` option and takes `sidesFrom` from `pieceSidesFrom(design)`;
  `cabinet-layout-renderer.js:135-138` loses its kitchen branch.

### 6. Who sets a piece's base

A business sets a base per kind in its profile (`methods.base`), and the stamp writes it. There is no per-piece base
picker in the editor: that is editor work like B27's (Conditional). Write it as a known gap. The design spec does not
set a base.

### 7. Fixture

`joinery.json` puts its wardrobes on its own legs:
`"methods": { "base": { "defaults": { "wardrobe": "legs" } } }`, and `legs.defaults.pieces.wardrobe = "b:joinery:sockel-120"`.
Its `plinthHeight` stays 10–16 cm, default 12, so a joinery wardrobe stands on 120 mm Sockel 120 legs with a plinth
board set back 6 cm. Update the joinery tests that pin its wardrobe's boards or hardware, saying why in the commit.

### 8. Known gaps (write them in the plan's B28 "As built" and in `docs/furniture.md` Known limits)

- No per-piece base picker in the editor (section 6).
- No leg spacing rule: a wide bay stands on legs at its ends only (no load or sag check; the engine's known limits).
- A kitchen run's plinth clips are not set out in a unit's Make, as its plinth board is not.
- A field cannot yet offer `off` beside a range (B42).
- An own leg's height range does not limit the plinth yet (B85).

## Ordered commits

1. **Kit: `builds`, `Method.appliesTo`, `parts`.** `method-registry.ts`, `piece-methods.ts` (`methodDeclares`,
   `builds` in `methodHardware`), `methods-section.ts`, `method-certify.ts`, `method-models.ts`, `method-walk.ts`, and
   the test-only family in `methods.test.ts` (one method that does not apply to a kind, one family that a piece does not
   build). No platform family yet: the public app is unchanged.
2. **Limits: `off` and method limits.** `parameter-types.ts` (`off`), `parameter-limits.ts` (`rangeForParameter` with
   `key` and `methodLimits`), `parameter-limits-port.ts` (`off` in `refusal`), tests with a test registry.
3. **`METHOD_PARTS` and `sharedPlinth`, with the frame and the kitchen legs moved** into `plinth-frame` and `legs`
   builders, called from `cabinet-boards.ts` and `make-hardware.ts`. Still no family in `METHODS`: call the builders
   from today's kind rule for one commit, so the move is proved byte-for-byte (golden, buildability, Make, the cutting
   list) before anything changes.
4. **The `base` family.** `base-methods.ts`, `METHODS`, `PLINTH_SETBACK` gated, `plinth-values.ts`,
   `piece-hardware.ts`, the kind rule from commit 3 replaced by the piece's methods. `fixed-constants.json`,
   `closed-lists.json` if a guard asks.
5. **Legs on any piece.** The own `Plinth board`, legs under partitions, the `plinthClip` fitting and its wiring.
6. **3D.** The two models, `renderCabinetFrame` and the layout renderer without the kitchen branch.
7. **The profile check** `parameterDefaultsBuildOnMethods`.
8. **Fixture and docs.** `joinery.json`; `docs/adding-a-construction-method.md` (the base family as the worked example,
   the three new fields, "Wiring" now done), `docs/business-studios.md` (construction methods), `docs/furniture.md`,
   `CLAUDE.md` "Where a change goes" (the base row: `base-methods.ts`, `METHOD_PARTS`).

## Acceptance criteria

- [ ] **Public app.** Golden, buildability, assembly-plan, Make, cutting-list and drawing tests pass without
      re-recording. `serializeProject` of the six golden wardrobes and a kitchen run is byte-identical to `c858f89d`.
      `pieceMethods` gives `{ base: 'plinth' }` for `createInitialDesign()` and every `PIECE_PRESETS` piece, and
      `{ base: 'legs' }` for every kitchen unit.
- [ ] **Frame's lowest height.** On a platform wardrobe: `refusal('plinthHeight', d, 3)` is `cannot-be-built`, limited
      by `Plinth frame`; 0, 5 and 12 are allowed; `rangeForParameter` gives `{ min: 5, max: <today's max> }`. A kitchen
      base unit still takes 3 cm (legs carry no limit).
- [ ] **Profile.** A profile with `plinthHeight.defaults.wardrobe: 3` is refused at
      `parameters.plinthHeight.defaults.wardrobe`; with `methods.base.defaults.wardrobe: 'legs'` beside it, it passes.
      `methods.base.defaults.kitchen: 'plinth'` is refused.
- [ ] **A wardrobe on 120 mm legs** (joinery's `createInitialDesign()` stamp: 200 × 230 × 60, one bay, plinth 12 cm):
      four legs `Sockel 120 · SK120` size `120` at x 5 and 195, z 5 and 55; two plinth clips on one `Plinth board`
      200 cm wide, 12 cm high, its front 6 cm behind the front; sides from 12 cm; no `Plinth rail` or `Plinth bearer`;
      `verifyPiece` finds nothing; the engine's check (`inspect`) has no critical finding; the hardware list has those
      lines; the cutting list has the board. The same design with two partitions has eight legs and four clips.
- [ ] **A kitchen run on 120 mm legs** (three base units, plinth 12 cm): each unit has four legs size `120` and no plinth
      board of its own; the run has one plinth 12 cm high; `verifyPiece` and `inspect` find nothing.
- [ ] **The walk.** `walkMethodFamily(METHODS, 'base', METHOD_MODELS, …)` passes all eight steps for both methods, and
      `certifyFamily(METHODS, 'base', <the buildability designs>)` is `{ plinth: [], legs: [] }` (the frame not tried
      on kitchen units).
- [ ] **No branch.** A test greps `cabinet-boards.ts`, `make-hardware.ts`, `piece-hardware.ts`, `frame-geometry.ts`
      and `cabinet-layout-renderer.js` and finds no `isKitchen`, `kitchenUnit(` or `.plinth` that decides the base, and no
      comparison with `'plinth'` or `'legs'` outside `base-methods.ts` and `method-parts.ts`.
- [ ] **3D.** `method-models.test.ts`: the wardrobe on legs draws its legs and plinth board through `legs`; a platform
      wardrobe draws its frame through `plinth-frame`; a kitchen unit draws four legs. A screenshot of a joinery wardrobe
      on legs and a kitchen run is in the PR.

## Tests to run

`node --import tsx --test` on: `tests/architecture/method*.test.ts`, `piece-methods.test.ts`,
`parameter-plinth*.test.ts`, `parameter-limits*.test.ts`, `buildability.test.ts`, `assembly-plan.test.ts`,
`make.test.ts`, `kitchen*.test.ts`, `golden.test.ts`, `stamp-joinery*.test.ts`, `business-*joinery*.test.ts`,
`configurability.test.ts`, and your new tests. Then `npm run typecheck`, `npm run typecheck:editor`,
`npm run check:boundaries`, `npm run check:architecture`. Do not run the whole suite: CI does.

In the PR: each criterion with its evidence (numbers, test names), the screenshot, the differences from this handoff with
reasons, and what you did not verify.
