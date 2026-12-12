# B92 handoff: Door openings ready for fitting fronts

## Context

The owner decided on 2026-12-12 that kitchen units use the same door system as wardrobes and storage pieces: "Do the right design… I want consistency all over the app". Today a kitchen unit has no doors of its own. Its fronts are fittings that are door and inside in one item, so taking off a wall cabinet's door also deletes its shelves, and a plain Base, Wall or Tall cabinet starts with no door at all.

The work is three tasks, in order:
- **B92 (this task):** makes the shared door code ready for kitchens, with no visible change in a kitchen.
- **B93:** switches kitchen units onto it.
- **B94:** brings every contextual action and browser check into line.

B92 puts in place everything B93 needs that can be proven on its own, and fixes three real disagreements between Make and the 3D view on the way.

## Read first

Read in this order:
1. `CLAUDE.md`.
2. `docs/doors.md` in full.
3. `docs/furniture.md`:
   - the module table (:17-40);
   - "Fronts close the unit" (:73-91);
   - Known limits.
4. `docs/multi-tenant-tasks.md`: B92, B93 and B94 (Part 5).
5. `docs/handoffs/B93-kitchen-units-hang-doors.md`, so you know what B92 prepares for.
6. The files in "What exists today".

## Branch

- Branch: `claude/biz-B92-door-openings-for-fitting-fronts`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check: `git log --oneline origin/feature/business-studios | grep "Write B92"` prints one line, and that commit is an
  ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B92 runs alone. When the base moves, merge it into your branch; never rebase.
- Never merge or cherry-pick `develop` (rule: `develop` never comes into `feature/business-studios`).

## What must not change

- **Wardrobes and storage pieces.** Golden output, `buildability.test.ts`, `front-style-agreement.test.ts`, every
  wardrobe door opening (`cabinetDoorAreas` results), leaf, hinge and Make step stay identical.
- **Kitchens look and build as today**, except the three fixes listed under Decisions 5, 6 and 7. They keep
  `doors: 'none'` and `KITCHEN_MODULE.wholeDoors: false` until B93.
- No profile, parameter limit, registry `min`/`max` or collection changes. No change to `public-surfaces.json`.

## What exists today (traced at `61438b11`, "Mark B91 done")

**Openings.**
- `cabinetDoorAreas(design, widths)` (`src/domain/wardrobe/door-layout.ts:115-157`) gives one opening per bay, split
  only by structural boards (fixed shelves, partitions). Rows are numbered bottom to top, then left to right. Fittings
  never split an opening.
- `doorFit` (`:58-68`) gives reveal, inset, showing and standoff. Kitchens are never inset (`:64`).
- The opening's bottom edge is `plinthOf + showing + reveal` (`:152`). Its top is cut later by `doorTop` (`:80-85`).
- These read the openings:
  - `cabinetDoors` (`:191-193`) and `cabinetDoorLeaves` (`:198-225`);
  - `door-groups.ts` (`groupOpenings` `:60-78`, `neighbourOpening` `:23-36`);
  - `door-shaping.ts` and `door-plans.ts`;
  - `piecefronts` (`src/domain/drawings/fronts.ts:166-170`) and `cabinetBoards` (`cabinet-boards.ts:263-269`);
  - `door-renderer.ts` and `door-spaces.ts`.
- `domain/geometry/wardrobe-rules/{spaces,dividers,measurements}.js` import `door-layout.ts`. Code that needs fitting
  positions (`createWardrobeGeometry`, as `piecefronts` uses it at `fronts.ts:89`) must not be imported back into
  `door-layout.ts`, or there is a cycle.

**Fitting-owned fronts.**
- The registry trait `front` (`src/domain/wardrobe/fittings.ts:45`) reads "shows its own front … instead of standing
  behind the cabinet doors".
- `kitchenFrontOpening(kind)` (`:268-269`) falls back to `'pull'` for a pull-out with no `opens` (the kitchen
  `basket`).
- `niche` (open shelf) has `opens` undefined: it is an open front.
- No wardrobe fitting has the `front` trait.

**Behind a door, per piece.** Four places decide per piece, not per space:
- `innerFrontBehindDoor` (`fronts.ts:190-191`): `!kitchen && doors !== 'none' && innerFront`;
- `viewport-handles.js:115`;
- `editor-gestures.js:38-43`;
- `fitting-renderer.ts:137`.

In a wardrobe whose doors were taken off some spaces only (`openByDefault`, `leaves: 0`), a drawer in an open space is
treated as behind a door: a finger grip and no handle.

**Handles.**
- 3D draws a kitchen door's handle by `HANDLE_REACH` (110 cm) against the registry elevation
  (`kitchen-fitting-renderer.ts:50,107-112`).
