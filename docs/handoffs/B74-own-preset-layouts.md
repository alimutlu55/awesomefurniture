# B74 handoff: own presets carry a layout

## Context

B63 let a business add its own storage presets: a platform preset under its own name, category and starting size. They
start empty. Here an own preset may also carry a layout, in the design spec's form: the piece's boards, fills and
fronts as a `SketchNode`, plus the front style and handle. A new piece of that preset opens with the layout. For
example, joinery's Oak chest opens with four drawers.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D3 saved designs), "Rules for every task", the sections B63, B71 and B74.
3. `docs/sketch.md` and `docs/design-spec.md` (the `layout`, `fronts` and `handle` fields).
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B74-own-preset-layouts`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor fd0445ea HEAD` succeeds (`fd0445ea` is "Start B73").
- This task runs alone. If the orchestrator tells you the base moved, merge `origin/feature/business-studios` in before
  your next push.

## What must not change

- The public app and platform presets: goldens, baseline hashes, `piece-presets.test.ts`, `own-storage-presets.test.ts`.
- An own preset without a layout behaves exactly as today.
- Saved designs (D3): the layout is applied once, when a piece is created. A saved piece keeps its own sections, even
  when the business later changes or retires the preset.
- The design spec's codec and its messages (`design-spec-codec.ts`, `sketch-schema.ts`).

## What exists today (verified by the orchestrator at `fd0445ea`)

- `src/domain/construction/field-descriptors.ts`. Kinds (`:68–69`): `number`, `text`, `code`, `choice` (`multiple`
  makes an array of strings), `colour`, `asset`. There is no nested kind. `checkField(descriptor, value, lookup, path)`
  (`:86`) is a switch over the kinds and returns `FieldProblem { path, message }`. The comment at `:36–38` says the
  domain imports no packages and the zod codec "calls `checkField` and never restates a rule".
- `src/infrastructure/serialization/business-profile-codec.ts:26–34`. `fieldObject` maps `number` to `z.number()`, a
  multiple `choice` to `z.array(z.string())`, and every other kind to `z.string()`. Semantic problems come from
  `superRefine` → `checkEntry`, with paths mapped in `problemIssue` (`:17–20`).
- `src/domain/catalog/resolve-collection.ts:115–164`. `checkOwnItem` runs `checkField` per field at
  `<at>.<field.key>`, then `build(record, id, context)`, then `ownItem.check(item)`, with paths prefixed `<at>.`.
  `ownValues` (`:89–92`) keeps an own entry's `values`. B71's `sameValues` (`retirement.ts:71–80`) recurses through
  objects and arrays, so nested values compare as data.
- `src/domain/furniture/furniture-collections.ts:11–55`. `OWN_PRESET_FIELDS`, `buildOwnPreset`, `checkOwnPreset`, and
  `PIECE_PRESETS_COLLECTION`'s `ownItem`.
- Sketch:
  - `SketchNode = SketchCell | SketchSplit` (`domain/sketch/sketch.ts:28–65`). A cell has `fill`, `count?`, `front`,
    `hinge?`, `glass?`, `items?`, `boards?`. A split is `{ axis, at, a, b }`. `SketchPath` is a string of `a`/`b`
    steps, `''` being the root.
  - `sketchNodeSchema` (`infrastructure/serialization/sketch-schema.ts:9–22`) is the spec's zod schema. Its cells allow
    only fills `empty|shelves|drawers|rail`, `count` 1–40, `front`, `hinge` and `glass`.
  - `sketchToDesign(sketch, offersFitting, base, materials)` (`domain/sketch/sketch-design.ts:18–55`) keeps `base` and
    sets the size, sections, dividers, doors and fronts. It imports `default-design.ts` (`:4`), so `default-design.ts`
    cannot import it.
  - `sketchProblems(sketch, design, offersFitting, leaves)` (`sketch-rules.ts:69`) returns problems with a `SketchPath`
    or `'frame'`.
- The spec applies a layout in `build-from-spec.ts:149–158`: regular shape only; `sketchToDesign`, then
  `sketchProblems`, with paths mapped to `.layout.<step>…`; then fittings against the offer. Then fronts and handle at
  `:164–189` (`frontItems`, `notOffered`, `setHandle`, `savedFronts`).
- A new storage piece: `presetDesign(preset)` (`default-design.ts:20–23`), then `createEditorState(preset)`
  (`application/projects/editor-state.ts:15–19`), then `stampNewPiece(fresh, undefined, storagePieceStart(preset))`.
  Add furniture goes `addPiece` (`piece-commands.ts:305`) → `addCabinet` (`cabinet-piece-commands.ts:72`) →
  `initialDesign` (default `createEditorState`).
- The live check is `verifyPiece(makePiece(alone(design), 1))`, used in `business-own-presets-joinery.test.ts:77–79`.
- `joinery.json:312–321` has the own preset `{ "id": "oak-chest", "name": "Oak chest", "basedOn": "chest", "category":
  "chests", "widthCm": 100 }`. The platform `chest` (`piece-presets.ts:35–39`) is 80×90×45, has no doors, and offers
  the fittings `drawer`, `sdrawer`, `folded` and `shelf`.

## Decisions (decided by the orchestrator, 2026-12-10)

