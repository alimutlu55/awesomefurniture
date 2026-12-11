# Adding a parameter

A **parameter** is a construction number a woodwork business could choose differently: a board thickness, the plinth
height, a front's thickness, the allowance at a corner. It is declared **once**, as one entry in the parameter
registry, and the saved design, the editor field, the project codec and the business profile follow from that entry. The admin
form and certification will use it as well. The plan is [multi-tenant-tasks.md](multi-tenant-tasks.md);
the overview is [business-studios.md](business-studios.md).

**The rule:** a new construction number is declared here, never as a loose constant. If a value could be different in
another company's workshop, it is a parameter. (Maths, physics, unit conversions and proven platform limits are not.)

## Where things are

| File | Holds |
|---|---|
| `src/domain/construction/parameter-registry.ts` | The types, `defineParameter`, the lookups (`parameterRegistry`), `toMillimetres` / `fromMillimetres`. No entries. |
| `src/domain/kitchen/kitchen-parameters.ts`, `src/domain/make/board-parameters.ts`, `back-parameters.ts`, `front-parameters.ts` | The entries, next to what they describe. |
| `src/domain/construction/parameters.ts` | Gathers the entries into `PARAMETERS`; exports `parameter(key)`, `param`, `parameterRange`, `applies`. |
| `src/domain/construction/piece-construction.ts` | `pieceConstruction(design)`: every applicable value of one piece in a frozen object. |
| `src/domain/construction/parameter-groups.ts` | `PARAMETER_GROUPS`: the sections of a business's form (key, label, order, help); `ParameterGroupKey`. |
| `src/domain/construction/field-descriptors.ts` | The number field descriptor (unit, min, max, step, label, help, measure) made from an entry. |
| `src/presentation/editor/parameter-display.ts` | `parameterDisplay`, `toShown`, `fromShown`: a value in the studio's length unit and back. |
| `src/infrastructure/serialization/parameter-schema.ts` | The saved-file rule for an entry, used by `project-codec.ts`. |

## Declaring one

```ts
export const WORKTOP_THICKNESS = defineParameter({
  key: 'worktopThickness', unit: 'cm', levels: ['business', 'piece'], group: 'worktop', label: 'Worktop thickness', belowMin: 'raise',
  help: 'How thick the worktop over the base units is.',
  platform: { min: 1, max: 15, step: .1 },
  saved: d => d.worktopThickness,
  assign: (design, worktopThickness) => ({ ...design, worktopThickness }),
  fallback: d => worktopThickness({ ...d, worktopThickness: undefined }),
  appliesTo: d => d.product === 'kitchen' && kitchenUnit(d.unit).worktop,
});
```

