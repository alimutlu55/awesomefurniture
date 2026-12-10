# Handoff B49 · Reveals, inner fronts and handle height

## Context in three sentences

The gaps around fronts and the door handle's height are constants today: a reveal picked from a closed list
(`FRONT_REVEALS_MM` [2, 3, 4]) with a kitchen fallback of 3 mm from the hinge entry, three fixed gaps for a drawer's own
front behind the doors (3 mm, 3 mm and a literal 2 mm copied into three files), and a 1000 mm handle height. B49 makes
each one a parameter a business can set (`frontReveal`, `innerFrontGap`, `innerFrontReveal`, `innerFrontSideGap`,
`handleHeight`), read through the piece by every place that draws, cuts, makes or checks it. It fixes the bugs found while
tracing: a kitchen's 2 mm reveal is lost on save (two ways), Make and the 3D view read a kitchen's reveal as 2 mm where
the drawings cut 3, and an inner drawer front is drawn and cut at different thicknesses (and cut from glass).

### Background reading

1. [CLAUDE.md](../../CLAUDE.md) for commands, layers, guards, and how we work.
2. [The plan](../multi-tenant-tasks.md): D1–D5 and D10, **Rules for every task**, **B49**, and the *As built* notes of
   B12 and B13.
3. [B13](B13-front-thickness-and-hinge-choice.md): the closest model. A leaf values module (`front-values.ts`), one
   parameter read through the piece, readers moved off a constant, the guard files updated.
4. [B12](B12-backs-setbacks-groove-lip.md): construction values in whole mm on `Construction`, with `field: false`
   (`make/back-parameters.ts`). The inner front values and the handle height follow it.
5. [Adding a parameter](../adding-a-parameter.md), [Doors](../doors.md), [Business studios](../business-studios.md).

## Branch

Start from `feature/business-studios` at `5cda3214` or later. Name the branch `claude/biz-B49-reveals-inner-fronts` and
open the PR against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor 5cda3214 HEAD && echo ok
npm run check:architecture   # passes: 909 files, 97 older entries
node --import tsx --test tests/architecture/parameter-fronts.test.ts tests/architecture/front-styles.test.ts \
  tests/architecture/kitchen-registries.test.ts tests/architecture/handle-positions.test.ts
