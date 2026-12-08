# Handoff: B21 Hardware: own hinges and handles

You are picking up the third task of the pilot (M2: B18 → B19 → **B21** → B35). Read this whole handoff before you
start.

## Context in three sentences

B19 let a business add its own boards, and made every material lookup and list follow the installed catalog. Hardware
still cannot be added: the `hinges` and `handles` collections declare no `ownItem`, every hinge and handle lookup reads
the compiled registry, and code branches on platform keys (`'bar'`, `'edge'`, `'glass'`). This task lets a business add
its own hinges and handles (its name, code, supplier, picture and datasheet numbers), makes every hinge and handle
lookup and list follow the installed catalog, and makes Make, the drawings, the hardware list and the thickness limits
use the hinge and handle a piece actually has.

Background, in this order:
1. `CLAUDE.md`: commands, layers, guards, how we work.
2. `docs/multi-tenant-tasks.md`:
   - "Decisions" D3 (stamp new pieces), D5 (limits come from the hardware), D7 (own hardware carries its own geometry),
     D10 (saved keys are permanent) and D13 (businesses are isolated);
   - "Rules for every task";
   - the B21 section, then B22, B30 and B48, which build on what you build.
3. What B02–B19 built:
   - `src/domain/catalog/`: `collection-registry.ts` (`OwnItemDefinition`, slots, `assign`), `resolve-collection.ts`
     (`checkOwnItem`), `known-items.ts`, `installed-items.ts`, `catalog-port.ts`;
   - `src/domain/materials/material-collections.ts` (`MATERIALS.ownItem`: the example to follow);
   - `docs/business-studios.md`, `docs/adding-a-collection.md` and `docs/adding-hardware.md`.
4. The hardware code: `src/domain/hardware/` (`hardware-types.ts`, `hinges-hardware.ts`, `handles-hardware.ts`,
   `piece-hardware.ts`), `src/domain/wardrobe/{hinges,handles,front-collections}.ts`,
   `src/domain/construction/parameter-limits.ts`, `src/domain/make/make-hardware.ts`,
   `src/domain/drawings/hardware-list.ts`, `src/presentation/editor/handles-panel.ts`.
5. This handoff. Where it is more precise than the plan, follow this handoff.

**Verify, don't assume.** Every fact below was read from the code at B19's merge (`b50131ff`), but code moves. Before you
rely on a fact, read the code. If the code disagrees with this handoff, follow the code, write down the difference and
report it.

**Set up.** The container may start without dependencies: run `npm ci` first.

## Branch

- Start from the plan branch: `git fetch origin claude/furnidraw-multitenant-saas-kchlnn && git checkout -b
  claude/biz-B21-own-hardware FETCH_HEAD`. Before you begin, check that `src/domain/catalog/installed-items.ts` and
  `src/domain/catalog/catalog-port.ts` exist (B19). Their presence confirms you have the right base.
- Open the pull request against **the plan branch** (`claude/furnidraw-multitenant-saas-kchlnn`). Never push to
  `develop`, `main`, `feature/business-studios` or the plan branch.

## Scope: what moved out of B21

The plan's B21 covered every hardware type. That is too much for one pilot task, so it is split (the plan is updated
in the same commit as this handoff):
- **B21 (this task):** the variant declaration for every entry, own **hinges** and own **handles**, hinge choice per
  piece, lookups and lists through the catalog, limits from the piece's hinges.
- **B48 (new, after B21):** variants for legs, brackets, pull-outs, rails and supports; their own products; a slot for
  sliding systems; Add item hides a fitting whose hardware the business does not offer.
- **B30:** own drawer runners. The runner's lengths and clearances are module constants today
  (`drawer-runners.ts`, `drawer-mechanism.ts`), read by the drawer box; making them per piece is the drawer system's work.

## What it must not change

- **The public app.** Every existing design, golden, draft, spec and profile fixture loads, renders, drills, draws and
  lists hardware exactly as today. Every door gets the same hinge kind, cup, stations and plate as today; every handle
  the same kind, size, placement and screws.
- The hashes in `tests/fixtures/editor-baseline.json`, golden output, buildability, assembly-plan and engine tests, B07's
  recorded range table, and every B01–B19 test.
- The saved design format (`schemaVersion: 1`). Designs gain one optional field, `fronts.hinges` (decision 3), which only a
  business's studio writes (D3: the public app does not stamp).
- The slot key `doors` on the `hinges` collection (D10): it stays the key of the standard hinge's slot.

## What exists today (verified at `b50131ff`)

