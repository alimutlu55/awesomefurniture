# Adding a collection

A **collection** is a library a woodwork business could narrow or extend: materials, finishes, handles, hinges, interior
fittings, kitchen unit types, presets, furniture kinds, categories. It is declared **once**, as one `defineCollection`
next to the registry it reads, and the business profile, the catalog, the pickers, the admin form and certification
follow from that entry. The plan is [multi-tenant-tasks.md](multi-tenant-tasks.md); the overview is
[business-studios.md](business-studios.md). Say **collection registry** to keep it apart from `collectionDecors`
(`domain/materials/decor-collection.ts`), which is a wider set of decors and unrelated.

**The rule:** a list a company could narrow or extend is a collection, never a new hand-written list. A collection
**reads** today's registry (`items: () => HINGES`): it never retypes an id, a label, a colour or a default. Any field
in the saved-design or design-spec format that holds an id of a collection validates it with `collectionId`
(`src/infrastructure/serialization/collection-id.ts`) against `KnownItems`, never a compiled `z.enum`.

A collection added to `COLLECTIONS` becomes an optional key in the profile's `collections` section without a codec
edit. Its slots and own item descriptors supply the accepted structure. When an own item references another
collection, the codec checks the field's type and the resolver checks the referenced item.

## Where things are

| File | Holds |
|---|---|
| `src/domain/catalog/collection-registry.ts` | The types, `defineCollection`, `collectionRegistry`. No entries. |
| `src/domain/catalog/resolve-collection.ts` | `resolveCollection(collection, choice, { business })`: the operations on one collection. |
| `src/domain/catalog/collections.ts` | Gathers the entries into `COLLECTIONS`; exports `collection(key)`. Registry modules never import it. |
| `src/domain/materials/material-collections.ts`, `wardrobe/front-collections.ts`, `kitchen/kitchen-collections.ts`, `furniture/furniture-collections.ts`, `wardrobe/shape/shape-collections.ts`, `sketch/sketch-collections.ts` | The entries, next to what they describe. |
| `src/domain/construction/field-descriptors.ts` | The field kinds (number, text, code, choice, colour, asset, sketch, list) and `checkField`, the only place their rules live. |

## Declaring one

```ts
export const HINGES_COLLECTION = defineCollection({
  key: 'hinges', label: 'Hinges',
  items: () => HINGES,                       // the registry's own objects, in its order
  idOf: hinge => hinge.key,                  // the id designs already save
  labelOf: hinge => hinge.name,              // today's name, word for word
  slots: [{ key: 'doors', label: 'Doors', kinds: everyKind, platformDefault: () => DEFAULT_HINGE }],
});
```

| Field | Meaning |
|---|---|
| `key` | The permanent name, kebab-case. A saved business profile uses it: see "Renaming a key". |
| `items` | Reads today's registry. Never a copy, never filtered into a new literal. |
| `idOf`, `labelOf`, `pictureOf` | The id designs save; today's name; a `{ colour: '#rrggbb' }` or `{ image }` where the registry has one. |
| `layerOf` | Optional. `platform` (default), or `supplier:<name>` for a maker's shared library (B22). |
| `slots` | Places on a piece that have defaults. A business may choose defaults for slots with an `assign` function. |
| `ownItem` | How a business describes an item of its own. Absent: none yet. |
| `renamable` | `true` lets a business show items under its own names (`labels`). Default `false`. Set on `furniture-categories`, `rooms` and `wardrobe-shapes` only. |

Every item is presented as `{ id, label, picture?, layer, item }`. `item` is the registry's own object, the same
reference. `layer` is `platform`, `supplier:<name>` or `own`.

## Every profile states it (B91)

A profile lists every platform item of every collection with an offer in `allow` or `declined`, and states each slot
default it needs. A new collection or a new item is a gap in every profile until it is added: `npm run profile -- adopt
collections.<key>.<id> --into <business>` offers it there, `npm run profile -- decline <key> <id> --all` states it
declined everywhere (nothing is offered differently), and `adopt collections.<key> --all` writes a whole new collection
as the registries give it. `npm run profile -- gaps` lists what any profile leaves out.

