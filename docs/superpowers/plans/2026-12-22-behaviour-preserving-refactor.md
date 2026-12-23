# Behaviour-preserving refactor, goals 1 to 3: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** no module imports itself in a circle, the fourteen most tangled functions read as named steps, the four slow paths are faster, and nothing the app builds, draws, saves, says or prices is different.

**Architecture:** the loops go by moving the few names low-level code needs into small modules that import nothing above them; no behaviour moves. Each tangled function keeps its name, signature and place, and calls steps that live beside it. Speed comes from not working out the same answer twice, held on the object the answer is derived from.

**Tech stack:** TypeScript 6 and the existing JavaScript, `node --import tsx --test`, no new dependency.

**Spec:** `docs/superpowers/specs/2026-12-22-behaviour-preserving-refactor-design.md`

## Global constraints

- Same results, same messages, same order of refusals and side effects (`checkpoint`, `report`, draws from `Math.random`). When a step could be tidier by changing any of these, it is not tidied.
- No test's expectation, golden, hash or fixture changes. A test file changes only on the import line of a name that moved. `src/domain/planner/wardrobe-planner.js`, `editor.html` and `editor.css` stay byte for byte (hash locked).
- A move is its own commit: the code that moves is the same text, only its imports and `export` differ.
- A moved name has one home. Every import in `src`, `tests` and `scripts` goes to it; no re-export is left behind.
- Files at most 400 lines, lines at most 240 characters. Every new file opens with a comment that says what it answers, in the words of the files beside it. Domain functions take `studioCtx` first; layers point down (domain, application, presentation; infrastructure and app outside).
- Furniture kinds are listed only in `furniture.ts`; ask the piece's traits or module, never add an `isKitchen(` call.
- Not touched: marketing pages, CSS, `scripts/check-*.cjs` (no longer run or written), and any file the task does not name, except for import lines.
- After an edit run the tests that read the changed file (`grep -rl "<module name>" tests`), `npm run typecheck`, `npm run typecheck:editor` and `npm run check:boundaries`. The whole suite runs once per task, by the one who merges it.
- "Decisions" are counted as in the spec: every `if`, loop, `case`, `catch`, `?:`, `&&`, `||` and `??` in a function's own body. A function inside it counts by itself, and may not be a way to hide a tangle: a step's helpers are at the top of a file, not nested.

## Review focus

1. A refusal that used to come second comes first (two things wrong in one spec, one drag, one saved file). Each step table below fixes the order; Task 4, 5 and 8 pin it with a test that has two faults at once.
2. A remembered answer read after its design changed in place: the piece is resized, and the old hinges or thickness show. Task 9 recomputes every remembered answer across the suite and the fingerprints and compares.
3. A step that returns early where the old code fell through (`return;` in an extracted function no longer leaves the caller). Task 6 and 7 pin the fall-through cases by name.
4. A module read before it has loaded, now that the order of loading differs: the editor opens blank. Task 1's test covers the loops; Task 10 loads every entry point.
5. A remembered answer handed out twice and changed by one reader. Task 9 freezes what it remembers.

---

### Task 1: The small loops, and the test that keeps loops out

**Files**
- Create: `tests/architecture/no-import-loops.test.ts`, `tests/helpers/runtime-imports.ts`
- Create: `src/domain/catalog/resolving-context.ts` (from `studio-context.ts`: `resolvingContext`), `src/domain/catalog/collection-gaps.ts` (from `profile-completeness.ts`: `collectionGaps`)
- Create: `src/domain/studio/fixtures/fixture-list.ts` (from `fixture-edit.ts`: `moveFixture`, with `swap` and `withFixtures`), `src/domain/studio/fixtures/fixture-boxing.ts` (from `fixture-setup.ts`: `standsOnFloor`, `standingAgainst`, `slideFixture` and what they need)
- Create: `src/domain/make/dxf-drawing.ts` (from `part-dxf.ts`: `DXF_LAYERS`, `contourPath`, and the types `DxfVertex`, `DxfEntity`, `DxfDrawing`)
- Move: `syncResizeFields` from `presentation/editor/resize-fields.js` into `presentation/editor/size-control.ts`

