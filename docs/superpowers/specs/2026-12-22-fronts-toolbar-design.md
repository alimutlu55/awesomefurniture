# Fronts: one tool for doors and drawers

Approved by the owner on 2026-12-22 ("yes, build all of it, including each drawer's own style and handle").

## Why
The toolbar's Doors opened style and handles, which a drawer front has too, yet a chosen drawer offered neither. In the
trade a front is any door or drawer face. The type registry (`FRONT_TYPES`) already says which fronts take a handle and
a style; the toolbar kept its own lists instead.

## What
- **Fronts** is style and handle, **Finish** is colour and material, everywhere. One chosen door or drawer: **Front**.
- Piece: Fittings, Size, Make, Finish, Fronts. Drawer: Size, Front, Finish, Open, Stores; Duplicate in More.
  Door: Front, Finish, Open, Hinge side, Doors; Details in More.
- The Fronts panel: Doors (layout, type), Style, Handles. Style shows whenever the piece shows a front.
- A drawer, pull-out or drop-down front has its own style and handle, or follows the piece, as a door does. They are
  saved, drawn in 3D, and read by Make, the cut list, the hardware lists and the agents' tools.
- A drawer behind a door: Front is greyed out with the reason (a plain board with a finger grip).
- No front of ours (a shelf, a rail, an oven's own face): no Front.

## Approaches
1. **Read the tools from the front's type (chosen).** One rule for doors and fittings, held by a test over every type.
2. Only rename Doors to Fronts: the label would promise what a drawer still lacks.
3. Add drawer entries to the existing lists: quick, and the next kind of front is forgotten again.

## Not in it
Several drawers chosen at once, a drawer's front overlay of its own, and sliding leaves' own handles.
