# B65 handoff: bring `main` into `feature/business-studios`

## Context

The public app's newest door and drawer fixes landed on `main` on 2026-12-09, after `develop` was deployed. They are
not in `feature/business-studios`, which will later go to `main` in one merge, so every day apart makes that merge
harder. This task is one merge of `origin/main` into the branch, with its four conflicts resolved so that both the
business work and the fixes hold, and one small move to keep a file under the line limit.

Read first, in this order:
1. `CLAUDE.md` ("How we work", "Guards that must stay green").
2. `docs/multi-tenant-tasks.md`: rule 9 ("Moves are separate from behaviour changes") and the B65 section.
3. The three `main` commits in full: `git show 5a24a30e 9c5c8aad ab2a933a`.
4. `docs/doors.md` (how doors and drawers open in the editor).

## Branch

- Branch: `claude/biz-B65-bring-main`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor a99eb6e1 HEAD` succeeds (`a99eb6e1` is "Mark B23 done").

## What must not change

- The business work: every parameter, collection and offer reader (B08–B56, B19, B21, B23, B24, B35, B37). In
  particular the board thickness read through the piece (`wardrobePanelThickness(state)`, B17 removed `PANEL`), the
  features gate (`allowed`, `allowAutoDesign`, `allowStudio`), the offer (`offer`) and the optional `room`/`make`/
  `planner2D` (`room?.surface`, `make?.active`) in `mount-editor-bindings.js`.
- Golden output, buildability, the baseline hashes (`editor.html`, `editor.css`, `wardrobe-planner.js`: none of the
  three commits touches them), B07's range table.
- No `develop` merge: only `origin/main`. The owner's word for this one merge is in the plan (2026-12-10: "Start B65,
  and run it before B64").

## What exists today (verified by the orchestrator at `a99eb6e1`, `origin/main` = `ab2a933a`)

- `git rev-list --count origin/feature/business-studios..origin/main` is 78, but that count is not the content.
  `git merge-base origin/main origin/feature/business-studios` is `b047d654` ("Merge fix/concealed-hinge-simulation
  into develop", 2026-12-09), so all of `develop` up to that point is already in the branch. `main`'s other commits are
  pre-rebase copies from the 2026-12-09 move (`a120897`) and older `main` history whose content `develop` already had.
- `b550bd4b` "Deploy develop to main" (parents `adbbadc5`, `b047d654`) has exactly `b047d654`'s tree
  (`git diff b047d654 b550bd4b` is empty).
- So the content set is three commits, all after the deploy:
  - `5a24a30e` "Doors and drawers: move only the selected front" (35 files). It adds `viewport/front-motion-state.ts`
    (each door and drawer has its own motion request), `picking.frontBlocks(cabinet, x, y)` (a closed front blocks
    a pick behind it), `doors.closeFronts`, `toolbar.sync`, and it removes the whole-piece `open-doors` action
    (`front-actions.ts`, the toolbar icon, `bindDoorsOpenToggle` in `bindings/cabinet.js`).
  - `9c5c8aad` "Doors and drawers: keep only Open and Close labels" (3 files).
  - `ab2a933a` "Doors: keep Open when a hinge barely moves" (4 files).
- `git diff b047d654 origin/main` touches 35 files (429 insertions, 406 deletions); that is the whole change this merge
  brings.
- A trial merge of `origin/main` into `a99eb6e1` conflicts in four files, and auto-merges the other 31:
  1. `src/presentation/editor/accordion-gestures.ts:41`. The branch reads `wardrobePanelThickness(state)` (B17); `main`
     adds `if (picking.frontBlocks(cabinet, p.x, p.y)) return null;` on lines that still use `PANEL`, which no longer
     exists on the branch. Keep the branch's two lines and put `main`'s `frontBlocks` line before them. (`main`'s
     removal of `if (state.doors !== 'none' && !state.open) return null;` merges by itself.)
  2. `src/presentation/editor/contextual-toolbar.js:54`. The branch's icon line, without `'open-doors':icon('open'),`
     (`main` removes it). Keep the branch's `moreActionsFor(selection, allowed)`, `makeViewActionsFor(allowed)`,
     `leafCountActionsFor(allowed)`; `main`'s `const moreActions = …` is the old form and must not come back.
  3. `src/presentation/editor/mount-editor-bindings.js`, two places:
     - `createDoorMode`: the branch's lines with `closeFronts: () => renderState.frontMotion.closeCabinet(model.scene.activeWardrobe)`
       added (`main`), and `room: room?.surface` kept (branch).
     - `createContextualToolbar`: the branch's call (`autoDesign: allowAutoDesign ? … : undefined`, `allowed: key =>
       features.action(…)`) with `main`'s `const frontMotion = renderState.frontMotion`, the result kept as `toolbar`,
       and `leafToolState({ …, frontMotion })` instead of `renderState`. `main`'s `doorToolAction(…, frontMotion, …)`
       and `lifetime.cleanup(frontMotion.subscribe(toolbar.sync))` merge by themselves.
  4. `tests/item-resize.test.cjs:195`. The branch's line (it has `effectiveMax: () => 30`) with `main`'s
     `frontBlocks: () => false` added to `picking`.
- With those resolutions the orchestrator's trial typechecks (`typecheck`, `typecheck:editor`), and 183 tests pass:
  concealed-hinge, divider-doors, door-swing, front-actions, front-travel, canvas-selection-lifecycle, dividers,
  item-resize, scene-picking, golden, buildability.
- **One guard fails after the merge:** `mount-editor-bindings.js` is 399 lines on the branch and 398 on `main`; merged,
  it is 403 (401 even written compactly), and `check:architecture` limits a file to 400 lines ("Split the file by
  concern").

## Decisions (decided by the orchestrator, 2026-12-10)

1. **The merge commit holds only the merge** and its conflict resolutions as above. Write each resolution in the merge
   commit's message (one line per file).
2. **The line limit is met by a move in its own commit after the merge** (rule 9). Move the keyboard help sheet, the
   self-contained block at the end of `mountEditorBindings` (`$('#menu-btn').innerHTML = …` and the
   `(() => { const k = …; document.getElementById('keys').innerHTML = …; })()` that writes `#keys`), into a new
   `src/presentation/editor/keyboard-help.js` exporting one function, for example
   `renderKeyboardHelp({ $, document })`, called from the same place. No text, markup or order changes. It reads
   `MODS` and `fittingProduct` as the block does today; keep those imports where they are still used. A plain function,
   so no `.ports.d.ts` is needed; type its parameter with JSDoc. Do not compact other lines to make room.
