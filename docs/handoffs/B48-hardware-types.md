# B48 handoff: hardware, the other types

## Context

B21 gave hinges and handles variants, a collection each, own products and a per-piece choice. The other hardware
(drawer runners, rails, shelf pins, legs, brackets, pull-out sets, the lift fitting, the corner mechanism and the
small parts) has no variants, so a business cannot leave any of it out, cannot bring its own leg or bracket, and Add item
offers a lift-up flap even to a studio that does not sell lift fittings. B48 gives every entry its variants and
`variantChoice`, makes the entries a person or a business chooses between into collections through **one generator**,
saves the piece's choice in one record, lets an own product's board range limit the piece's boards through **one
general step**, and hides a fitting whose hardware the business does not offer, by asking the fitting's hardware.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/adding-hardware.md`, `docs/adding-an-accessory-for-a-business.md`, `docs/adding-a-collection.md`.
3. `docs/multi-tenant-tasks.md`: the sections B21 (with its "Built" note), B48, then B28, B30 and B32, which build on it.
4. `docs/handoffs/B21-own-hardware.md` (the pattern you extend).
5. The files in "What exists today".

## Branch

- Branch: `claude/biz-B48-hardware-types`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git log --oneline origin/feature/business-studios | grep "Mark B83 done"` prints one
  line, and that commit is an ancestor of `HEAD`. If it prints nothing, stop and tell the orchestrator.
- B48 runs alone. If `feature/business-studios` moves, merge it into your branch (never rebase).

## What must not change

- The public app. Every platform design builds, draws, lists its hardware and sets out in Make exactly as today: same
  hardware list lines, same Make fittings and buy lines, same 3D. Add item, the type menu, Auto design and the Cabinets
  panel offer the same fittings.
- Saved designs. A design saved before B48 has no `construction.hardware` and reads every entry's platform variant.
  `serializeProject` of a platform design is byte-identical (no new key is written unless a choice differs from the
  platform's).
- Golden tests, baseline hashes, buildability, B07's thickness range table (`parameter-limits.test.ts`,
  `hardware-limits*.test.ts`).
- The hinge rules (`HINGE_RULES`, `resolveHinge`, `hingesByThickness`) and their records in `pieceHardwareLimits`.

## What exists today (traced by the orchestrator at `a472dd64`, "Mark B83 done")

- **Entries.** `HARDWARE` (`src/domain/hardware/hardware-registry.ts:259`) has 32 entries. Ten declare variants and
  `variantChoice` (B21): `drawerLock` (parts), `hinge`, `handle`, `slidingTrack` (alternatives), `cargoMechanism`
  (parts, with `alternativeGroups` basket), `confirmat`, `bolt`, `dowel`, `screw`, `nail` (sizes). The other 22 have
  none: `runner`, `plate`, `slidingDamper`, `slidingProfile`, `pushLatch`, `rail`, `support`, `pin`, `pullDownRail`,
  `trouserRack`, `basket`, `cam`, `leg`, `plinthClip`, `hanger`, `bracket`, `shelfBracket`, `cornerMechanism`,
  `liftFitting`, `cabinetLed`, `applianceKit`, `ventGrille`.
- **The variant test.** `tests/architecture/hardware.test.ts:308` "variantChoice and collection alignment": an entry
  without variants must not declare `variantChoice`; an `alternatives` entry has exactly one collection whose platform
  ids equal its variant keys **in order**; any other entry has none. So two collections must never hold the same id
  list, and a non-alternatives entry's variant keys must not equal any collection's ids.
- **Types.** `HardwareEntry` (`hardware-types.ts:297`): `variants?`, `defaultVariant?`, `variantChoice?`,
  `alternativeGroups?`, `ownVariant?: { fields, build, check }`. `HardwareVariantSpec` already carries `code?`,
  `supplier?`, `picture?`, `loadKg?`, `boardThicknessMm?: { min, max }` (B21). `OWN_PRODUCT_FIELDS`
  (`own-product-fields.ts`): name, code, supplier, picture.
- **Hardware collections.** `src/domain/wardrobe/front-collections.ts:31-67`: `HANDLES_COLLECTION` and
  `HINGES_COLLECTION` build `ownItem` from the entry by hand (`fields: [...OWN_PRODUCT_FIELDS, ...ownVariant.fields]`,
  `build` through `handleFromVariant` / `hingeFromVariant`, `check` through `variantFromHandle` / `variantFromHinge`),
  the same 5 lines twice. `SLIDING_SYSTEMS_COLLECTION` (`:70`) holds `SLIDING_SYSTEMS` and has no own items.
  `COLLECTIONS` is in `src/domain/catalog/collections.ts` (20 collections).
- **Slots.** `CollectionSlot` (`catalog/collection-registry.ts:25`): `key`, `label`, `kinds`, `accepts?`,
  `platformDefault(design)`, `assign?`. `resolveCollection` (`resolve-collection.ts:353-372`) requires, for every slot
  and kind, a business default or the platform default offered; else "the platform default X is not offered; choose
  one". So a collection with a slot cannot be narrowed to nothing today. The stamp (`stamp-defaults.ts:110-126`) assigns
  only **business** defaults (`hasBusinessDefault`), so a platform design is never touched.
- **The hinge choice per piece.** `fronts.hinges[role]` (saved; `fronts-schema.ts:69` checks each id with
  `collectionId(known, 'hinges', …)`), stamped through the hinge slots' `assign`, which returns the design unchanged
  when the id is already the piece's (`front-collections.ts:58`).
- **Saved methods**, the model for a saved record keyed by registry keys: `construction.methods` (B26,
  `construction/piece-methods.ts`: `pieceMethods`, `withMethod`), coded by `methodsSchema`
  (`infrastructure/serialization/methods-schema.ts`) at `project-codec.ts:171`.
- **What a piece uses.** `pieceHardware(design, layout)` (`hardware/piece-hardware.ts`) lists the entries. A fitting
  names its hardware in `FittingDef.hardware` (`wardrobe/fittings.ts:130`), keys of `FITTING_HARDWARE_KEYS`
  (`:70`): `runners`→`runner`, `rail`, `pullDownRail`, `trouserRack`, `basket`, `liftFitting`, `shelfSupports`→`pin`,
  `cornerMechanism`, `cargoMechanism`. Fittings with hardware: `drawer`, `sdrawer`, `cutlery`, `pan`, `hob` (runners),
  `short`, `long` (rail), `pants` (trouserRack), `basket`, `lift` (pullDownRail), `cupboard` (shelfSupports), `flap`
  (liftFitting), `cargo`, `pantry` (runners, cargoMechanism), `corner` (cornerMechanism).
- **The limit step.** `pieceHardwareLimits` (`piece-hardware.ts:99`) maps each entry to its entry-wide range, except
  `HINGE_ENTRY`, which expands to the piece's hinges (its own branch, `:101-141`). `parameterHardwareLimits`
  (`construction/parameter-limits.ts:43`) keeps the records whose `mountsOn` meet the parameter's `boards` and names
  the tightest by `key`. `carcassThickness` (`make/board-parameters.ts:61`) has `boards: ['side', 'partition', 'top',
  'base']`; `LEG_ENTRY.mountsOn` is `['base', 'plinth', 'floor']`.
- **The offer.** `furnitureOffer(port)` (`furniture/furniture-offer.ts:72`): `fittings = port.offered('fittings')`,
  `fittingLimit = fittingLimitOf(fittings, port.known('fittings'))`, `offersFitting` from the offered ids (`:80-85`).
  Add item, the type menu, the add command, Auto design (`plannerTakes`, `PlannerConfig.fittings`), the Cabinets panel,
  `kitchenPresets` and Sketch all read these, so narrowing `fittings` here narrows them all.
- **Names in lists.** Make's fittings carry `item` for hinges and handles (`make/make-hardware.ts:124`, `:140`); the
  sets bought whole (`isSet`, `:54`; pull-down rail, trouser rack, basket, lift fitting, corner mechanism) are pushed at
  `:304-316`, shelf brackets at `:337`, legs at `:342`, the hanger at `:349`, wall brackets from `:350`, all without
  `item`. The hardware list (`drawings/hardware-list.ts`) names Make's fittings by kind in `made()` (`:98-120`, each
  entry's `display.listLine.label`) and labels the cargo set from `FITTING_HARDWARE` (`:90`).
- **Readers of `variants`** that a new variant could affect: `fittingTools` (`hardware-registry.ts:313`, finds a variant
  by `sizeLabel` and takes its `tools` / `cue`), `make-panel-tabs.ts:66` (by `sizeLabel`, needs `label`). A new variant
  with no `tools`, `cue` or `label` changes neither.
- **Sliding systems.** B83 settled how a business's choice meets today's pick: `sliding-systems` narrows carriages and
  track counts (`offeredSlidingGear`), and `slidingStart(builds, systems)` (`wardrobe/sliding-doors.ts:144`) starts a
  piece on the first offered 2-track gear when the platform's is not offered. The person still picks by carriage and
  track count (`slidingSystem`).

## Decisions (decided by the orchestrator, 2026-12-11)

### 1. Every entry has variants and declares `variantChoice`

Each of the entries without variants gets **one** variant (its platform product), `defaultVariant` set to it, and a
`variantChoice`:

| Entry | `variantChoice` | Variant key | Collection (`key`, label) | Own products |
|---|---|---|---|---|
| `runner` | alternatives | `bottom-mount` | `drawer-runners`, Drawer runners | no (B30) |
| `rail` | alternatives | `oval-rail` | `wardrobe-rails`, Hanging rails | yes |
| `pin` | alternatives | `shelf-pin` | `shelf-supports`, Shelf supports | yes |
| `leg` | alternatives | `adjustable-leg` | `legs`, Legs | yes |
| `hanger` | alternatives | `wall-unit-hanger` | `wall-unit-hangers`, Wall unit hangers | yes |
| `bracket` | alternatives | `anti-tip-bracket` | `wall-brackets`, Wall brackets | yes |
| `shelfBracket` | alternatives | `shelf-bracket` | `shelf-brackets`, Shelf brackets | yes |
| `pullDownRail` | alternatives | `pull-down-rail` | `pull-down-rails`, Pull-down rails | yes |
| `trouserRack` | alternatives | `trouser-rack` | `trouser-racks`, Trouser racks | yes |
| `basket` | alternatives | `pull-out-basket` | `pull-out-baskets`, Pull-out baskets | yes |
| `liftFitting` | alternatives | `flap-stay` | `lift-fittings`, Lift fittings | yes |
| `cornerMechanism` | alternatives | `corner-pull-out` | `corner-mechanisms`, Corner mechanisms | yes |
| `support` | parts | `rail-end-support` | — | — |
| `plate` | parts | `clip-plate` | — | — |
| `slidingDamper` | parts | `soft-close-damper` | — | — |
| `slidingProfile` | parts | `leaf-profile` | — | — |
| `pushLatch` | parts | `push-latch` | — | — |
| `plinthClip` | parts | `plinth-clip` | — | — |
| `cabinetLed` | parts | `led-strip` | — | — |
| `applianceKit` | parts | `appliance-door-kit` | — | — |
| `ventGrille` | parts | `vent-grille` | — | — |
| `cam` | sizes | `15` (the cam housing Ø15) | — | — |

Why: alternatives are the products a business buys from one maker or another and a piece uses one of (the plan's "legs
and brackets, pull-outs, rails and supports"); parts are pieces of a set or of another product (the rail's end support,
the hinge's plate, the leaf's profile), bought with it; sizes are chosen by the code. The rail's end support is a part of
the rail set (`FITTING_HARDWARE.rail` says "with two end supports"). Own products for the parts entries are not in the
plan; a later task may move one to alternatives.

Each variant: `name` the entry's name, `sizeLabel` the entry's `display.listLine.defaultSpec` (or a short spec where
that is empty), `loadKg` where the entry's rules have a load. **No `tools`, `cue` or `label`** on these variants, so
`fittingTools` and the Make panel read exactly as today. The keys above are unique across every entry and every
collection; keep them unique if you rename one (the alignment test compares id lists).

`hardware.test.ts`: every entry has at least one variant and declares `variantChoice` (drop the "entries without
variants" branch; it becomes a failure).

### 2. One generator for hardware collections

An alternatives entry whose collection holds its variants themselves declares it on the entry:

```ts
// hardware-types.ts, on HardwareEntry
/** The collection a business narrows this entry's variants through and adds its own to (B48). Only on an
 *  'alternatives' entry whose collection holds the variants themselves; hinges, handles and sliding gear have their
 *  own typed collections. */
