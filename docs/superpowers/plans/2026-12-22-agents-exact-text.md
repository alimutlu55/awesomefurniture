# Exact text and honest answers for agents: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An agent reads the whole design, exact to the millimetre, in text; hears what is wrong after each change; and gets a short, quick answer.

**Architecture:** One pure reading of the room (`src/domain/practice/`) taken from the fronts, layout and wall geometry the piece is built from.
`view_design`, `apply` and the rules all read it. `apply` answers with the difference between two readings.

**Tech Stack:** TypeScript, `node --import tsx --test`, no new packages.

**Spec:** [2026-12-22-agents-design-well-design.md](../specs/2026-12-22-agents-design-well-design.md), phase 1. Phases 2 to 4 (hang, fit to wall, fill; the guide; missing parts) get their own plans.

## Global Constraints

- Text only: no image in any answer. Centimetres, one decimal (1 mm), as every agent answer today.
- Domain code imports no DOM, Three.js or packages; `studioCtx` first; registries asked, never copied; golden output unchanged.
- The reading runs no Make and no rule pack. It took 7 ms for the good U kitchen on a Mac; through `pieceDoorFacts` it took 2,000 ms: never use that here.
- Practice findings are `warning` or `advice`, never `blocking`.
- Nothing is deployed or pushed to `develop` without the owner's word.

## Review Focus