**Hinges.**
- `HINGE_ENTRY` (`hinges-hardware.ts`) has 7 variants: `standard`, `wide`, `widest`, `zero`, `thick`, `glass`, `corner`.
  Each has `angleDeg`, `cup` (`{ d, depth, fromEdge }`, null for glass) and `loadKg`. Its rules: `boardThicknessMm`
  16–28, `quantityByHeightMm`, `edgeInsetMm`, a glass exclusion with `fallbackVariant: 'glass'`. No rule limits the cup.
- `HINGES` (`wardrobe/hinges.ts`) maps the variants to `HingeDef` (`key`, `name`, `size`, `angle`, `use`, `cup`, `plate`,
  `softClose`, `loadKg`). `HingeKind` is a closed union of the 7 keys. `hinge(key)` falls back to `HINGES[0]`.
- `hingeFor(leaf, design, glass, room)` returns a key: the leaf's own `hingeKind` if set, else `glass` for glass, `zero`
  when its bay holds a pull-out, `wide` at the piece's end with less than `TIGHT_SIDE` beside it, else `DEFAULT_HINGE`.
  The kitchen corner door gets `corner` because `drawings/fronts.ts:113,117` sets `hingeKind: kitchenHinge(it.k)` on the
  leaf (`kitchen-fronts.ts:26`).
- Callers turn the key into a def with `hinge(hingeFor(...))`: `make/make-hardware.ts:114`,
  `drawings/plan-operations.ts:32`, `presentation/editor/door-facts.ts:47`, `presentation/viewport/door-renderer.ts:115`.
- Make records each hinge as a fitting with `size: kind.size` (`make-hardware.ts:131`). The hardware list finds the def
  back **by its size label** (`hardware-list.ts:122`, `HINGES.find(h => h.size === line.size)`).
- `HINGES_COLLECTION` (`front-collections.ts:32`) has one slot, `doors`, without `assign`. Nothing saves a piece's hinge
  except a leaf's `hingeKind` (`fronts.leaves`, validated by `collectionId(known, 'hinges')` in `fronts-schema.ts:39`).
  No editor control sets `hingeKind`; only specs and the agent API do.
- The hinged-leaf thickness finding reads `HINGE_ENTRY.rules.boardThicknessMm.max`
  (`manufacturing-rules/hardware-thickness.ts:31`), and `carcass.ts:109` reads its `min`.

**Handles.**
- `HANDLE_ENTRY` (`handles-hardware.ts`) has 6 variants: `bar`, `knob`, `edge`, `recessed`, `profile`, `full`, with
  `sizesMm`, `fixing`, `projectionMm`, `fullSpan`. `CENTRES` is `[96, 128, 160, 192, 320]`.
- `HANDLES` (`wardrobe/handles.ts`) maps them to `HandleDef`; `HandleKind` is a closed union. `handleKind(key)` falls
  back to the first. The saved field is `materials.handleKind` (validated by `collectionId` in `materials-schema.ts:22`).
- Code branches on platform keys: `handleOnEdge` (`key === 'edge' || 'profile'`), `handleFittingSize` (`'bar'`),
  `withHandle` (`configured-materials.ts:100`, `HANDLE_KINDS.find`), `sliding-doors.ts:81`.
- Make writes a handle fitting's `size` as text (`handleFittingSize`), and the 3D view **parses the kind back from that
  text by name prefix** (`viewport/hardware.ts:155`). An own handle's name would not match.
- `handles-panel.ts:34` draws cards from `HANDLES`.

**Limits.** `pieceHardware(design, layout)` returns registry entries; `hardwareThicknessLimits` reads each entry's
`rules.boardThicknessMm` and names the entry key in `limitedBy`. The editor shows those keys
(`wardrobe-shelf-thickness.ts:71`, `kitchen-construction-fields.ts:63`).

**Field descriptors.** `NumberFieldDescriptor.unit` is a `ParameterUnit` (`'cm' | 'mm'`). There is no unit for degrees or
kilograms.

**The server** reaches `hardware-registry.ts`, `handles.ts` and `hinges.ts` through the AI image contract, so their
lookups may read `installed-items.ts` (B19) but never `activeCatalog()`.

**Entries are not own items.** `hardware(key)`, `requireHardware` and `hardwareByCategory` look up **entries** (`hinge`,
`runner`). A business never adds an entry: a new mechanism is a platform entry (D7). They stay compiled. Only
**variant** lookups (`hinge(id)`, `handleKind(id)`) need the installed catalog. The plan said otherwise; this handoff
corrects it.

## Decisions

