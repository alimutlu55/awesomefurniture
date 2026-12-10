# B75 handoff: own presets in Sketch

## Context

Sketch's "Start from" shows ready pieces, and four of them are storage pieces (chest, sideboard, TV unit, shoe cabinet).
Today a storage template builds a plain wardrobe at the chest's size, not a chest: the sheet forgets the preset when
it draws the template out, and `addPiece` adds a piece by size only. This task makes a storage template build its
preset's piece. It also shows a business's own presets (B63) as templates, drawn with their own layout (B74) or their
base preset's, at the size they start at. Example: under joinery, the Oak chest is a template and builds a 100 cm Oak
chest with four drawers.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D3 saved designs), "Rules for every task", the sections B23, B63, B74
   and B75.
3. `docs/sketch.md` (the Catalogue and Sheet rows) and `docs/business-studios.md` (own presets).
4. `docs/handoffs/B74-own-preset-layouts.md`: what B74 added (an own preset's `layout`, `frontStyle`, `handle`; the
   layout applied in `createEditorState`).
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B75-own-presets-in-sketch`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: the commit "Mark B74 done" is an ancestor of `HEAD`
  (`git log --oneline origin/feature/business-studios | grep "Mark B74 done"`). B75 builds on B74's `layout` field.
- This task runs alone. If the orchestrator tells you the base moved, merge `origin/feature/business-studios` in before
  your next push.

## What must not change

- The public app outside Sketch: goldens, baseline hashes, `piece-presets.test.ts`, `own-storage-presets.test.ts`,
  `business-own-presets-joinery.test.ts`.
- `SKETCH_CATALOG` (the platform's templates, used by the marketing page): the same ids, names, order and sketches.
  `sketch-catalog-offer.test.ts`'s existing assertions keep passing as they are.
- Wardrobe templates and Draw your own with no template build exactly as today (a plain wardrobe).
- Redraw (the Sketch tool on a selected piece) keeps the piece it redraws: its preset, name and kind never change, even
  when a storage template is dropped on its sheet.
- Add furniture, starter links and the spec: a piece added with a preset and no asked size is stamped at the preset's
  starting size, as today.

## What exists today (verified by the orchestrator at `cf640408`)

- **The catalogue.** `src/domain/sketch/sketch-catalog.ts`.
  - `SketchTemplate` (`:10–17`) has `id`, `group`, `name`, `sketch` and an optional `preset`.
  - `storage(startOf, id, inside)` (`:50–54`) makes a storage template: the preset's start size, the preset's name, and
    the layout drawn by `inside(W, H)`.
  - `sketchCatalog(startOf)` (`:57–89`) lists the templates. The storage ones are `chest` (four drawers), `sideboard`,
    `tv-unit` and `shoe-cabinet`.
  - `SKETCH_CATALOG` (`:91`) is the platform's catalogue, at the presets' own sizes.
- **The offer.** `src/domain/sketch/sketch-catalog-offer.ts`.
  - `SketchOffer` (`:7`) picks `offersKind`, `offersPreset`, `offersFitting` and `offersSketchTemplate` from
    `FurnitureOffer`.
  - `pieceOf` (`:13–23`) builds the template's piece as `sketchToDesign(template.sketch, offer.offersFitting)`. There is
    no base, so the piece is a wardrobe even for the chest template, and its kind is a wardrobe's.
  - `offeredSketchTemplates` (`:29–35`) keeps a template when `offersSketchTemplate(id)` holds, its preset is offered,
    and its kind and every fitting are offered.
- **The offer's presets.** `furnitureOffer` (`domain/furniture/furniture-offer.ts:71`) has `storagePresets`: the
  offered presets whose kind is offered. A business's own ones are those with `basedOn` (B63). Joinery's Oak chest has
  the id `b:joinery:oak-chest` (`business-own-presets-joinery.test.ts:35`), and `storagePieceSize` gives it
  `{ w: 100, h: 90, d: 45 }` (`:56`).
- **The sheet.** `src/presentation/sketch/sketch-sheet.ts`.
  - The templates shown are `offeredSketchTemplates(offer, sketchCatalog(startOf))` (`:51`).
  - A tap on a template (`:332–333`) commits `drawingFromSketch(template.sketch, { x: 0 }, drawing.boardThickness,
    drawing.plinthHeight)`. The template's `preset` is dropped here.
- **The drawing.** `SketchDrawing` (`domain/sketch/sketch-panels.ts:29–39`) has `version`, `d`, `boardThickness`,
  `plinthHeight`, `panels`, `marks` and `fronts`. `drawingFromSketch` (`sketch-recognize.ts:177–200`) carries
  `fronts` from the sketch to the drawing, and `recognize` (`:96–153`) carries it back (`:151–153`). `Sketch`
  (`sketch.ts:67–76`) has `version`, `w`, `h`, `d`, `root` and `fronts`.
- **Building.** `src/presentation/sketch/sketch-wiring.ts`.
  - `finish` (`:52–75`), for a new piece: `commands.check(sketch)`, then `addPiece({ w, h, d })` (`:61`), then
    `commands.apply(piece, sketch)`.
  - `openNew` (`:79–86`) and the `track` call (`:70–73`) take their base from
    `stampNewPiece(createInitialDesign()).design`.
  - `addPiece` is wired in `editor-runtime.ts:261` as `inspector.addCabinet(false, 'regular', undefined, size)`.
- **The commands.** `src/application/commands/sketch-commands.ts`. `check(sketch, base?)` (`:31–34`) builds on `base`,
  else on `stampNewPiece(createInitialDesign()).design`. `apply` (`:36–43`) assigns the design onto the new piece's
  state, which keeps the state's `piecePreset`.
- **Adding a piece.** `addCabinet` (`cabinet-piece-commands.ts:72–102`).
  - It builds the state with `initialDesign(size.preset)`, which is `createEditorState(preset)`.
  - For a preset, the stamped size wins over an asked size (`:78`):
    `asked = { ...size, w: state.w, h: state.h, d: state.d }`.
  - It names the piece after the preset (`:100`, `namePiece`).
  - `CreationSize` (`place-created-cabinet.ts:17–21`) already has `preset`. No caller today passes a preset together
    with `w`, `h` or `d`. The callers are Add furniture (`add-menu-presenter.js:79`), `addPiece`
    (`piece-commands.ts:317`) and starter links (`build-starter-design.ts:22`), and each passes `presetChoice(id)` only.
- **A preset's new design.** `presetDesign(preset)` (`domain/wardrobe/default-design.ts:20–23`) and
  `createEditorState(preset)` (`application/projects/editor-state.ts:15–19`). After B74, the latter also applies an own
  preset's `layout`.

## Decisions (decided by the orchestrator, 2026-12-10)

**1. The sketch remembers its preset.** `Sketch` and `SketchDrawing` each gain `readonly preset?: string | undefined`:
the storage preset the drawing is a piece of.
- `drawingFromSketch` carries it from the sketch to the drawing, and `recognize` carries it back, exactly as `fronts`
  is carried.
- Every edit keeps it: `addPanel`, `movePanel`, `removePanel`, `stretchPanel`, `markSpace`, `setPanelGap` and
  `tidyFrame`. If one of them rebuilds the drawing without spreading it, fix that one.
- Dropping a template without a preset clears it. An empty frame (no panels left) clears it too, so a fresh drawing is a
  wardrobe again.
- The sheet's template tap commits `{ ...drawingFromSketch(…), preset: template.preset }` (or passes the preset through
  `drawingFromSketch`; choose one).

**2. A new piece is made from its preset.**
- `sketch-commands.ts`: `check(sketch)` with no base builds on `createEditorState(sketch.preset)` (the design part),
  not on a plain wardrobe. With `sketch.preset` absent, this is the same plain stamped wardrobe as today.
- `sketch-wiring.ts`:
  - `finish` calls `addPiece({ w, h, d, ...presetChoice(sketch.preset) })`.
  - The `track` base uses the same preset.
  - Redraw ignores `sketch.preset`.
- `addCabinet`: an asked `w`, `h` or `d` wins over the preset's stamped size. Change `:78` so that the stamped size fills
  only the axes not asked for, for example `{ w: state.w, h: state.h, d: state.d, ...definedAxes(size) }`. No caller
  passes both today (see above), so Add furniture, starter links and the spec do not change. The comment at `:77` says
  why: a sketch's size is asked, and a storage piece's stamped size fills the rest.
- The new piece is named after its preset ("Chest of drawers 2", "Oak chest 2") by the existing `namePiece`.

**3. The offer builds a template's piece from its preset.** `pieceOf` builds on `presetDesign(piecePreset(preset))`
when the template has a preset. So the chest template's kind is a chest's kind and its fittings are checked as a
chest's. The WeakMap cache stays as it is.

**4. Own presets are templates.**
- `sketch-catalog.ts`: the storage layouts become one table keyed by platform preset id,
  `STORAGE_LAYOUTS: Record<string, (W, H) => SketchNode>` holding today's four `inside` functions. The platform
  templates are made from it, in the same order, with the same ids and names. `SKETCH_CATALOG` is unchanged.
- `sketchCatalog(startOf, own: readonly PiecePreset[] = [])`, after the platform templates and in the order of `own`,
  gives each own preset (one with `basedOn`) a template:
  - `id`: the preset's id;
  - `group`: `'storage'`;
  - `name`: the preset's name;
  - `preset`: its id;
  - `sketch`: at `startOf(id)`, with a root that is the preset's `layout` (B74) if it has one, else its base preset's
    `STORAGE_LAYOUTS` entry drawn at that size.
  An own preset with neither gets no template.
- Build the own layout's sketch the way B74 does. B74 builds it inline in `presetLayoutDesign`
  (`domain/furniture/preset-layout.ts`) as `{ version: SKETCH_VERSION, w: base.w, h: base.h, d: base.d, root: layout }`.
  Move that into one exported function in `preset-layout.ts` (for example `presetLayoutSketch(layout, size)`), as a move
  commit of its own, and use it in both places. Never build a layout's sketch a second way.
- `offeredSketchTemplates`: a template whose preset is an own preset is offered when `offersPreset(id)` holds and its
  kind and fittings are offered. `offersSketchTemplate` narrows only the platform's templates. The reason: the
  `sketch-templates` collection lists platform ids only, and a business that offers its own preset means it to be
  built.
- The sheet passes `offer.storagePresets.filter(preset => preset.basedOn)` as `own`. `SketchOffer` gains
  `storagePresets` (picked from `FurnitureOffer`), so the sheet's ports do not grow.

**5. The boards of a storage drawing.** When a template with a preset is dropped, the drawing's `boardThickness` and
`plinthHeight` are those of a new piece of that preset: `wardrobePanelThickness` and `plinthOf` of
`createEditorState(preset)`. Today they come from the plain wardrobe. Give the sheet a port for them, for example
`boardsOf(preset?: string): { boardThickness: number; plinthHeight: number }`, wired in `sketch-wiring.ts` next to
`startOf`, typed in `sketch-sheet.ports.d.ts`. If they are always equal to the wardrobe's under every fixture, still
wire the port, and say so in the PR.

## Work, in ordered commits

1. A move only: `STORAGE_LAYOUTS` in `sketch-catalog.ts` (decision 4, first bullet). `SKETCH_CATALOG` is unchanged
   (`sketch-catalog-offer.test.ts` passes untouched).
2. The preset on `Sketch` and `SketchDrawing`, carried through every edit (decision 1), with a test.
3. A new piece made from its preset (decisions 2 and 3), with tests. This is the first fix the plan names: the chest
   template makes a chest.
4. Own presets as templates (decision 4) and the boards of a storage drawing (decision 5), with tests under joinery.
5. Docs: `docs/sketch.md` (the Catalogue row: storage templates build their preset; a business's own presets are
   templates) and `docs/business-studios.md` (own presets in Sketch). Tick B75's criteria in
   `docs/multi-tenant-tasks.md`.

## Acceptance criteria

1. **The platform chest.** With no business installed, building the `chest` template as dropped gives a piece with
   `piecePreset: 'chest'`, `w 80`, `h 90`, `d 45`, four drawers and no doors, named "Chest of drawers <n>". Test it
   through `createSketchCommands` and `addCabinet` (scene commands); a test of the domain alone is not enough. The other
   three storage templates build their own presets too (one loop over the templates with a preset).
2. **A resized template.** The chest template dropped, then widened to 90 cm on the sheet, builds a chest 90 cm wide
   (`piecePreset: 'chest'`, `w 90`). The asked size wins.
3. **The preset survives editing.** A test drops the chest template, adds a board, moves it, removes it, marks a space,
   and still reads `preset: 'chest'` from `recognize`. Removing every panel clears it. Dropping `wardrobe-2` clears it.
4. **Joinery's Oak chest.** With joinery installed (its own test file: one catalog per file):
   - the templates the sheet shows include `{ id: 'b:joinery:oak-chest', group: 'storage', name: 'Oak chest' }`, after
     the platform `chest`, with a sketch of `w 100, h 90, d 45`;
   - building it gives `piecePreset: 'b:joinery:oak-chest'`, `w 100`, the four drawers of its layout, named
     "Oak chest <n>";
   - `verifyPiece(makePiece(alone(design), 1))` finds no critical defect.
5. **An own preset without a layout.** A test profile with an own preset based on `sideboard` and no layout shows a
   template drawn with the sideboard's layout at its own start size, and builds that preset.
6. **Nothing else changes.** `sketch-catalog-offer.test.ts`'s existing assertions pass untouched, so the platform's
   templates and the minimal business's are as before. Goldens, baseline hashes, `piece-presets.test.ts`,
   `own-storage-presets.test.ts` and `business-own-presets-joinery.test.ts` pass with no fixture re-recorded. Redraw of an
   existing wardrobe with the chest template dropped on it stays a wardrobe (a test).

## Tests to run

- The new tests; `node --import tsx --test tests/architecture/sketch*.test.ts`, `own-storage-presets.test.ts`,
  `business-own-presets-joinery.test.ts`, `piece-presets.test.ts`, `golden.test.ts`.
- The Sketch Playwright scripts `scripts/check-sketch-build-refused.cjs` and `scripts/check-sketch-redraw-fittings.cjs`
  (Vite on port 4173; in a cloud session use `/opt/node-tools/node_modules/playwright`, see `CLAUDE.md`).
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Not the full suite: CI runs it.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (commands and output lines).
- Where the own layout's sketch is built (decision 4), and whether the boards port changed any value (decision 5).
- Differences from the handoff, with reasons, and what was not verified.
