# Adding a fitting kind, a purpose or a trait

Three registries in `src/domain/wardrobe/` define what the app knows about. Everything
else is derived from them. Never copy their contents into another file: the
architecture check (`npm run check:architecture`) fails on hand-written lists of kinds
or possessions.

| You want to add | Registry | Recipe |
|---|---|---|
| A fitting kind (drawer, rail, rack, hook...) | `fittings.ts` | below |
| Something that stands on a shelf (bags, hats...) | `possessions.ts` | [adding a possession](adding-a-possession.md) |
| A general purpose (spare room, linen...) | `purposes.ts` | below |
| A rule shared by several fitting kinds | `fittings.ts`, `FITTING_TRAITS` | below |

## A fitting kind

1. Append one entry to `FITTINGS` in `fittings.ts`. Copy the closest existing kind:
   - **Sizes**: `height`, `min`, `max`, `minWidth`, `minDepth` in centimetres, and `maxWidth` for something made
     in set widths (an oven fits a 60 cm housing, a corner pull-out a 90–120 cm blind corner unit). Widths are the
     bay inside the boards: a 60 cm cabinet is 56.4 cm inside.
   - **`purpose`** it starts with, and **`purposes`** the inspector offers.
   - **`traits`**: which shared rules apply (pulls out, hangs, open shelf...). See `FITTING_TRAITS`.
   - **`planner`**: only where the planner's limits differ from the editor's.
   - **`menu`**: Add item order, group and label; leave it out if users never add it directly. A kind with a menu and
     without the `appliance` trait brings two height parameters with it, `<key>MinHeight` and `<key>MaxHeight`
     (generated in `make/fitting-size-parameters.ts`, B50): a business can narrow its `min`–`max`, and the editor reads
     a piece's heights through `wardrobe/fitting-size-values.ts`, never `MODS[k].mn` / `.mx`. Its saved key goes in
     `parameters.test.ts` and `business-profile.test.ts` by itself, since both generate the list.
   - **`formerKeys`**: when a kind is renamed, its old keys, so its height parameters keep answering to the old
     `<old>MinHeight` / `<old>MaxHeight` in business profiles (D10).
   - **Every profile states it (B91)**: a new kind is a new item of the `fittings` collection and, with a menu, two new
     height parameters. Each is a gap in every profile until it is added: `npm run profile -- adopt
     collections.fittings.<key> --into <business>` (or `decline fittings <key> --all`), and `adopt
     parameters.<key>MinHeight --all` / `<key>MaxHeight`. A new kitchen preset that holds it is added the same way.
   - **`zone`**: colour and label in layout diagrams, with a `ZONE_PRIORITY` level.
   - **`icon`**: a 24 px line icon path.
   - **`kitchen`**: only for a kitchen cabinet fitting: the units it fits in, its Add item score,
     the reason shown on its card, and `whole`: the units whose whole front it is (a dishwasher in a base unit).
     Sizes follow real products, not the editor's convenience. Kitchen fittings draw their own fronts in
     `src/presentation/viewport/kitchen-fitting-renderer.ts` and their card in `kitchen-art.ts`.
     **`front`** (the trait) means the fitting shows its own front where it stands (a drawer, an appliance, the flap, a
     pull-out): no door of the unit hangs over it (`ownsFront`, `doorSpaces`). Leave it off a fitting that is only an
     inside (Shelves, a sink): the unit's door closes it, and stays when the fitting is taken out.
     See [furniture](furniture.md).
     A fitting with a `kitchen` field goes in kitchen units only, unless it says **`inWardrobes: true`**: then it goes in
     both, and wardrobes stay its home (B80: the pull-out laundry basket). Its wardrobe menu place, card art and height
     parameters stay the wardrobe's; `kitchen.order` places it in the kitchen Add item menu. Ask
     `fitsProduct(kind, 'wardrobe' | 'kitchen')`, never whether it has a `kitchen` field.
2. Run `npm test`. `tests/architecture/fittings.test.ts` checks the new entry everywhere it is
   used: catalogue, planner limits, saved projects, Add item, zone style, icon.
   The golden Add item snapshots also change, because the menu has a new card. Re-record them
   with `UPDATE_GOLDEN=1 npm test`, check the fixture diff, and say why in the commit.
3. Two things need code, because they are behaviour rather than data:
   - **Capacity**: if it holds possessions, count them in `capacitiesOf` in
     `src/domain/planner/wardrobe-planner.js`. That file is hash-locked: refresh
     `tests/fixtures/editor-baseline.json` and say why in the commit.
   - **3D drawing**: draw it in `src/presentation/viewport/fitting-renderer.ts`.
   - Optional: a card illustration in `src/presentation/editor/product-art.js`; without one
     the card shows a shelf.
4. Check it in the browser on desktop and at phone width.

## A general purpose

1. Append one entry to `GENERAL_PURPOSES` in `purposes.ts`: `key`, `label`, and a `zone`
   style if it should change how the zone looks.
2. Add its key to the `purposes` of every fitting kind that offers it, in `fittings.ts`.
3. Run `npm test`. A purpose that no fitting offers fails the test, because nobody could
   choose it.

## A trait

A trait names something several fitting kinds have in common, so that rules ask
`hasTrait(kind, 'pullout')` instead of listing kinds.

1. Add it to `FITTING_TRAITS` in `fittings.ts` with a one-line description.
2. Add it to the `traits` of each kind that has it.
3. Use `hasTrait(kind, trait)` where the rule needs it.

The `opening` trait marks a kind that is open room between boards put to a use (folded clothes, boxes, shoes, or
left free) rather than a product with a body. The interior model (`domain/interior/interior.ts`) reads such a fitting
as a use on an opening, its boards can be chosen, dragged and removed as boards, and Add item lets it take a chosen
room whole (see [shelf boards and rooms](millwork-precision.md#shelf-boards-and-rooms)). A kind with a body of its
own (a drawer, a rail, a basket) does not have it.

Add a trait only when more than one place needs it. A list used once, for a local
reason, can stay local; the architecture baseline already lists the older ones.
