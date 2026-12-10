# B73 handoff: own kitchen unit types

## Context

B63 let a business add its own storage presets: a platform preset under the business's name, category and starting size.
Kitchen units cannot do this yet. A business can only `allow` or `retire` the platform's unit types and kitchen presets.
This task lets a business add its own kitchen unit types. An own unit type is a platform unit type (base, upper, tall…)
under the business's name, an optional code, and its own starting size. It appears in the Cabinets panel and takes the
fittings of the unit it is based on.

Read first, in this order:
1. `CLAUDE.md`.
2. `docs/multi-tenant-tasks.md`: "Decisions" (D3 saved designs), "Rules for every task", the sections B23, B63 and B71
   (with their *As built* notes) and B73.
3. `docs/business-studios.md`, the collections and own items sections.
4. The files in "What exists today".

## Branch

- Branch: `claude/biz-B73-own-kitchen-units`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor a5e23479 HEAD` succeeds (`a5e23479` is "Start B77").
- This task runs alone. If the orchestrator tells you the base moved, merge `origin/feature/business-studios` in before
  your next push.

## What must not change

- The public app and every platform unit: goldens, baseline hashes, `kitchen-registries.test.ts`, `fittings.test.ts`.
- Saved designs (D3): every design saved today opens unchanged. `unit` keeps holding a platform unit key.
- `KitchenUnitKey` stays the type of the platform keys, and `design.unit` stays a `KitchenUnitKey`. No cast may turn an
  own id into a `KitchenUnitKey`.

## What exists today (verified by the orchestrator at `a5e23479`)

- `src/domain/kitchen/kitchen-units.ts`. `KitchenUnitDef` (`:12–32`) holds `key, name, description, w, h, d, elevation,
  sizes {w,h,d: [min,max]}, worktop, plinth, fixture?, installation?, storage`, with no code. `KITCHEN_UNITS` has 8 keys:
  `base, upper, tall, filler, end-panel, sink-top, hob-top, shelf`. `kitchenUnit(key)` (`:67–68`) is
  `.find(u => u.key === key) ?? KITCHEN_UNITS[0]`, so any unknown key silently becomes `base`.
- `src/domain/kitchen/kitchen-collections.ts`. `kitchen-units` and `kitchen-presets` have only `items/idOf/labelOf`, with
  no `ownItem`.
- B63's pattern, in `src/domain/furniture/furniture-collections.ts`: `OWN_PRESET_FIELDS` (`name`, `description?`,
  `basedOn` as a `choice` from the registry, sizes as optional `number` fields), `buildOwnPreset` (`ownSize`) and
  `checkOwnPreset` (each own size inside its base kind's platform range, refused by path). Own ids are
  `b:<business>:<id>` (`resolve-collection.ts:69`). Retired own items stay in `known` (`resolve-collection.ts:42–46`), and
  B71 refuses changed values under a known id (`retirement.ts:51–68`).
- The saved design: `project-codec.ts:181` `unit: collectionId<KitchenUnitKey>(known, 'kitchen-units').optional()`
  refuses an id not in `known`. `:189` requires `unit` on a kitchen. `:190` forbids `piecePreset` on a kitchen.
- The Cabinets panel lists `offer.kitchenPresets` (`furniture-offer.ts:78`, `kitchen-preset-offer.ts:15`).
  `addKitchenUnit(presetKey)` (`kitchen-commands.ts:96`) finds the preset with `kitchenPreset(key)`, starts it with
  `kitchenUnitStart(preset)` (`catalog/stamp.ts:47`: the preset's starting values for the stamp's `own`, and the
  elevation) and names the piece `preset.name + ' ' + id`. `presetSizeKeyOf` (`starting-size-parameters.ts:93`) makes
  parameter keys from registered presets only.
- A unit's fittings: `fittings.ts:134` `kitchen.units: KitchenUnitKey[]`. They are read by `kitchen-module.ts:18`
  (`kitchenUnit(design.unit).key`) and `kitchen-fit.ts:23, :32` (the raw `design.unit`).
- The names shown: `pieceName` (`drawings/room-pieces.ts:82`) is `kitchenUnit(p.design.unit).name`, used by the drawings'
  schedule and sheet titles, the plan view, the appliance set-out and details, and `piece-front.ts`.
  `kitchen-commands.ts:86` `named` is `kitchenUnit(unit).name + ' ' + id`. The Add panel card is
  `kitchen-panel.ts:23`. Suggestions use `kitchen-suggestions.ts:36`.
- `tests/fixtures/businesses/kitchen-studio.json` allows `kitchen-units` `["base","upper","tall"]` and `kitchen-presets`
  `["base","drawers","upper","tall"]`, with no own items. The only `own` blocks are in `joinery.json` (`piece-presets`).

## Decisions

**1. `unit` stays the platform key, and an own unit type is saved beside it (decided by the orchestrator,
2026-12-10).** The plan offered two options. One saves the own id in `unit` and maps it back at every read: about 14
literal checks in 9 files, 7 `.key` reads, 4 raw uses including the fittings' `units` lists, the size-kind parameter
keys, and `KitchenUnitKey` in 13 files. The other keeps `unit` as the platform key and saves the own type separately.
This task takes the second:
- A new optional saved field, `unitType?: string`, holds the own unit's id (`b:<business>:<id>`). It is set only for a
  piece made from an own unit. The codec checks it with `collectionId(known, 'kitchen-units')`. A refine requires that
  the own unit's `basedOn` equals `unit`, and forbids `unitType` on anything but a kitchen.
- Everything that builds, fits or checks the piece keeps reading `unit`, so fittings, sizes, rules, drawings and Make
  are right by construction. Only the readers of a name or code change (decision 3).
- Why not the first option: it changes every reader of a unit for a value that only affects names, and one missed raw
  `includes(unit)` silently drops a unit's fittings.

**2. The own item.** `KITCHEN_UNITS_COLLECTION` gains `ownItem`, following B63:
- Fields: `name` (text, 40), `code` (text, 12, optional: a maker's catalogue code such as "B60"), `description`
  (optional; absent means the base unit's), `basedOn` (a `choice` from `KITCHEN_UNITS`, read from the registry, never
  copied), and `widthCm`/`heightCm`/`depthCm` (optional).
- `check`: each own size lies inside the base unit's `sizes` range, refused by path, as `checkOwnPreset` does.
- The item type is yours to choose, under the rule in "What must not change". For example, the collection's items can
  be a `KitchenUnitType` that covers both a platform unit (`id === unit`) and an own unit (`id`, `unit: basedOn`, `name`,
  `code?`, `ownSize`), with `KITCHEN_UNITS` mapped into it once. Then update the readers of the collection's items
  (`furniture-offer.ts`, `catalog-checks.ts:95`, `kitchen-preset-offer.ts`).

**3. One reader for a piece's unit name and code.** In `src/domain/kitchen/`, `unitTypeOf(design)` returns the own unit
(found among the known items through `installed-items.ts`, so a retired one is found), else the platform unit.
- `pieceName` shows `<code> <name>` when the own unit has a code, else `<name>`.
- `kitchen-commands.ts` `named`, the Add panel and the suggestions read the same helper.
- No other reader changes.

**4. The Cabinets panel.** Each offered own unit gets one card, made in `furnitureOffer` as a plain kitchen preset of it:
`{ key: <own id>, unit: basedOn, name, parts: [] }`, carrying the own unit's id. It is offered only when its base unit
and that unit's plain preset are offered. `addKitchenUnit` takes such a key:
- the piece is made from the base unit, with `unitType` set;
- its starting size is the own unit's `ownSize`, through the stamp's `own` (not `presetSizeKeyOf`, which would make an
  unregistered parameter key);
- it is named from decision 3.
Own kitchen presets with their own parts are out of scope.

**5. `kitchenUnit()` fails loudly.** `kitchenUnit(undefined)` keeps returning the first unit (the documented default for
a design with no unit). `kitchenUnit(<unknown string>)` throws `Unknown kitchen unit: <key>`. The codec already refuses
an unknown key at load. List any caller that passed an own or unknown id, and fix it.

**6. Fixture.** `kitchen-studio.json` gains one own unit:
`{ "id": "b60", "name": "Base 60", "code": "B60", "basedOn": "base", "widthCm": 60 }`. Use other values if the base
unit's ranges refuse these, and say so.

## Work, in ordered commits

1. `kitchenUnit()` fails loudly (decision 5), with its test.
2. The own item: fields, build, check, and the item type (decision 2), with collection tests (a size outside the base
   unit's range is refused by path).
3. `unitType` in the design and the codec, and `unitTypeOf` with its readers (decisions 1 and 3).
4. The Cabinets card and `addKitchenUnit` (decision 4), and the fixture (decision 6).
5. Docs: `docs/business-studios.md` (own kitchen unit types), `docs/furniture.md` if it lists what a business can add,
   and one `CLAUDE.md` "Where a change goes" line only if a new place was made.

## Acceptance criteria

1. **It shows and builds.** Under `kitchen-studio`, `offer.kitchenPresets` holds a "Base 60" card. Adding it makes a base
   unit 60 cm wide with `unitType` set. Its schedule row in the technical drawings reads "B60 Base 60". It takes exactly
   the fittings a platform base unit takes: the same `allows` for every fitting, by a test that walks `FITTINGS`.
2. **Saved designs.** A design with the own unit saves and reopens. After the business retires the own unit, the design
   still opens, with its name. A design with `unitType` on a wardrobe, or with a `unitType` whose `basedOn` differs from
   `unit`, is refused with a path.
3. **No silent base.** `kitchenUnit('nope')` throws, and no source caller passes an own id (a test or grep).
4. **The public app is unchanged.** Goldens, baseline hashes, `kitchen-registries.test.ts`, `fittings.test.ts` and
   `kitchen*.test.ts` pass with no fixture re-recorded.

## Tests to run

- The new tests, `kitchen-registries.test.ts`, `fittings.test.ts`, `tests/architecture/kitchen*.test.ts`, the catalog and
  collection tests you touch (`grep -ln "kitchen-units" tests`), the project codec tests, `golden.test.ts`.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture`.
- Not the full suite: CI runs it.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with its evidence (commands and output lines).
- The callers that decision 5 found.
- Differences from the handoff, with reasons, and what was not verified.
