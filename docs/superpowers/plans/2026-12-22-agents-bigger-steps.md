# Agents: bigger steps — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Comes after tasks 1–5 of
> `2026-12-22-agents-exact-text.md`; its task 6 is task 1 here, its task 7 closes both.

**Goal:** One action for what a designer does in one move: a cabinet hung where it goes, a row fitted to its wall, a
cabinet fitted out for what it keeps. A refusal says what is in the way and what fits.

**Architecture:** Every action runs a command people already have (`setCabinetSize`, `setCabinetPose`, `fitRunToWall`,
`add-fitting`, `place-shelf`). What is new is the order they run in and one rule for how a thing is kept, read from its
entry in `purposes.ts`.

**Spec:** `docs/superpowers/specs/2026-12-22-agents-design-well-design.md`, parts 2 (a refusal helps), 3 and 4.

## Global Constraints

As in `2026-12-22-agents-exact-text.md`: layers, `studioCtx` first, registries never copied, lines ≤ 240 characters, the
guide regenerated, golden output unchanged, no answer slower than on 2026-12-21, nothing pushed or deployed.

## What refused the agents on 2026-12-21 (counted over the saved runs)

| Refused | Because |
|---|---|
| a new `width` (32) | the size was tried where the piece stood, before it went to the place given with it |
| a new `from` (about 70) | "The cabinet runs into the cabinet": neither which one, nor where there is room |
| `revision` (18) | two applies sent at once |
| "door opens only N degrees" (18) | true; the finding names the piece and the angle |

## Review Focus

- A piece given a new size **and** place where only the two together fit (task 1).
- A wall cabinet hung so high that its top is over the ceiling, or so low that it meets the worktop (task 1).
- Fitting a row whose cabinets are all appliances: refused with the reason, nothing changed (task 2).
- Filling a cabinet that already holds something: refused, saying to clear it; nothing thrown away (task 3).
- Filling the cabinet under a sink, or an appliance's housing (task 3).

### Task 1: Size, height and place in one move; a refusal says what fits

**Files:** Modify `src/application/spec/build-spec-kitchen.ts`, `build-spec-edit.ts`, `domain/spec/design-spec.ts` (and
its schema), `src/app/agent-actions.ts` / `agent-add-fields.ts` where fields are listed; create
`src/application/spec/place-refusal.ts`; test `tests/architecture/agent-places.test.ts`.

**Interfaces:** `bottom?: number` on `SpecKitchenUnit` and `SpecEdit` (cm off the floor, a hung piece only);
`whyNotThere(build, cabinet, wall, from): string` names the piece in the way by its number, the free stretches on that
wall at the cabinet's height, and the widest that fits.

- [ ] Failing tests: a cabinet moved and widened in one apply where only both together fit is built; `add` with `height`
  and `against` in a full room is built; a 60 cm unit put on 40 free centimetres names piece and stretch; `bottom: 150`
  hangs it there, over the ceiling is refused with the highest it can hang, and on a standing cabinet is refused.
- [ ] Size it with the others out of the way, then stand it, then hang it. Commit.

### Task 2: `fit-to-wall`

**Files:** `design-spec.ts` (`fit?: number[]`), `agent-apply.ts`, `build-from-spec.ts` (last, after what is added),
`agent-reach.ts`; test `tests/architecture/agent-bigger-steps.test.ts`.

- [ ] Failing tests: a row 20 cm short of its wall ends at it after `{"do": "fit-to-wall", "piece": n}`; the wall
  cabinets follow; a row that cannot be fitted is refused with the command's reason. Implement through `createRunFit`. Commit.

### Task 3: `fill`

**Files:** `src/domain/wardrobe/purposes.ts` (how each kitchen thing is kept, on its entry), create
`src/domain/furniture/keep-in.ts` (`waysToKeep(studioCtx, design, bay, purpose, place)`), a step in `block-steps.ts`; same test.

- Shelves stand `stackCm` and a hand's room apart; what is kept in drawers says so on its entry and goes in drawers in a
  cabinet low enough to look into; a narrow cabinet takes the pull-out made for it.
- [ ] Failing tests: pots in a base cabinet give drawers that fill it; plates in a wall cabinet give shelves; food in a
  30 cm base cabinet a pull-out; a cabinet that holds something is refused. After each, the `empty` finding is gone and
  the design check finds no fault. Commit.

### Task 4: The craft, in the guide

- [ ] `guide {"topic": "design"}`: the order a designer works in, then every rule's own sentence from `PRACTICE_RULES`
  (nothing written twice). The start of the guide points at it. Test: every rule's `why` is in it. Commit.

### Task 5: Whole test run, speed, proof (task 7 of the first plan)
