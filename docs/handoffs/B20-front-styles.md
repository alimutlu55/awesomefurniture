# B20 handoff: front styles as real geometry from their numbers

## Context

A business sells fronts in its own styles: a Shaker with an 80 mm frame and an 8 mm recess, a slatted oak front, a
glazed frame. Today a front style is a fixed platform list of four (Slab, Shaker, Profiled edge, Handle rail). Only the 3D
view reads a style's numbers; Make, the cut list and the hardware list treat every front as a plain board, and several
readers disagree about grips and handles. B20 makes a front style data: a geometry type from a small code registry, plus
numbers within platform limits. A business offers its own styles like its own hinges. 3D draws every style from its
numbers. Make and the cut list name each front's style.

The owner set this scope on 2026-12-11 (see B20 in `docs/multi-tenant-tasks.md`). It is size L and runs alone.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: the B20 section (the scope, the styles, the acceptance criteria), then B18, B68, B69,
   B71 and their As-built notes.
3. `docs/adding-a-collection.md` (own items, `checkField`, the `list` kind and `expand` from B84) and
   `docs/adding-an-accessory-for-a-business.md` (own hinges and handles: the pattern an own style follows).
4. `docs/doors.md` and `docs/business-studios.md#guards` (the closed-list and fixed-constant guards).
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B20-front-styles`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B81 done"` prints one
  line, and that commit is an ancestor of `HEAD`. If it prints nothing, B81 is not merged yet: stop and tell the
  orchestrator.
- B20 runs alone. Merge `origin/feature/business-studios` into your branch if it moves (never rebase).

## How the review runs (decided by the orchestrator, 2026-12-11)

The work is large, so it is reviewed group by group (the five groups under "Ordered commits"):
- Open the PR (not a draft) as soon as group 1 is pushed and green locally. Say in its body which groups are in.
- After each later group is pushed, `send_message` the orchestrator one line: `Group <N> pushed (<sha>)`. Do not wait
  for the review: go on with the next group. Fix review items in new commits on top, never by rewriting pushed commits.
- Each round's text ends as usual, and you answer it with a `Round <N> fixed` PR comment.
- The PR merges only when all five groups are in, every round is fixed, and `check` is green.

## What must not change

- The four platform styles keep their keys (`slab`, `shaker`, `profiled`, `rail`), names and saved form. Every saved
  design opens, edits and saves as before, including one that names a style only through the legacy
  `materials.frontProfile`.
- After group 1: the goldens, the baseline hashes and `door-styles-3d.test.ts` are unchanged. Group 1 changes no output
  at all.
- Groups 2–5 change output only where this handoff says so (the disagreements, the new styles, Make's and the cut list's
  style text). The PR lists every changed output with its reason.