**Interfaces**
- Produces: `runtimeLoops(root: string): string[][]` in the helper: the groups of modules that reach themselves through imports that survive type stripping, each sorted, longest first. `import type`, `export type` and names marked `type` do not count.

- [ ] Write the test: `runtimeLoops('src')` has no group outside `STILL_LOOPED`, a list of the files of the two loops Tasks 2 and 3 take out; plus two cases on a made-up folder (a type-only circle is no loop; a two-file runtime circle is one).
- [ ] Run it with an empty list: fails naming five groups of 89, 17, 3, 2 and 2.
- [ ] Make the moves, one commit each. After each, the group it names is gone.
- [ ] The test passes with only the 89-file group left in `STILL_LOOPED`.

### Task 2: What is fixed about each kind of furniture

**Files**
- Create: `src/domain/furniture/furniture-traits.ts`, `src/domain/furniture/stand-choices.ts` (from `stand-choice.ts`: `standChoices`)
- Modify: `furniture-module.ts`, `furniture.ts`, `wardrobe-module.ts`, `kitchen-module.ts`, `construction/method-registry.ts`, and the importers that ask only fixed things
- Move: `isCoverUnit` from `kitchen/kitchen-design.ts` to `kitchen/kitchen-units.ts`
- Test: `tests/architecture/furniture-traits.test.ts`

