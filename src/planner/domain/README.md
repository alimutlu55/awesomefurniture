# Planner

The original capacity and reach engine remains in `wardrobe-planner.js`, behind
`wardrobe-planner.d.ts` (both in `src/furniture/domain/planner`). It operates on centimetres and plain data without DOM,
storage or rendering dependencies. Measured box dimensions now feed its minimum
compartment heights and packing capacity through `storage-boxes.ts`.

`wardrobe-composer.ts` adds strict TypeScript whole-cabinet candidate generation,
upper-shelf coordination, bay arrangement, visual ranking and explanations. The
application planner service invokes this composition pass and caches results per
editor. Explicit configurations include measured boxes and design priority.

Historical original hashes
remain in the baseline fixture; current planner/markup baselines were deliberately
updated for the authorized feature. Edit these modules rather than archived HTML.

## Keeping every category

Auto design trades one category against another, but never drops a category that was asked for and fits:

- The search's progress (`selection-search.ts`) counts the categories that already have storage (`served`) and those
  that still fit together in the room left at their least heights (`servable`). Rails already hung count with the
  room left for more. `rankStoragePlans` ranks a complete plan first, then one that serves more categories, then
  coverage.
- A fitting's value is the share of its category it holds, not the count (`selection-modules.ts`). A rail can hang
  at the top of a space, as a designer hangs it, with the room below it left for drawers and shoes.
- Bay widths include ones sized for the rails the inventory needs (`railPartitions`, `selection-spaces.ts`).
- The upper box line sits where whole box compartments fill the band above it (`wholeBoxBands`, `upper-shelf.ts`),
  so long garments under it leave no thin strip.
- When no plan serves every category, a last pass accepts a thin strip under the top that nothing fits
  (`headroomOnly`, `storage-envelope.ts`) and says so in the plan's warnings.

`tests/architecture/auto-design-coverage.test.ts` holds these over a range of sizes and inventories.