**1. A `sketch` field kind.** `FieldDescriptor` gains `{ kind: 'sketch'; key; label; optional?; help? }`. Its value is
a `SketchNode`.
- `checkField` checks the shape through a new pure domain function, `sketchNodeShapeProblems(value, path)`, in
  `domain/sketch/`. Its paths look like `<path>.a.b.count`. It accepts exactly what the spec's `sketchNodeSchema`
  accepts.
- The profile codec maps `sketch` to `z.unknown()`. Every shape problem comes from `checkField` through the existing
  `superRefine`, so the profile codec restates no rule.
- A test walks a table of node samples, valid and invalid (fills, counts 0/1/40/41, a split without `b`, unknown keys),
  and checks that `sketchNodeSchema` and `sketchNodeShapeProblems` agree on every one. That test is how the two shape
  rules stay one rule. Leave the spec's codec as it is.
- `fieldObject`, the form readers and the admin docs that switch on kinds handle the new kind. Find them with
  `grep -rn "case 'asset'" src`.

**2. The own preset's fields.** `OWN_PRESET_FIELDS` gains three optional fields:
- `layout` (`sketch`);
- `frontStyle` (`choice` from the `front-styles` collection);
- `handle` (`choice` from `handles`).

`buildOwnPreset` keeps them on the preset as `layout`, `frontStyle` and `handle`. The base `PiecePreset` type gains
these as optional fields; platform presets have none.

**3. Fit, by path.** `checkOwnPreset` builds the preset's layout on the piece it would make: the base preset's design at
the own starting size, through `sketchToDesign`. It refuses each `sketchProblems` entry at `layout.<step>…` (`'frame'`
at `layout`), and each fitting the base preset does not offer.
- If importing `sketch-design.ts` into `furniture-collections.ts` makes an import cycle, run this check as a catalog
  check in `catalog-checks.ts` instead, with the same paths under `collections.piece-presets.own[<i>]`. Say which one
  you chose.

**4. Applied once, at creation.** In `createEditorState` (application), after `stampNewPiece`: when the preset has a
`layout`, apply it to the stamped design with `sketchToDesign`. Use the stamped size and the offer's `offersFitting`.
Then write the front style and handle as `buildFromSpec` does (`savedFronts`; the handle as `setHandle` writes it,
  through a pure writer if no commands are in reach there).
- Every path that makes a new storage piece gets the layout: Add furniture, starter links and reset.
- Nothing in `default-design.ts` changes (decision 1's cycle).
- A layout the checks let through always applies. If it ever fails at runtime, throw. Never open the piece empty without
  saying why.

**5. Retirement.** B71 already compares `values` as data. Add a test: changing an own preset's layout under the same id
is refused, and the same layout with its keys in another order is allowed.

**6. Fixture.** `joinery.json`'s Oak chest gains `"layout": { "fill": "drawers", "count": 4, "front": "open" }`. Use the
cell form `sketchNodeSchema` accepts for four drawers with their own fronts and no door. If that form differs, use the
right one and say so.

## Work, in ordered commits

1. `sketchNodeShapeProblems` with its agreement test against `sketchNodeSchema` (decision 1).
2. The `sketch` field kind: `checkField`, the codec, and the kind switches.
3. The own preset's fields, build and fit check (decisions 2 and 3), with their tests.
4. Applying the layout at creation (decision 4), and the fixture (decision 6).
5. The retirement test (decision 5). Docs: `docs/business-studios.md` (own presets may carry a layout) and
   `docs/sketch.md` if it lists where layouts come from.

## Acceptance criteria

1. **Oak chest.** Under joinery, a new Oak chest is 100 cm wide with four drawers (from Add furniture, through the piece
   commands, and from `createEditorState`), and `verifyPiece(makePiece(alone(design), 1))` finds no critical defect.
2. **Refused by path.** In tests that build a profile:
   - `"count": 41` is refused at `collections.piece-presets.own[0].layout.count`;
   - a split without `b` at `…layout.b`;
   - a layout that does not fit (for example drawers in a part narrower than a drawer allows, or a fitting the chest
     does not offer) at the `layout.<step>` path `sketchProblems` names;
   - a `frontStyle` or `handle` the business does not offer at its field.
3. **Saved designs.** A piece made from the Oak chest saves and reopens with its drawers. After the business changes
   nothing but retires the preset, the piece still opens unchanged.
4. **One rule.** The agreement test passes, and `grep -n "z\." src/infrastructure/serialization/business-profile-codec.ts`
   shows no sketch shape rule.
5. **The public app is unchanged.** Goldens, baseline hashes, `piece-presets.test.ts`, `own-storage-presets.test.ts`
   and `business-own-presets-joinery.test.ts` pass with no fixture re-recorded, except the joinery fixture line in
   decision 6.

## Tests to run

- The new tests; `sketch*.test.ts`, `own-storage-presets.test.ts`, `business-own-presets-joinery.test.ts`,
  `business-profile*.test.ts`, `catalog-codec.test.ts`, `profile-sections.test.ts`, `retired-fixtures.test.ts`,
  `design-spec.test.ts`, `stamp*.test.ts`, `golden.test.ts`.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Not the full suite: CI runs it.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (commands and output lines).
- Where the fit check lives (decision 3), and the cell form of the fixture (decision 6).
- Differences from the handoff, with reasons, and what was not verified.