- A sliding aluminium leaf keeps its build (`SLIDING_LEAF_BUILDS`, `sliding-hardware.ts`). Sliding choices are B83's.
- `doors: 'glass'` designs (today's glass door with its aluminium ring, `front-surface.ts`) open and look as before. B20
  does not migrate them.

## What exists today (traced by the orchestrator at `d9e0acd7`, "Mark B84 done")

- **The registry.** `src/domain/wardrobe/front-styles.ts`: `FRONT_STYLES` (four entries, `FrontStyleDef`: `overlays`,
  `decors`, `handles: 'any' | 'none'`, and one of `frame {stileMm, railMm, recessMm}`, `edgeProfileMm`,
  `grip {heightMm, depthMm}`, plus `materialProfile` for the legacy `frontProfile`). `FRONT_OVERLAYS` (full, half,
  inset; `cover`, `inset`). `frontStyle()`, `withFrontStyle`, `withFrontOverlay`, `resolveFronts`, `savedFronts` and
  `madeStyle` read the platform list directly. Only `frontsProblems` asks the catalog (`known.get('front-styles', …)`).
  `LeafSettings.style` is typed `FrontStyle`, the union of the four platform keys.
- **The collections.** `FRONT_STYLES_COLLECTION` and `FRONT_OVERLAYS_COLLECTION` (`front-collections.ts`) have slots
  (`fronts`) but no `ownItem`. Own hinges and handles in the same file are the pattern to follow (`ownVariant`,
  `OWN_PRODUCT_FIELDS`).
- **3D.** `src/presentation/viewport/front-style-geometry.ts` is the only reader of `frame`, `edgeProfileMm` and `grip`
  as geometry (`styledFrontGeometry`, `styleLines`). Its fits-the-leaf tests (`w <= 2 * stile + 4`, …) live only there.
  `door-renderer.ts:137-185` calls it, and keeps a handle on a rail leaf too small for its grip (`:185`).
  `front-surface.ts` `decorateFront` draws a fixed 2 cm / 3.5 mm ring for the legacy `micro_shaker` profile. It is used
  by kitchen fronts (`furniture-parts.ts:62`), sliding leaves (`sliding-door-renderer.ts:70`) and leaves that fall back
  to slab.
- **Grip as a yes/no flag.** `hardware-list.ts:72`, `piece-hardware.ts:69`, `make-hardware.ts:133`,
  `door-facts.ts:61` and `decor-prompt-manifest.ts:34,41` read `madeStyle(…).grip` or `.handles`. `hardware-list.ts:72`
  and `piece-hardware.ts:69` ignore a leaf's own `style` (they pass no override); `make-hardware.ts:133` passes
  `f.style`.
- **Other disagreements.** `material-schedule.ts:48` reads only `frontProfile === 'micro_shaker'`.
  `cabinet-materials.ts:53` uses `frontStyle(resolveFronts(…))`, not `madeStyle`. Kitchen rail fronts get a handle in 3D
  but none in Make (handleless comes only from tip-on, `fitting-renderer.ts:78`). Wardrobe drawer fronts
  (`fitting-renderer.ts:144`) and sliding leaves (`cabinet-boards.ts:244-251`) ignore style.
- **The picker.** `door-style-picker.ts` lists `FRONT_STYLES` and `FRONT_OVERLAYS` directly. It draws each style from a
  hand-written `ART` record keyed by the four keys, and the overlay buttons' text by key. `leaf-popovers.ts:70` reads
  `frontStyle(activeStyle)`.
- **Closed lists that open in B20** (`scripts/closed-lists.json`): `overlays` to `overlays@4` in `front-styles.ts`
  (collection `front-overlays`) and `frontProfile` in `materials-schema.ts` (collection `front-styles`).
  `fronts-schema.ts`'s `build` and `carriage` (collection `sliding-systems`) also say `opens: B20`, but sliding choices
  moved to B83.
- **Fixtures.** `minimal` allows only `shaker` (default for wardrobe and kitchen), but its picker shows all four.
  joinery and kitchen-studio say nothing about front styles.

## Decisions (decided by the orchestrator, 2026-12-11)

1. **A geometry type registry in code.** New `src/domain/wardrobe/front-geometries.ts`: `FRONT_GEOMETRIES`, one entry per
   geometry. This is the only place a geometry is defined. An entry has:
   - `key` and `name`;
   - `numbers`: its number fields, as `NumberFieldDescriptor`s (key, label, unit, help, platform `min`, `max`, `step`),
     plus any choice fields its numbers need (an edge shape, a direction, where a remainder goes);
   - `fits(leaf, numbers)`: whether a leaf of that outline (width, height, rectangular or not) can take it;
   - `overlays(overlay)`: whether it can hang with an overlay, as a rule over the overlay's own `cover` and `inset`
     (decision 5);
   - `grips`: whether the front is its own grip (no handle anywhere);
   - `label(numbers)`: the short numbers Make prints after the style's name (`80/8` for a Shaker);
   - `infill`: whether it holds an infill material (decision 6).

   Only geometry types are code. Field keys end in their unit (`…Mm`, `…Deg`); counts are plain.
2. **The geometries**, mapped from the B20 section's list. Group 1 adds the first three; they carry today's four platform
   styles with identical output:
   - `slab`, with an edge choice (square, R2, chamfer, moulded with a width). Platform Slab is square-edged, and platform
     Profiled edge is `slab` moulded at 10 mm. Today's Profiled output must not change.
   - `shaker` (one geometry, with a choice of `routed` or `five-piece`): stile, rail, recess, inner profile. Platform
     Shaker is routed 65/65/6.
   - `grip` (J-pull or routed grip): edge, height, depth. Platform Handle rail is a top grip of 30 × 20.
   - Then `raised` (raised and fielded), `arched`, `mock-inframe`, `grooved` (tongue-and-groove / V-groove and
     fluted / reeded: a groove shape of `v`, `square` or `round`), `slatted`, `louvre`, `framed-infill` (glass, mirror or
     cane in a frame) and `aluminium-frame` (hinged; profile width, infill).
3. **A front style is data.** `FrontStyleDef` becomes `{ key, name, geometry, numbers, decors, overlays?, fallback? }`:
   - `numbers` holds its geometry's values;
   - `handles` is no longer stored, it is the geometry's `grips`;
   - `overlays` is optional: an own style may narrow its geometry's overlays (decision 5);
   - `materialProfile` stays on the two platform entries that have one.

   The four platform entries in `FRONT_STYLES` are written in this form. `frame`, `edgeProfileMm` and `grip` go: nothing
   outside `front-geometries.ts` and the 3D builders reads a style's numbers by name.
4. **One fit rule, in the domain.** `fittedStyle(style, leaf)` in `front-geometries.ts` returns the style when its
   geometry `fits` the leaf, else its `fallback` (a style id). It is the only place that decides, and 3D, Make, the
   hardware list, door facts and the prompt manifest all ask `madeStyle`, which calls it. `madeStyle` gains the leaf
   (its outline, or width, height and whether it is rectangular, in cm), which every caller has from the boards or
   fronts it reads. A caller with no leaf (the prompt manifest) gets the style unfitted. The fallback is a field of the
   style, and its choices are the platform styles whose geometry fits every leaf (read from the registry; today `slab`).
   That keeps the fallback from failing in turn and keeps a style from naming its own collection. The default is the
   platform `slab`. Today's thresholds (`2 * stile + 4`, `2 * edge + 2`, a grip's straight top) move into the geometries'
   `fits` unchanged.
