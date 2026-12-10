# Adding a construction method

A **method family** is one choice about how a piece is built: on a plinth or on legs, joined with dowels or with cams,
a nailed or a grooved back. Each way of making that choice is one **method** entry. A business allows some methods of
a family and picks a default per kind; a piece saves its own. A way of building is never a branch in the code: it is a
family with nothing but entries. The plan is [multi-tenant-tasks.md](multi-tenant-tasks.md) (B26, B28, B58); the
overview is [business-studios.md](business-studios.md#construction-methods).

B26 built the kit only. The platform registers **no family yet**: with the list empty nothing is stamped, saved, drawn or
gated, and a saved design opens and saves exactly as before. B28 (plinth and legs) is the first family; B58 moves the
joints and backs onto the kit.

## Where things are

| File | Holds |
|---|---|
| `src/domain/construction/method-registry.ts` | `defineMethodFamily`, `defineMethod`, `methodRegistry` (the lookups), `familyDefault`. No entries. |
| `src/domain/construction/methods.ts` | `METHODS`, the platform's registry. Empty until B28. |
| `src/domain/construction/piece-methods.ts` | `pieceMethods(design)`: the piece's method in each family that applies to its kind. `withMethod`, `withEachMethod`, `methodHardware`, `methodLimits`. |
| `src/domain/construction/method-parameters.ts` | `gateByMethods(parameters)`: a method's own parameters apply only while it is the piece's. |
| `src/domain/construction/methods-section.ts` | The profile's `methods` section: `checkMethods`, `resolveMethods`, `stampMethods`. |
| `src/domain/construction/method-certify.ts` | `certifyMethod`, `certifyFamily`: the certification hook. |
| `src/infrastructure/serialization/methods-schema.ts` | The saved-file rule for `construction.methods`, used by `project-codec.ts`. |
| `src/presentation/viewport/method-models.ts` | `METHOD_MODELS` (model key → builder) and `renderPieceMethods`. |
| `tests/architecture/method-walk.ts` | `walkMethodFamily`: every method of a family through every consumer. |
| `tests/architecture/methods.test.ts` | A test-only family taken through the whole kit. |

## Declaring a family and its methods

Declare them next to what they describe and list them in `methods.ts`:

```ts
export const BASE = defineMethodFamily({
  key: 'base', label: 'Base',
  // The kinds it is chosen for, asked of the furniture module: never a hand-written list.
  appliesTo: module => module.autoDesign,
  // The method a piece gets when no business chose one: one key, or one per kind ({ wardrobe: 'plinth', kitchen: 'legs' }).
  default: 'plinth',
});

export const BASE_METHODS = [
  defineMethod({ family: 'base', key: 'plinth', label: 'Plinth', model3d: 'plinth', parameters: ['plinthHeight'] }),
  defineMethod({
    family: 'base', key: 'legs', label: 'Adjustable legs', picture: 'methods/legs.png', model3d: 'legs',
    parameters: ['legHeight'], hardware: ['leg'], limits: { legHeight: { kind: 'range', min: 10, max: 15, step: .5 } },
  }),
];

// methods.ts
export const METHODS = methodRegistry([BASE], [...BASE_METHODS]);
```

- Keys are kebab-case and permanent (D10): a business's profile and saved designs name them.
- `methodRegistry` refuses two families with one key, two methods of a family with one key, a method of an unknown
  family, and a family whose default is not one of its methods.
- `parameters` name keys in the parameter registry ([adding-a-parameter.md](adding-a-parameter.md)). Declare the
  parameter as usual; `gateByMethods` (applied in `parameters.ts`) makes it apply only while the method is the piece's,
  so `pieceConstruction`, the stamp and the parameter fields follow. A parameter several methods declare applies with any
  of them. A business may set a default for it for a kind when a new piece of that kind applies with one of its methods.
- `hardware` names keys in `HARDWARE`; `limits` are parameter limits (`ParameterLimit`). B26 declares and checks them
  and exposes them through `methodHardware(design)` and `methodLimits(design)`. **Wiring them into the hardware lists
  (Make, drawings, the engine) and the limit checks (`ParameterLimits.refusal`, `fieldChoices`) is B28's**, done once,
  for every family.
- `model3d` names a key in `METHOD_MODELS`.

## A piece's methods

A piece saves its own methods as `construction.methods: { [family]: method }`, only when it has one (the stamp, or a
command that sets it). `constructionOf`, `isDefaultConstruction` and the editor mapper carry it. The project codec reads
it with `methodsSchema(METHODS)`: a family or method the registry does not know is dropped and the piece kept, so a design
never fails to open over its method; it then takes the family's default.

Domain code asks `pieceMethods(design)`, never `construction.methods` directly: it gives each applicable family's
method, the saved one or the family's default for the piece's kind. It sits beside `pieceConstruction`, which keeps only
parameter numbers.

## The business's choice

The profile's `methods` section (see [business-studios.md](business-studios.md#construction-methods)) allows methods
and sets defaults per kind. The catalog port gives `offeredMethods(family)` and `defaultMethod(family, kind)`; the
stamp writes a family's method only where the business set the default for that kind, before the parameters, so the
method's own parameters are stamped after it.

## Drawing a method

Add one entry to `METHOD_MODELS` for its `model3d` key: a builder from `{ design, method }` to a `THREE.Object3D`,
made from the builders in `viewport/hardware-models.ts` (`cabinetLegMesh`, `buildEntryPrimitivesGroup`), never new
meshes for the same thing. `renderPieceMethods`, called once from `cabinet-layout-renderer.js` after the frame, draws
each of the piece's methods through its key; there is no branch on a method. B28 passes the builders what they need to
place parts (the hardware material, the piece's frame) when its first models arrive.

## Proving it

Walk the family in a test and certify it:

```ts
walkMethodFamily(METHODS, 'base', METHOD_MODELS, { designs: buildabilityDesigns, profiles: businessFixtures });
assert.deepEqual(certifyFamily(METHODS, 'base', buildabilityDesigns), { plinth: [], legs: [] });
```

The walk takes every method through eight numbered steps and fails with `<family>/<method>: <step>`:

1. a profile offers it;
2. the stamp writes it;
3. the codec saves and reads it;
4. `pieceMethods` reads it;
5. its parameters exist and apply only with it;
6. its hardware keys exist in `HARDWARE`;
7. its `model3d` key is in the models;
8. `certifyMethod` passes: every design of a kind the family applies to, built with the method (`makePiece`), proves
   with no defect (`verifyPiece`). A design that sets out no boards either way (a sink or hob top) is not a piece Make
   sets out and is left out; one that sets out boards as it is and none with the method is a finding (`count`, "The
   piece sets out no boards"): certification fails closed.

`certifyFamily` is the function B59's sweep calls per family; B28 passes its designs (the buildability set).

## Guards

- No `z.enum` for families or methods: their keys are the registry's (`z.string()` checked against it).
- `method-registry.ts` and `methods.ts` are in `REGISTRY_FILES` (`scripts/check-architecture.mjs`). Methods never live
  under `src/domain/hardware/` (its keys are scraped as hardware).
- The `joint-methods` and `back-methods` closed lists stay in `scripts/closed-lists.json` until B58 moves them.