## The operations

`resolveCollection(collection, choice, { business, lookup?, kinds? })` is pure. It returns the resolved collection or **every
problem, each with a path** (`allow[2]`, `own[0].colour`, `defaults.fronts.kitchen`). A business profile (B03) holds
`choice`; B04's `resolveCatalog` calls this once per collection and never repeats its rules.

| Operation | `choice` | Rule |
|---|---|---|
| **Allow** and **decline** | `allow` and `declined`: exact ids of the platform's items | Together every platform item, each once (B91): an item in neither is a gap (`collections.hinges: "soft-close" is a new platform item; add it to allow or declined`), so a new platform item is never offered by omission. A glob or a `layer:` is refused: it would offer a new item unasked. An id that matches no item is a problem (a typo never empties a list). An empty `allow` offers no platform item. A collection with no offer (`offer: false`, material families: its items are only pointed at by id) states neither and holds every item. |
| **Add own** | `own`: values for the collection's own-item fields, each with an `id` | Refused where the collection has no `ownItem`. Each value is checked field by field, then by `check`. Ids follow the code pattern, are unique, and become `b:<business>:<id>`. The business name is a parameter; nothing in `src/` compares it. |
| **Default** | `defaults[slot][kind]` | The slot must exist, apply to the kind and have an `assign` function (or be read at creation, `readAtCreation`: the kitchen's `starting` preset). The item must be offered and accepted by the slot (`Doors against a wall: offer an item for this` when nothing offered fits). Every kind whose new piece has an item in the slot (`platformDefault` defined) needs one stated (B91); an `optional` slot only where the business offers an item it accepts. Nothing falls back to the platform's. |
| **Retire** | `retired`: ids | Each id must be known. A retired item stays known (saved designs keep opening), is not offered, and cannot be a default. Once a version is published, an own item's values are fixed under its id (B71): to change them, retire the old id and add the new values under a new one; `checkRetirement` refuses values changed under the same id. It compares the field values the business wrote (the own entry's `values`), except the asset fields (pictures, textures, swatches), which may change. |
| **Rename** | `labels`: `{ [id]: name }` | Only for a `renamable` collection, else a problem at `labels` (the profile codec refuses the key as unknown). Each id must be known (`labels.<id>`); each name is checked by `checkField` with `LABEL_FIELD` (plain text, at most 40 characters). The entry's `label` becomes the business's name in `known` and `offered`, so a retired or unoffered item keeps it where it is still shown; `item` stays the registry's own object. |