```

## Scope and compatibility

- **The public app does not change**, apart from the four bug fixes below and what they state. Golden tests, the
  editor baseline hashes, buildability and the B07 range table (`tests/fixtures/parameter-limits.json`, apart from its
  new rows) stay as they are.
- **Saved files keep their shape.** `fronts.reveal` stays where it is (D10: the key is kept). The four new values are
  new optional fields on `Construction`. A file saved before B49 opens exactly as before, except a kitchen saved at a
  2 mm reveal before B49 had already lost it on save (bug 1): it opens at 3, as it does today.
- **Kitchens get no new control.** The public door-style picker stays hidden for kitchens (`door-style-picker.ts:46`).
  A kitchen's reveal is set by a business (stamping) or by the agent API, and now survives a save.
- Out of scope, written down in the plan: kitchen handles are placed differently by Make (`handlePlacement`) and the 3D
  view (`kitchen-fitting-renderer.ts:43`, `HANDLE_REACH`); a wall unit's Make handle sits near the top and its 3D pull
  near the bottom. B49 does not align them and does not apply `handleHeight` to kitchens.

## What exists today, verified at `5cda3214`

Probe scripts for every number below are in the orchestrator's scratchpad; re-measure them in your own script.

**Reveal.**
- `FRONT_REVEALS_MM = [2, 3, 4]`, type `FrontRevealMm` (`wardrobe/front-styles.ts:40-41`); `isFrontReveal` (`:78`);
  `DEFAULT_FRONT.revealMm: 2` (`:81`), the wardrobe fallback; `frontsProblems` message (`:194`).
- `resolveFronts` (`:296-299`) fills `reveal` with 2 for every kind. `withFrontSettings` (`:306-310`) always writes the
  resolved `style`, `overlay` and `reveal`. `withFrontStyle` / `withFrontOverlay` are the `assign` of the front-style
  collection slots (`front-collections.ts:17,24`, every kind), so stamping a kitchen writes `reveal: 2`.
- `savedFronts` (`:258-276`) drops `reveal === 2` for every kind (`:270`). Callers: `editor-mapper.ts:45` (all kinds),
  `build-from-spec.ts:128`, `sketch-design.ts:30,71` (wardrobes).
- `KITCHEN_REVEAL_MM` = hinge `clearanceMm.reveal ?? 3` (`kitchen/kitchen-fronts.ts:11`); `FRONT_GAP` = it / 10 (`:13`);
  `kitchenReveal(design)` = `(fronts.reveal ?? 3) / 10` (`:15`).
- Readers of the kitchen reveal: the kitchen front cut, `kitchenReveal / 2` per edge (`drawings/cabinet-boards.ts:229`);
  the 3D view, only when `fronts.reveal` is set (`presentation/viewport/fitting-renderer.ts:73-78`), else
  `furniture-parts.ts:47` falls back to `handleless ? .2 : .3`.
- `doorFit` (`door-layout.ts:58-69`) reads `resolveFronts(design).reveal`, so a kitchen gets 0.2. `frontMotions`
  (`make/make-hardware.ts:363-373`) passes it to `buildHingeConfig`; `hinge-kinematics.ts:150` stores it as `revealMm`,
  read only by the partition figure in `front-clearance.ts:151` (whose own fallback is a literal 2).
- `FRONT_GAP` is read only by `construction-details.ts:22` (`GAP`, a module constant) for D1–D3. D1 is drawn once per
  kitchen front and board stock (`:96-108`); the reveal is not in its key.
- UI and text: `door-style-picker.ts:33` (buttons "N mm") and `:50`; `fronts-schema.ts:58-59` (a zod literal union and
  its describe text); `agent-api.ts:135`; `design-spec.ts:70` (comment); `docs/design-spec.md:34`;
  `docs/technical-drawings.md:89-90` still names `DOOR` and `FRONT_GAP`.

**Inner fronts** (a drawer's own front inside the carcass, behind any doors; wardrobes and storage pieces).
- `INNER_FRONT_REVEAL` = hinge reveal / 10 = 0.3 (`wardrobe/carcass.ts:81`); `INNER_FRONT_GAP` = 0.3 (`:86`);
  `innerFront(d, y0, h, inside, thickness)` (`:87-90`); `besideInnerFrontDepth` (`:91`), with a literal `.1` ("the board
  stops 1 mm behind that front").
- Callers: `cabinet-boards.ts:197,199`; `fitting-renderer.ts:95,96`; `cabinet-layout-renderer.js:240`;
  `INNER_FRONT_REVEAL` also in `sliding-access.ts:109`.
- The 2 mm side gap is a literal in three places: `cabinet-boards.ts:209` (`+ .2` / `- .2`), `sliding-access.ts:107`
  (same), `fitting-renderer.ts:140` (`- .4`).
- **Bug 4.** The drawings cut the inner front at the front material's thickness when the carcass is stock-backed
  (`cabinet-boards.ts:194-196`), else `wardrobeItemThickness`. The 3D view always uses `wardrobeItemThickness`
  (`fitting-renderer.ts:89`, `cabinet-layout-renderer.js:239`), which also sets the deck depth and the drawer box walls
  (`:138`). Measured:

  | Piece | Drawings | 3D |
  |---|---|---|
  | Public default wardrobe | 1.8, z 57.9–59.7 | 1.8 |
  | Joinery stamped wardrobe (`stockBacked` carcass and front; carcass 19, front material 18) | 1.8 | **1.9** |
  | Public, carcass stock-backed 18 by Make, glass doors with a glass front material | **0.6 (glass)** | 1.8 |

**Handle height.** `HANDLE_HEIGHT_MM` = 1000 (`hardware/handles-hardware.ts:24`); `HANDLE_HEIGHT` = it / 10
(`wardrobe/handles.ts:151`), read only in `handlePlacement` (`:156-178`, doors only, `:173`): a door handle sits at that
height where the leaf spans it. Callers: `door-facts.ts:49`, `fitting-renderer.ts:145` (drawers, height unused),
`door-renderer.ts:182`, `sliding-door-renderer.ts:70`, `make-sliding.ts:59`, `make-hardware.ts:136`; tests
`handle-positions.test.ts:24,61,66`. Its `fixed-constants.json` note (`:23-28`) wrongly calls it a length.

**Measured bugs.**

| Case | Today | After B49 |
|---|---|---|
| Kitchen base, reveal 2, save and reload | `kitchenReveal` 0.2 → **0.3** | 0.2 → 0.2 |
| `withFrontStyle(kitchen, 'shaker')`, then save and reload | writes `reveal: 2`; 0.2 → **0.3** | writes no reveal; 0.3 → 0.3 |
| Kitchen base default: `doorFit.reveal` / Make hinge `revealMm` / cut | 0.2 / **2** / 59.7 × 77.7 | 0.3 / 3 / 59.7 × 77.7 |
| Kitchen base, handleless, default: 3D panel width / cut | **59.8** / 59.7 | 59.7 / 59.7 |
| Inner front, rows of the table above | as above | one thickness in drawings, 3D and Make; never glass |

**Guards naming B49.**
- `scripts/fixed-constants.json`, `planned: "B49"`: `HANDLE_HEIGHT_MM` (:23-28), `FRONT_GAP` (:49-53),
  `KITCHEN_REVEAL_MM` (:55-59), `INNER_FRONT_GAP` (:282-287), `INNER_FRONT_REVEAL` (:288-293), `FRONT_REVEALS_MM`
  (:326-331).
- `scripts/architecture/constant-uses.mjs`: `INNER_FRONT_GAP` (:7), `INNER_FRONT_REVEAL` (:8), `FRONT_REVEALS_MM` (:12).
- `scripts/architecture/closed-lists.json:345`: `fronts-schema.ts` `reveal: {collection: 'front-reveals', opens: 'B49'}`.
- `configurability.ts:212`: `migrationOwners` `['front-reveals', 'B49']`; `configurability.test.ts:152-154` uses it as
  its example.
- `scripts/architecture-baseline.json`: 14 `constantUses` and 6 `plannedConstants` entries for these names, and
  `'reveal'` in the `collectionLists` entry of `fronts-schema.ts`.

**Registry facts.** `field` is a boolean; `saved`, `fallback` and `assign` are functions, so a value at `fronts.reveal`
needs no registry change. `group` is `'kitchen' | 'boards'`; only the kitchen panel reads it, and its sliders assume cm,
so none of B49's parameters is a kitchen-panel field. The codec lists construction keys by hand
(`project-codec.ts:136-150`). `parameters.test.ts:35` pins the key list; `:159` hashes saved files. The Worker graph
already reaches `parameters.ts` and not `active-catalog.ts`.

## Decisions

(Decided by the orchestrator, 2026-12-10. The plan said all five values are saved under `design.fronts`. Only the
reveal stays there, because it is already saved there; the four new values go on `Construction` in whole mm, as
`docs/adding-a-parameter.md` and B12 do, so the fronts schema, `savedFronts`, the spec codec and the image-prompt
contract do not grow.)

### 1. The values live in the leaf `wardrobe/front-values.ts`

Add to `front-values.ts` (it must stay free of `front-styles.ts`, `hinges.ts` and the registry: `front-styles` →
`hinges` → `front-values` already):
- `FRONT_REVEAL_MM = { min: 2, max: 4, step: 1 }`: the platform range (what `FRONT_REVEALS_MM` listed).
- `frontRevealFallbackMm(d)`: a kitchen piece the hinge entry's reveal (3), any other piece 2.
- `savedFrontRevealMm(d)` = `d.fronts?.reveal`; `frontRevealMmOf(d)` = saved, else fallback. Centimetres where readers
  need them: `frontRevealOf(d)` = mm / 10.
- `innerFrontFit(d)`: `{ gap, reveal, side }` in cm, from `constructionOf(d)`'s `innerFrontGapMm`,
  `innerFrontRevealMm`, `innerFrontSideGapMm`, else 3, the hinge entry's reveal (3) and 2.
- `handleHeightOf(d)`: cm, from `constructionOf(d).handleHeightMm`, else `HANDLE_HEIGHT_MM` / 10. Kitchens always get
  the fallback.
- `innerFrontThickness(d, item)` (bug 4): today's drawings rule, kept in one place: the item's own `thicknessMm`, a
  legacy whole-piece stock, a piece with no materials or with no stock-backed carcass → `wardrobeItemThickness(d, item)`;
  else the front material's thickness (the item's own finish's, `it.f`, else the piece's). A glass or mirror material is
  never an inner front: it falls back to `wardrobeItemThickness`. Inner fronts do not follow `frontThickness`: they
  sit behind the doors and are not hung on hinges. With the `'front'` role the two are equal anyway (the codec keeps
  the front material at `frontThickness`).

If `constructionOf` or `wardrobeItemThickness` makes a cycle, put that part in `make/board-values.ts` and say so.

### 2. Five parameters

In a new `make/front-parameters.ts`, registered as `back-parameters.ts` is. All `unit: 'mm'`, `levels: ['business',
'piece']`, `group: 'boards'`, `field: false`:

| Key | Saved at | Platform | Fallback | Applies to |
|---|---|---|---|---|
| `frontReveal` | `fronts.reveal` | 2–4, step 1 | kitchen 3 (hinge entry), else 2 | every piece with fronts (the `hasFronts` of `FRONT_THICKNESS`, legacy pieces included) |
| `innerFrontGap` | `construction.innerFrontGapMm` | 1–10, step 1 | 3 | wardrobes and storage pieces with a carcass |
| `innerFrontReveal` | `construction.innerFrontRevealMm` | 2–6, step 1 | 3 (hinge entry) | same |
| `innerFrontSideGap` | `construction.innerFrontSideGapMm` | 1–5, step 1 | 2 | same |
| `handleHeight` | `construction.handleHeightMm` | 800–1200, step 10 | 1000 (`HANDLE_HEIGHT_MM`) | same |

- The inner-front and handle ranges are common practice, chosen here; a business narrows them. Prove both ends of each
  with `verifyPiece` on a wardrobe with drawers behind hinged doors (acceptance). If an end does not build, narrow the
  platform range to what builds and report it.
- `assign` writes through `constructionOf` as `back-parameters.ts` `saveField` does; `frontReveal`'s writes
  `fronts.reveal`. `Construction` gains the four optional fields with their whole-mm ranges in one exported
  `FRONT_CONSTRUCTION_MM` (like `BACK_CONSTRUCTION_MM`); the codec checks them with `parameterSchema` (`project-codec.ts`).
- `isDefaultConstruction` and anything else that compares constructions treat the new fields like B12's.

### 3. Readers ask the piece; the constants go

- `resolveFronts(design).reveal` = `frontRevealMmOf(design)`. This fixes bug 2: `doorFit` and Make's kitchen hinges get
  3. `DEFAULT_FRONT.revealMm` goes; `FRONT_REVEALS_MM`, `FrontRevealMm` (use `number`) and `isFrontReveal` go.
- `setFrontReveal` (`front-commands.ts:88-89`) and `frontsProblems` (`:194`) check the parameter's range
  (`parameterRange(design, 'frontReveal')`; out of range keeps today's message, "Unknown reveal (mm) 5: use 2, 3, 4",
  listing the steps of the range).
- `kitchenReveal`, `KITCHEN_REVEAL_MM`, `FRONT_GAP` go; readers use `frontRevealOf(design)` (a one-line wrapper may
  stay, as B13 kept `kitchenFrontThickness`).
- `construction-details.ts`: D1 gets the piece's reveal in its key and title (`· N mm reveal`), and D1–D3 draw with it
  instead of the module `GAP`.
- `front-clearance.ts:151` reads the piece's reveal, not a literal 2.
- `innerFront` and `besideInnerFrontDepth` take the fit (`innerFrontFit(design)`) instead of reading constants;
  `INNER_FRONT_REVEAL` and `INNER_FRONT_GAP` go. The 1 mm behind an inner front becomes a named, unexported constant
  in `carcass.ts` with its comment. The three side-gap literals read `fit.side`.
- `handlePlacement(front, handle, heightCm)`; `HANDLE_HEIGHT` goes. Every caller passes `handleHeightOf(design)`; the
  kitchen caller in `make-hardware.ts` gets the fallback, as today.
- `HANDLE_HEIGHT_MM`'s fixed-constants entry becomes `{ parameter: 'handleHeight' }` with a correct note (the handle's
  height, not a length).

### 4. The bugs (the plan's four, and `withFrontSettings` found while tracing)

1. **Save loses a kitchen's 2 mm reveal.** `savedFronts(fronts, design)` drops the reveal only when it equals
   `frontRevealFallbackMm(design)`. Update its callers (`editor-mapper.ts:45` has the design; the wardrobe-only callers
   pass theirs).
2. **`withFrontSettings` writes a reveal the design did not have.** It writes `reveal` only when `settings.reveal` is
   given or the design already had one; style and overlay as today.
3. **Make reads 2 mm for a kitchen.** Fixed by decision 3's `resolveFronts`; measure it in the bug commit with a
   temporary kitchen fallback in `resolveFronts` if decision 3 comes later, or order the commits so it lands with it.
4. **3D handleless kitchen fronts at 2 mm.** `fitting-renderer.ts:73-78` always passes the piece's reveal (cm);
   `createFrontParts` takes it as required and the `handleless ? .2 : .3` fallback goes.
5. **Inner front thickness.** `cabinet-boards.ts`, `fitting-renderer.ts` and `cabinet-layout-renderer.js` read
   `innerFrontThickness`.

### 5. Picker, codec, agent text, guards

- `door-style-picker.ts` builds its reveal buttons from `parameterRange(design, 'frontReveal')` (min to max by step):
  the public app shows 2, 3, 4 mm as today.
- `fronts-schema.ts`: `reveal: parameterSchema(parameter('frontReveal')).optional()` with a describe text built from
  the range. `agent-api.ts:135` and `docs/design-spec.md:34` read or state the range.
- Remove every `planned: "B49"` entry: the moved constants either go or get `{ parameter: … }`; the new
  `FRONT_REVEAL_MM` and `FRONT_CONSTRUCTION_MM` are `{ parameter: … }` entries. Remove the three `constant-uses.mjs`
  entries, the `front-reveals` closed list, its `migrationOwners` row, and point `configurability.test.ts:152-154` at
  another owner that is still planned. Lower `architecture-baseline.json` (never raise it).
- `parameters.test.ts:35` gains the five keys; the saved-file hash at `:159` must not change.

### 6. The joinery sample studio

Add `frontReveal` with `defaults.kitchen: 2` to `tests/fixtures/businesses/joinery.json` (and its README table). A
stamped joinery kitchen then has a 2 mm reveal that survives a save: the business case of bug 1.

## Work, in ordered commits

1. `(a)` Leaf values and `innerFrontThickness` in `front-values.ts`, nothing reads them yet. No behaviour change.
2. `(b)` Bugs 1, 2 and 4 of decision 4, each with a test that fails before it. Behaviour change, stated.
3. `(c)` The five parameters, `Construction` fields, codec. No reader changes yet; parameter tests.
4. `(d)` Reveal readers (decision 3, first three bullets, D-details, front clearance): fixes bug 3. Behaviour change for
   kitchens, stated.
5. `(e)` Inner front readers and bug 5 (one thickness). Behaviour change for the rows of the bug 4 table, stated.
6. `(f)` Handle height readers.
7. `(g)` Picker, fronts codec, agent text, joinery fixture.
8. `(h)` Guards, baseline, docs (`doors.md`, `technical-drawings.md` D1–D3 and `DOOR`, `business-studios.md`,
   `adding-a-parameter.md` if it lists parameters), the plan's B49 *As built* note.

## Acceptance criteria

- [ ] Ratchet zero for `INNER_FRONT_*`, `FRONT_REVEALS_MM`, `FRONT_GAP`, `KITCHEN_REVEAL_MM`, `HANDLE_HEIGHT_MM`
      (read only as `handleHeight`'s fallback, as B12 and B13 left their fallbacks); no
      `planned: "B49"` entry left; the `front-reveals` closed list gone; `check:architecture` passes with the baseline
      lowered.
- [ ] Bugs, by test, with the numbers of the "Measured bugs" table: a kitchen at 2 mm saves and reloads at 2;
      `withFrontStyle(kitchen, 'shaker')` writes no reveal; a default kitchen base has `doorFit.reveal` 0.3, Make hinge
      `revealMm` 3 and a 59.7 × 77.7 cut; a handleless default kitchen's 3D panel is 59.7 wide.
- [ ] Inner fronts: drawings, 3D and Make agree on every row of the bug 4 table (1.8; the glass row 1.8, not 0.6); the
      public default wardrobe's inner front stays 1.8 at z 57.9–59.7.
- [ ] `parameterRange` on the default wardrobe: `frontReveal` 2–4, `innerFrontGap` 1–10, `innerFrontReveal` 2–6,
      `innerFrontSideGap` 1–5, `handleHeight` 800–1200 (or the narrowed ends, reported). The picker shows 2, 3, 4 mm.
- [ ] Both ends of each inner-front range and of `handleHeight` on a 100 cm wardrobe, two bays, hinged doors, three
      drawers in bay 1: `verifyPiece` `[]`, assembly gate open. With `handleHeight` 900 a full-height door's handle is
      at y 90 (100 today).
- [ ] A kitchen's D1 detail names its reveal; a joinery kitchen (2 mm) and a public kitchen (3 mm) draw two D1s.
- [ ] Joinery: a stamped kitchen has `fronts.reveal` 2 and keeps it after a save and reload.
- [ ] Public app: golden, editor baseline, buildability and the parameter-limits table unchanged apart from new rows;
      saved-file hash unchanged; the Worker graph does not reach `active-catalog.ts`.

## Verify

```sh
npm run typecheck && npm run typecheck:editor && npm run check:architecture && npm run check:boundaries
node --import tsx --test tests/architecture/door-geometry.test.ts tests/architecture/front-styles.test.ts \
  tests/architecture/kitchen-registries.test.ts tests/architecture/handle-positions.test.ts \
  tests/architecture/buildability.test.ts tests/architecture/golden.test.ts tests/architecture/parameter-fronts*.test.ts \
  tests/architecture/parameters.test.ts tests/architecture/parameter-limits.test.ts tests/architecture/configurability.test.ts \
  tests/architecture/fronts-saving.test.ts tests/architecture/fridge-housing.test.ts tests/architecture/stamp-joinery.test.ts \
  tests/architecture/technical-drawings.test.ts tests/architecture/manufacturing-validation.test.ts
```
Then `npm test` once before the PR. In cloud sessions the D13 business-routing test fails with `fetch failed` on
`joinery.localhost` (no network); it fails on the base too. No Playwright is needed unless the picker's markup changes;
if it does, run the one phone script that covers the door style picker.

## Report

In the PR body: each commit; every acceptance criterion with its numbers; the ranges you narrowed, if any; every place
where the code differed from this handoff; what you did not run.