5. **Overlays are the geometry's rule, not a list.** Framed geometries (shaker, raised, arched, framed-infill,
   aluminium-frame, louvre) refuse an overlay with a part cover (`0 < cover < 1`). Edge-detailed ones (slab moulded,
   grip) refuse `inset`. Everything else takes all. This gives exactly today's lists for the four platform styles, and the
   default overlay stays the first in `FRONT_OVERLAYS` that fits. An own style may narrow further with an optional
   `overlays` field (multiple choice from the `front-overlays` collection). The four `overlays@N` lists go, and so do
   their `closed-lists.json` entries.
6. **Infill is a material.** `framed-infill` and `aluminium-frame` take an `infill` choice from the `materials`
   collection, limited to items allowed on `fronts`. Glass stays a filter over materials, which settles B82's question.
7. **One division rule** in the domain, `divideRun(lengthMm, { widthMm, gapMm, remainder, rhythm })` in
   `front-geometries.ts`, used by grooved, slatted and louvre fronts. It returns whole-millimetre positions
   (`shareMillimetres`). `remainder` (`centre`, `ends`, `start`) and `rhythm` (`leaf`, `row`: one rhythm measured from the
   piece's left edge across a row's leaves) are style numbers with platform defaults, not code constants.
8. **Own styles.** `FRONT_STYLES_COLLECTION` gains `ownItem`:
   - fields: `OWN_PRODUCT_FIELDS` (name, code, …), a `geometry` choice read from `FRONT_GEOMETRIES`, every geometry's
     number fields, `decors` (multiple, from the decor categories), the optional `overlays`, `fallback` and `infill`;
   - `check`: the style's numbers are exactly its geometry's, each within its platform limits; the error names the field
     and the limit.

   An own style is fixed under its id (B71), offered per piece and per leaf (B68), and has defaults per `fronts` slot,
   retiring and renaming like any collection. A business narrows a number's limit through B69 (`ParameterLimit`) and
   never widens it.
