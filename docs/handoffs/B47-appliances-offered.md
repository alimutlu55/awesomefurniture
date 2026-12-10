# B47 handoff: the appliances a business offers

## Context

A kitchen is planned around the appliances a business sells. The seven kitchen appliances (sink, hob, oven, fridge,
microwave, dishwasher, hood) are fittings with the `appliance` trait (`src/domain/wardrobe/fittings.ts:196-222`). B23's
`fittings` collection already narrows them. The plan asked for an `appliances` collection, but a second allow list for
the same items would let a business say two different things about one oven. B47 does not add one. It closes the places
where an appliance still reaches a design without the `fittings` offer being asked, makes a fixture show a subset, and
pins the behaviour with tests. Appliance models and niche sizes are B57 (Deferred).

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: "Decisions", "Rules for every task", and the sections B23, B47 (with its re-plan
   note) and B57.
3. `docs/business-studios.md` (collections: `allow`, `retired`, `known`) and `docs/furniture.md` (kitchen units,
   presets, fixtures).
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B47-appliances-offered`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: B79 is merged. `git log --oneline origin/feature/business-studios | grep "Mark B79 done"`
  prints one line, and `git merge-base --is-ancestor <that SHA> HEAD` succeeds.
- B26 may run at the same time on its own branch (a listed parallel pair). In shared files only add your own lines. If
  the orchestrator tells you the base moved, merge `origin/feature/business-studios` in before your next push.

## What must not change

- The public app: goldens, baseline hashes, every kitchen preset and unit the platform offers, the Add item cards and
  their order. No expected output is re-recorded.
- `minimal` still offers no appliance; `joinery` keeps what it offers.
- A saved design opens whatever its business offers now (`known` keeps every platform item).
- Duplicating a unit or an item stays an edit, not a creation (B23): the copy keeps its oven even when the oven is no
  longer offered (`business-offered-kitchen-studio.test.ts:55-69`).
- No new collection, no `appliances` key in the profile, no list of appliance kinds written by hand. Ask
  `hasTrait(kind, 'appliance')` and the fittings offer.

## What exists today (verified by the orchestrator at `bd209083`, "Mark B79 done")

Already done by B23. Each path below asks `offersFitting` (`furnitureOffer`, `src/domain/furniture/furniture-offer.ts:74-76`):
- Add item in a kitchen unit: `kitchenSuggestions` filters by `offersFitting` (`presentation/editor/kitchen-suggestions.ts:23`).
- The add command refuses with "X is not offered here" (`application/commands/design-commands.ts:83-95`).
- The change-type menu and the toolbar replacements (`item-type-choices.ts:14`, `item-actions.js:47`,
  `mount-editor-bindings.js:324`, `editItem` in `design-commands.ts:119`).
- Kitchen presets: `kitchenPresetOffered` (`domain/kitchen/kitchen-preset-offer.ts`) needs every fitting in a preset's
  `parts`, so `oven-under`, `dishwasher`, `fridge-under` and `microwave` drop out when their appliance is not offered.
  Own unit types follow their base's plain preset (`plainOffered`, `furniture-offer.ts`).
- An empty group never shows: the phone pills and the Cabinets panel skip empty groups.
- `minimal` offers no appliance (`furniture-offer.test.ts:307-316`).

The gaps:
1. **The worktop fixtures.** `sink-top` and `hob-top` (`domain/kitchen/kitchen-units.ts:46-49`, `fixture: 'sink' | 'hob'`)
   and their presets (`kitchen-design.ts`, parts `[]`) hold no fitting, so a business that does not offer the sink or hob
   fitting still offers a Sink or Hob on the worktop. Own unit types based on `sink-top` follow it.
2. **`kitchen-studio.json` offers every appliance.** It has no `fittings` entry (`furniture-offer.test.ts:298-305`
   asserts `fittingLimit === undefined`).
3. **The intent line** "Drawers, doors and shelves, or a sink or hob under the worktop."
   (`kitchen-suggestions.ts:37`) names a sink and a hob even when the business offers neither.
4. **No test** that a saved design holding an appliance unoffered through `fittings` opens, or that a test-only
   appliance is offered and narrowed with no other code.

## Decisions (decided by the orchestrator, 2026-12-10)

**1. No `appliances` collection.** The business's appliances are its offered fittings with the `appliance` trait. Say
this in the B47 section of `docs/business-studios.md` (a short "Appliances" paragraph): how to offer a subset
(`fittings.retired` or `fittings.allow`), and that B57 adds models.

**2. A worktop fixture is offered only with its appliance.** A kitchen unit whose `fixture` names a fitting with the
`appliance` trait (today `sink-top` → `sink`, `hob-top` → `hob`; the wall `shelf` fixture is not an appliance and is
untouched) is offered only when that fitting is offered. Derive it in `kitchenPresetOffered`, so the presets, the
Cabinets panel, the refusal in `scene-commands.ts` and own types based on them follow with no other change. Keep
`kitchen-preset-offer.ts` a leaf that the catalog checks can reach: pass what it needs through `KitchenPresetChoices`
(for example the unit's appliance, asked by the caller), and `check:boundaries`' Worker graph check stays green. No
literal `'sink'`/`'hob'` in the rule: read `kitchenUnit(unit).fixture` and `hasTrait`.

**3. `kitchen-studio` offers a subset.** Add `"fittings": { "retired": ["microwave", "dishwasher"] }` to
`tests/fixtures/businesses/kitchen-studio.json`. Its four offered presets (`base`, `drawers`, `upper`, `tall`) hold
neither, so its Cabinets panel is unchanged; verify that. Update `furniture-offer.test.ts:298-305` and the fixtures
README's kitchen-studio paragraph.

**4. The intent line names what is offered.** Build the clause from the fittings with the `worktop` trait that the unit
allows and the business offers, by their registry names in lower case joined with "or" ("a sink or hob" today); none
offered, no clause. No literal kind names.

**5. Tests.**
- `kitchen-studio`: a saved kitchen with a microwave in a wall unit and a dishwasher in a base unit opens with both kept;
  Add item does not list them; the change-type menu does not offer them; adding one is refused with the offer's message.
- A business offering `sink-top` and `hob-top` while retiring the `sink` fitting: no Sink card, the Hob card stays, and
  an own unit type based on `sink-top` is not offered; a saved design with a sink on the worktop opens.
- A test-only appliance (a fitting definition with the `appliance` trait, not in `FITTINGS`) is offered, retired and
  counted by the preset rule with no other code. Use `resolveCatalog`'s `registries` option if it can carry the
  fittings registry; if it cannot, test the pure functions (`fittingLimitOf`, `fittingOffered`, `kitchenPresetOffered`)
  with the definitions passed in. Say in the PR which, and why.
- The intent line with both, one and none of the worktop appliances offered.

**6. Stale references.** `docs/adding-a-parameter.md:121` and `docs/business-studios.md:357` credit B47 with appliance
models or heights: change them to B57. (The orchestrator changes the plan's own references.)

## Work, in ordered commits

1. Worktop fixtures follow their appliance (decision 2), with tests.
2. The intent line (decision 4), with its test.
3. `kitchen-studio` offers a subset (decision 3) and the saved-design tests (decision 5).
4. The test-only appliance (decision 5).
5. Docs (decisions 1 and 6), and B47's criteria ticked in `docs/multi-tenant-tasks.md`.

## Acceptance criteria

1. **`minimal` offers no appliance and `kitchen-studio` a subset**; a saved design with an appliance no longer offered
   still opens and keeps it (tests named in the PR).
2. **A worktop sink or hob is offered only with its appliance**, and an own type based on it follows.
3. **A test-only appliance** is offered and narrowed with no other code.
4. **The public app is unchanged:** every kitchen preset and golden design, `kitchen-registries.test.ts`,
   `fittings.test.ts`. No expected output re-recorded.
5. `grep -rn "'sink'\|'hob'" src/domain/kitchen/kitchen-preset-offer.ts src/domain/furniture/furniture-offer.ts
   src/presentation/editor/kitchen-suggestions.ts` prints nothing new.

## Tests to run

- The new and changed tests; `furniture-offer.test.ts`, `business-offered-kitchen-studio.test.ts`,
  `business-offered-fittings-minimal.test.ts`, `fittings.test.ts`, `kitchen-registries.test.ts`,
  `kitchen-own-units.test.ts`, `golden.test.ts`.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Not the full suite: CI runs it on every push.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (test names, commands and output lines).
- Differences from the handoff, with reasons, and what was not verified.