- A room of any plan (an L, two rooms, a wall's back face): a piece belongs to the wall face it stands on, never to a wall behind it.
- A wardrobe with a sloped top or sliding doors: its text gives its real top and its doors, not a kitchen's.
- An open shelf cabinet with no doors: open and empty is a finding only for a closed cabinet.
- An `apply` that moves one piece so another is now covered or freed: both are in the answer.
- A design with no room: the text gives pieces and no walls, without failing.

## Files

| File | Holds |
|---|---|
| `src/domain/practice/read-piece.ts` | One piece as text: place, height, inside, fronts, what is hidden, what is empty |
| `src/domain/practice/read-room.ts` | Walls with both rows and free stretches, sink and hob, distances |
| `src/domain/practice/reading-change.ts` | What differs between two readings |
| `src/domain/practice/practice-rules.ts` | `PRACTICE_RULES`, `practiceFindings` |
| `src/domain/engine/rules/practice-pack.ts` | The same findings for `check` and Design check |
| `src/application/spec/describe-scene.ts`, `src/app/agent-designs.ts` | Answer with the reading |
| `tests/helpers/practice-designs.ts` | Opens the four saved designs |

---

### Task 1: A piece, exactly

**Files:** Create `src/domain/practice/read-piece.ts`, `tests/helpers/practice-designs.ts`; Test `tests/architecture/practice-text-exact.test.ts`

**Interfaces**
- Consumes: `placePieces`, `piecefronts`, `cornerFaceWidths`, `cornerCabinetWidths`, `createWardrobeGeometry`.
- Produces: `readPiece(studioCtx: StudioContext, piece: PlacedPiece, all: readonly PlacedPiece[]): PieceReading`

```ts
interface PieceReading {
  piece: number; what: string; kind: string; wall: number | string | null; side?: 'back'; from: number | null; to: number | null;
  bottom: number; top: number; depth: number;                       // off the floor
  inside: ({ what: string; keeps: string | null; bay: number; from: number; to: number; left: number; width: number }
    | { what: 'shelf' | 'partition'; bay: number; from: number; to: number; left: number; width: number; thick_mm: number; held: 'pins' | 'fixed' | null })[];
  fronts: { front: string | null; from: number; to: number; bottom: number; top: number; opens: string; hinges?: 'left' | 'right'; stops_at?: number }[];
  empty: { bay: number; from: number; to: number }[];               // rooms with nothing in them, a door over them or not
  hidden: [number, number][]; strips: [number, number][]; plinth: number; room_in_front: number | null;
  colours: Record<string, string>; handle: string | null;
}
```

- [ ] **Step 1: The helper.** `practiceDesign(name: 'l-kitchen' | 'u-kitchen' | 'bedroom-wall' | 'good-u-kitchen')` returns `{ scene, input }`: the first three replayed through `handleAgentMcp`, the last opened by the project codec.
- [ ] **Step 2: The failing test.** For every piece of the four designs, both ways, within .1 cm:

```ts
test('every part built is in the text, and nothing else is', () => {
  for (const { placed, all } of everyPiece()) {
    const said = saidBoxes(readPiece(S, placed, all)), built = builtBoxes(placed, all); // fronts, shelves, partitions, fittings
    assert.deepEqual(unmatched(built, said, .1), []);
    assert.deepEqual(unmatched(said, built, .1), []);
  }
});
test('the hood of the good kitchen', () => {
  const hood = read('good-u-kitchen', 20);
  assert.deepEqual([hood.bottom, hood.top, hood.from, hood.to], [160, 246, 140, 200]);
});
test('the fridge has two doors, hinged left', () => {
  assert.deepEqual(read('good-u-kitchen', 14).fronts.map(f => [f.bottom, f.top, f.hinges]), [[8, 84.2, 'left'], [84.2, 246, 'left']]);
});
test('the corner unit says what the other row hides', () => assert.deepEqual(read('good-u-kitchen', 5).hidden, [[0, 58]]));
```

  `builtBoxes` reads `pieceBoards` (fronts, shelves, partitions) and `piece-solids.ts` (fittings), never the reading's own sources.
- [ ] **Step 3:** Run `node --import tsx --test tests/architecture/practice-text-exact.test.ts`. Expected: FAIL, `readPiece` missing.
- [ ] **Step 4: Write `readPiece`.** A front that runs to the piece's top takes `doorTop`. `empty` is each bay's height less its fittings, cut by its boards.
- [ ] **Step 5:** Run it again. Expected: PASS.
- [ ] **Step 6:** Commit "Agents: read a piece exactly, from the numbers it is built from".

### Task 2: The room and its walls

**Files:** Create `src/domain/practice/read-room.ts`; Test `tests/architecture/practice-room.test.ts`

**Interfaces**
- Consumes: `readPiece`, `wallFace`, `wallLine`, `placedOnce`.
- Produces: `readRoom(studioCtx: StudioContext, input: DrawingInput): RoomReading`, with `walls: { wall, side?, length, openings, floor_row, wall_row, closed, free_at_floor, free_at_wall_cabinets }[]`, `pieces: PieceReading[]`,
  `work: { sink, hob, hood_above, between_centres, passage } | null`. A row's entry is `{ piece, from, to, side_of_wall? }`.

- [ ] **Step 1: The failing tests.** Good kitchen: walls 2 and 4 have no free stretch in either row; wall 1's `closed` are `[58, 63]` and `[227, 232]`, corner strips, not free; `work.sink.on` is 2, `work.hob.on` is 7, `hood_above` is 68, `passage` is 174.
  Bad U kitchen: wall 1's wall row overlaps the window's 95 to 195 by 20 cm (pieces to 95 and from 175). A scene without a room: `walls` is `[]`.
- [ ] **Step 2:** Run it. Expected: FAIL. **Step 3:** Write `readRoom`: a piece takes a wall's length where its footprint comes within 3 cm of that face. **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Commit "Agents: read a room's walls, both rows and what is free".

### Task 3: `view_design` answers with it

**Files:** Modify `src/application/spec/describe-scene.ts`, `src/app/agent-designs.ts`; Test `tests/architecture/agent-mcp-clarity.test.ts`

**Interfaces**
- Consumes: `readRoom`. Produces: `view_design` whole = room, walls, `work`, and each piece as `PieceReading` without `inside`, `fronts` and `colours`; with `piece` = its `PieceReading` and what a step needs today (`sections`, `boards`, `doors`, `settings`, `x`, `z`, `turn`); new `"part": "all"` = everything in one answer.

- [ ] **Step 1: The failing tests:** `part: "all"` for the good kitchen gives all 26 pieces with their insides, in fewer letters than its 26 single views today (29,224); no warning says "hinged doors need 60 cm"; a filler strip has no `sections`; a door space with no door is `open: true`.
- [ ] **Step 2:** Run it. Expected: FAIL. **Step 3:** Change both files; the flat 60 cm warning goes. **Step 4:** Run it and `agent-mcp.test.ts`, `agent-fundamentals.test.ts`, `design-spec.test.ts`. Expected: PASS.
- [ ] **Step 5:** Commit "Agents: the whole design in one exact answer".

### Task 4: `apply` answers with what changed

**Files:** Create `src/domain/practice/reading-change.ts`; Modify `src/app/agent-designs.ts`; Test `tests/architecture/agent-apply-answer.test.ts`

**Interfaces**
- Produces: `readingChange(before: RoomReading, after: RoomReading): { pieces: PieceReading[]; gone: number[]; walls: WallReading[]; work: Work | null }`; `apply` answers `{ ok, design, revision, changed, review }`.

- [ ] **Step 1: The failing tests:** a finish set on one cabinet of the good kitchen answers with that one piece and no wall, under 1,500 letters; a cabinet taken out answers `gone`, the wall with its new free stretch, and the new numbers of the pieces after it; a moved piece brings the one it now covers.
- [ ] **Step 2:** Run it. Expected: FAIL. **Step 3:** Write it, comparing readings by value. **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Commit "Agents: a change is answered with what it changed".

### Task 5: What is wrong, said at once

**Files:** Create `src/domain/practice/practice-rules.ts`, `src/domain/engine/rules/practice-pack.ts`; Modify `rules/rule-packs.ts`, `src/app/agent-designs.ts`; Test `tests/architecture/practice-rules.test.ts`

**Interfaces**
- Produces: `PRACTICE_RULES: readonly PracticeRule[]` (`{ key, severity: 'warning' | 'advice', limit?, source?, says: string, find(reading): PracticeFinding[] }`), `practiceFindings(reading: RoomReading): PracticeFinding[]` (`{ rule, severity, pieces: number[], title, measured?, limit?, fix? }`). The ten rules and limits are the spec's table; two pieces in one place is an eleventh, `warning`.

- [ ] **Step 1: The failing tests.** The good kitchen: `[]`. The bad U: all 7 wall cabinets empty, 2 across the window. The L: its wall cabinets meeting in the corner and its 5 cm strip. The bedroom: the shoe cupboard 5 cm in front of the wardrobe's doors, found once, by its owner (`swing`), not here. A cupboard 52 cm over a hob: a finding; a hood 68 cm over it: none.
- [ ] **Step 2:** Run it. Expected: FAIL. **Step 3:** Write the rules and the pack; `review` is the findings new since the last revision, at most five, worst first, with how many more. **Step 4:** Run it and `npm run check:ready-made`. Expected: PASS; what the rules say of our own ready-made kitchens is listed for the owner, and no set is changed.
- [ ] **Step 5:** Commit "Design check: a room that can be built and is badly planned says so".

### Task 6: A refusal says what does fit

**Files:** Modify `src/application/spec/build-spec-kitchen.ts`; Test `tests/architecture/agent-apply-answer.test.ts`

- [ ] **Step 1: The failing tests:** a 60 cm unit put on 40 free centimetres names the piece in the way by its number and the free stretches on that wall; where a narrower one fits, its widest width. `add` with `height: 246` and `against: 4` on a free stretch is built.
- [ ] **Step 2:** Run it. Expected: FAIL. **Step 3:** Place the unit before its height is set; read the stretches with `readRoom`. **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Commit "Agents: a refused cabinet hears what is in the way and what fits".

### Task 7: Guide, whole test run, proof

- [ ] **Step 1:** `src/app/agent-mcp-guide.ts` says how the text reads and that `apply` answers with changes; `npm run agents:guide`.
- [ ] **Step 2:** `npm run typecheck`, `npm run typecheck:editor`, `npm run check:architecture`, `npm run check:boundaries`, `npm test`. Expected: all green, golden unchanged.
- [ ] **Step 3: Speed.** Replay the U kitchen before and after: letters and milliseconds of each `apply`. Any answer slower than before is mended before going on.
- [ ] **Step 4: Proof.** The three requests to fresh agents again: calls, refusals, empty cabinets, faults, beside the numbers of 2026-12-21. Reported to the owner, better or worse.