**1. Every entry with variants declares what its variants are.** Add to `HardwareEntry`:
```ts
/** How its variants are chosen: alternatives a person or a rule picks between; parts of one set; sizes the code picks. */
readonly variantChoice?: 'alternatives' | 'parts' | 'sizes';
/** Alternatives inside a set (the cargo pull-out's wire or solid basket). */
readonly alternativeGroups?: readonly { readonly key: string; readonly variants: readonly string[] }[];
```
Declare it on every entry that has variants: hinge, handle and sliding track are `alternatives`; drawer lock and cargo
mechanism are `parts` (cargo with `alternativeGroups: [{ key: 'basket', variants: ['wire-basket', 'solid-basket'] }]`);
confirmat, bolt, dowel, screw and nail are `sizes`. Check each against the code before you set it. `hardware.test.ts`
checks: every entry with variants declares `variantChoice`; every `alternatives` entry has exactly one collection whose
platform ids are its variant keys (`sliding-systems` maps the track variants with a `track`); no collection reads a
`parts` or `sizes` entry. That test replaces "register from the declaration": the collections stay typed (`HingeDef`,
`HandleDef`), and the test ties them to the declaration.

**2. An own product is a variant built from the entry's own fields (D7).** Add to `HardwareEntry`:
```ts
readonly ownVariant?: {
  readonly fields: readonly FieldDescriptor[];
  build(values: Readonly<Record<string, unknown>>, id: string, context: OwnItemBuildContext): HardwareVariantSpec;
  check(variant: HardwareVariantSpec): readonly FieldProblem[];
};
```
`HardwareVariantSpec` gains what an own product carries: `code?`, `supplier?`, `picture?` (URL), `role?` (decision 3),
`boardThicknessMm?: { min, max }`. A shared `OWN_PRODUCT_FIELDS` in `src/domain/hardware/` holds name, code, supplier and
an optional picture (`asset`), so B48 and B22 reuse it. The collection's `ownItem` is built from the entry:
`fields: [...OWN_PRODUCT_FIELDS, ...entry.ownVariant.fields]`, `build` maps the built variant through **the same
mapper** as the platform's (`hingeFromVariant`, `handleFromVariant`, extracted from today's `HINGES` / `HANDLES` maps),
and `check` runs `entry.ownVariant.check`. Problems name the rule ("the cup must be 26–40 mm across (concealed hinge
rules)").

`NumberFieldDescriptor.unit` widens to `ParameterUnit | 'deg' | 'kg'` (a `FieldUnit` type). Parameters keep `cm | mm`.
`checkField` and the profile codec's `fieldObject` treat the new units like `mm`.

**3. A hinge has a role; the rule picks a role, the piece says which hinge fills it.**
- **Role** is the platform variant whose job it does (`standard`, `wide`, `widest`, `zero`, `thick`, `glass`, `corner`).
  A platform hinge's role is its key. An own hinge names its role; its numbers are its own.
- **The rules become one table** in `hinges.ts`, read by `hingeFor` and by the collection's slots:
  ```ts
  export const HINGE_RULES = [
    { role: 'corner', slot: 'corner', label: 'Beside a blind corner', kinds: k => k === 'kitchen', applies: ... },
    { role: 'glass', slot: 'glass', label: 'Glass and mirror doors', kinds: everyKind, applies: ... },
    { role: 'zero', slot: 'pull-outs', label: 'Doors with pull-outs behind', kinds: everyKind, applies: ... },
    { role: 'wide', slot: 'by-a-wall', label: 'Doors against a wall or a neighbour', kinds: everyKind, applies: ... },
    { role: 'standard', slot: 'doors', label: 'Other doors', kinds: everyKind, applies: () => true },
  ] as const;
  ```
  The order is today's: the corner door's hinge wins over glass, as its `hingeKind` does today. The corner door stops
  setting `hingeKind` in `drawings/fronts.ts` and marks the leaf instead (for example `corner: true`), so a leaf's
  `hingeKind` is only ever a person's or a spec's choice. `kitchenHinge` goes.
- **The piece saves which hinge fills each role:** `fronts.hinges?: Partial<Record<HingeRole, string>>`, validated in
  `frontsSchemaFor` with `collectionId(known, 'hinges')` and the role keys. One slot per rule (`HINGE_RULES`), each with
  `accepts: hinge => hinge.role === rule.role`, `platformDefault: () => rule.role`, and `assign` writing
  `fronts.hinges[role]`. B05 stamps them on a business's new pieces; the public app writes nothing.