Then add it to the list in its entry file and, if it is a new file, to `parameters.ts`. For a thickness that sizes
boards, declare their roles in `boards` and read the buildable bounds from `parameterRange`. Keep hardware caps
in the hardware entries. See [Limits from the hardware](business-studios.md#limits-from-the-hardware).

| Field | Meaning |
|---|---|
| `key` | The name saved in business profiles. Keep every previously used name in `formerKeys` after a rename. |
| `unit` | The unit the value is **saved** in today: `cm` for the kitchen settings on the unit's own state, `mm` for board stock and the `Construction` fields (`worktopOverhang`, `endPanelDefaultThickness`, `ventGrilleWidth` and `ventGrilleHeight` are kitchen ones; `stockLength`, `stockWidth`, `sawKerf` and `stockTrim` are the stock sheet's). Convert with `toMillimetres` / `fromMillimetres`. |
| `platform` | `{ min, max, step }`: what the saved format and the domain accept. A business may choose only inside it. |
| `levels` | Where it may be set: `business` (a profile default, applied to new pieces from B05), `piece`, `part` (a shelf's or divider's own value). |
| `saved` | The value the design saved, read **where it is saved today** (`undefined` when none). A new construction setting is saved as a named field on `Construction` (`make/make-construction.ts`), in millimetres: add the field and its range to an `*_CONSTRUCTION_MM` object in `MM_RANGES` (`constructionOf` keeps it only when it is inside its range and on its step, by the shared `onStep`, so a 0.1 mm step like B16's `sawKerf` saves), and teach `isDefaultConstruction` that an unset field is the default (B12's `backThicknessMm`, `backLipMm`, `partitionSetbackMm`, `fittingSetbackMm`). A setting that is not about how the piece is built stays a design field (`plinthHeight`, `worktopThickness`). There is no `construction.params` bag. |
| `fallback` | The value when nothing is saved. **A call to today's function**, never a retyped number. Where an old reader mixed the two, split it (`saved` reads the field; `fallback` calls the reader with the field cleared). |
| `assign(design, value)` | Required with the `business` level. Applies the piece-level edit without changing the input. Return the updated design or `null` if the piece cannot take the value. |
| `boards` | Declare the hardware mounting roles this setting sizes. The hardware registry supplies any thickness cap. |
| `range` | Narrows the platform range for one piece (a grille no wider than the unit; the heights a unit is made in). Optional. |
| `appliesTo` | Whether the setting exists for this piece. Ask the unit, the module or a trait, not a list of kinds. |
| `group` | The section of a business's form it sits in: a key of `PARAMETER_GROUPS` (`construction/parameter-groups.ts`). A new section is one `defineParameterGroup` there; a group with no parameter fails its test. |
| `label` | The label its field shows, word for word. No two parameters share one (`parameter-labels.test.ts` names both keys). |
| `help` | Required: one plain sentence a workshop owner understands, saying what the value sets and where it shows on the piece. A generator writes it from a template. |
| `stock` | The board-stock role whose material stock the value is (`BOARD_STOCK_ROLES`: carcass, shelf, drawer, back, front). Each role is named by exactly one parameter. |
| `measure` | How the value is shown: `'stock'` (whole millimetres in every length unit, D4) or `'length'` (the studio's unit). Leave it out: it is `'stock'` for a stock role saved in whole mm, else `'length'` (so `frontThickness`, saved in cm, is a length). Set `'stock'` yourself for board stock with no role of its own: `endPanelDefaultThickness` is shown in whole mm but not yet checked against its material's stocks. |
| `field: false` | A saved setting with no editor field (`endPanelThickness`). |
| `atMost` | The key of a parameter this one may not exceed (a fitting's lowest height under its highest). The business profile refuses a default or a range minimum above the partner's, naming both keys (`checkParameterPairs`). Pair the ranges too, with `range` reading the partner on the piece. |
| `belowMin`, `zeroMeansUnset` | What the saved format does with an older value under the minimum: `'raise'` opens it at the minimum (a saved 0 stays 0 when `zeroMeansUnset`), `'reject'` (default) refuses the file. |

`param(design, key)` reads `saved ?? fallback`. The catalog's business defaults reach that reader when creation stamps them into the piece.

## Generated parameters

Where every entry of a registry brings the same settings, generate them from the registry instead of writing one by one.
B50's fitting heights are the model (`make/fitting-size-parameters.ts`): `HEIGHT_SET_KINDS.flatMap(...)` builds a
`<kind>MinHeight` and a `<kind>MaxHeight` for every fitting with height settings, so a new fitting brings its two.
`defineParameter<const Key>` keeps a template key such as `` `${kind}MinHeight` `` a literal type when the kind's type is a
union of literals (`HeightSetKind`, derived from `FITTINGS`), so `param(d, 'drawerMidHeight')` is a type error.
- Save them as one record on `Construction` (`fittingHeightsMm`), kept by `constructionOf` in registry order, and give
  the codec a sub-schema generated over the same list, each value checked by its parameter's `parameterSchema`.
- Register them last, lowest before highest: stamping takes `PARAMETERS` in order, so a valid pair always stamps.
- Generate `formerKeys` from the entry's own `formerKeys`, so a renamed fitting's settings follow it.
- Set the group and a help template once, in the generator (``help: `The lowest height this business allows for the ${name} fitting.` ``, with `nameInSentence`; no article before the name, which may start with a vowel or be plural).
- Export the generated list. `parameters.test.ts` and `business-profile.test.ts` generate the keys from it, and the B07
  range table (`parameter-limits.json`) leaves them out: they are the entries' data, checked in their own test.

B15's unit size limits are the second family (`furniture/size-limit-parameters.ts`): six per size kind
(`furniture/size-kinds.ts`: the wardrobe and each kitchen cabinet unit), `<kind><Min|Max><Width|Height|Depth>`, registered
after the fitting heights. Their record names the kind it was written for (`sizeLimitsMm.kind`), because one piece can
change kind after it is stamped (a storage piece is stamped as a wardrobe, then given its preset); the leaf ignores a
record of another kind.

B51's starting values are the third (`furniture/starting-size-parameters.ts`): a size kind's starting width, height and
depth (`<kind>DefaultWidth`…, stamped through `FurnitureModule.startAt`), each kitchen preset's own size
(`<preset>PresetWidth|Height`, the preset key camel-cased) and the wall unit's height (`upperUnitElevation`). Registered
between the fitting heights and the size limits: after what changes a piece's height, before the limits stamped against
it. Their keys are literal types too (`liftPresetWidth`; `sinkTopPresetWidth` is a type error).

### A value read at creation

Some business values are read by the creator of a new piece, never stamped: a kitchen preset's own size (a kitchen
design does not record its preset) and where a wall unit hangs (a pose, not a design field). Declare them with
`readAtCreation: true`: `levels` exactly `['business']`, no `assign`, `field: false` (`defineParameter` throws
otherwise; the business level needs `assign` or `readAtCreation`). `saved` returns `undefined`, `fallback` today's value
from its registry. The profile codec and `checkParameterChoice` treat them as any business parameter; the stamp skips
them (no `assign`). The creator reads them from the resolved parameters (`catalog/starting-values.ts`), with the active
catalog reached in the domain (`kitchenUnitStart` in `catalog/stamp.ts`), never from `src/application`.

A business default is keyed by furniture kind, but one kind can start as several pieces (each kitchen unit):
`FurnitureModule.newDesigns()` lists them. A default is accepted when the parameter applies to at least one of them, and
a range that leaves out a new piece's value asks for a default when any of them it applies to falls outside. So a
parameter that applies only to wall units takes `defaults.kitchen`.

## When to add the business level

Use `business` when the setting is a workshop standard and applies to a new piece of at least one furniture kind (one of its `newDesigns()`).
Plinth height, corner allowance, front thickness and worktop thickness are workshop standards. Carcass and shelf
thickness describe the board stock a workshop buys. The profile takes one range and defaults by furniture kind. The entry's `assign` handles what the edit changes
on the piece, including the plinth's effect on height and board stock refits. Keep room and neighbour checks in
the application command.

Keep left and right panel thickness at piece level. A value of zero means the panel is absent, so a positive default
would add panels to every new unit. The legacy `endPanelThickness` controls both sides and has no editor field.
Ventilation width and height depend on the unit they fit into. `fridgeSplit` depends on the fitted fridge. B54 gives
the business level to separate values that never add anything: `endPanelDefaultThickness` (how thick a panel is when it
is added with no thickness of its own) and `ventGrilleWidth` / `ventGrilleHeight` (the size a grille takes when a person
switches it on). B57 gives fridge dimensions to appliance models.

## Every profile states it (B91)

A profile states every setting: a business-level entry's limit (`min` and `max`, or `values`) and its default for every
kind it applies to (with any of the kind's methods). A new entry is therefore a gap in every profile until it is added:
`npm run profile -- adopt parameters.<key> --all` writes the registries' own choice (the platform range and what each
kind's new piece starts at) into each profile file, as a reviewed diff; then narrow it where a studio wants another.
`npm run profile -- gaps` lists what any profile leaves out, and the codec and the directory build refuse it at its path.

The stamp writes a stated default only where the piece would not already read it (D3). That is enough when what a piece
reads with nothing saved is a number. Where it is a rule of its own, declare it with `unsaved`, one sentence saying what
the piece reads: the five stock-backed thicknesses (the material's stock), `worktopThickness` (the worktop material),
`endPanelDefaultThickness` (the unit's carcass board) and the vent grille sizes (no size: auto-sizing stays off). A
profile may then state the default `"unsaved"`: new pieces save nothing and follow that rule; a stated number on such an
entry is always written, with its stock role, so a business that changes a material while stating a thickness sees the
thickness held, and states `"unsaved"` to follow the material instead. `check:architecture` rule 11 (`saved-fields.mjs`)
asks for `unsaved` on any entry whose saved field is read without its fallback (`savedField(` outside the definition).

## What follows from the entry

- **The editor field**: `numberField(parameter)` gives the descriptor; the kitchen Size panel loops over the length parameters with a field (`p.field && p.measure === 'length'`), so a new one appears there, in order, with its range and visibility. The board stock rows (`wardrobe-shelf-thickness.ts`) take their fixed unit from the descriptor's `measure`.
- **How it is shown**: `parameterDisplay(field, unit)`, `toShown` and `fromShown` (`presentation/editor/parameter-display.ts`) show the value in the studio's length unit and read a typed one back, rounded to the platform step; a `stock` value stays whole mm. The domain and the profile keep the parameter's own unit.
- **The business's form**: its group (`PARAMETER_GROUPS`, in `order`), label and help; parameters keep registry order inside a group.
- **The business profile** accepts entries with the `business` level automatically, and requires them in every profile (B91). The codec uses `numberField(parameter)` and declines out-of-range values.
- **The saved file**: `parameterSchema(parameter)` gives the codec's rule for the value.
- **The piece's construction**: `pieceConstruction(design)` includes it where `appliesTo` is true.
- **The command that changes it** asks `ParameterLimits.refusal(key, design, value)` (from its `CatalogPort`'s `limits`, B69) before it assigns, and reports the refusal's message: a value the piece cannot be built with, or one the business's range or list leaves out. Then it calls `assign` for the piece edit, and handles scene validation, reporting and undo. A command never reads `parameterRange` itself (the editor's fields still do until B76).

`pieceConstruction` is not cached by design identity: editor states are changed in place, so build it where work on a
piece starts and pass it down.

## Renaming a key

Add the old key to the parameter's `formerKeys` and keep it there permanently. The profile codec moves the value
to the current key. If both keys are present, loading reports the collision at the former key.

For a split, a new unit or a change in meaning, add a version step to `PROFILE_MIGRATIONS` in
`business-profile-migrations.ts` and test how it transforms an old profile.

## Tests that walk it

- `tests/architecture/parameters.test.ts`: every entry is sound (unique key, label, unit, a step that divides the range, a fallback inside the platform range on every kitchen unit and storage preset where it applies); the registry equals the readers as they were before it (`tests/fixtures/parameter-baseline.json`, `parameter-saved.json`: recorded before the registry; B05 updated the one synthetic shelf expectation affected by the new shelf rule); `pieceConstruction`; the codec; and a test-only parameter that needs no other code.
- `tests/architecture/parameter-admin-ready.test.ts` walks every entry (label, unit, help, group, measure) and takes a test-only parameter through the registry, `numberField`, the group registry, the profile codec, the parameters section, the stamp, the saved-file schema and the display helper with no other code. `parameter-groups.test.ts`, `parameter-labels.test.ts`, `parameter-measure.test.ts` and `parameter-display.test.ts` check the groups, the unique labels, which values are stock and the units.
- `tests/architecture/parameter-assign.test.ts` walks the business entries through their piece edits and checks round trips, input preservation and refusal.
- The designs it is compared on are in `tests/fixtures/parameter-designs.ts`. Add new designs at the end.