The result has `known` (every platform and supplier item whatever `allow` says, plus the business's own items),
`offered` (allowed items plus own items, minus retired: registry order, then own order), `get(id)`, `isKnown`,
`isOffered` and `defaultFor(slot, kind)`, the default the profile states. Its own structure is frozen, and an own item at its top level only: the platform's items are the registry's objects
and are left as they are, and an own item may be built from them. Own items are always referred to by their full id (`b:acme:oak`).

## Slots, and why defaults are per furniture kind

A slot declares where a default applies. Its fields are `{ key, label, kinds, accepts?, platformDefault, assign? }`.

- `kinds(kind)`: whether the slot exists for a furniture kind (a worktop slot only for kitchens). Ask the registry
  (`boardFinishGroups`), never a list.
- `accepts(item)`: whether an item may fill it (a decor whose `allowedZones` includes the zone).
- `platformDefault(design)`: the id today's code gives a new piece, **read from a new piece of that kind**
  (`FurnitureModule.newDesign()`), through today's readers (`resolveMaterials`, `resolveFronts`, `resolveHandle`). It is
  `undefined` where the slot follows another (backing, drawers and backsplash follow the carcass). Since B91 only the
  registries' own profile reads it (`registryProfile`): a studio states its own.
- `assign(design, id)` applies an explicit business default to a fresh piece using the same domain edit as the editor.
  Return the resulting design without changing the input. Leave `assign` absent until the design can store the choice,
  as with the hinge slot until B21. The resolver then refuses a business default at `collections.<key>.defaults.<slot>.<kind>`.

Defaults are per kind in every slot because the platform's already differ: a new wardrobe is Oak, a new kitchen unit
White. A business will want kitchen and dressing defaults apart, so a profile has one shape: `defaults[slot][kind]`.
`newDesign()` of the kitchen module is the first unit type's; `collections.test.ts` checks every unit type and preset
starts with the same materials, handles and fronts.

## Layers

Three layers (plan D8): **platform** items (today's registries), **supplier** libraries (a maker's products, entered once
by the platform for every business, from B22) and a business's **own** items. A business picks from the first two and
adds only what is truly its own.

## Adding own items to a collection (`ownItem`)

The task that builds a library's own items declares `ownItem` on its collection: B19 materials and stocks, B20 front styles, B21 hardware and handles, B23 presets and unit types, B24 categories, B82 handle and accessory finishes and material families.

```ts
ownItem: {
  fields: [{ kind: 'text', key: 'name', label: 'Name', maxLength: 40 }, { kind: 'colour', key: 'colour', label: 'Colour' }],
  build: (values, id, { asset }) => ({ key: id, name: values.name, colour: values.colour, image: values.pic ? asset(values.pic) : undefined }),
  check: item => problemsFoundByTheDomainsOwnRules(item),                         // { path, message }[]
}
```

Fields are descriptors: `text` (plain, no markup), `code` (`[A-Za-z0-9._-]`), `choice` (the ids of another collection,
or a fixed list for platform geometry only: a list a business could extend is a collection; set `multiple: true` for a
non-empty list of unique choices), `colour` (`#rrggbb`), `asset` (`asset:` and a relative path, never a URL), `sketch` (a piece's layout as the design
spec's `layout` writes it, a `SketchNode`; its shape is `sketchNodeShapeProblems`, held to the spec's schema by
`sketch-shape.test.ts`), `number` (in range and on its step from the minimum), and `list` (rows of their own `fields`,
any kind but a list: at least `minRows`, default 1; a key that is not a row field is refused; `unique` names a field no two
rows may repeat; a problem names its row, `own[0].thicknesses[2].thicknessMm`). `checkField(descriptor, value, lookup)` is the only place these
rules live: the domain has no zod, and the business profile codec calls it. `build` receives a third argument
`{ asset(ref), item(collection, id) }` (`OwnItemBuildContext`). `asset(ref)` resolves validated `asset:` references under
`CatalogSource.assets`; calling it when no `assets` prefix was provided records a problem at that field's path.

### A build that reads another collection's item (`item`)

`item(collection, id)` (B82) gives an item of a collection one of the entry's choice fields names (`from: { collection }`,
a list's rows included: `chosenCollections`). `resolutionOrder` resolves that collection first, so the item is there,
platform or own; an id it does not know gives `undefined`. In the profile's shape check (`checkCollectionShape`) no other
collection is resolved and `item` always gives `undefined`: the build must still build, because that item is thrown away.
Asking for a collection no field names throws, and the entry is refused at its path. An own material uses it to be made as
its family's `basedOn` (`material-collections.ts`). `item` is generic: neither `collection-registry.ts` nor
`resolve-collection.ts` names a collection; `own-item-build-context.test.ts` drives it with test-only collections.

### One entry, several items (`expand`)

An own entry may give more than one item: a material entered once with every thickness the business stocks is one stock
per thickness (B84). The collection declares `ownItem.expand(values)`, which returns the parts, each `{ id, values, path }`
(its id before the business prefix, its field values, its path relative to the entry, `thicknesses[2]`), or problems
relative to the entry. `checkOwnItem` checks the entry's fields first (a list field's rows included), then expands it,
then checks, builds and runs `check` on each part like a separate entry, naming each problem by the part's path. Every
part's id is unique across all entries (`is already used by own[0].thicknesses[1]`), and each part keeps its own
`values` for `checkRetirement`: a stock entered in a list compares equal to the same stock entered alone. Without
`expand`, an entry is one item with its own id and values. `resolve-collection.ts` names no collection;
`own-item-expansion.test.ts` drives the step with a test-only collection.

