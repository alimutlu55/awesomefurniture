# Part natures

A piece is made of parts. What is not a part is room, and room is never an object. Every fitting kind says which it is,
once, in the registry (`nature` in `src/domain/wardrobe/fittings.ts`); what can be done with it follows from that, never
from the kind.

## Why

The design saves a bay as a stack of zones with a height. A zone was treated as a thing whatever stood in it, so room
with nothing in it could be chosen, sized, duplicated and removed: an invisible box with handles. Each case was patched
where it showed (a tap on empty space, a tap behind a shelf), and the next route brought it back: removing the last shelf
of a cupboard left its empty room chosen. The rule now sits in one place that every route passes.

## The four natures

`NATURES` in `src/domain/wardrobe/part-natures.ts` is the only place that defines them.

| Nature | What it is | Chosen as itself | Make sets something out |
|---|---|---|---|
| **Part** | One made thing with a body and a material: a board, a front, a cover panel | yes | yes |
| **Assembly** | Parts and hardware that work as one: a drawer on its runners, a rail, an appliance | yes | yes |
| **Room** | Open room between boards put to a use (folded clothes, shoes, boxes). It brings the shelf board that closes it | yes | yes, its board |
| **Space** | Room nothing is made for: free space, the room a set of shelves stands in | **never** | only the shelf boards in it |

The space a part needs around it (a rail's drop, a drawer's clear opening) is none of these. It is a measure of its part,
drawn as a dimension (`geometry/wardrobe-rules/clearances.js`), never chosen.

## What a person sees

- A tap on a thing chooses it. A tap on a shelf chooses the shelf, as the board it is.
- A tap on empty room chooses the piece, and Add item adds there. Nothing invisible is ever chosen: no box, no handles,
  no Size, Duplicate or Remove for room.
- Taking the last shelf out of a cupboard leaves the piece chosen. Add item offers a shelf again.
- The up and down keys step over the things in a bay, never onto a space.
- To make a space larger or smaller, move the board or the fitting that bounds it.

## Where the rule lives

- `standsAlone(kind)`, `settledItem(items, item, boardChosen)` and `nextStanding(items, from, step)` in
  `src/domain/interior/chosen-part.ts` read the nature.
- `normalizeSelection` (`application/commands/item-commands.ts`) is the one normaliser. `inspector.update()` calls it on
  every selection change (a tap, the keyboard, a list, a command that leaves its result chosen, undo), so no route has a
  rule of its own. A space's fitting stays the selection's only while one of its boards is the thing chosen
  (`board-focus.ts`).
- A tap takes a fitting only where it is drawn (`scene-picking.js` `drawnUnder`).

## The checks

`tests/architecture/part-natures.test.ts` walks every kind through what its nature promises, in a piece it goes in:

1. Only a thing is chosen: the normaliser, the keyboard step and a chosen board, for every kind.
2. A thing is made: Make sets something out for every part, assembly and room; for a space only shelf boards and what
   joins boards.
3. A space is not a kind: no new one is saved.
4. A thing is chosen as its body: none is drawn only outside its own room.

`scripts/check-empty-space-selection.cjs` checks it in a browser, by mouse and by touch: empty room, a shelf, every shelf
removed one by one, the keyboard, a sink, a wardrobe's free space.

## What the code does not keep yet

The test lists these in `DEBT`. A list may only shrink: fix the code and take the entry out; never add one.

- **Spaces still saved as a kind** (`void`, `cupboard`). Free space keeps a stack's fittings apart, and a Shelves fitting
  keeps its shelves. Nobody can choose, size or list either as a thing, but they are still in the saved design. Taking them
  out is the one-model work (C2 in [cabinet-standard-tasks.md](cabinet-standard-tasks.md)): fittings placed by position,
  shelves saved as boards.
- **Things Make sets nothing out for** (`sink`, `oven`, `microwave`, `washer`, `dryer`, `hood`). The piece is cut, drilled
  and bought the same with or without them: no line to buy, nothing that fixes them, no cut-out.
- **A thing drawn only outside its own room** (`sink`). Its basin and tap are in the worktop; chosen, its outline, sizes
  and handles are drawn round the empty cabinet under it, which is the room it keeps clear, not its body.

## Adding a kind

State its `nature` in its registry entry and run `node --import tsx --test tests/architecture/part-natures.test.ts`. A
kind that is only room is not a kind: it is what the boards leave (`interiorOf`, `src/domain/interior/interior.ts`).