- Make drills it at `handlePlacement(..., handleHeightOf(design))` (`make-hardware.ts:139`, `handles.ts:174-191`). That
  is 1000 mm in piece-local y for a kitchen (`front-values.ts:116-117`).
- A 70 cm wall unit therefore gets its handle at the bottom in 3D and near the top in Make. Wardrobe doors use
  `handleHeightOf` in both `door-renderer.ts:183` and Make.

**Kitchen dividers.** Vertical dividers can be added in a kitchen unit (`kitchen-suggestions.ts:36-37`,
`divider-commands.ts:115-137`), but the kitchen branch of `cabinetBoards` (`cabinet-boards.ts:188-197`) emits no
divider boards. Confirm this with a test first; if confirmed, it is a bug, because they are not cut.

**Corner returns.** Kitchen fronts are clipped by the corner `faceWidths` inside `piecefronts` only (`fronts.ts:174-182`).
A covered part becomes the fixed "Corner return panel".

## Decisions (decided by the orchestrator, 2026-12-12)

### 1. A door opening leaves out fitting-owned fronts

Add `src/domain/wardrobe/door-openings.ts`. It sits above `wardrobe-rules`, so there is no cycle.

```ts
/** The fronts a piece's fittings show themselves: never behind a door, never covered by one. */
export function ownedFrontRects(design: EditorDesign, widths: readonly number[]): readonly OwnedFront[];
/** The spaces a door may cover: cabinetDoorAreas less every owned front, cut into rectangles. */
export function doorOpenings(design: EditorDesign, widths: readonly number[]): DoorOpening[];
```

**Owned fronts.** A fitting owns its front when it has the `front` trait, or when `kitchenFrontOpening(kind)` is
`'pull'` or `'open'`. Write this as one registry predicate, `ownsFront(kind)` in `fittings.ts`, not a list of kinds.
Today every kitchen fitting owns its front. In B93, `cupboard` and `sink` lose `front`, and the predicate then
leaves them inside a door's space.

**The rectangles** are the fronts as `piecefronts` draws them: `kitchenFrontRect`. Move the computation that
`piecefronts` uses into `ownedFrontRects`, and make `piecefronts` read it, so the two can never disagree.

**Cutting an opening.**
1. Cut it into horizontal bands at each owned front's `y0` and `y1`.
2. Take the owned x-ranges out of each band.
3. Merge vertically adjacent pieces of equal width.
4. Number rows bottom to top, then left to right, as today.

Seams between an owned front and a door follow the reveal rule in Decision 3.

**Readers.**
- `cabinetDoors` and `cabinetDoorLeaves`, and through them `door-groups`, `door-shaping`, `door-plans`, `piecefronts`,
  `cabinetBoards`, `door-renderer` and `door-spaces`, read `doorOpenings`. `cabinetDoorAreas` stays the board-only
  split that `doorOpenings` starts from.
- A neighbour across an owned front is not a neighbour: `neighbourOpening` only joins across a board, as now.

**Wardrobes are unchanged:** no wardrobe fitting owns a front, so `doorOpenings === cabinetDoorAreas` for every
wardrobe. The tests prove it.

### 2. Behind a door, per space

Add one predicate, `behindDoor(design, bay, index)`, in `door-openings.ts`. It is true when the item's space is covered
by a hung leaf (`cabinetDoors` with leaves > 0, including sliding doors over it). It replaces the four per-piece checks
listed above.

`innerFrontBehindDoor` keeps its name and signature, extended with `(bay, index)`. Its callers pass them.

### 3. Kitchen door fit