3. Do not raise any limit or add a ratchet entry.

## Work, in this order

1. **Merge `origin/main`** (`git merge --no-ff origin/main`), resolve the four conflicts as above, commit
   ("Merge origin/main: door and drawer motion fixes", with the resolutions listed). Then merge
   `origin/feature/business-studios` again if it moved.
2. **Move the keyboard help** into `keyboard-help.js` (Decision 2), its own commit
   ("Move the keyboard help into keyboard-help.js").

## Acceptance criteria

1. The PR lists the content set by commit (`5a24a30e`, `9c5c8aad`, `ab2a933a`) and says how it was established
   (`b550bd4b`'s tree equals `b047d654`'s; `git diff b047d654 origin/main`).
2. `git diff origin/main HEAD` on the 35 files `main` changed shows only the business work, never a `main` fix undone:
   in the PR, for each of the four conflicted files, the lines from `main` that are in the result.
3. `origin/main` is an ancestor of the head (`git merge-base --is-ancestor origin/main HEAD`).
4. `npm run check:architecture` passes with `mount-editor-bindings.js` at 400 lines or fewer; the 62 older entries are
   unchanged.
5. `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries` pass.
6. The tests of the three commits pass: `concealed-hinge`, `divider-doors`, `door-swing`, `front-actions`,
   `front-travel` (architecture), and `canvas-selection-lifecycle`, `dividers`, `item-resize`, `scene-picking`
   (`tests/*.test.cjs`); and `golden`, `buildability`, `assembly-plan`.
7. `scripts/check-open-doors.cjs` (changed by `5a24a30e`) passes at 1440 and 375 px: Vite on port 4173 (the script's
   default URL), `PLAYWRIGHT=/opt/node-tools/node_modules/playwright node scripts/check-open-doors.cjs`. If it cannot run in the container, say exactly why.
8. The full `npm test` result, with the known Vite routing failure in `business-directory-build.test.ts` named if it
   is the only one. CI `check` succeeds.

## Tests to run and what to report

Run the commands in criteria 4–8. In the PR body report: the content set, each conflict and its resolution, the
architecture line count before and after the move, every command with its result, and what you did not run.
