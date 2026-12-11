# The engine: build model, rules, physics, prices

`src/domain/engine/` is the layer every feature can read to know what a design **is** when built: its parts, what it
carries, whether it can be made, and what it costs. It does not derive the furniture again: it builds on Make, which builds
from the same board list as the cutting list and the drawings. So the engine, Make, the drawings and the manufacturing check
agree by construction (and `tests/architecture/engine.test.ts` proves the boards are the same).

```mermaid
flowchart TD
  Scene["Scene (designInput)"] --> BM["build-model.ts<br/>Make pieces + contents + loads + weight<br/>+ kitchen run parts"]
  Profile["catalog/builder-profiles.ts"] -. lowers .-> BM
  BM --> Rules["rules/: manufacturing · drilling · buildability · engineering packs"]
  BM --> Passport["passport.ts"]
  BM --> Quote["catalog/quote.ts (price-list.ts)"]
  Rules --> Inspect["inspect.ts"]
  Passport --> Inspect
  Quote --> Inspect
  Inspect --> Service["application/engine/engine-service.ts"]
  Service --> Panel["presentation/insight (Design check)"]
  Inspect --> Report["application/engine/engine-report.ts → agent API inspect()"]
```

## What a person sees

**Design check** in the editor menu (its badge counts what blocks building) opens a panel, a bottom sheet on phones:

- **Check**: every finding, most serious first, identical ones grouped (manufacturing, drilling, buildability, loads). Each says what, why, how far over its limit, and
  offers its fixes. *Split the bay* puts a partition under the middle of a bay and keeps its layout on both sides (one undo step).
- **Price**: the design *built yourself*, *cut and drilled*, or *built and fitted*, in zł, € or $, with the lines behind each.
- **Passport**: parts, boards, sheets and yield, edge banding, holes, hardware, empty weight, planned contents, assembly time.
- **Changes**: what changed since the panel opened, in a carpenter's words.

The engine runs only while someone looks: when the menu opens (for the badge, just after it opens) and, while the panel is
open, once the design has stayed the same for 600 ms. A drag is never interrupted. Selecting or opening doors is not a change.

Agents get the same through `window.furnidraw.inspect(spec?, currency?)` and the WebMCP tool `inspect_design`.

## Files

