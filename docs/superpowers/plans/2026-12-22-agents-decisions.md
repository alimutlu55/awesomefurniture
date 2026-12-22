# Agents design well: every decision taken while building

What was decided along the way (2026-12-22), why, and what it costs if it was wrong. The design is
[the spec](../specs/2026-12-22-agents-design-well-design.md); the work is in the two plans beside this file.

## Decisions

- executed inline in this session — tasks share one reading and its types, so one context is cheaper than handing it over — cost if wrong: less review per task; one fresh review at the end covers it
- Pre-flight: Task 1 -> 2: readPiece(studioCtx, PlacedPiece, all) gives PieceReading; readRoom uses it — agree. PlacedPiece has no piece number: readRoom numbers by input order, readPiece takes it as a parameter (Ruling: add `n` param — ids are not the agent's numbers).
- Pre-flight: Task 4 -> 5: apply's `review` is filled in Task 5 — Task 4 leaves it out (Ruling: no empty placeholder).
- PieceReading lists shelves and partitions under `boards` (with the number and height an action takes) and open rooms under `open`, a strip is a front with `strip`, no `n`, colours stay in the dress already reported — what an agent acts on is the board's number, and nothing is said twice — cost if wrong: names change once more before anyone uses them
- names are camelCase as today's reports (freeAtFloor, roomInFront); sinks and hobs are lists; `freeFullHeight` added (a wardrobe or tall unit needs it) and each free stretch says how high it stays clear — a kitchen can have two sinks and an eaves wall is low — cost if wrong: a few more letters
- view answers use the actions' own words (against, across, up) — an agent copies what it reads into an action — costs a renamed field for agents that parse the old ones
- the page API's report (describeScene) keeps its shape — editor code and links read it — costs two shapes to keep
- `facedBy` with `strip` added to a free stretch — the app refuses a cabinet there — costs one more word to explain
- the good kitchen's two wall shelves were taken out of the fixture — two doors hit them — the example page the owner saw still shows them
- the guide's page limit went from 7200 to 7800 letters — it says how to read the new answers — costs ~150 more tokens once per session
- the change reader is application code (change-reading.ts), not domain — it needs describe-scene — no cost
- collisions ask `anyCollides()` — 3,360 arrangements, 0 differences, half the time — a wrong answer would let a clash through
- a corner cabinet is a blind spot under 35 cm reachable, not 40 — our own 100 cm corner cabinet leaves 37 — 35–40 cm passes unremarked
- 50 cm in front of a door or drawer is enough — under-stairs pieces have 55 — a tight 50–60 is not said
- drawers and drop-down doors stopped by a wall are the `access` planning rule, the door warning is side-hung doors only — cheap enough to say on every change — two places speak of doors
- a passage under 107 cm is advice, under 90 a warning; a nook at a row's end is not a passage — costs a really narrow nook unremarked
- `complete` speaks only when one of sink, hob, fridge is missing or there is a hob — laundries and bars are not kitchens — a kitchen missing two is not told
- left-over space is said only of kitchen units and pieces 180 cm or taller — a chest of drawers need not fill a wall
- an empty bay in a piece under 100 cm beside others is a niche — TV units, desks — a forgotten low bay is not said
- one fault of several pieces is one finding (`pieces`) — shorter answers — a reader of `piece` alone sees the first
- the findings also show to people in the editor's Design check panel, under Planning, never blocking — one set of rules — people see new advice there; owner to be told
- `works` (cold, dishes) added to fittings — the rules may not name kinds — one more field on two entries
- Task 6: moved into plan 2026-12-22-agents-bigger-steps.md as its task 1 (Ruling: size, height and place are one change in the same two files — no cost)
- free room is measured with the check that refused the piece, not computed — corners, doors and worktops come right without a second rule — about 10 ms more on a refusal only
- a removal in the same apply happens first (it was last) — a cabinet can go where one is taken out — no cost found
- refusal paths of `add` now say `actions[0].kitchen.from` (was `actions[0].from`) — it is where the field is — an agent that parsed the old path is off by one word
- `bottom` also on storage pieces — some hang — one more optional field
- fit-to-wall also takes a wardrobe or storage piece, through the editor's Fill the gap — one action for "as long as the wall has room for" — it widens to neighbours too, not only walls
- pieces added in the same change are numbered on from the design's own for `fit` — a row can be added and fitted in one apply — an agent that miscounts fits another row and sees it in `changed`
- what goes in is set by the thing kept (`kept` in purposes.ts: drawer 28, shelf 20-30, cutlery drawer 18), read from our own drawer unit and wall cabinets — a business cannot set these yet — numbers need changing in code
- a drawer goes no higher than 100 cm off the floor (115 for a bar counter) — a person looks down into it — a tall cabinet gets shelves above that
- a shelf too long for 18 mm is made 25 mm; in a kitchen cabinet that sets all of that cabinet's shelves — the check asks for it — slightly heavier shelves in other bays
- fixed board-thickness on kitchen shelves (said ok, did nothing) though it was not in the plan — an honest answer was step 2's promise — none known
- a door beside the corner strip keeps half its 3 mm joint in the drawings, the cut list and the 3D view, for people's designs too — a door cut to the strip opens 1 degree by our own fit proof, and the corner unit's own door already keeps it — if wrong: such doors are 1.5 mm narrower than before in saved designs' cut lists.
- an agent's corner door with no side given is one leaf hung away from the corner; people's own designs are not turned — changing saved designs was not asked for — if wrong: people still turn such a door by hand.
- the example kitchen is left out for a studio that does not offer all its units — it would be refused there — if wrong: that studio's agents get the craft without an example.
- fill leaves an 80 cm drawer cabinet over its runners' 25 kg and lets check say so — no stronger runner in the registry, and our own drawers unit does the same — if wrong: agents see a warning they can only mend by a narrower cabinet.
- the end of a walk-in row behind another piece is a corner, not a wardrobe with nothing in front — the new access rule called our own walk-in-u unreachable — if wrong, one real blocked end goes unsaid.
- a corner cabinet's way in is measured on the bay at the corner (35 cm), and wall beside it is called free only where that bay keeps 35 cm — else the advice makes a 14 cm door — if wrong, some free wall beside two-bay corner cabinets is not said.
- door-hang on a piece whose doors are all pairs is answered with a warning, not refused — corner cabinets are pairs until the end of the build — if wrong, an agent reads one line more.
- setDoorHang clears sides set door by door, for people in the editor too — the button did nothing there before — if wrong, a side set on one door is lost when the whole piece is turned (Undo brings it back).
- at /mcp the spec guide points to catalog for ready-made sets and rooms instead of listing them (47k letters) — llms.txt keeps the lists — if wrong, one more catalog call.
- check:ready-made names office-sideboard and kids-toy-room as known planning warnings (loose furniture 30–39 cm before a cabinet), rooms themselves not changed — the owner did not ask for it — if wrong, two rooms keep a tight spot. 78 rooms, 381 pieces pass otherwise.
- only cabinets turn a corner; a filler strip or end panel at a corner leaves the corner door unable to open — the geometry (corner-widths.ts, ~40 readers) is left alone and the review says to run a cabinet there — if wrong: an agent or person who prefers a strip is told to change a layout a workshop would accept.
- `doors` on a cabinet its own drawers close is accepted and changes nothing — every trial agent asked for it — if wrong: an agent believes it hung a door that is a drawer front.
- a row that stops short of a corner cabinet is a warning of the review, not a refusal — people leave such gaps on purpose — if wrong: a hole in the corner ships with a warning nobody read.
- a spec's doors "hinged"/"glass" on a piece over 240 cm hangs them in two rows with a shelf board in every bay — a door that tall cannot be built — cost if wrong: an older link with such doors opens with the board and two rows instead of doors that cannot be made.
- Fit to wall and Fill the gap stop at the room kept in front of a door or window, for people too — a new piece is already refused there — cost if wrong: a person who wants a piece grown up to the window frame drags it instead.
- the "rows" layout is an agents' step only, not in the editor's Fronts panel — not asked for, and the panel is people's — cost if wrong: a person still puts the shelf boards in by hand.
- "rows" tries every height and keeps the one that closes every bay and loses nothing; 59 of 60 tried wardrobes hang, one is refused with the fitting in its way named — cost if wrong: that size needs one fitting changed first.
- shelves and fittings that reached a bay's side follow a new width, for people too (piece width, bay width, drawn shape) — they hung short and nothing said so, and a filled wall cabinet refused to go narrower — if wrong, a person who wanted a shelf left short after widening has to shorten it again.
- a shelf stretched past what its board carries keeps its thickness and the build check blocks it ("Use 25 mm board") — a thicker board costs money and may not be offered, so it is chosen, not taken — if wrong, one more step for the agent or person.
- in the build check a door that opens 85 degrees or more before it meets something is a note, for people too (the Design check panel); the workshop drawings still warn — agents spent a third of a kitchen's calls on doors that open 97 degrees — if wrong, someone overlooks a door that stops at about square.
- "Add a filler" is no longer said for such doors in the build check — the guide says no filler at a corner — if wrong, a workshop reads it on the drawings only.
- a leaf wider than 60 cm stays allowed and blocks the build check, its limit now said where the number of leaves is chosen — an existing test hangs one on purpose — if wrong, one more round for an agent that does not read it.
- "a finding only for a closed cabinet" is not followed to the letter — an agent's kitchen cabinet starts without a door, so that rule would silence the empty cabinets this work is about; an open empty wardrobe is a note, an empty kitchen cabinet is a warning, open or closed — if wrong, a kitchen cabinet left open and empty on purpose carries a warning.
- three findings the reviewer called minor were fixed too (a removed piece came back, fill on a sink said ok, the precision sentence said more than is true) — each is an answer that is not honest, which this work is about — if wrong, nothing lost.
- view_design read the design twice; now once: 33 ms against 31 for the U kitchen, 24 against 21, 7 against 3 — it says more than before — if wrong, a few thousandths of a second.
- under a window Fit to wall runs the floor row on and hangs nothing over it; where a wall cabinet cannot stop before the window the whole kitchen does — if wrong, a person adds or drags the last cabinet.
- a kitchen cabinet put in front of a door is still accepted with a warning — people's editor accepts it too — if wrong, an agent that ignores the warning blocks a door.
- a new width given without a place shrinks a piece about its middle, so it leaves its corner — the editor's own behaviour — if wrong, one more move.

## Faults the final review found, fixed

- Fit to wall ran across a door or window — agent-review-faults.test.ts RED→GREEN, suite 5203/5203. Ruling 68's reason was wrong: a wardrobe is refused in front of a door, a kitchen cabinet is not (the review warns).
- a narrower piece or bay left a shelf of negative length — same file RED→GREEN, suite 5203/5203.
- planned wardrobes over 240 cm kept doors too tall to hang — same file RED→GREEN, suite 5203/5203.

## Small things left as they are

- `fill` on a unit that comes fitted (drawers) is refused with "clear-bay" and does not say that `base` comes empty.
- finish and handle are given piece by piece in a kitchen; no one line for the whole run.
- `for` in a wardrobe has no bed linen or suitcases; change-fitting sets them afterwards.
- drawers at 86 to 100 percent of their runners are eight notes in one kitchen's check.
- "cannot be stood up in this room" is said of a wall-to-wall wardrobe that is built in place anyway.
- a spec with two misplaced cabinets hears of the second only after the first is mended.

## After the build: Auto design is not for assistants (the owner, 2026-12-22)

- `for`, `autoDesign` and `fill-bay` are refused in every spec and action an assistant writes, before anything is planned,
  with how to set the inside out itself. `roomFor` and `notCounted` stay: they say what the wardrobe holds.
- A person's own link that has `for` in it, and the ready-made rooms, still open with what was planned.
- Asking for the number of bays a wardrobe has already is no fault: the steps after it are done.

## The guide is a way of working, not recipes (the owner, 2026-12-22)

- The guide and the tools give abstract capabilities. No instructions for one kind of room or piece: an example says it
  shows the form. Proved by trials on furniture the guide never names, before furnidraw.com gets a change.
- A preset asked for at another width is laid out at that width, or refused with the nearest one that works. A link or a
  ready-made room a person has still opens as it was (`opening`, `planned`).
- A shelf too long for its load is mended with `split-bay`, the same action people get as "Split the bay" in Design check.
- A piece whose back is on a wall keeps it there when it is made shallower: its front comes in (`fitSize`, `pieces/cabinet-piece.ts`).
  The home office trial found it; the Size panel did the same to people.
- What the trial was told wrongly is held by `agent-exact-answers.test.ts`: a door is measured on its own stretch of the
  face, an example is taken as given, a piece keeps its number in `make`, an unknown catalog filter is said.
