# B85 handoff: an own leg's height range limits the plinth

## Context

B28 put pieces on a `base` method: a plinth frame, or adjustable legs. B48 let a business add its own legs (the `legs`
collection, an own product of `LEG_ENTRY`). An adjustable leg only winds between its lowest and highest height. Today
nothing stops a business, or its client, setting a 9 cm plinth on a leg that goes no lower than 10 cm. B85 lets an own
leg give its height range. On a piece that stands on that leg, `plinthHeight` is then limited to the range and named by
the leg, in the same `rangeForParameter` step as B28's method limits. 0 (no plinth) stays allowed. The platform leg gives
no range, so the public app does not change.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/adding-a-construction-method.md` and `docs/business-studios.md` (construction methods, limits bind clients'
   edits), then `docs/adding-an-accessory-for-a-business.md` (own products).
3. `docs/multi-tenant-tasks.md`: the B85 section, then B28's and B48's "As built".
4. `docs/handoffs/B28-base-methods.md` (decision 4, method limits) and `docs/handoffs/B48-hardware-types.md`
   (`pieceVariant`, own products).
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B85-leg-height-range`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B28 done"` prints one
  line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B85 runs alone. If `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- **The public app.** The platform leg (`adjustable-leg`) gives no height range, so no platform piece gets a new limit.
  `tests/fixtures/parameter-limits.json`, golden, buildability, Make and the kitchen tests pass without re-recording.
- **Saved designs.** Nothing new is saved on a piece: the leg is already saved in `construction.hardware.leg` (B48), and
  the range is the leg's own. A plinth already saved outside a leg's range opens as it is (D3); only new values are
  refused.
- **An own leg with no range** changes nothing, and `off` (0, no plinth) is never refused by a leg.
- B28's limits: a wardrobe on a plinth frame keeps "at least 5 cm (Plinth frame)".

## What exists today (traced by the orchestrator at `abfafc8d`, "Mark B28 done")

- **The leg.** `LEG_ENTRY` (`hardware/legs-brackets-hardware.ts`) is `withOwnProducts({...})`: an alternatives entry with
  the `legs` collection, a platform variant `adjustable-leg` and no height range anywhere. `withOwnProducts` and
  `ownProductVariant` (`hardware/own-product-fields.ts`) give every generated collection the same own-product fields:
  `OWN_PRODUCT_FIELDS` (name, code, supplier, picture) and `OWN_PRODUCT_RANGE_FIELDS` (`boardMinMm`, `boardMaxMm`,
  `loadKg`). `build` turns a board range into `boardThicknessMm` and `check` refuses half a range or a reversed one.
  There is no way for one entry to add fields of its own.
- **The variant.** `HardwareVariantSpec` (`hardware/hardware-types.ts:239`) has `boardThicknessMm` and `loadKg` but no
  height.
- **A piece's leg.** `pieceVariant(design, LEG_ENTRY)` (`hardware/piece-variants.ts:29`) reads
  `construction.hardware.leg`, looks the id up in `installedItems()` (the catalog installed in the editor or worker),
  else among the entry's variants, else gives the platform variant. The stamp writes the business's default leg through
  the collection slot's `assign` (`hardware/hardware-collections.ts:50`, `withHardwareVariant`). That happens before the
  methods and the parameters (`catalog/stamp-defaults.ts`, the `COLLECTIONS` loop, then `stampMethods`, then the
  parameters, each checked with `limitFor`).
- **Method limits.** `methodLimitFor(design, key, registry)` (`construction/piece-methods.ts`) gives the piece's methods'
  limit on one parameter with the method's label. `rangeForParameter` (`construction/parameter-limits.ts:80`) narrows the
  platform range by the entry's rule, then by that method limit (naming its label at the end it sets), then by the
  hardware's board thickness. `limitFor` and `pieceRange` (`catalog/parameters-section.ts`) and `refusal`
  (`catalog/parameter-limits-port.ts`) read it. `refusal` lets `off` through before the piece's range.
- **The profile check.** `parameterDefaultsBuildOnMethods` (`catalog/catalog-checks.ts:305`) stamps each kind's
  `newDesign()` with the business's default methods only (`stampMethods`), then asks `methodLimitFor`. It does not stamp
  the business's default leg, and it could not find an own leg anyway: `pieceVariant` reads the installed catalog, not
  the profile being checked.
- **The plinth's readers.** The kitchen plinth field (`presentation/editor/kitchen-construction-fields.ts`, through
  `limits.limitFor`), the kitchen command (`refusal`) and the stamp (`limitFor`) all read `rangeForParameter`. They follow
  with no change of their own.
- **The fixture.** `joinery.json`: `legs.own` holds `sockel-120` (Sockel 120, SK120, boards 18–22 mm), the default leg for
  wardrobes and kitchen units. `methods.base.defaults.wardrobe` is `legs`. `plinthHeight` is 10–16 cm, default 12.

## Decisions (decided by the orchestrator, 2026-12-11)

### 1. A height range on the variant, own-product fields on the leg only

- `HardwareVariantSpec.heightMm?: { readonly min: number; readonly max: number }`: how far the product adjusts, floor to
  the underside of what it carries. Millimetres.
- `ownProductVariant(entry, extra?)` takes an optional list of extra fields and their handling. `withOwnProducts(entry,
  extra?)` passes it on. Only `LEG_ENTRY` passes `OWN_PRODUCT_HEIGHT_FIELDS`:
  - `heightMinMm` "Lowest height" and `heightMaxMm` "Highest height", both `number`, unit mm, min 20, max 400, step 1,
    optional.
  - `build` turns them into `heightMm`, and `check` refuses half a range or a reversed one, as it does for the board range
    (same message shape, naming `Adjustable leg rules`).
- Share one small helper for a two-ended range (the board range and the height range read it). Do not copy the board
  range's code.
- No other entry gets the fields, and the platform variant gets no `heightMm`.

### 2. The method names the hardware whose height limits a parameter

- `MethodDefinition.hardwareLimits?: Readonly<Record<string, string>>`: parameter key → `HARDWARE` key. While the method
  is the piece's, the piece's variant of that hardware limits that parameter to its `heightMm` (in the parameter's unit).
  `defineMethod` refuses a key that is not in the method's own `hardware` list. The method walk (`walkMethodFamily`) and
  `methodRegistry` check nothing new beyond that.
- `legs` in `base-methods.ts` gains `hardwareLimits: { plinthHeight: 'leg' }`. `plinth` gains nothing.
- Never a branch on `legs`, `leg` or `plinthHeight` outside `base-methods.ts` and the leg entry.

### 3. One list of method limits, read by the range and by the check

- Replace `methodLimitFor` with `methodLimitsFor(design, key, registry = METHODS, variantOf = pieceVariant)`. It returns
  the piece's limits on `key`, in family order: each method's own `limits[key]`, labelled by the method's label, then each
  `hardwareLimits[key]` whose variant has `heightMm`, labelled by the variant's `name` ("Sockel 120"). Only families the
  piece builds give a hardware limit (`builtMethods`): a wall unit or a piece on a 0 cm plinth has no leg.
- `rangeForParameter` narrows by each entry in that order. Each end is named by the entry that set it, as the method's
  label is today. The hardware board-thickness step stays after it, unchanged. `rangeForParameter` takes `variantOf`
  too (default `pieceVariant`) and passes it on.
- `off` stays as B28 made it: `refusal` allows 0 before the piece's range, whatever the leg says.

### 4. The profile check sees the business's leg

- `parameterDefaultsBuildOnMethods` builds each kind's piece as the stamp would for these two things: the business's
  default methods (`stampMethods`, as today) and its default variant of each hardware collection the piece's methods fit
  (`collections.get(entry.collection.key).defaultFor('pieces', kind)`, written with `withHardwareVariant`). Do not run
  the whole stamp.
- It looks up variants in the profile's own resolved collections, never the installed catalog. Give `methodLimitsFor` a
  `variantOf` that reads the item from `collections.get(entry.collection.key).get(id)?.item` and falls back to
  `pieceVariant`.
- It refuses a default outside any entry of the list, naming that entry. Rename the check only if the name no longer
  says what it does (for example `parameterDefaultsBuildOnPieces`), and update `CATALOG_CHECKS` and the docs if you do.
- Message: `16 cm cannot be built on Sockel 120 (10–15 cm; 0 for none)`, at `parameters.plinthHeight.defaults.wardrobe`.

### 5. Fixture

- `joinery.json`: `sockel-120` gains `heightMinMm: 100, heightMaxMm: 150`. Joinery's 12 cm default still fits. Update any
  joinery test that sets a plinth outside 10–15 cm on legs, and say which in the PR.

### 6. Known gaps (write them in the plan's B85 "As built")

- Only the leg declares a height. Other hardware with a height (a hanger's adjustment, a castor) is not covered.
- A piece whose saved plinth lies outside its leg's range keeps it (D3); nothing flags it in the editor.
- The field still cannot offer `off` beside the range (B42).

## Ordered commits

1. **The variant's height and the leg's own fields.** `hardware-types.ts`, `own-product-fields.ts` (extra fields, the
   shared range helper), `legs-brackets-hardware.ts`. Add a test: an own leg with 100–150 builds `heightMm`, half a range
   and a reversed range are refused, other entries have no height fields.
2. **`hardwareLimits` and `methodLimitsFor`.** `method-registry.ts`, `piece-methods.ts`, `parameter-limits.ts`,
   `base-methods.ts`. Add tests with a test registry and with the platform: the platform leg changes nothing, and an own
   leg narrows the range and names itself.
3. **The profile check.** `catalog-checks.ts`.
4. **Fixture and docs.** `joinery.json`, joinery tests, `docs/adding-a-construction-method.md` (`hardwareLimits`),
   `docs/business-studios.md` (an own leg's height), `docs/adding-an-accessory-for-a-business.md` (the leg's extra
   fields), and the plan's B85 "As built".

## Acceptance criteria

- [ ] **Joinery kitchen unit** (joinery installed, a base unit stamped with Sockel 120 at 100–150 mm):
      `refusal('plinthHeight', unit, 9)` is `cannot-be-built` with `limitedBy` `Sockel 120` and the message "Choose
      10–15 cm here: anything else cannot be built with Sockel 120."; 0, 10, 12 and 15 are allowed; 16 is refused by the
      leg. `limitFor` gives 10–15. The kitchen plinth field offers 10–15 cm.
- [ ] **Joinery wardrobe on legs**: the same limits. A joinery profile with `plinthHeight.defaults.wardrobe: 16` is
      refused at `parameters.plinthHeight.defaults.wardrobe` with "16 cm cannot be built on Sockel 120 (10–15 cm; 0 for
      none)". The same check finds nothing when only the installed catalog differs. Show this with a test that installs
      the platform catalog and checks the joinery profile.
- [ ] **No range, no change.** An own leg with no height range, and the platform leg, give the same `rangeForParameter`
      as at `abfafc8d` for every kind. `parameter-limits.json` is not re-recorded.
- [ ] **No branch.** No comparison with `'leg'`, `'legs'` or `'plinthHeight'` outside `base-methods.ts`,
      `legs-brackets-hardware.ts` and tests (extend B28's grep test to `piece-methods.ts`, `parameter-limits.ts` and
      `catalog-checks.ts`).
- [ ] **Own-product fields.** Only the leg's own product shows the height fields. Half a range or a reversed one is
      refused at the field's path.

## Tests to run

`node --import tsx --test` on: `tests/architecture/parameter-plinth*.test.ts`, `parameter-limits*.test.ts`,
`business-hardware-types*.test.ts`, `base-methods*.test.ts`, `method*.test.ts`, `piece-methods.test.ts`,
`stamp-joinery*.test.ts`, `business-*joinery*.test.ts`, `business-profile*.test.ts`, `configurability.test.ts`,
`hardware.test.ts`, and your new tests. Then `npm run typecheck`, `npm run typecheck:editor`,
`npm run check:boundaries`, `npm run check:architecture`. Do not run the whole suite: CI does.

In the PR: each criterion with its evidence (numbers, test names), the differences from this handoff with reasons, and
what you did not verify.