- **One resolver:** `resolveHinge(leaf, design, glass, room): HingeDef` returns the leaf's `hingeKind` if set, else the
  hinge in `design.fronts?.hinges?.[role] ?? role` for the role `hingeFor` picks. Every caller of `hinge(hingeFor(...))`
  uses it. `hingeFor` keeps returning the role.
- **A business that offers no hinge for a rule** cannot publish: the slot's default must be offered and accepted, so
  `resolveCatalog` fails naming the slot ("Doors against a wall or a neighbour: offer a hinge for this"). A business that
  narrows `allow` keeps the platform hinges for the roles it does not replace. Say this in `docs/business-studios.md`.
- `widest` and `thick` are picked by no rule, only by a leaf's `hingeKind`; they get no slot.

**4. The own hinge's fields and rules.** Fields (besides `OWN_PRODUCT_FIELDS`):
- `role`: a choice from `HINGE_ENTRY.variants` (value = key, label = name), never a hand list;
- `angleDeg` 85–175 (`deg`); `loadKg` 1–20 (`kg`); `softClose`: yes or no;
- `cupDiameterMm`, `cupDepthMm`, `cupRimMm` (the boring distance from the door's edge to the cup's rim, as datasheets
  give it), each optional; `fromEdge` is built as `cupDiameterMm / 2 + cupRimMm`;
- `boardMinMm`, `boardMaxMm`: the door thicknesses it takes.