Extend `doorFit` by module, through `furnitureModule(design)`, not by `product ===`. Add the fields to
`FurnitureModule`, so a module states its own fit:
- **Edge reveal.** Half a reveal at the plinth and at the top for kitchens (today's `kitchenFrontRect` rule). Wardrobes
  keep the whole reveal (`door-layout.ts:84,152`).
- **Standoff.** Kitchen fronts sit on the carcass edge, so the middle is at half the front's thickness, as
  `cabinet-boards.ts:245` cuts them today. Wardrobes keep `doorStandoff` (`front-values.ts:55-56`).
- **The kitchen's lowest and top fronts reach over the bottom and top boards**, as `kitchenFrontRect` (`kitchen-fronts.ts:28-35`) says. One function gives a kitchen
  door opening's outer edges, and `kitchenFrontRect` and the kitchen opening both call it.

Unit-test that a kitchen opening, with B93's switch simulated in the test, has exactly the rectangle `kitchenFrontRect`
gives a full-height cupboard today: a 60 × 72 base unit's front, and a 60 × 70 wall unit's.

### 4. Corner returns, shared

Move the `faceWidths` clipping (`fronts.ts:174-182`) into one function, `clipToFaceWidths(fronts, faceWidths)`.
`piecefronts` uses it now. B93 passes `faceWidths` to `renderCabinetDoors` (from `cabinet-layout-renderer.js:382`) and
uses it there.

### 5. One handle height for every door (fixes the wall-unit disagreement)

Add `doorHandleHeight(design)` in `front-values.ts`:
- **Kitchen unit:** the height that puts the handle on the edge nearest `HANDLE_REACH`, against the unit's registry
  elevation. This is today's 3D rule. Move `HANDLE_REACH` out of `kitchen-fitting-renderer.ts` into the domain, as a
  fixed constant listed in `scripts/fixed-constants.json`, or as a parameter if `docs/adding-a-parameter.md` says a
  business could choose it.
- **Every other piece:** `handleHeightOf`.

Use it in `door-renderer.ts:183`, `make-hardware.ts:139`, `door-facts.ts:48`, `make-sliding.ts:61` and the kitchen
renderer. A wall unit's door handle is then at the bottom in both 3D and Make.

### 6. Kitchen dividers are cut

If the test confirms it, emit the vertical divider boards of a kitchen unit in `cabinetBoards`, the same way the
wardrobe branch does. Buildability must stay green: run it over a two-bay kitchen unit.

### 7. Inner drawers in an open space

With Decision 2, a wardrobe drawer in a space whose door was taken off gets its styled front and handle (D4). This is a
real fix. Re-record nothing else.

## Ordered commits

1. **Move only:** `ownedFrontRects` out of `piecefronts` into `door-openings.ts`, and `clipToFaceWidths`. No behaviour
   change. All tests stay green.
2. **`ownsFront` and `doorOpenings`.** `cabinetDoors` and the readers above read them, with unit tests (below).
3. **`behindDoor` per space** in the four places, with a wardrobe test that a drawer in an open space of a partly-doored
   piece is not behind a door.
4. **Kitchen door fit by module** (Decision 3), with tests.
5. **`doorHandleHeight`** everywhere (Decision 5), with a Make-versus-3D test for a wall unit and a base unit.
6. **Kitchen divider boards** (Decision 6), with a test.
7. **Docs:** `docs/doors.md` ("Where they go": a space leaves out fronts a fitting shows itself; the table gains
   `door-openings.ts`), and `CLAUDE.md` "Where a change goes" (the doors row names `door-openings.ts`). Only add lines.

## Acceptance criteria

1. For every wardrobe and storage preset, golden design and Auto design case that buildability walks,
   `doorOpenings(design, w)` deep-equals `cabinetDoorAreas(design, w)`. Golden and buildability tests are unchanged.
2. A kitchen design with the drawers preset (`pan`, `pan`, `cutlery`) and `doors: 'hinged'`, forced in the test, has 0
   openings. The oven tower (`pan, cupboard, oven, microwave, cupboard`) with `cupboard` treated as inside-only, through
   an injected predicate in the test, has exactly 2 openings: the cupboard spaces, at the cupboards' front rectangles.
3. `behindDoor`: a 2-bay wardrobe with a door on bay 0 only (`openByDefault`) and a drawer in each bay gives `true` for
   bay 0 and `false` for bay 1. The bay 1 drawer's Make front has a handle and the bay 0 one a finger grip.
4. Handle height: a 60 × 70 wall unit's cupboard door handle is within 10 cm of its bottom edge in both Make
   (`frontHardware`) and the 3D scene. A 60 × 72 base unit's is within 10 cm of its top in both.
5. A 2-bay kitchen base unit with a vertical divider lists that divider in `cabinetBoards`, and `verifyPiece` has no
   new defect.
6. `npm run check:boundaries` and `npm run check:architecture` pass, and the ratchet does not grow.

## Tests to run

- `node --import tsx --test tests/architecture/{door-*,kitchen*,front-*,buildability,golden,make-*,corner-fronts,rule-*}.test.ts`
  and the new `tests/architecture/door-openings.test.ts`.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- `scripts/check-door-shaping.cjs`, `check-open-doors.cjs` and `check-leaf-toolbar.cjs` against Vite. In a cloud
  session use `/opt/node-tools/node_modules/playwright`.
- **Report:** each criterion with its evidence, and what you did not run.

## Size and risks

M. The main risk is changing a wardrobe opening by accident: criterion 1 guards it. `doorOpenings` must stay cheap
enough for the renderer (it runs each frame a piece changes). Reuse one `createWardrobeGeometry` per call.
