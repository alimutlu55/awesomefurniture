# B33 handoff: a washing machine and a tumble dryer

## Context

Clients want to plan a laundry: a washing machine under the worktop, or a washer with a dryer stacked in a tall unit.
The platform has a pull-out laundry basket but no washer or dryer. Since B47, an appliance is a fitting with the
`appliance` trait, narrowed by the business's `fittings` collection. So a washer and a dryer are two `FITTINGS`
entries, plus the few places that draw a kind by its key. The laundry presets and the Laundry category are B80; the
dressings are B81 (split by the orchestrator, 2026-12-10).

Read first, in this order:
1. `CLAUDE.md` ("Where a change goes": fittings, kitchen units, drawings, Make).
2. `docs/adding-a-fitting.md`, then `docs/furniture.md` (kitchen units, presets, Known limits).
3. `docs/multi-tenant-tasks.md`: the sections B47 (with its As-built note), B33, B80 and B57.
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B33-washer-and-dryer`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: B26 is merged. `git log --oneline origin/feature/business-studios | grep "Mark B26 done"`
  prints one line, and `git merge-base --is-ancestor <that SHA> HEAD` succeeds.
- B28 may run at the same time on its own branch (a listed parallel pair). In shared files only add your own lines. If
  the orchestrator tells you the base moved, merge `origin/feature/business-studios` in before your next push.

## What must not change

- The public app's existing output: goldens, baseline hashes, every kitchen preset, the existing fittings' Add item
  cards, their 3D, drawings and Make. No expected output is re-recorded.
- No branch on `'washer'` or `'dryer'` where the registry can answer (traits, `kitchen.units`, `kitchen.whole`,
  `ownFront`). The only per-kind code is the 3D model and the card art, as for every other appliance.
- The pull-out laundry basket stays a wardrobe fitting (B80 brings it to kitchen units).

## What exists today (verified by the orchestrator at `60cc6acb`, "Mark B47 done")

Driven by the registry (one entry is enough):
- **The entry.** `FITTINGS` in `src/domain/wardrobe/fittings.ts:144-239`. Follow the dishwasher (`:216`) and the fridge
  (`:209`): traits `['front', 'appliance']`, menu group `appliances`, zone `APPLIANCE`,
  `kitchen: { units, score, why, whole }`. Codes are unique (`fittings.test.ts:28-37`) and are keyboard shortcuts
  (`bindings/keyboard.js:109`). Every letter is taken, and so are the digits `8` and `0`: pick unused digits.
- **The housing.** `kitchen-fit.ts` and `wholeFrontProblem` (`kitchen-fit.ts:51`) read `kitchen.whole`; Add item
  (`kitchen-suggestions.ts`) reads `kitchen.units` and `kitchen.score`.
- **Stacking.** Parts in a tall unit share its inside height from the floor up, each clamped to its `min` and `max`,
  and the last part takes the rest (`shareHeight`, `kitchen-design.ts` around `:85-94`). `oven-tower` (`:38`) stacks an
  oven and a microwave.
- **Drawings.** `plan-symbols.ts:34-36` picks a symbol by trait; `appliance-setout.ts:17-31` (`applianceAllocations`)
  feeds `appliance-details.ts`.
- **Make.** No shelves are set out behind an appliance (`cabinet-boards.ts:189`); an `ownFront` appliance gets no front
  board (`:235`); an integrated front takes its door kit (`make-hardware.ts:319`); fronts are labelled (`fronts.ts:103`).
- **Walked already** by `fittings.test.ts`, `kitchen-fit.test.ts:24,39` and `construction-cases.ts:11` (fed to
  `buildability.test.ts`).

Needs code per kind:
- **3D.** The switch in `kitchen-fitting-renderer.ts:77-235`; without a case the default draws a plain panel.
- **Card art.** `kitchenFittingArt` in `kitchen-art.ts:81-99`. `kitchen-art.ts:48` hard-codes
  `oven || microwave || hood` for the dark fill, which is what `ownFront` says.
- **A pinned list.** `business-offered-appliances.test.ts:141` lists the appliances literally.

The height: a base unit's inside is about 74.4 cm (86 cm, less the 8 cm plinth and two 1.8 cm boards). Real washers are
82–85 cm tall. The dishwasher already lives with this (its `min` is 70).

## Decisions (decided by the orchestrator, 2026-12-10)

**1. Two entries, `washer` and `dryer`.** Names "Washing machine" and "Tumble dryer". Follow the dishwasher's fields;
`purpose: 'laundry'` and `purposes: ['laundry']` (the purpose exists in `purposes.ts`), `ownFront: true` (each shows
its own door, like the oven), `kitchen.units: ['base', 'tall']`, `kitchen.whole: ['base']` (in a base unit it is the
whole front). Width and depth: the dishwasher's ranges. Height: in a base unit, the dishwasher's range; in a tall unit, a range that lets a washer and a dryer
stack with a pull-out between in a 215 cm tall unit (about 85 cm each). Say the numbers in the PR. Menu order after the
dishwasher. `why` texts: "Washing machine under the worktop or in a tower", "Dryer stacked on the washer".

**2. The height is a known limit.** Record in `docs/furniture.md` Known limits: under the worktop a washer or dryer is
fitted in the base unit's carcass, like the dishwasher, so its housing is about 74 cm high where a real machine needs
82–85 cm. A housing with no carcass, sized by the appliance model, is B57.

**3. `kitchen-art.ts:48` reads `ownFront`.** A behaviour-preserving commit of its own, before the entries.

**4. Per-kind code.** A case each in `kitchen-fitting-renderer.ts` (a body with a round porthole door, reusing the
renderer's existing primitives and materials; no new mesh helpers where one exists) and in `kitchenFittingArt`.

**5. `kitchen-studio` keeps offering them.** A kitchen studio may fit a washer under the worktop. Update the fixtures
README's kitchen-studio sentence ("its appliances are the other five") to stay true.

**6. Tests**, in a new `tests/architecture/laundry.test.ts`:
- Add item offers both in a base and a tall unit, and neither in a wall unit.
- In a base unit each is the whole front (`wholeFrontProblem`).
- A tall unit holding a washer, a pull-out and a dryer shares its height with each inside its range.
- The plan symbol and the appliance allocation sheet list both.
- Make sets out the housing with no front board and no shelf behind either.
- `buildability.test.ts` covers them through `construction-cases.ts`. Say whether a case had to be added.

## Work, in ordered commits

1. `kitchen-art.ts` reads `ownFront` (decision 3); no behaviour change.
2. The `washer` and `dryer` entries (decision 1), with `business-offered-appliances.test.ts:141` updated.
3. Their 3D cases (decision 4).
4. Their card art (decision 4).
5. `laundry.test.ts` (decision 6).
6. Docs: the known limit (decision 2), the fixtures README (decision 5), `docs/furniture.md`'s appliance list if it has
   one, and B33's criteria ticked in `docs/multi-tenant-tasks.md`.

## Acceptance criteria

1. **A washer under the worktop and a washer with a dryer stacked in a tall unit** can be designed with Add item
   (`laundry.test.ts`).
2. **Drawings and Make:** both draw with appliance symbols and allocation rows; Make sets out their housings with no
   appliance boards.
3. **The public app's existing output is unchanged:** goldens, baseline hashes, `kitchen-registries.test.ts`,
   `fittings.test.ts`, `buildability.test.ts`, `appliance-drawings.test.ts`, `kitchen-fit.test.ts`. No expected output
   re-recorded.
4. `grep -rn "'washer'\|'dryer'" src` finds only the two entries, the 3D cases and the card art.

## Tests to run

- The new and changed tests; `fittings.test.ts`, `kitchen-fit.test.ts`, `kitchen-registries.test.ts`,
  `appliance-drawings.test.ts`, `buildability.test.ts`, `business-offered-appliances.test.ts`, `golden.test.ts`.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:architecture`.
- Not the full suite: CI runs it on every push.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- The entries' numbers (sizes, codes) and why.
- Each criterion with its evidence (test names, commands and output lines).
- Differences from the handoff, with reasons, and what was not verified.