9. **Fields shown by geometry.** A geometry's number fields are shown and accepted only for that geometry. Add one generic,
   optional key to `FieldBase` in `field-descriptors.ts`: `when?: { key: string; values: readonly string[] }`. With it:
   - `checkOwnItem` refuses a value whose `when` does not hold ("is not a field of a <geometry> style"), and requires a
     non-optional field only when it holds;
   - the codec stays a shape check;
   - the admin hides the field otherwise.

   `when` is generic: nothing in the registry names front styles.
10. **Lookups read the catalog.** `frontStyle(id)` reads the installed catalog's known items (`installedItems()`, as
    `piece-presets.ts` does), so an own style resolves everywhere. It falls back to `FRONT_STYLES` only where no catalog
    is installed (tests, the Worker). `withFrontStyle` and `withFrontOverlay` use it. `LeafSettings.style` and
    `DesignFronts.style` become `string` (a catalog id); the saved form is unchanged.
11. **The picker** lists the catalog's offered styles and overlays. Each card is drawn from the style's geometry and
    numbers by one presentation function (replacing the `ART` record). Overlay buttons take their text from the overlay's
    name (short label: its first word). So minimal's picker shows only Shaker.
12. **Make and the cut list** carry each front's made style, by `styleLabel(style) = name + ' ' + geometry.label(numbers)`
    (`Shaker 80/8`, `Slatted 30/10`; a plain Slab has no numbers). This goes in the part's name or a column of the cutting
    list, Make's CSV and PDF, and the material schedule (which stops reading `frontProfile`). The front stays one part.
    Make does not set out stiles, rails, slats, joints or machining.
13. **The legacy `frontProfile`** stays a saved field, read only by `resolveFronts` and `material-items.ts`. The schema's
    `z.enum` reads its values from the platform styles' `materialProfile`, and the `frontProfile` closed-list entry goes.
    `front-surface.ts` stops drawing the fixed micro-Shaker ring; a leaf's style is drawn by the geometry builders from
    `madeStyle`.
14. **3D.** `front-style-geometry.ts` becomes one builder per geometry, keyed by the geometry's key (a record typed by
    `FRONT_GEOMETRIES`, so a new geometry must add one). Each builder draws from the numbers and the fit rule:
    - one merged geometry per leaf per material (an infill is a second mesh);
    - repeated elements are merged, never one mesh each;
    - shadow lines as today (`styleLines` per geometry).
    The aluminium frame uses the same frame builder as today's glass door frame (one model of that frame).
15. **Platform limits.** Each number's platform `min` and `max` need a checkable source (a maker's data sheet). Until one
    is found, keep the limit wide and write it in `docs/doors.md` ("wide until sourced"). No number is invented as a
    proven limit in `fixed-constants.json`.
