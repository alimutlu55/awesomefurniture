# Gallery layout specs (hand-off)

The 75 design specs behind the onboarding gallery mockups, one JSON per layout, grouped by room. `index.json` lists each
layout's room, layout group, name, facts and file. They are the versions the design review judged
("Ready-made rooms design review"): none of the review's fixes are applied here.

These are a hand-off to the ready-made room templates work, not a second source. Once that work turns them into
templates in the app code, those templates are the only source and this folder can be deleted.

Notes for whoever takes them over:
- Most were built on `main`'s storage presets, so wardrobes with open shelves stand in for the bookcase, desk, lockers,
  storage bench, drinks cabinet and mirror cabinet presets that PR 120 adds. Swap them for those presets.
- Kitchen units after a `sink-top` or `hob-top` need an explicit `against` and `from`, or they land off the wall.
- Seen while starting the fixes: on wall 2 (and wall 4), a fourth unit placed at `from` 180 after units at 0, 60 and 120
  is refused with "The cabinet runs into the cabinet", although nothing stands there. The same run on wall 1 builds, as
  does the same run starting at `from` 100 or with a 20 cm gap. Looks like an editor bug in side-wall placement.