**Interfaces**
- Produces, in `furniture-traits.ts`: `interface FurnitureTraits` (the module's fields that are values: `key`, `category`, `label`, `noun`, `mark`, `addLabel`, `autoDesign`, `doorFit`, `fittingFronts`, `shaped`, `sketch`, `sharedPlinth`, `slidingDoors`, `wallStrips`, with their comments moved with them), `FURNITURE_TRAITS: Readonly<Record<FurnitureKind, FurnitureTraits>>`, `furnitureTraits(design): FurnitureTraits`, and `furnitureKind`, `isKitchen`, `fittingsShowFronts`, `standsInRuns`, `takesSlidingDoors` moved here.
- `FurnitureModule extends FurnitureTraits`; each module spreads its traits and adds what it does. `appliesTo` in the method registry takes `FurnitureTraits`.

- [ ] Test first: `furnitureTraits` of a piece with no product is the wardrobe's, as `furnitureModule` answers; every module's fixed fields equal its traits; the record has exactly the kinds of `FURNITURE`.
- [ ] Add the traits; repoint every importer that asks only fixed things. A caller that needs `sizes`, `stands`, a new design or `FURNITURE` stays on `furniture.ts`.
- [ ] Move `standChoices` and `isCoverUnit`.
- [ ] Take the files that no longer loop out of `STILL_LOOPED`.

### Task 3: Doors, hinges and outer sizes without a circle

**Files**
- Create: `src/domain/wardrobe/door-fit.ts` (from `door-layout.ts`: `leafDecorId`, `leafGlass`, `leafClamped`, `leafThickness`, `doorThickness`, `leafKg`, `DoorFit`, `doorFit`, `frontInside`, `partitionInside`, `fittingDepthOf`)
- Create: `src/domain/wardrobe/door-leaf.ts` (from `door-layout.ts`: `DOOR_LIMITS`, `DoorArea`, `doorTop`, `doorBottom`, `doorLeafOutline`, `hingeEdge`, `autoLeafCount`, `leafHingeCount`)
- Create: `src/domain/wardrobe/hinge-rules.ts` (from `hinges.ts`: the hinge definitions, `HINGE_RULES`, `HINGE_LEAST_EDGE`, `hingesCarrying`, `hingesFor` and what they need; `hinges.ts` keeps choosing a leaf's hinge and placing it)
- Create: `src/domain/make/cargo-travel.ts` (`OPEN_PULL_RATIO`, `cargoTravel`), `src/domain/make/overall-of.ts` (`overallOf`)

- [ ] Make the moves, one commit per new file.
- [ ] `STILL_LOOPED` is empty: delete it, and the test asks for no loop at all.

### Task 4: Building a piece and a room from a spec

**Files:** modify `src/application/spec/build-from-spec.ts` (`makePiece`, 122 decisions) and `build-spec-room.ts` (`buildRoomPieces`, 85). Create `spec-piece-checks.ts`, `spec-piece-layout.ts`, `spec-piece-fronts.ts`, `spec-room-piece-checks.ts` beside them. Test: `tests/architecture/spec-piece-steps.test.ts`.

**Interfaces:** a step returns `readonly SpecProblem[]`; an empty list goes on. The caller pushes and stops, except where the old code pushed and went on (methods, strips, steps, opening stops, and the size and wall checks that are all said together).

| Step, in this order | Takes out |
| --- | --- |
| `askedPieceProblems` | preset, kind and shape on offer (each stops), then sizes, wall, place and side together |
| `addAskedPiece` | the call to `addCabinet`, and why it was refused |
| `putWhereAsked` | `keeps`, `bottom`, `place`, and what it runs into |
| `drawLayout`, `planContents` | the drawn layout; Auto design |
| `frontsNotOffered`, `dressFronts` | what the business does not offer; doors, handle, fronts |
| `finishPiece` | equal doors, corners, methods, strips, steps, opening stops |

For a room piece: `whichRoomPiece` (the one named, its kind), `roomPieceProblems` (wall, place and type rules), `addRoomPiece`, `applySetup`, `placeRoomPiece`, `sizeRoomPiece`, `finishRoomPiece`, in the order the code has them.

- [ ] Tests first, against the old code, so they pin what it says: a spec with two faults at once for each neighbouring pair of steps, and the exact `problems` list. They pass before and after.
- [ ] Split. No function over 30 decisions.

### Task 5: Kitchen commands and resizing

**Files:** modify `src/application/commands/kitchen-construction.ts` (`setKitchenConstruction`, 90), `src/application/commands/cabinet-piece-commands.ts` (`resize`, 59), `src/domain/kitchen/installation-layout.ts` (`planInstallationLayout`, 59). Create `kitchen-construction-change.ts`, `cabinet-resize.ts` beside the commands, `installation-steps.ts` beside the layout. Test: `tests/architecture/kitchen-construction-steps.test.ts`.

- `setKitchenConstruction`: `changedConstruction` (the new state or why not), `withSidePanels`, `fridgeSplitFits`, `cornerStripRefusal`, `syncSharedPanels` (partners whose panel is the same board), `collidesAnew`, `panelsCollide`, `tooTallNow`, `commitConstruction`.
- `resize`: `askedSize`, `shapeAtSize`, `applySize`, `undoSize` (the three places that put the piece back say it once; each keeps its own order of `discardCheckpoint` and `report`), `slopeNote`.
- `planInstallationLayout`: `mergeSharedBoards`, `closeFacingPanels`, `clearCornerStrips`, `clearWalls`; `notPlanned(input)` says "as it was, not valid" once.
- [ ] Tests first, against the old code: a refusal that is silent stays silent (`recordHistory` false), two refusals at once give the first, `checkpoint` and `discardCheckpoint` are called as often and in the same order.
- [ ] Split. No function over 30 decisions.

### Task 6: The 3D fittings and the assembly film

**Files:** modify `src/presentation/viewport/fitting-renderer.ts` (`mod`, 103) and `src/presentation/make/assembly-studio.ts` (`update`, 65). Create `drawer-fitting-renderer.ts`, `shelf-contents-renderer.ts`, `hanging-fitting-renderer.ts` beside the renderer, `assembly-step-words.ts` beside the studio. Test: `tests/architecture/assembly-step-words.test.ts`.

- `mod` works out one `FittingPlace` (what the old locals held: stock, front, core, boards' depth, `clears`, `slab`) and hands it to the renderer of its kind. Meshes are made in the same order: `Math.random` is drawn from in that order.
- `update`: `stepPhase(player)`, `stepCaption(piece, stage, phase, ...)`, `stepInstruction(...)` are pure and tested; `showPlayback` and `showGuide` write to the page.
- [ ] Tests first for the captions and instructions of every stage, with and without a cargo pull-out.
- [ ] Split. No function over 30 decisions.

### Task 11: A test that opens the whole editor (done before Task 7)

The engineering audit found that no test loads `mount-editor.ts`, `editor-runtime.ts`, `mount-editor-bindings.js`, `src/app/editor.ts` or `src/app/design-workspace.ts`. Task 7 and the later stages rewire them, so a test comes first.

**Files:** create `tests/helpers/mounted-editor.ts` and `tests/architecture/mounted-editor.test.ts`; a loader for the `?raw` and `?worker` imports Vite answers, beside the helper. One development dependency is allowed for the page itself (`happy-dom`, or `jsdom` where that one cannot do it): it is for tests only and never reaches the build. No file under `src` changes.

- [ ] The helper mounts the editor as `src/app/editor.ts` does, with a stand-in for WebGL only: the same scene, bindings and panels run.
- [ ] The test, on one mounted wardrobe: select it, change its width through the size field, add a fitting through the add menu, undo, redo, open and close Make, Drawings and Sketch, press Escape and Delete, then close the editor. After every step the saved design is what the same commands give without a page, and nothing was reported to `console.error` or thrown.
- [ ] A second case opens a kitchen, a third the workspace (`design-workspace.ts`): open, rename or switch, save, delete, with the in-memory repositories the project has.
- [ ] It runs in under 20 seconds and in `npm test` like every other file.

### Task 12: The port type files are checked like any other

**Files:** the 38 `*.ports.d.ts` in `src` become `*.ports.ts` (`git mv`), and the two other hand-written `.d.ts` where they can. `skipLibCheck` skips every `.d.ts`, so a type that cannot be found there silently becomes `any`.

- [ ] `npx tsc --noEmit --skipLibCheck false` names the faults first: `mount-editor-bindings.ports.d.ts:43` imports a file that is gone, `inspector-presenter.ports.d.ts` declares `studioCtx` twice (lines 5 and 33).
- [ ] Rename, then mend what the type check now finds, in types only: no line that runs changes. Importers keep their path (`./x.ports`).
- [ ] A test in `tests/architecture` says that no `.d.ts` under `src` declares the project's own types: only shims for what has none (Vite's suffixes, untyped packages) are left.

### Task 7: The editor's keys, suggestions, guides and drags

**Files:** modify `add-suggestions.js` (75), `bindings/keyboard.js` (66), `room-smart-guides.ts` (64), `studio-editor.ts` (`move`, 61), all in `src/presentation/editor/`. Create `suggestion-scores.ts`, `studio-drag.ts`, `room-guide-points.ts`, `bindings/cabinet-keys.js`. Test: `tests/architecture/suggestion-scores.test.ts`, `tests/architecture/editor-keys.test.ts`.

- `add-suggestions`: `SUITS: Record<kind, (space) => { s, why }>` in place of the `switch`; `whyItDoesNotFit`; `spaceDescription`.
- `keyboard`: `releaseOne` (what Escape lets go), `turnKey`, `moveKey`, `walkKey`, `deleteKey`, `letterKey`. Escape goes on to the keys below it where it did: the branches that returned still end the event, the rest do not.
- `roomSmartGuides`: `openingEdges`, `fixtureEdges`, `surfaceEdges`, `movingEdges` (which edges the field moves).
- `move`: one function per handle, `dragCorner`, `dragWall`, `dragOpening`, `dragDepth`, `dragTilt`, `dragLift`, each `(g, e) => ((t) => Studio | null) | null`; `move` picks one and goes as far as the room allows.
- [ ] Tests first: every key with a held door, a held board, a chosen fitting, a chosen divider and nothing chosen; every fitting's score in a high, a low and a full-height space.
- [ ] Split. No function over 30 decisions.

### Task 8: Saved files, fronts and free moves

**Files:** modify `src/infrastructure/serialization/project-codec.ts` (68), `src/domain/drawings/fronts.ts` (`piecefronts`, 60), `src/domain/geometry/wardrobe-rules/movement.js` (`planFreeMove`, 65). Create `cabinet-agreement.ts` beside the codec, `kitchen-piece-fronts.ts` beside the fronts, `free-move.js` beside the movement rules. Test: `tests/architecture/cabinet-agreement.test.ts`.

- Codec: `unitTypeIssues`, `stockIssues`, `partStockIssues`, `layoutIssues`, `shapeIssues`, `placementIssues`, each returning messages in order; the schema adds them.
- `piecefronts`: `wardrobeBayInside`, `cornerPulloutFronts`, `cargoFronts`, `sideHungFronts`, `pullOutFronts`, `bayShelves`, `doorFronts`, writing into one result in today's order.
- `planFreeMove`: `refitAround`, `placedItem` (what it saves of its width and side), `settleLayouts`, `overlapProblem`, `moveNote`.
- [ ] Tests first: a saved file with two faults keeps the order of its issues.
- [ ] Split. No function over 30 decisions.

### Task 13: The small points the reviews left

None changes what the app does; each is one line to a few.

- [ ] `make/overall-of.ts:7`: the comment says what the size is of, without "the same".
- [ ] `application/spec`: `finishPiece` hands its strips to `closeToWalls`, which makes a second `createSpecStrips`; the wall id is built by `wallId` in one place.
- [ ] `commands/cabinet-resize.ts`: the header names the one thing it says itself (`settleWidth`). `InstallationPose` lives where `installation-steps.ts` need not import it back from `installation-layout.ts`.
- [ ] `viewport/fitting-place.ts`: the comment over `fittingPlace` is wrapped like its neighbours. `tenth` is defined once for `movement.js` and `free-move.js`.
- [ ] `suggestion-scores.test.ts`: a case on each side of every threshold in `SUITS`; planted faults in the thresholds turn it red. The cards of `add-suggestions.js` get a typedef in place of `any[]`. `WALL_TARGETS` in `room-smart-guides.ts` is the length of the list it counts.
- [ ] `scripts/architecture-baseline.json`: `studio-editor.ts` names four kinds, not five.
- [ ] `domain/planner/wardrobe-planner.d.ts` declares project types (`PlannerProposal`, `PlannerMetrics`, `PlannerConfig` and others) that no type check covers: they move to a `.ts` beside it, and the `.d.ts` only types the locked file. The two reasons in `port-types-checked.test.ts` and the comment in `inspector-presenter.ports.ts:4` (probed resizes keep to the business's catalog) say exactly what is true.

### Task 9: The slow paths

**Files:** modify `src/domain/make/make-construction.ts` (`constructionOf`) and `src/domain/geometry/outline-overlap.ts`, then what the profile names next. Test: `tests/architecture/remembered-answers.test.ts`.

- [ ] Record before: a wardrobe resize step with its redraw, the largest ready-made kitchen from its spec, its Make report, Auto design at 160 cm. Nothing else running, best of five.
- [ ] `constructionOf(design)` remembers per saved `construction` object in a `WeakMap`, and freezes what it returns. Test: the same object gives the same answer; a design given another `construction` gives another; a frozen answer cannot be changed.
- [ ] Prove it: a temporary build that recomputes every remembered answer on every read and throws on a difference passes the whole suite and every fingerprint. The proof is not committed.
- [ ] The design check (`engine-service.ts`, `refresh`) is the fifth slow path, from the audit: 68,559 calls of `constructionOf` in one check. Where a lasting memory cannot be proved, it lasts one check, through `derivedOf` inside `derivingOnce`.
- [ ] Profile again and take the next cost the same way, until no single cause is above a tenth of a path or the remaining ones need another algorithm. Each is its own commit with its numbers.
- [ ] Record after, in the pull request.

### Task 10: Exports nothing reads, and the final check

- [ ] Remove the 40 exports no file in `src`, `tests`, `scripts`, `examples`, `supabase` or an HTML page reads: the code where nothing in its own file reads it either, else the word `export`. `npm run typecheck` and the suite pass.
- [ ] `npm run check` passes in full, split as CI splits it.
- [ ] The fingerprints of every section equal those of `develop` at the last merge (now `252ce44e`).
- [ ] Every entry point of the build loads in a browser with no error in its console.
- [ ] The spec's first three goals, each with its number, go in the pull request to `develop`. It is opened after Task 3 and kept up to date.
