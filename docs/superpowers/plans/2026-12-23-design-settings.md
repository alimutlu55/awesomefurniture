# Settings described once: plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** every setting of a piece's design is described in one list, and leaving one out stops the build.
**Architecture:** `DESIGN_SETTINGS` in `src/domain/design/design-settings.ts` has one entry for each key of `EditorDesign`: how it is
saved, whether the 3D view shows it, and how the Changes tab tells it. The mapper, the saved form's type, the save format, the two
redraw lists and the change history read that list. What needs its own code (sizes, bays, fittings, fronts) keeps it, and the list says so.
**Spec:** step 1 of https://claude.ai/artifact/BCii3FJCzn6KivYkQbPjeB
**How:** built in one session (the owner chose "Start now" on 23 December 2026), test first, one pull request to develop.

## Global constraints
- Every saved design opens and saves to the same text, byte for byte. The format and its version do not change.
- Domain imports no package and no other layer.
- No file of pull request 124 is touched beyond what this list names.
- Two visible changes, both from settings that were forgotten: the Changes tab tells the edits it misses today, and the 3D view
  draws storage boxes and long hanging again when their sizes change.

## The eight lists
| Today | After |
| --- | --- |
| `EditorDesign` | stays: the type of each setting |
| `Wardrobe`, 23 repeated fields | taken from `EditorDesign` for what the list saves as it is |
| `sceneToProject`, `projectToScene` | `savedAsIs(design)` for those 23 |
| the wardrobe schema | stays; the compiler refuses it when one of the 23 is missing |
| `sceneGeometryFingerprint`, `wardrobeDesignFingerprint` | `drawnSettings(design)` |
| `pieceChanges` | its own words stay; `toldChanges(before, after)` tells the rest |

## Tasks

### 1. Record today
- [ ] A script outside the repository, run on develop and on the branch: for every piece preset, every kitchen unit, every starter
  layout and the saved fixtures, the saved text, the reopened scene and the change history between neighbours. Kept as the "before".

### 2. The list
Files: create `src/domain/design/design-settings.ts`; test `tests/architecture/design-settings.test.ts`.
Produces:
- `interface DesignSetting { saved: 'as-is' | 'mapped'; drawn: boolean; told: 'own-words' | Told | Untold }`,
  `Told = { kind: ChangeKind; words: string }`, `Untold = { silent: string }` (why)
- `DESIGN_SETTINGS`, `as const satisfies Record<keyof EditorDesign, DesignSetting>`
- `type SavedAsIs`, `savedAsIs(from: Pick<EditorDesign, SavedAsIs>)`: a copy of those that are set
- `drawnSettings(design: EditorDesign): unknown[]`
- `toldChanges(before: EditorDesign, after: EditorDesign): Told[]`, one for each wording
- [ ] Tests, over a sample `Record<keyof EditorDesign, …>`, so a new setting must be sampled:
  - `savedAsIs` leaves out what is not set, and shares no object with the design
  - every setting survives save, the codec and reopening
  - every drawn setting changes both fingerprints; the others change neither
  - every setting that is not silent is told by `diffScenes`; a silent one is not
- [ ] Run: the tests fail (no such module). Write it. The first test passes.

### 3. Saving and opening
Files: `editor-mapper.ts`, `wardrobe.ts`, `project-codec.ts`.
- [ ] `Wardrobe extends Pick<EditorDesign, SavedAsIs>`; the mapper spreads `savedAsIs`; the schema's fields `satisfies` a record of `SavedAsIs`.
- [ ] Check: `npx tsc --noEmit`, the round-trip test, and with one key taken out of the schema the compiler names it.

### 4. Drawing again
Files: `cabinet-build-cache.js`.
- [ ] Both fingerprints use `drawnSettings`. `profile` becomes drawn: `fitting-renderer.ts` reads the box sizes and the long drop from it.
- [ ] Check: the fingerprint test, `editor-edit-cost`, `persistent-separators`.

### 5. The Changes tab
Files: `scene-diff.ts`.
- [ ] After its own lines, `pieceChanges` adds `<name>: <words> changed` for each of `toldChanges`.
- [ ] Test: plinth to floor through `setPieceStand` is one line, "how it stands changed".

### 6. Prove it
- [ ] The "before" and the "after" of task 1 are the same but for added change lines.
- [ ] Boundaries, both type checks, the full test suite, the build. Then the pull request.

## Review focus
- A setting that is `undefined` but present as a key: left out of the saved design, as today.
- Both end panels change when one is set: one line, not three.
- What the app keeps for itself (`endPanelSides`, after joining kitchen units) makes no line of its own.
- Undo: the edit and its undo each make a line, as sizes do.
- A design opened from an older save makes no change line.
