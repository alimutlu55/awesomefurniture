# The other tangled functions: implementation plan for stage 4

**Paused:** tasks 27, 28 and 30 are in. The rest is paused by the owner's decision of 2026-12-23, until the files are in their modules.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** no function in `src` has more than 30 decisions of its own, except where the report of its task says why it reads better whole; nothing the app does is different.

**Architecture:** as in stage 2: each function keeps its name, signature and place and calls steps beside it, at the top level of its file or of a new one next to it. 89 functions in 12 tasks with disjoint files, up to four tasks at a time, each in its own worktree.

**Tech stack:** as before, no new dependency.

**Spec:** `docs/superpowers/specs/2026-12-22-behaviour-preserving-refactor-design.md`, goal 4.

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

- A flat function that is one table or one list of defaults may stay over 30 when a split would only spread it out. Turn it into a real table where that reads better; otherwise leave it and say why in the report. A split has to make the next change easier, not only the count smaller.
- The four functions of `wardrobe-planner.js` stay (hash locked).

## Review focus

1. Two faults at once: the first refusal stays the first.
2. A step that returns where the old code went on, or goes on where it returned.
3. A value read before a change in place, now read after it.
4. A list whose order nobody looks at in a test, but a person sees: findings, cards, boards, lines.
5. Code no test loads today (`session-bootstrap.ts`, most of Sketch and Make's screens): pinned before it is split.

## The same steps for every task

- [ ] Pin what the old code does where no test does yet, committed on its own, passing on the old code.
- [ ] Split; every commit passes the type checks and `npm run check:boundaries`.
- [ ] The oracle: old and new code on the same seeded inputs, a few thousand cases or more, every branch reached or named as not reached; 0 different.
- [ ] The fingerprint sections of the task, where it has any: 0 different.
- [ ] The tests that read the changed files, the source-reading tests, the loop test, both type checks and the boundaries.

---

### Task 20: The planner that designs an inside

**Files** (decisions today in brackets):
- src/domain/planner/layout-score.ts (the scoring callback, 47)
- selection-search.ts `searchStorageLayouts` (46)
- selection-modules.ts `modulesFor` (43)
- storage-compartments.ts `finishStorageCompartments` (42)
- storage-envelope.ts `completeStorageEnvelope` (41)
- selection-planner.ts `designAll` (36)

**Fingerprint sections:** planner

The order in which layouts are tried and the score of each decide what a person is offered: compare every intermediate list, not only the winner. `wardrobe-planner.js` stays as it is.

### Task 21: Drawings and plans

**Files** (decisions today in brackets):
- src/domain/drawings/plan-view.ts `planView` (43)
- plan-dimensions.ts `planDimensions` (35)
- plan-clearances.ts `planClearances` (33)
- cabinet-boards.ts `cutBoards` (40)
- manufacturing-rules/hardware-thickness.ts (44)
- manufacturing-rules/swing.ts `swing` (32)

**Fingerprint sections:** drawings fit

The order of boards, lines and findings is part of the result.

### Task 22: Boards, hardware and machine files

**Files** (decisions today in brackets):
- src/domain/make/board-stock-selection.ts `applyBoardMaterial` (47)
- make-verify.ts (37)
- make-fixing.ts `entryOf` (37)
- make-hardware.ts (33)
- src/domain/hardware/piece-hardware.ts `pieceHardware` (38)
- src/domain/factory/part-program.ts `compilePartProgram` (31)
- src/domain/factory/cam/cix-post.ts `partProgramToCix` (33)
- cam/dxf-post.ts `partProgramToDxf` (31)

**Fingerprint sections:** kitchen fit

A machine file is compared byte for byte.

### Task 23: The catalogue, sets and a kitchen from a spec

**Files** (decisions today in brackets):
- src/domain/catalog/stamp-defaults.ts `applyDefaults` (48)
- profile-merges.ts `mergeCollectionIds` (38)
- resolve-collection.ts `resolveCollection` (36)
- src/domain/construction/field-descriptors.ts `checkField` (40)
- src/domain/sets/set-shape.ts `pieceProblems` (41)
- src/application/spec/place-piece.ts `placePiece` (46)
- build-spec-kitchen.ts `buildUnit` (43)
- spec-steps.ts `readStep` (33)

**Fingerprint sections:** rooms kitchen

Refusals keep their order: test specs, sets and profiles with two faults at once. What a resolved catalogue shares or copies stays shared or copied.

### Task 24: Doors, fronts, hinges and pull-outs

**Files** (decisions today in brackets):
- src/domain/wardrobe/front-styles.ts `frontsProblems` (41) and `slidingProblems` (36)
- src/domain/furniture/part-capabilities.ts `frontCapabilities` (39)
- src/domain/wardrobe/shape/wardrobe-shape.ts `shapeProblems` (32)
- front-clearance.ts (32)
- door-hinges.ts `solveDoorHinges` (31)
- src/domain/kitchen/cargo-pullout.ts `cargoPulloutGeometry` (37)

**Fingerprint sections:** fit drawings

`frontsProblems` and `shapeProblems` guard saved designs: every message, its path and its order stay.

### Task 25: Moves, gaps and the room

**Files** (decisions today in brackets):
- src/domain/geometry/wardrobe-rules/corner-fit.ts `cornerProblem` (36)
- attachments.js `fit` (34) and `moveWithAttachments` (36)
- edge-resize.ts `resolveVerticalEdge` (35)
- src/domain/interior/shelf-boards.ts `removeShelfBoard` (33)
- src/domain/pieces/cabinet-placement.ts `placeCabinet` (53)
- src/domain/studio/view-cutaway.ts `viewCutaway` (54)
- scene-gaps.ts `gapsAround` (52)
- studio-ceiling.ts `ceilingProblems` (35)
- studio-validation.ts `studioProblems` (33)

**Fingerprint sections:** commands fuzz

Which objects change in place and which are copies stays as it is.

### Task 26: Commands and the saved scene

**Files** (decisions today in brackets):
- src/application/commands/scene-measurements.ts `read` (48)
- src/application/engine/engine-fixes.ts `applyFix` (42)
- src/application/commands/make-commands.ts `setConstruction` (35)
- align-commands.ts `alignSnap` (34)
- item-commands.ts (31, line 287)
- src/application/projects/editor-mapper.ts (33 and 35, lines 47 and 105)

**Fingerprint sections:** commands fuzz

The calls of `checkpoint`, `discardCheckpoint` and `report` are compared in order. The mapper turns a saved design into a scene and back: compare both ways, with damaged and old saves.

### Task 27: Servers, usage and start

**Files** (decisions today in brackets):
- src/infrastructure/mcp/mcp-http.ts `handleMcp` (41)
- src/infrastructure/gemini/design-image-handler.ts `handleDesignImage` (40)
- src/application/analytics/make-usage.ts `handle` (37)
- src/app/agent-actions.ts `stepOffer` (31)
- src/app/session-bootstrap.ts `prepareSession` (32)

**Fingerprint sections:** none reach these files; the oracle is the proof.

These answer requests and spend a person's credits: the status, headers, body, the order of checks (who asks, how often, how much), and what is charged or given back on every way out are compared against recorded stand-ins of the ports. No test loads `session-bootstrap.ts` today: pin what it does first.

### Task 28: Sketch

**Files** (decisions today in brackets):
- src/presentation/sketch/sketch-canvas.ts `sketchCanvasMarkup` (55)
- sketch-rulers.ts `sketchRulersMarkup` (52)
- sketch-sheet.ts (34 and 31, lines 289 and 112)
- src/domain/sketch/ink/ink-shape.ts `inkShape` (45)
- ink/ink-boards.ts `tryJoinCorner` (32)
- src/domain/sketch/sketch-recognize.ts `recognize` (41)
- sketch-keep.ts `keep` (37)

**Fingerprint sections:** none reach these files; the oracle is the proof.

Markup is compared as text. Strokes: use tests/helpers/hand-strokes.cjs, shaken with a seeded generator.

### Task 29: What the 3D picture is made of

**Files** (decisions today in brackets):
- src/presentation/viewport/cabinet-renderer.js `build` (46)
- cabinet-layout-renderer.js `buildCabinet` (36) and its callback (39)
- label-layout.js (41)
- smart-guide-overlay.ts `candidates` (46)
- src/presentation/make/make-fittings-3d.ts (44 and 31, lines 277 and 100)
- assembly-targets.ts `assemblyTargets` (41)
- make-view.ts (32, line 327)

**Fingerprint sections:** three

Meshes are made in the same order, `Math.random` is drawn from as often; compare the whole tree as Task 6 did (/tmp/t6 holds its scripts).

### Task 30: The editor's pointer and item tools

**Files** (decisions today in brackets):
- src/presentation/editor/bindings/canvas.js (45)
- item-actions.js `updateItemBar` (43)
- scene-selection.js `pick` (38)
- editor-gestures.js `previewAt` (38)
- cabinet-drag.js `moveWardrobeFromPointer` (34)
- room-tool-actions.js `roomToolAction` (33)

**Fingerprint sections:** none reach these files; the oracle is the proof.

Compare the calls made in order and what is written to the page, as Task 7b did (/tmp/t7b holds its scripts). `editor-wires.test.ts` lists what it does not notice: pin what you touch of that first.

### Task 31: The editor's room fields, marks and panels

**Files** (decisions today in brackets):
- src/presentation/editor/measure-marks.ts `place` (41)
- studio-fields.ts `fields` (38) and `render` (31)
- studio-2d-planner.ts `render` (37)
- studio-2d-dimensions.ts `selectedDimensions` (31)
- scene-smart-guides.ts `cabinetSmartGuides` (35)
- material-panel.ts `render` (36)
- selection-title.ts `describe` (31)
- room-wiring.ts (31, line 166)

**Fingerprint sections:** none reach these files; the oracle is the proof.

Markup is compared as text, guides and marks as whole lists.

