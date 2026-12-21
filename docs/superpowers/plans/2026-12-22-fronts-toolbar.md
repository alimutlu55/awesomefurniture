# Fronts toolbar: plan

**Goal:** one Front tool for every door and drawer, with a drawer's own style and handle.
**Spec:** docs/superpowers/specs/2026-12-22-fronts-toolbar-design.md
**How:** built in one session (the owner approved the whole build). No tests between tasks; one full run at the end.

## Data
`EditorItem.style?: FrontStyle`, `EditorItem.handle?: LeafHandleOverride`; `ItemEdit.style?: FrontStyle | null`,
`ItemEdit.handle?: LeafHandleOverride | null` (null follows the piece). A drawer front `Board` carries `front: { style, handle }`.

## Tasks
- [ ] 1. Own style and handle: item type, codec, `editItem` (offer checks, a size that does not fit dropped). Test: saved and
  read back equal; an unoffered style refused.
- [ ] 2. Built: fronts model, `cabinetBoards`, Make, hardware lists, piece hardware. Test: one drawer of two with its own
  handle and style changes only its own board and fitting.
- [ ] 3. Tools: `fittingCapabilities.style/handle` read from `FRONT_TYPES`; Front in `PART_TOOLS`; labels, order, icons.
  Test: over every preset, a front whose type takes a style or handle offers Front, and one without does not.
- [ ] 4. Panels: `front-panel.ts` (Style and Handle tabs) for a door and a fitting; Style on the piece whenever a front shows.
- [ ] 5. 3D: own style, handle, metal in both fitting renderers.
- [ ] 6. Agents (`change-fitting` fields, read-back, guide), translations, scripts naming the old tools.

## Review focus
- A drawer covered by a door later: plain board, own settings kept for when the door goes.
- Its finish changed to one its style is not made in: shown flat, as a door is.
- Own push to open on a piece with handles, and the reverse: Make and the lists follow the drawer.
- A drawer changed to another kind of fitting: no style or handle left on a shelf.
- Duplicate carries the drawer's own style and handle.
