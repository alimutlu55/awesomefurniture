# Handoff B00 · Real construction sheets

Collect one workshop’s actual cabinet specifications and turn them into a FurniDraw test profile.
The profile shows which workshop choices the platform already handles, and the gap list assigns the
rest to the right tasks. This handoff is for later, when the owner resumes workshop validation.
B08 proceeds using sample profiles and automated tests.

## Before starting

- Read [B00 and the order of work](../multi-tenant-tasks.md#b00-real-construction-sheets-from-businesses),
  [Business studios](../business-studios.md), and the [existing fixtures](../../tests/fixtures/businesses/README.md).
- The owner leads the request to Walnutsgroove and one or two other workshops, as listed in the plan.
  One usual kitchen base cabinet or wardrobe gives B08 a concrete example. A spec, drawing, photo
  with measurements, or text reply all work.
- Make the fixture and any related plan changes on `claude/biz-B00-real-construction-sheets`
  from the current `claude/furnidraw-multitenant-saas-kchlnn` head. Target the plan branch.

## Message the owner can send

> Hi, we’re building FurniDraw so workshops can design cabinets using the materials and dimensions
> they actually build with. Could you send the specifications for one kitchen base cabinet or
> wardrobe you make regularly? Your existing workshop notes, a drawing, or a few lines in a message
> are fine. The most useful starting point is the material and finished board thickness for the
> cabinet sides, top and bottom, shelves, and drawer-box sides if it has drawers. Please include
> the size of the cabinet and let us know which details you are comfortable having in a test example.

## What to collect

Record sizes in millimetres. Note when a thickness is the advertised stock size and when it is
the finished thickness. Distinguish the workshop’s usual choice from alternatives and one-off
exceptions. Mark missing values as unknown in the gap list and follow up on values the example
needs, especially the stock choices B08 will use.

| Area | Ask for |
|---|---|
| Cabinet and boards | Piece type, overall width × height × depth, and material and thickness for the sides, top, base, partitions, shelves, backs, fronts and present drawer-box parts. Include the board maker or code when known. |
| Carcass and base | How the top and base sit relative to the sides, how the back is fitted, which joints and connectors they use, and whether the cabinet sits on legs, a plinth or a wall fixing. Include offsets and heights when known. |
| Fronts and edges | Door or drawer front thickness, overlay or inset, gaps between fronts, edge-band material and thickness. |
| Hardware and drawers | Hinge and handle maker and model, runner maker, model and length, drawer-box layout and any maker-specific clearances. |
| Range | Common unit sizes and presets, and any appliances the example cabinet houses. Ask where the workshop uses solid wood and where it uses plywood. |

## Turn the reply into a fixture

1. Confirm what the workshop is comfortable sharing. Use its agreed name or an alias in
   `tests/fixtures/businesses/real-<name>.json`. Keep the test data focused on the technical details.
2. Use the existing profile schema and registries. Put a numeric setting in its parameter, a
   material or hardware choice in its collection, a default in the existing slot or parameter, and
   a construction method in the corresponding registered method where available. Material stocks
   in two thicknesses stay separate items grouped by maker, code and surface.
3. Keep a short record of the source values beside the fixture. For each value, list the piece or
   part, the value and unit, where it maps in FurniDraw, and its status. Use **covered**, **planned
   in Bxx**, **not covered**, **outside scope** with a reason, or **unknown**. Include values that
   cannot yet appear in the fixture. For example, an unregistered drawer method belongs in the
   gap list under B30.
4. Update the plan in the same fixture PR for every gap. Extend the relevant parameter, collection
   or method through its planned task. Put a genuinely new capability in a task of its own.
   Plywood already has a material entry. If the example uses structural solid wood, record
   the affected parts and plan for grain direction, movement and strength before treating it
   as a configurable stock.

## Acceptance and report

- At least one real workshop example is recorded as a valid fixture and a gap list. Check the
  fixture with `parseBusinessProfile` and `resolveCatalog`, using its own business ID and any asset
  prefix its data needs. Run `tests/architecture/business-profile.test.ts` and
  `tests/architecture/resolve-catalog.test.ts` with `node --import tsx --test`.
- Every uncovered value has a plan task or a documented reason it is outside scope. Report what
  still needs a workshop answer.
- B00 is ready to mark done when the fixture, gap list and plan updates are in place. If the
  workshop example adds a board-stock case beyond B08’s sample coverage, record it in the gap list.