readonly collection?: { readonly key: string; readonly label: string };
```

`src/domain/hardware/hardware-collections.ts` (new):

```ts
/** The ownItem of a hardware collection, from its entry's ownVariant: the shared identity fields, then the entry's;
 *  built and checked through the collection's item mapper. One place for hinges, handles and every generated
 *  collection. */
export function ownProductItem<T>(entry: HardwareEntry, toItem: (v: HardwareVariantSpec) => T,
  toVariant: (item: T) => HardwareVariantSpec): CollectionOwnItem<T> | undefined;

/** One collection per entry that declares `collection`, in registry order: items its variants, id the variant key,
 *  label its name, picture its picture, own items from `ownProductItem`, and one optional slot (decision 3). */
export const HARDWARE_COLLECTIONS: readonly AnyCollection[];
```

- `HINGES_COLLECTION` and `HANDLES_COLLECTION` use `ownProductItem` (their own mappers): a behaviour-preserving commit
  of its own.
- `COLLECTIONS` lists `...HARDWARE_COLLECTIONS` after the last entry (only add lines). Check `defineCollection`'s import
  does not make a cycle (`front-collections.ts` already imports both `catalog/collection-registry` and `hardware/`).
- **One shared own-product field set** for the generated collections, beside `OWN_PRODUCT_FIELDS`:
  `OWN_PRODUCT_RANGE_FIELDS`: `boardMinMm`, `boardMaxMm` (number, mm, 3–60, step 1, both **optional**, given together),
  `loadKg` (number, kg, 0.5–200, step 0.5, optional). Each new entry's `ownVariant` is one shared builder:
  `ownProductVariant(entry)` → `{ fields: OWN_PRODUCT_RANGE_FIELDS, build, check }`. `build` gives
  `{ key: id, name, sizeLabel: code, code, supplier, picture, loadKg?, boardThicknessMm? }`; `check` refuses a board
  range given half, or with min above max, naming the rule ("the board range needs both ends, the lowest first
  (<entry name> rules)"). No entry-specific own fields in B48 (a leg's heights are B28's method parameters).
- `runner` declares `collection` and **no** `ownVariant` (B30 adds own runners with their lengths and clearances).

### 3. The piece's choice: `construction.hardware`, one optional slot

- Saved on the piece: `Construction.hardware?: Readonly<Record<string, string>>`, entry key → item id, as
  `construction.methods` is (`make-construction.ts`). Only a choice that differs from the platform's variant is saved.
- One reader and one writer, in a new leaf `src/domain/hardware/piece-variants.ts`:
  - `pieceVariant(design, entry): HardwareVariantSpec`: the saved id, looked up in the installed items'
    collection (`installed-items.ts`, as `hinges.ts` does), else the entry's own variants by key; else the entry's
    `defaultVariant`. A saved id that is no longer known reads as the default (the codec refuses unknown ids on load, so
    this is only for a design built in memory).
  - `withHardwareVariant(design, entryKey, id)`: the piece with the id saved; the design unchanged when the id is
    already what `pieceVariant` gives.
- Each generated collection has **one slot**: `key: 'pieces'`, `label` the collection's label, `kinds: everyKind`,
  `platformDefault: design => pieceVariant(design, entry).key`, `assign: (design, id) => withHardwareVariant(design,
  entry.key, id)`, and **`optional: true`**.
- `CollectionSlot.optional?: boolean` (new, generic): "A business may offer no item for this slot: then it needs no
  default, and what needs the item is not offered (B48)." In `resolveCollection`'s default loop, a slot with
  `optional` and an empty `offered` takes no default and raises no problem. Everything else stays as today: when items
  are offered and the platform default is not among them, the business names a default.
- Codec: `hardwareSchema(known)` beside `methodsSchema`: `z.strictObject` over the entries that declare `collection`,
  each `collectionId(known, entry.collection.key, …).optional()`, listing the offered ids in the message as
  `fronts-schema.ts:71` does. Wired at `project-codec.ts:171` as `hardware: hardwareSchema(known).optional()`.
- The design spec does not take hardware choices (out of scope: the stamp gives a spec-built piece the business's
  defaults). Say so in `docs/design-spec.md` only if it lists construction keys.

### 4. One general limit step

`pieceHardwareLimits` turns its hinge-only branch into one step: for every entry in `pieceHardware`, the records of
**the variants the piece uses**:

```ts
/** The variants of an entry a piece uses, as thickness records. Hinges have their rule table (a piece hangs several);
 *  every other entry uses its one variant, `pieceVariant`. */
