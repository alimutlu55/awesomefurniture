# B94 handoff: One toolbar for every front, checked in the browser

## Context

After B93, kitchen units hang doors from the wardrobe door system. B94 makes every piece of furniture behave the same
from the person's side:
- every door, drawer and fitting front offers exactly the tools it can take;
- each tool does what it says;
- a browser check proves it for every fitting and every kind of door, on a desktop and on a phone.

The owner asked for this on 2026-12-12: "including contextual actions! I want consistency all over the app".

## Read first

Read in this order:
1. `CLAUDE.md`.
2. `docs/doors.md`.
3. `docs/furniture.md`.
4. `docs/handoffs/B93-kitchen-units-hang-doors.md` and B93's As built in the plan.
5. `src/domain/wardrobe/contextual-actions.js`, `src/presentation/editor/front-actions.ts`,
   `contextual-toolbar.js` and `leaf-popovers.ts`.
6. `tests/fixtures/public-surfaces.json` and `tests/architecture/features.test.ts`, which pin the toolbar.
7. **For reference only, from `develop`** (never merge or cherry-pick it), the same rule built there at `1455c5a6`
   before the door system took over kitchen doors. Read it with `git show origin/develop:<path>`:
   - `src/domain/drawings/fronts.ts`: `itemFrontTools`, `kitchenFrontSwings`, `itemDoorLeaves`;
   - `src/presentation/editor/front-actions.ts`: the `item-hinge`, `drawer-material` and `open-drawer` state;
   - `scripts/check-fitting-tools.cjs`;
   - `tests/architecture/item-front-tools.test.ts`.

   Their cupboard and corner parts no longer apply: B93 made a cupboard's door a door-system leaf.

## Branch

- Branch: `claude/biz-B94-one-toolbar-for-every-front`, made from `origin/feature/business-studios`.
- Base check: `git log --oneline origin/feature/business-studios | grep "Mark B93 done"` prints one line, and that
  commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- Runs alone. Merge the base when it moves; never rebase.

## What must not change

- Wardrobe door and leaf tools that already work. `check-leaf-toolbar.cjs`, `check-door-shaping.cjs` and
  `check-open-doors.cjs` stay green.
- No profile, limit or collection changes.

## What to verify first (on your base)

Run the audit before writing code, and put its table in the PR:
- every fitting kind (`FITTINGS`) in the first piece it fits;
- every door kind: a hinged door on a wardrobe, a storage piece and a kitchen base, wall and tall unit, glass, and a
  sliding door;
- desktop at 1440 × 900 and phone at 375 × 812.

For each, list the tools the toolbar offers and whether each works. These were known broken at `1455c5a6` on `develop`,
before B93; check whether each still is:
- **Material on a kitchen drawer front** (`cutlery`, `pan`, `cargo`, `pantry`, `basket`, `corner`) set `it.decor`, but
  the cutting list and 3D ignored it.
- **The hob's drawer** had no Open.
- **`scripts/check-door-selection.cjs`** failed at 1440: "with the doors open a tap chooses no leaf" (got `0.0.0`). It
  failed the same way without any kitchen change.
- **`front-actions.ts:154`** lists `cutlery`/`pan` by name; it should read a trait.

## Decisions (decided by the orchestrator, 2026-12-12)

1. **One rule for a fitting's front tools.** Add `itemFrontTools(design, item)` in `src/domain/drawings/fronts.ts`,
   read by `leafToolState`/`doorToolAction` in `front-actions.ts`. From the registry, never a list of kinds:
   - **Material:** shown when the fitting's front is cut from board in the cutting list. That is an owned front that
     is not `ownFront` and not open, or a wardrobe `innerFront`. The chosen decor reaches `piecefronts` (`decorId`),
     `cabinetBoards` and 3D at the piece's front thickness.
   - **Hinge side (handle side):** shown for a pull-out with the `sideHandle` trait. Door leaves keep the Doors menu's
     hinge side.
   - **Open:** shown when the editor registered a moving front for the item (a drawer or pull-out slides).
   - **Shelves** (the `cupboard` fitting) and other inside-only fittings get no front tools.
2. **Doors are leaves everywhere.** A tap on any door, whether wardrobe, storage piece or kitchen, chooses the leaf and
   shows the same leaf toolbar. No door is an item.
3. **Fix `check-door-selection`** if it still fails on the base: with a piece's doors open, a tap reaches inside (the
   bay), never a leaf. Fix it in `scene-selection.js` or `scene-picking.js`, where the open state is read; not in the
   script.
4. **`public-surfaces.json`** is re-recorded only for an intended toolbar change, named in the PR.
5. **Browser check:** add `scripts/check-fitting-tools.cjs` (from `develop`'s, adapted) and register it in
   `scripts/check-mobile.cjs`.
   - It taps every fitting kind and every door kind, and asserts the offered tools match `itemFrontTools` or the leaf
     rule.
   - Open: the front moves on screen and Close returns it.
   - Hinge side: it flips.
   - Material: the front changes colour.
   - A kitchen wall unit: Take door off leaves the shelves on screen; Put door on restores the door.
   - It uses `scripts/lib/fixture-page.cjs` for its page. Add kitchen cases to `check-leaf-toolbar.cjs` and
     `check-door-shaping.cjs`.
6. **Add item in a kitchen space with Shelves** (B93's open question 3). Adding a drawer below the shelves shrinks the
   Shelves fitting to make room, or removes it when it would go below its minimum, instead of refusing for lack of
   space. This is one place: `kitchen-fit-commands.ts` `addProblem` / `closeGaps`. Limits are never moved.

## Ordered commits

1. The audit's table (PR body only), and a failing test for each broken case.
2. `itemFrontTools` and its readers. Remove `front-actions.ts:154`'s list.
3. Material on owned kitchen fronts through `piecefronts`, `cabinetBoards` and 3D.
4. Door selection with the doors open.
5. Add item shrinks Shelves.
6. `check-fitting-tools.cjs` and the kitchen cases in the door scripts. `public-surfaces.json` if intended.
7. Docs: `docs/furniture.md` (the fitting front tools), `docs/doors.md` and Known limits.

## Acceptance criteria

1. `tests/architecture/item-front-tools.test.ts` walks every `FITTINGS` entry:
   - Material ⇔ a front board is cut, and the cut board carries the chosen `decorId`;
   - Hinge side ⇔ `sideHandle` on a pull-out;
   - with no decor, no `decorId`.
2. `check-fitting-tools.cjs` passes at 1440 for every fitting and door kind, and at 375 for a drawer, a kitchen wall unit
   door, a wardrobe door and a pull-out. Attach its output.
3. `check-door-selection.cjs`, `check-leaf-toolbar.cjs`, `check-door-shaping.cjs` and `check-open-doors.cjs` pass at both
   sizes.
4. Adding a `pan` drawer to a plain 72 cm base cabinet gives a drawer at the bottom, Shelves above it shrunk by the
   drawer's height, and the door over the shelves only.
5. Golden unchanged; boundaries, architecture and the ratchet pass.

## Tests to run

- `node --import tsx --test tests/architecture/{item-front-tools,kitchen*,door-*,front-*,features}.test.ts`
  and `node --test tests/contextual-actions.test.cjs`.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- The browser scripts above, with Vite running. In a cloud session use `/opt/node-tools/node_modules/playwright` and
  `CHROME_PATH=/opt/pw-browsers/chromium`.

## Size and risks

M. The risk is a toolbar change that reaches the public surface fixture without intent: re-record it only with a
reason.