Add the limits to `HINGE_ENTRY.rules` as data, `cupMm: { d: { min: 26, max: 40 }, rim: { min: 3, max: 7 }, behind: 3 }`,
with a source note (common practice; check against the maker's datasheet). `check` refuses:
- a glass role with a cup, or any other role without one;
- a cup outside `cupMm.d` or a rim outside `cupMm.rim`;
- a cup deeper than `boardMinMm - cupMm.behind` (less than 3 mm of door behind it);
- `boardMinMm`/`boardMaxMm` outside the entry's `boardThicknessMm`, or min above max.

Own hinges use the platform mounting plate (`PLATE_ENTRY`); an own plate is not in this task.

**5. Handles: an own handle takes a platform kind's behaviour.**
- `HandleDef` gains `role` (the platform kind whose placement, fixing and art it takes; a platform handle's role is its
  key), `code?`, `supplier?`, `picture?`. Every branch on a handle's key reads `role` instead: `handleOnEdge`,
  `handleFittingSize`, `sliding-doors.ts:81`, the panel's art.
- Fields: `role` (a choice from `HANDLE_ENTRY.variants`), `sizes` (a multiple choice from the platform sizes, `CENTRES`;
  optional), `projectionMm` 0–60. `fixing` and `fullSpan` come from the role.
- `check` refuses sizes outside the role's platform sizes, sizes on a role that has none (knob, profile, full), no sizes on
  a role that has them, and a projection on a role set into the front (recessed, profile: 0 mm).
- `handleKind(id)` and `withHandle` accept own ids; `HandleKind` stays the union of platform kinds and the saved field
  holds an id (`string`).

**6. Lookups through installed items, lists through the port.**
- `hinge(id)` and `handleKind(id)` read `installedItems()?.get('hinges' | 'handles', id)?.item` first, then the platform,
  then today's fallback. No other lookup changes.
- The Doors & handles panel lists `catalog.offered('handles')` (B19's `CatalogPort`, already passed to
  `decor-picker.ts`). An own handle's card shows its picture, else its role's drawing, with its name and code.
- Make records the item's **id** on hinge and handle fittings (a new `item?: string` on `Fitting`, `make/make-joints.ts:43`). The hardware
  list finds the def by id (not by size label) and writes an own product as name and code ("Atelier 110° · ADB-H110").
  The 3D view takes the handle from the id, not from the size text.

**7. Limits from the piece's hinges (B07).** `hardwareThicknessLimits` takes limit records
`{ key, mountsOn, boardThicknessMm }` instead of entries. A new `pieceHardwareLimits(design, layout)` maps
`pieceHardware`'s entries to records, except the hinge entry: one record per distinct hinge the piece's hinged leaves use
(`resolveHinge`), each with its own `boardThicknessMm`, else the entry's. A platform hinge's record keeps the key
`hinge`, so B07's table and every message stay the same; an own hinge's record names it by its name.
`parameterHardwareLimits` uses it. The hinged-leaf finding (`hardware-thickness.ts`) reads the leaf's resolved hinge's
maximum and names it.

## Work, in ordered commits

Keep each commit green on its own tests. A move or rename is its own commit (CLAUDE.md).

**(a) Declaration (no behaviour change).** `variantChoice` and `alternativeGroups` on every entry with variants; the
`hardware.test.ts` checks of decision 1; `docs/adding-hardware.md` says what to declare.

**(b) Hinge rules table and resolver (no behaviour change).** `HINGE_RULES`, `hingeFor` reading it, `resolveHinge` and
`role` on `HingeDef`; the corner leaf marked instead of given a `hingeKind`; every caller moved to `resolveHinge`; Make's
fitting `item` and the hardware list finding hinges by id. Golden, buildability, `hinges.test.ts`,
`hinge-choice.test.ts`, `make.test.ts` and hardware list output unchanged.

**(c) Handle roles (no behaviour change).** `role` on `HandleDef`; every key branch reads it; handle fittings carry `item`;
the 3D view reads the id. `handles.test.ts` and the 3D handle tests unchanged.

**(d) Hinge slots and `fronts.hinges`.** One slot per rule with `accepts` and `assign`; the saved field and its schema;
`resolveCatalog` refusing a rule with no offered hinge. B05's stamp tests updated for the new slots.

**(e) Own products.** `FieldUnit`; `ownVariant` on `HINGE_ENTRY` and `HANDLE_ENTRY` with `OWN_PRODUCT_FIELDS`; `cupMm` rules;
`ownItem` on both collections; lookups through installed items; the panel through the port.

**(f) Limits.** Limit records, `pieceHardwareLimits`, the hinged-leaf finding.

**(g) Fixture, tests and docs.** `joinery.json` gains an own hinge and an own handle (below). New
`business-accessories.test.ts` (no catalog installed: profile checks) and `business-accessories-joinery.test.ts` (installs
`joinery`; one catalog per process, as B19 split them). `docs/business-studios.md` (decision 3's rule),
`docs/adding-hardware.md` (`ownVariant`), new `docs/adding-an-accessory-for-a-business.md` (the datasheet fields per type,
and when a product is a new mechanism, a platform entry, rather than new numbers, an own variant). Mark B21 in the plan's
B21 section with what was built and any difference from this handoff.

`joinery.json` additions: an own hinge `blum-110` (role `standard`, 110°, cup 40 × 13 mm, rim 5 mm, boards 16–22 mm,
5 kg, soft close, picture `asset:hardware/hinge-110.webp`) set as the `doors` slot default for wardrobes; an own handle
`oak-bar` (role `bar`, sizes 128 and 160, projection 25 mm, picture `asset:hardware/oak-bar.webp`) set as the handle
default.

## Acceptance criteria

- [ ] Every entry with variants declares `variantChoice`; every `alternatives` entry has exactly one collection over its
      variants and no `parts` or `sizes` entry has one; `hardware.test.ts` walks every variant through every consumer.
- [ ] Under `joinery`, a new wardrobe's doors hang on `blum-110`: Make drills a 40 mm cup, 13 mm deep, its centre 25 mm
      from the edge; the drawings and the hardware list show it by name and code.
- [ ] A 45 mm cup, a 2 mm rim, a 15 mm deep cup on a hinge for 16 mm doors, a glass-role hinge with a cup, and a 30 mm
      board maximum are each refused by the profile check and by `resolveCatalog`, naming the rule and the field.
- [ ] Under `joinery`, a wardrobe with hinged doors offers front thicknesses 16–22 mm, limited by `blum-110` by name; a
      saved 25 mm front gets the hinged-leaf finding naming it.
- [ ] A profile that leaves the `by-a-wall` slot with no offered `wide` hinge fails, naming the slot.
- [ ] Under `joinery`, `oak-bar` shows by its picture, name and code in Doors & handles, and by name and code in Make, the
      hardware list and the drawings; a 320 mm size on a `recessed` role and any size on a `knob` role are refused.
- [ ] Public app unchanged: golden, buildability, baseline hashes, B07's range table, hardware list output and the
      handles panel's cards.

**Verify.** `hardware.test.ts`, `handles.test.ts`, `hinges.test.ts`, `hinge-choice.test.ts`, `make.test.ts`,
`buildability.test.ts`, `parameter-limits.test.ts`, `piece-hardware.test.ts`, `handle-positions.test.ts`, `business-profile.test.ts`, `resolve-catalog.test.ts`, `stamp-*.test.ts`,
the two new test files, then `npm run check`. For the panel, the one Playwright script that covers Doors & handles.

## Report

In the pull request: what was built per commit, every difference from this handoff with the reason, and anything left
undone. Do not mark B21 done in the overview table; the reviewer does that when merging.