16. **The guard.** Add a rule to `npm run check:architecture`, in the style of the hand-written-list rules: outside
    `front-styles.ts`, `front-geometries.ts`, the 3D geometry builders, tests and fixtures, no file may name a platform
    style key or geometry key as a string, or read a style's numbers by field name. It must fail on a planted example
    (as the other rules' tests do).
17. **Closed lists.** At the end, `closed-lists.json` holds no entry for `front-styles.ts` that opens B20, and none for
    `frontProfile`. Change `fronts-schema.ts`'s `build` and `carriage` entries to `opens: "B83"`. If the guard refuses
    that edit, leave them and say so in the PR.
18. **Fixtures.**
    - joinery gains three own styles: `shaker-80` (Shaker 80/8, routed, 80/80/8), a slatted oak front and a glazed frame
      front with a glass infill from the platform materials. Each is allowed only in joinery.
    - minimal keeps Shaker only.
    - `tests/fixtures/businesses/README.md` says so.

## Ordered commits

Each commit builds and passes its tests on its own. Groups are the review units.

**Group 1: the model, with no visible change.**
1. `front-geometries.ts`: `FRONT_GEOMETRIES` with `slab`, `shaker` and `grip`, `fittedStyle` and `divideRun`.
   Tests: `front-geometries.test.ts` (the fit thresholds, the division rule, the overlay rule against today's four lists).
2. `FRONT_STYLES` in the new form. `madeStyle`, `resolveFronts`, `savedFronts` and the 3D builders read through the
   geometries. Goldens, baseline hashes, `door-styles-3d.test.ts` and `front-styles.test.ts` are unchanged.
3. The overlays rule replaces the four lists; their `closed-lists.json` entries go.

**Group 2: the disagreements.** One commit each, each naming the output it changes:
- the hardware list and `piece-hardware` read a leaf's own style;
- `cabinet-materials.ts` reads `madeStyle`;
- the material schedule reads the made style (no `frontProfile`);
- kitchen fronts (`furniture-parts.ts`), wardrobe drawer fronts and sliding board leaves draw and count their made style:
  a rail front gets no handle in 3D or Make, and a Shaker front is drawn as a Shaker, not as the fixed ring;
- the 3D handle on a leaf too small for its grip follows the fit rule's fallback, as Make does;
- `frontProfile` read only as legacy; its closed-list entry goes.

  Add a test that walks every leaf of the golden and welcome designs and every kitchen preset, in every platform style,
  and checks that 3D's grip and handle decision, Make's handle holes and the hardware list agree.

**Group 3: own styles.** The `when` key (decision 9) with its `checkField` / `checkOwnItem` tests. Then `ownItem` on
`FRONT_STYLES_COLLECTION`, the lookups through the catalog (decision 10), the picker from the catalog (decision 11) and
the joinery and minimal fixtures. Tests:
- an own style resolves, is offered only in its studio, and is drawn;
- a number outside its limit is refused with the field and limit named;
- a field of another geometry is refused;
- minimal's picker shows only Shaker (a DOM test or the business Playwright run).

**Group 4: the new geometries**, one commit per family: grooves (`mock-inframe`, `grooved`); slats and louvres
(`slatted`, `louvre`); frames with infill (`framed-infill`, `aluminium-frame`); `raised` and `arched`. Each with its 3D
builder, its `fits`, its picker drawing, and a `door-styles-3d.test.ts` case per geometry (draw calls and bounds).

**Group 5: Make and the cut list.** `styleLabel`, the cutting list, Make's parts, CSV and PDF, the material schedule.
Tests: joinery's three own styles appear by name and numbers.

**Last:** docs. Update `docs/doors.md` (geometries, numbers, the fit and division rules, limits "wide until sourced"),
`docs/adding-a-collection.md` (`when`), `docs/business-studios.md` (own front styles) and the B20 section's acceptance
boxes.

## Acceptance criteria

Those of the B20 section in `docs/multi-tenant-tasks.md`, each shown in the PR body with the test that proves it.
"A test-only geometry number added to a style reaches every reader with no other code" means this: a test adds a
number field to one geometry, and shows it reaches the own-item fields, the codec, `styleLabel` and the 3D builder's
input, with no other file changed.

## Tests to run

- `front-geometries`, `front-styles`, `fronts-saving`, `door-styles-3d`, `buildability`, `golden`, `collections`,
  `catalog-codec`, `resolve-catalog`, `business-*` (joinery and minimal), the hardware-list, material-schedule and Make
  tests, `stamp-creators`, `configurability`, and every test file that names a style key (`git grep -l "'shaker'\|'rail'\|'profiled'" tests`).
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- The business Playwright run for joinery and minimal (`BUSINESSES=joinery,minimal node scripts/check-businesses.cjs`).
- Before each push, run every test file you touched or that pins a list of styles, overlays or decors. CI runs the
  whole suite, and a red shard blocks the merge.