Materials (`material-collections.ts`) take `thicknessMm` or `thicknesses`, never both. Each row of `thicknesses` has
a `thicknessMm` (3–60 mm, each thickness once) and may give its own `id`, `name`, `description`, `zones`, `edgeBandMm`
and `edgeBanding`; its id is `<id>-<thickness>` (`oak-19`) unless it names one. `stocksOf` sees the stocks as separate
items, as before.

### A field for some values of another (`when`)

A field may belong only to some values of another field of the same item: a front style's numbers, only for its geometry
(B20). Give it `when: { key, values }` (any field kind, a number included; on a multiple choice `key`, it holds when any chosen
value is listed): `checkOwnItem` and a list's rows
(`checkFieldValues`) check it as any field where `values` includes the item's value of `key`, refuse a value where it does
not (`own[0].heightMm: is not a field of a shaker geometry`) and require a non-optional field only where it holds. The
profile codec stays a shape check (such a field may be absent there), and the admin hides it otherwise. `when` is generic:
nothing in the registry names the collection that uses it; `field-when.test.ts` drives it with a test-only collection.

## Hardware variants mean three different things

This is why there is no collection for every `HARDWARE` entry. Variants are:

- **alternatives** a person or a rule chooses between: hinges, handles, sliding gear. A business "default" makes sense
  only for these;
- **parts of one set**: the cargo mechanism's frame, two baskets, a front bracket and a locking screw;
- **sizes or uses chosen by the code**: dowels (standard, short for the sloped roof joint, expanding through a drawer
  back), screws (each for one job), nails, confirmat, bolt.

Deciding what each entry's variants are, and giving the rest of the hardware its collections, is B21's job.

## Not registered here

- The other hardware (connectors, screws, dowels, runners, legs, brackets, mechanisms...): B21 first decides what each
  entry's variants are.
- Glass: glass is materials (`category: 'glass_mirror'`, `glassStyle`), a filter over them, not a collection (B20, B82). A
  sketch's `glass` is a kind of door whose decor is the first glass or mirror front among the business's materials;
  `isMirror` (`decor-types.ts`) tells a mirror from glass by how it is made, never by its name.
- Front reveals (`FRONT_REVEALS_MM`): a number, so a parameter (B13).
- Possessions and purposes: what people own and the planner's vocabulary, not a business's library.
- Wall paints, fixtures and furnishings: Studio rooms, outside the businesses' request.

Material families are a collection, `material-families` (B82): see [business-studios.md](business-studios.md#own-finishes-and-material-families).

## Renaming a key

Add the old collection or slot key to the entry's `formerKeys` and keep it there permanently. The profile codec
moves the value to the current key. If both keys are present, loading reports the collision at the former key.

For a split, a new unit or a change in meaning, add a version step to `PROFILE_MIGRATIONS` in
`business-profile-migrations.ts` and test how it transforms an old profile. Item IDs are stored in saved designs.
An item ID rename needs its own compatibility handling for profiles and designs.

## Tests that walk it

`tests/architecture/collections.test.ts`: every collection is sound (unique keys and ids, a label, a layer, pictures that
are colours or image paths); each reads its registry's own objects in its order; every slot's platform default is an
item the slot accepts and equals what today's creators give a new piece of every kind and kitchen unit; the real
collections resolve unchanged; and a test-only collection exercises allow, own items (every field kind), defaults and
retire with every failure carrying its path. `accessory-finishes.test.ts` keeps the accessory swatches' markup. `slot-assign.test.ts` checks assignment and refuses defaults for slots without a writer.