const VARIANTS_IN_USE: Partial<Record<string, (design, layout) => readonly HardwareThicknessRecord[]>> = { [HINGE_ENTRY.key]: hingeRecords };
```

The default reader gives one record: `key` the variant's `name` when it has its own `boardThicknessMm`, else the
entry's key; `boardThicknessMm` the variant's, else the entry's `rules.boardThicknessMm`; `mountsOn` the entry's. So a
platform piece gets exactly today's records (no platform variant has its own range), and an own product with a range
names itself, as an own hinge does. `hingeRecords` is today's hinge branch moved, unchanged. B30's plan asked for this
step ("whichever comes first"); B48 makes it, and B30 only adds the runner's reader if a piece uses several runners.

### 5. A fitting whose hardware is not offered is not offered

One rule, in `src/domain/wardrobe/fitting-offer.ts`:

```ts
/** Whether the business offers what a fitting is built with: every alternatives entry it names that has a collection
 *  offers at least one item. Parts and sizes have no collection and come with their set (B48). */
export function fittingHardwareOffered(kind: string, offered: (collection: string) => readonly unknown[]): boolean;
```

`furnitureOffer` filters its `fittings` with it before `fittingLimitOf` and `offersFitting`, so Add item, the type
menu, the add command, Auto design, the Cabinets panel, `kitchenPresets` (a preset whose fitting drops is not offered:
derived, never an error) and Sketch follow with no other change. It asks the fitting's `hardware` through
`FITTING_HARDWARE_KEYS` and the entry's `collection`, never a list of kinds.

The plan's other example, "a cargo pull-out without a pull-out mechanism", is not expressible: `cargoMechanism` is a
`parts` entry (B21 decided it: a set whose basket is an alternative inside it), so it has no collection to narrow. A
business that does not fit cargo pull-outs leaves `cargo` and `pantry` out of `fittings`; one that offers no drawer
runners loses them anyway. Write this in the plan's B48 section.

### 6. Own products by name

Where a piece uses a non-platform variant of a generated collection's entry (an own leg, an own flap stay), Make and the
hardware list name it by its name and code, as own hinges are:
- Make: every fitting it pushes of an entry with a generated collection (the sets bought whole at
  `make-hardware.ts:304-316`, shelf brackets, legs, the hanger, wall brackets, rails, shelf pins, runners) carries
  `item: pieceVariant(design, entry).key` when that is not the entry's `defaultVariant` (a platform piece's fittings
  are unchanged, `item` absent). The buy list and Make's panel name an item through one lookup
  `hardwareVariant(entryKey, id)` (`piece-variants.ts`, installed items first): its `name`, and its `code` beside it.
- The hardware list's `made()` names a fitting with an `item` by the same lookup; one without keeps today's label.
- The 3D view draws the platform model for every variant (own geometry is later work; write it in Known limits).

### 7. Sliding systems: no slot (settled by B83)

The plan's bullet "Sliding systems get a slot" is settled without one: the gear follows the person's carriage and track
choice (`slidingSystem`), a business narrows both through `sliding-systems`, and a piece starts on the first offered
2-track gear (`slidingStart`). A slot would be a second way to pick the same thing. Write this in the B48 section; no
code.

### 8. Known gaps (write them in the plan and the docs)

- An own rail uses the platform rail's front-facing needs (`frontRailNeeds()` stays entry-wide, `interior-values.ts:35`;
  making it per piece touches the geometry rules and the planner).
- An own product draws as the platform's model in 3D.
- The parts entries take no own products.

## Ordered commits

1. **Variants for every entry**: decision 1; `hardware.test.ts` requires a variant and `variantChoice` on every entry.
   Public output unchanged.
2. **One own-item helper** (behaviour-preserving): `ownProductItem` in `hardware-collections.ts`; hinges and handles
   use it.
3. **Hardware collections**: `HardwareEntry.collection`, `OWN_PRODUCT_RANGE_FIELDS`, `ownProductVariant`,
   `HARDWARE_COLLECTIONS` in `COLLECTIONS`, the twelve entries' `collection` and the eleven `ownVariant`s.
4. **The piece's choice**: `Construction.hardware`, `piece-variants.ts`, `CollectionSlot.optional` and its rule in
   `resolveCollection`, the slot on each generated collection, `hardwareSchema` in the codec.
5. **One limit step**: decision 4.
6. **Offered hardware**: `fittingHardwareOffered` in `furnitureOffer`.
7. **Names**: decision 6.
8. **Fixtures and tests** (below).
9. **Docs**: `docs/adding-hardware.md` (every entry declares `variantChoice`; an alternatives entry's `collection`; the
   generator), `docs/adding-an-accessory-for-a-business.md` (own products of the other types, the board range),
   `docs/business-studios.md` (the new collections, the `optional` slot, the offer rule), the `CLAUDE.md` hardware row
   (add `hardware-collections.ts`, `piece-variants.ts`; one line), the plan's B48 section (an "As built" note with
   decisions 5, 7 and 8), and the B28 and B30 sections where this changes what they inherit (B28: the leg a piece
   uses is `pieceVariant(design, LEG_ENTRY)`, own legs come from the `legs` collection; B30: the limit step exists, the
   runner has its collection and takes `ownVariant`).

Run `configurability.test.ts` and `npm run check:architecture` after commits 1, 3 and 4 (closed lists, numeric exports
and collection guards).

## Fixtures

- `kitchen-studio.json`: `"lift-fittings": { "allow": [] }`.
- `joinery.json`: an own leg in `legs`:
  `{ "id": "sockel-120", "name": "Sockel 120", "code": "SK120", "supplier": "Joinery stock", "boardMinMm": 18,
  "boardMaxMm": 22 }`, and `"defaults": { "pieces": { "kitchen": "b:joinery:sockel-120" } }`
  (a wardrobe keeps the platform leg, which stays offered). Check the own-id form the other joinery own items use
  (`b:joinery:blum-110`) and follow it.

## Acceptance criteria

- [ ] Every entry in `HARDWARE` has at least one variant and declares `variantChoice`; each alternatives entry has
      exactly one collection (`hardware.test.ts`).
- [ ] Under `kitchen-studio`, `furnitureOffer(port).offersFitting('flap')` is false, `fittingLimit` does not hold
      `flap`, the kitchen Add item does not list it, and Auto design never proposes it; every other fitting it offered
      before B48 is still offered (new `business-hardware-types.test.ts`).
- [ ] Under `joinery`, a new kitchen base unit saves `construction.hardware.leg === 'b:joinery:sockel-120'`, its
      `carcassThickness` range tops out at 22 mm with `limitedBy.max === 'Sockel 120'`, Make's buy list and the
      hardware list name "Sockel 120" (SK120), and it saves and reloads with the choice (new
      `business-hardware-types-joinery.test.ts`).
- [ ] An own leg with `boardMinMm` 22 and no `boardMaxMm` is refused, naming the rule.
- [ ] A profile with `"legs": { "allow": [] }` resolves; one that offers only an own leg and names no default is refused
      with "the platform default adjustable-leg is not offered; choose one".
- [ ] Public app unchanged: golden tests, baseline hashes, buildability, B07's range table, and
      `serializeProject` of the golden designs byte-identical (no `hardware` key).

## Tests to run

- `hardware.test.ts`, `fittings.test.ts`, `hinges.test.ts`, `handles.test.ts`, `hinge-choice.test.ts`,
  `parameter-limits.test.ts`, the `hardware-limits*` tests, `business-accessories*.test.ts`, the new
  `business-hardware-types*.test.ts`.
- `resolve-collection`, `collection-registry`, `collections`, `catalog-checks`, `business-profile*`,
  `catalog-codec`, `configurability`, `fronts-saving`, the project codec tests (`git grep -l "serializeProject" tests`),
  `make.test.ts`, `technical-drawings.test.ts`, every `business-*joinery*` and `business-*kitchen-studio*` test,
  `golden.test.ts`, `buildability.test.ts`.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Not the whole suite: CI runs it.

In the PR, report each acceptance criterion with its evidence (test name or command output), and what was not verified.
