# Agents make good designs — design

Direction chosen by the owner, 2026-12-22: "We should make agents can make good designs", "because we should give them
everything they require". The agent stays the designer; the app gives it what a designer has. Branch `feature/design-knowledge`, from `develop` at 7de381f7. Nothing is deployed.

## Intent

People ask their AI assistant for "a kitchen" or "a wardrobe wall" and get a poor one: cabinets in dead corners, wall
cabinets across windows, wall left empty, boxes with nothing inside. The owner sees it most in wall cabinets and in fittings.

The agent is not careless; it works blind. It cannot see how high a cabinet hangs, how much wall is free or what a corner
hides. Nobody tells it a cabinet is empty. It learns that a place is taken only by being refused, one centimetre at a time.
And `check` answers "ready", which means "can be built", for a kitchen nobody could use.

## Evidence (2026-12-21/22, three fresh agents with only the MCP tools)

- L kitchen, 380 × 320: 51 calls, 5 refused, "ready", no warning. About 27 of 90 cm of the corner pull-out can be
  reached; two wall cabinets meet in the corner; a 5 cm strip is left over.
- U kitchen, 290 × 340: stopped at about 131 calls, 43 of the first 125 refused. Drawers built into the corner, a wall
  cabinet 20 cm across the window.
- Bedroom wall, 420 × 360: 65 calls, 15 refused, "ready". A shoe cupboard 5 cm in front of the wardrobe's doors.
- Insides: all 11 plain wall cabinets have doors and nothing behind them; all 7 drawer units are the same three drawers. The
  U agent never took one action on a fitting; neither kitchen agent opened the list of fittings.
- Tried directly: wall cabinets across a window, a cupboard straight over a hob: "ready", no finding.

The calls that built the three are kept in `tests/fixtures/practice/`.

## Goals

1. An agent sees the room as a designer does: rows, free wall at both heights, windows, corners, heights, what is empty.
2. After every change it hears what is wrong with the room as a whole, with the measure and a fix it can apply.
3. It can do in one action what a designer does in one move: hang at a height, fit a row to its wall, fill a cabinet.
4. It knows the craft before it starts: how a kitchen is planned, what goes where, in the guide.
5. Each rule is written once and read by the answers, `check`, the guide and, for people, the Design check panel.

## Non-goals

- The app designing the kitchen or the wardrobe wall. The layout, the order, the style and what each cabinet is for are the agent's.
- Auto design on kitchen cabinets, or new screens, for people. They gain only the same findings in Design check.
- Changing ready-made kitchens. What the rules say about them is reported to the owner first.

## Anti-goals

- Advice only in the guide: it drifts from the code, and an agent that measures blind cannot follow it.
- Blocking a design for being impractical. These rules warn or advise; only "cannot be built" blocks, as today.
- Long answers. An agent reads every answer: a review is short, the worst first, and says nothing when nothing is wrong.
- A second geometry, or one fault reported twice by two rules.

## Decided by the owner, 2026-12-22

- **Text, no pictures.** "Cant we return everything in JSON so agent will see through text": every answer is text. No image is made or sent.
- **Accuracy and precision first.** "I want agent to be able to see through the text EVERYTHING": every part built is in the text, with its
  place to the millimetre, from the numbers the piece is built from. A test compares the two, both ways.
- **Faster, never slower.** No tool answers slower than today; the same U kitchen in at most half the calls (about 130 on 2026-12-21).

The kitchen the text is held to is `tests/fixtures/practice/good-u-kitchen.json`: the failed U request designed well with today's tools
(26 pieces, `check` ready, no warning). Only the hood's height had to be set outside them: no action hangs a piece at a height.

## What the text missed (found designing that kitchen)

- How high a hung piece is; which rooms in it are empty; free wall; what a corner hides; what the sink and the hob stand on.
- Fronts a fitting hangs (a fridge's, a corner's): `doors` is empty for them. An open door space reads as a door with no leaves.
- "49 cm in front: hinged doors need 60 cm" of a corner pull-out that opens. A filler strip reads as a cabinet with a bay.
- `corner-strip` says 4 cm where `check` asks 5. `add` with a `height` is refused by the place the unit has before it is moved to its wall.
- A sink or hob added in a later `apply` than its cabinet lands elsewhere, and two pieces in one place are heard of only from `check`.
- The plinth, corner strips and open sides take the carcass colour: not said, and people cannot set them apart either.

## Approaches considered

1. **Mend each symptom where it shows.** Quickest, but each rule is written two to four times and the next complaint is one more patch.
2. **The app designs, the agent passes on the request.** Rejected by the owner.
3. **The agent designs, with eyes, honest answers, better tools and the craft (chosen).** One reading of the room and one list of
   rules underneath, so a new rule or room is one entry.

## The parts

Pure domain code in `src/domain/practice/`, `studioCtx` first, plain data out, no Make.