| File | What it owns |
|---|---|
| `domain/engine/build-model.ts` | `buildModel(input, { construction? })`: every piece from Make, its contents, loads and weight; the parts a kitchen run shares (`runs`: worktop, backsplash, plinth) with their weight; a revision |
| `domain/drawings/run-parts.ts` | `runParts(placed)`: a kitchen run's worktop, backsplash and plinth, once, for the cutting list and the model |
| `domain/drawings/derive-once.ts` | `derivingOnce`: one pass over a scene in which each piece's boards and Make are derived once (the check's rules, the cutting list and the model read the same ones). Nothing is kept after the pass |
| `domain/materials/substrate.ts` | What a board is made of under its decor (density, stiffness, creep factor `kDef`), from the decor's construction; a mirror thicker than a pane is a mirror on a carrier board. `boardKgM2` weighs every board, the sliding leaf rule's too |
| `domain/engine/physics/contents.ts` | What each fitting holds (its purpose's `load` in the registry, for the room it has: a drawer's own box, the height over a shelf, a frame's baskets) and what carries it: boards, a rail, a pull-down rail, runners, a pull-out frame |
| `domain/engine/physics/structure.ts` | Load checks as a share of the limit: shelf sag, rail span, rated loads (rail, pull-down rail, runners, pull-out frame, shelf supports, wall hangers, legs), hinge load, tip-over |
| `domain/engine/rules/` | `EngineFinding`, `Fix`, rule packs and `RULE_PACKS` |
| `domain/engine/rules/buildability-pack.ts`, `domain/engine/assembly-gate.ts` | Make's proof that each piece can be built, as blocking findings; the gate into assembly ([buildability.md](buildability.md)) |
| `domain/engine/release-blockers.ts` | `engineBlockers(input)`: every blocking finding of the packs but `manufacturing`, as manufacturing findings, so the drawing release fails closed on every blocker the gate holds (B32) |
| `domain/engine/passport.ts` | The numbers a workshop quotes by |
| `domain/engine/catalog/` | `price-list.ts` (dated prices), `builder-profiles.ts`, `quote.ts` |
| `domain/engine/scene-diff.ts` | What changed between two versions |
| `domain/engine/inspect.ts` | One call: model, passport, evaluation, quotes |
| `application/engine/` | `engine-service.ts` (re-inspects on design changes, change history, product events), `engine-fixes.ts`, `engine-report.ts`, `scene-input.ts` |
| `application/commands/bay-split-commands.ts` | Split a bay keeping its layout (the fix behind *Split the bay*) |
| `application/ports/product-events.ts` | Where product events go (nowhere by default) |
| `presentation/insight/` | The Design check panel |

## Extending it

- **A rule pack** (a country's standard, a hardware maker's rules, a workshop's limits): one module in `domain/engine/rules/`
  returning `EngineFinding`s from the build model, and one line in `RULE_PACKS`. Findings are data; give a fix only when an
  editor command can apply it (`FixAction`, then `application/engine/engine-fixes.ts`).
- **A builder profile**: one entry in `BUILDER_PROFILES` (a construction Make builds, services, labour).
- **Prices**: `price-list.ts`, dated by `PRICES_AS_OF`; hardware prices are each entry's `costEur` in the hardware registry.
- **How heavy something stored is**: the `load` on its possession or purpose entry (`storage-load.ts`). The registry test
  fails without one. Give `stackCm` (the height of the stack the figure was weighed at) to what is stacked, so a lower or
  higher space holds less or more; leave it out for what stands in one layer.
- **A hardware rating**: the product's own `loadKg` (a variant's, a business's own product's), else the entry's
  `ratedLoadKg`, counted as Make lists the fitting: a pair of runners, a pull-down rail, a cargo frame, a pair of wall
  hangers, one leg, one shelf support. `maxSpanMm` (rails, shelf pins) and `heavySpan` (a rail's shorter span under coats).
  A rating in the registry is checked wherever a piece uses the product; nothing else is needed.
- **A new consumer** (an export, a CNC format, an AR model): read `buildModel`, never the 3D renderer.

## Decisions (keep them)

- **One source of truth.** The model wraps Make; it never re-derives boards. A new output reads the model. What no
  piece owns (a run's worktop, backsplash and plinth) comes from `runParts`, the list the cutting list writes them from,
  so the passport's weight and the quote count them (a 2.7 m laminate worktop is about 40 kg and has its own price line).
- **One derivation a pass.** `inspect` and `validateForManufacture` run as one pass (`derivingOnce`): a piece's boards
  and its Make are derived once and read by the cutting list, every rule and the model. It is a pass, never a store:
  designs are changed in place by the editor, so nothing may outlive the call. A quote under a profile whose
  construction the scene already has reuses the scene's own model.
- **What cannot be built blocks.** A buildability defect or drilling that cannot be made is a closure that does not
  hold, not an estimate: it blocks, and closes the gate into assembly.
- **The live check is one check, read three ways (D6, B32).** The evaluation, the assembly gate and the drawing release
  read the same findings: the manufacturing pack is `validateForManufacture`, and the release adds the other packs'
  blockers through `engineBlockers`. A saved setting outside what the piece's methods or hardware build (a plinth past its
  leg) is the manufacturing rule `methodLimits`, so it blocks in all three. `tests/architecture/live-check*.test.ts`
  proves it on the platform and under each fixture.
- **What is kept is an estimate and never blocks; what is certain does.** Engineering findings warn (over the limit) or
  advise (over 85%). A part over its limit by what is certain alone (`LoadCheck.sure`: the piece's own boards and its
  appliances, nothing of what is kept) is blocking: a door heavier than its hinges carry, a shelf an oven bends past its
  limit, a wall unit over its hangers before anything is put in it. The piece fails however it is used, so the assembly
  gate and the drawing release hold it like any other blocker (`engineBlockers`). No default piece is in that state
  (`engine.test.ts`). The blocking rule on spans stays D2 in the manufacturing check.
- **An appliance weighs what it weighs** (`weightKg` in the fitting registry, a fridge by its height) and stands on the
  board under it: the unit's base, or the fixed shelf a kitchen unit gives it over another fitting
  (`kitchen/kitchen-seats.ts`). On a shelf it is two line loads on its feet, 5 cm in from each end, and it creeps in full:
  it stays where it is. A sink, a hob and a hood have no board of their own; the piece carries them (hangers, legs).
- **A door's hinges are counted to carry it** (`hingesCarrying` in `hinges.ts`): as many as its height asks for, and
  enough for its weight at the hinge's own rating, never closer than they fit along the edge. So the hinge-load check
  passes by construction for the platform's hinges and says nothing near the limit; it speaks where a business's own
  hinge carries less than the door weighs.
- **Shelf sag**: a beam on two supports (conservative: fixed shelves are partly restrained by their joints). The sag is the
  one after years: the first day's, grown by the board's creep as Eurocode 5 sets it out (`kDef` 2.25 for chipboard and
  MDF, 0.8 for plywood; the board's own weight creeps whole, what is kept at 0.8 of it), against span/100. An 80 cm 18 mm
  chipboard shelf of folded clothes sags 1.8 mm on the first day and 5.3 mm in the end, 66% of its limit; a 100 cm one is
  over, a 100 cm one in 25 mm is at 54%: consistent with D2's 800 and 1000 mm spans. The 0.8 was checked against a
  published summary of EN 1990's ψ factors (storage: ψ2 0.8), not the standard's text; the creep factors are Eurocode 5's
  as recalled when written, and no open copy of its table was found to check them: check them before quoting a result.
- **The span table follows the thickness** (`shelfSpanFor`): 18 mm spans 800 and 25 mm 1000 as D2 says; a board between
  them takes its place between (24 mm: 971), and outside them the span grows and shrinks with the thickness (40 mm:
  1600). It no longer steps: a 24 mm shelf is not held to an 18 mm one's span.
- **What is kept follows the room for it.** A drawer holds what its box holds, as Make cuts it, and weighs what its own
  boards weigh (a wide 18 mm box with its front is about 10 kg, not 3). A stacked load grows with the height over the
  shelf up to 1.5 times its figure. A pull-out frame holds one layer in each basket.
- **What hangs by the metre lies folded off a rail** (`lyingLoad` in `storage-load.ts`): trousers on a shelf, in a
  drawer or in a basket are a folded stack by the square metre, by the room over them; on the trouser pull-out and on a
  rail they hang, by the metre.
- **Each check is said for what it is.** A box on drawer runners is a drawer wherever it is (a kitchen pan drawer too); a
  cargo frame is held to its own rating, not the runners'; a pull-down rail is the only thing that "lifts". Every hinged
  front is checked, kitchen doors included.
- **A rail's span follows what hangs on it**, never the carcass: 1200 mm under shirts, 900 mm from 16 kg a metre (coats),
  the rail entry's `maxSpanMm` and `heavySpan`. Auto design reads the same two figures.
- **Tip-over is told, not warned of, where the piece is fixed.** Wardrobes and storage pieces are checked standing free
  with every drawer and door open, the drawers full, the shelves empty and 27 kg on the front of the furthest drawer
  (the weight of a small child; a design figure, not a test of any standard). One that would tip and has Make's wall
  brackets is advice ("must be fixed to the wall"); one with nothing to fix it is a warning. Kitchen units are built
  into their run and are not checked.
- **Prices**: boards charged by the sheets the cut layout uses (a sheet over half used is bought whole; a part sheet by its
  parts' area plus 25%). A run's worktop, backsplash and plinth are charged by their own area (bought to length; a
  worktop never under a laminate one's price). Only a thin chipboard or MDF board is priced as HDF: thin glass keeps
  its price. Before VAT, in the visitor's currency at the credits' rates.
- **Fixes use the editor's commands**: a fix is what a person could do by hand, with the same checks and one undo step.

## Known limits

- The planner does not read the engine. A test holds its proposals to it instead: from 60 to 300 cm, regular, sloped
  and stepped, with and without doors, nothing Auto design proposes has a load finding over a limit
  (`buildability.test.ts`); it can still propose a part the engineering pack advises on (over 85%).
- Loads: one load density per purpose; point loads only under appliances, no racking of the carcass, no calculation of the wall fixing
  itself (the screws and the wall). Tip-over is simple statics about the front edge: no floor slope, no carpet, no
  doors' own handles. A larder-height pull-out frame is not held to a rating (the registry has only the base-unit frame).
  Legs, rails, shelf supports, trouser racks and baskets carry no rating in the platform registry, so they are checked
  only where a business's own product says what it carries. Makers' figures differ widely by product (searched December
  2026: plinth legs listed from 45 to 450 kg each, 5 mm shelf supports from 9 to 20 kg each, trouser racks from 10 to
  45 kg, an oval rail at 40 kg a metre), and none of the pages could be read to check them, so the platform's generic
  parts were given none: a rating belongs to a product.
- Appliance weights are a usual model's, empty (ovens, dishwashers, washers, dryers and fridge-freezers from one maker's
  published net weights; sink, hob, microwave and hood as recalled). A washer's spin load and a loaded dishwasher are
  not added. A base under an appliance is taken as carried by the plinth or legs: no sag check.
- Prices are one indicative list (Poland and the EU, late 2026). There is no supplier or workshop price list yet, and
  no delivery or installation travel.
- The change history lives in the open editor only (not saved with the project), and covers changes seen while the panel
  was open or the menu was opened.
- Product events go nowhere: `NO_EVENTS` is wired. An analytics adapter in `infrastructure/` is the next step.
- Kitchens are checked and priced, but corner runs and worktop cut-outs are not modelled (see furniture.md). A run's
  parts are weighed and priced but not cut-optimised, edged or drilled in the model, and a worktop is not checked for
  its span over an appliance gap.
