# Business profile fixtures

These fictional profiles are placeholders until B00 provides real construction sheets as `real-*.json`. When a task
registers something the plan expects a fixture to exercise, add its values to that fixture.

- `joinery.json` exercises studio branding, units and language, different workshop ranges and defaults, a material
  glob mixed with exact IDs, per-kind material defaults, and retirement.
- `kitchen-studio.json` offers only kitchens, narrows the kitchen unit and preset libraries, changes the plinth height,
  and offers a small choice of materials and handles.
- `minimal.json` uses wardrobes as the current stand-in for dressings. It offers one material per wardrobe zone,
  one handle, one handle finish and one front style, with explicit defaults. The material for the carcass also
  serves the fronts and drawers.

B02 resolves slot defaults against every registered kind. Where a fixture removes the platform default from an
offered list, it supplies the replacement for every affected kind, even when it narrows the furniture kinds.
The JSON files use the codec's two-space formatting and end immediately after the final brace for byte-for-byte tests.