### 1. Eyes: `readRoom(studioCtx, input: DrawingInput) → RoomReading`

- **Walls**: each wall face with its free stretches at floor height and at wall-cabinet height, and what ends each (a corner, a
  window with its sill and head, a door, a piece).
- **Rows**: the pieces along it in order, floor row and wall row, with place, height off the floor and what is under or over.
- **Corners**: how much of each front the other row hides, and how much can be reached.
- **Stations**: sink, hob, fridge, dishwasher, with the free worktop beside each.
- **Pieces**: what is inside, or empty.

From `kitchenRuns`, `corner-widths`, `opening-cover`, `scene-gaps`, `wallFace`. `interiorOf` answers nothing for a kitchen unit, so
emptiness is read from its fittings and loose boards.

`view_design` answers with the walls' free stretches, and every piece with its height off the floor.

### 2. Honest answers: `PRACTICE_RULES`, one entry each

An entry: key, severity (`warning`, `advice`), its number with its source and whether to ask a workshop, `find(reading)`
(pieces, measured, limit, fix), and one sentence for the guide.

| Rule | Severity | Limit |
|---|---|---|
| A front in a corner is not hidden behind the other row, and a corner unit can be reached | warning | none of a plain front; a corner unit's from its maker's sheet, else half (ask a workshop) |
| Nothing hangs across a window | warning | any overlap |
| Over a hob only a hood, or a cupboard high enough | warning | 76 cm (secondary source; the hob maker's sheet wins) |
| A closed cabinet has something inside (not the one under a sink) | warning | – |
| Room to pass between two rows | warning | 107 cm (secondary; ask a workshop) |
| No wall left empty where a cabinet offered here would go, at either height | advice | the narrowest offered |
| Wall cabinets line up with those below; their tops are level | advice | 0.5 cm |
| A hood over the hob; the dishwasher by the sink | advice | –; 91 cm (secondary) |
| Worktop between sink and hob | advice | 60 cm (Neff) |
| A kitchen has a sink, a hob and a fridge | advice | – |

**One fault, one owner.** What meets a front as it opens stays with its own rules: `swing` for hinged doors, `clearance` for the
rest, which gains other cabinets and walls in front of drawers and drop-down doors.

**Two ways in.** `practiceFindings(reading)` runs on the reading alone: `apply` and `view_design` answer with it as `review` (at most
five, the new ones first). The rule pack `practice` calls the same function, so `check` and Design check show it too. The flat
"hinged doors need 60 cm" in `describe-scene.ts` goes. `check` says apart whether a design can be built and whether it is well planned.

**A refusal helps.** It names what is in the way, by its number, and the nearest place on that wall that is free.

### 3. Better tools

One entry each in the step registries, run by the editor's own commands, with what the person's way is:

- **hang**: a wall cabinet's height off the floor, or level with another's top.
- **fit-to-wall**: a row made as long as its wall has room for (`fitRunToWall`, which people have today).
- **fill**: a cabinet's inside for what the agent says it keeps (pots, cutlery, plates, food, cleaning): the fittings that suit it,
  at sizes its runners carry; shelves in a wall cabinet by its height. The agent chooses the purpose; the app gets the sizes right.
  How each thing is best kept is stated on its entry in `purposes.ts`.

The kitchen unit list gives each unit's size, limits and what it comes with, "empty" said plainly.

### 4. The craft

A `design` topic in the guide, short: how a designer plans (read the room, place sink, hob and fridge, fill from the corners out,
hang the wall row to the row below, then decide what each cabinet keeps and fill it, then review), and the rules' own sentences,
written from the registry. The server's instructions and `start_design`'s answer point to it.

## How we know it works

- The three saved designs: tests name the faults found by eye, and the rules must find each.
- The same three requests, given again to fresh agents after each phase: calls, refusals, faults, empty cabinets, and pictures.
  The numbers are reported, better or worse.

## Order of work

| Phase | What it brings |
|---|---|
| 1 | Eyes and honest answers: the reading, the rules, the review, heights, sizes, helpful refusals |
| 2 | Tools: hang, fit-to-wall, fill |
| 3 | The craft in the guide; the three requests again, before and after |
| 4 | What a good kitchen needs and the app lacks: a bin pull-out first, then a wall corner cabinet and a cutlery insert, each a registry entry stated in every profile (B91) |

## Constraints

- Project rules: layers, `studioCtx` first, registries, file sizes, the ratchet, the guide regenerated, golden output unchanged.
- The reading and the rules are geometry only: they run on every agent change. An `apply` takes 14 ms today (median, on a Mac).
- The owner is on Cloudflare's paid Workers plan (30 s of computing a request); the agent tools' light and heavy calls both pass
  (checked 2026-12-22). Speed is a goal of its own, below.

## Left to the builder

File split, names of steps and fields, the wording of findings, and whether a rule is told per piece or per row.
