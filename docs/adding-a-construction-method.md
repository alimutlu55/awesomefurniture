# Adding a construction method

A **method family** is one choice about how a piece is built: on a plinth or on legs, joined with dowels or with cams,
a nailed or a grooved back. Each way of making that choice is one **method** entry. A business allows some methods of
a family and picks a default per kind; a piece saves its own. A way of building is never a branch in the code: it is a
family with nothing but entries. The plan is [multi-tenant-tasks.md](multi-tenant-tasks.md) (B26, B28, B58); the
overview is [business-studios.md](business-studios.md#construction-methods).

B26 built the kit. B28 added the platform's first family, the **base** (`construction/base-methods.ts`): a plinth frame
or adjustable legs with a clip-on plinth board. It is the worked example below. B58 moves the joints and backs onto the
kit. The public app stamps and saves no method: every piece reads its kind's default, so a saved design opens and saves
exactly as before.

## Where things are

| File | Holds |
|---|---|
| `src/domain/construction/method-registry.ts` | `defineMethodFamily`, `defineMethod`, `methodRegistry` (the lookups), `familyDefault`. No entries. |
| `src/domain/construction/methods.ts` | `METHODS`, the platform's registry: the base family. |
| `src/domain/construction/base-methods.ts` | The base family (B28): `plinth` and `legs`, `PLINTH_FRAME_MIN_CM`. |
| `src/domain/construction/piece-methods.ts` | `pieceMethods(design)`: the piece's method in each family that applies to its kind. `withMethod`, `withEachMethod`, `builtMethods`, `methodHardware`, `methodLimits`, `methodLimitsFor`, `methodDeclares`. |
| `src/domain/make/method-parts.ts` | `METHOD_PARTS` (parts key → builder: where the sides start, boards, Make fittings), `pieceSidesFrom`, `pieceMethodBoards`, `pieceMethodFittings`. |
| `src/domain/construction/method-parameters.ts` | `gateByMethods(parameters)`: a method's own parameters apply only while it is the piece's. |
| `src/domain/construction/methods-section.ts` | The profile's `methods` section: `checkMethods`, `resolveMethods`, `stampMethods`. |
| `src/domain/construction/method-certify.ts` | `certifyMethod`, `certifyFamily`: the certification hook. |
| `src/infrastructure/serialization/methods-schema.ts` | The saved-file rule for `construction.methods`, used by `project-codec.ts`. |
| `src/presentation/viewport/method-models.ts` | `METHOD_MODELS` (model key → builder) and `renderPieceMethods`. |
| `tests/architecture/base-methods.test.ts` | The base family walked, certified and taken through its acceptance cases. |
| `tests/architecture/method-walk.ts` | `walkMethodFamily`: every method of a family through every consumer. |
| `tests/architecture/methods.test.ts` | A test-only family taken through the whole kit. |

## Declaring a family and its methods

Declare them next to what they describe and list them in `methods.ts`. The base family (`base-methods.ts`):

```ts
export const BASE = defineMethodFamily({
  key: 'base', label: 'Base',
  // The kinds it is chosen for, asked of the furniture module: never a hand-written list.
  appliesTo: () => true,
  // Whether the piece builds the part now: a wall unit, a fixture or a piece on a 0 cm plinth has no base.
  builds: design => hasPlinth(design) && plinthOf(design) > 0,
  // The method a piece gets when no business chose one: one key, or one per kind.
  default: { wardrobe: 'plinth', kitchen: 'legs' },
});

export const BASE_METHODS = [
  defineMethod({ family: 'base', key: 'plinth', label: 'Plinth frame', model3d: 'plinth-frame', parts: 'plinth-frame',
    // Not under a kitchen unit: the run's plinth board is the kitchen's.
    appliesTo: module => !module.sharedPlinth,
    limits: { plinthHeight: { kind: 'range', min: PLINTH_FRAME_MIN_CM, max: Infinity, step: .1 } } }),
  defineMethod({ family: 'base', key: 'legs', label: 'Adjustable legs', model3d: 'legs', parts: 'legs',
    parameters: ['plinthSetback'], hardware: ['leg', 'plinthClip'],
    // B85: the piece's leg limits the plinth to its height range, when the leg gives one.
    hardwareLimits: { plinthHeight: 'leg' } }),
];

// methods.ts
export const METHODS = methodRegistry([BASE], [...BASE_METHODS]);
```

The three fields B28 added, for every later family:

- **`MethodFamily.builds(design)`**: whether the piece builds the family's part now (default: always). The piece keeps
  its method (its limits and parameters apply while it could set them), but `builtMethods` leaves the family out of its
  hardware (`methodHardware`), its parts and its 3D model.
- **`Method.appliesTo(module)`**: the kinds the method can build (default: every kind the family applies to).
  `pieceMethods` reads a saved method that does not apply as the default; `methodRegistry`, given the kinds, refuses a
  family default that does not apply to its kind (`methods.ts` cannot pass them while modules load, so
  `methods.test.ts` checks the platform's registry with `FURNITURE`); `checkMethods` refuses a business default that does
  not apply; `withEachMethod`, `certifyMethod` and the walk skip those kinds.
- **`Method.parts`**: the key of its builder in `METHOD_PARTS` (below).

- Keys are kebab-case and permanent (D10): a business's profile and saved designs name them.
- `methodRegistry` refuses two families with one key, two methods of a family with one key, a method of an unknown
  family, and a family whose default is not one of its methods.
- `parameters` name keys in the parameter registry ([adding-a-parameter.md](adding-a-parameter.md)). Declare the
  parameter as usual; `gateByMethods` (applied in `parameters.ts`) makes it apply only while the method is the piece's,
  so `pieceConstruction`, the stamp and the parameter fields follow. A parameter several methods declare applies with any
  of them. A business may set a default for it for a kind when a new piece of that kind applies with one of its methods.
- `hardware` names keys in `HARDWARE`; `limits` are parameter limits (`ParameterLimit`). Both are wired once for every
  family (B28): `methodHardware(design)` joins the piece's hardware (`pieceHardwareLimits`, so board limits and Make's
  buy list follow), and `rangeForParameter` narrows a piece's range by each of its methods' limits on that key in turn
  (`methodLimitsFor`: a range's ends, a list's lowest and highest), after the entry's rule and before the hardware's board
  thickness, naming each end by the entry that set it in `limitedBy` (a method by its label). A parameter's `off`
  (`plinthHeight`: 0) stays buildable whatever the method says; `refusal` checks it against the business's own limit. A
  business default its default methods cannot build is refused by `parameterDefaultsBuildOnMethods` (`catalog-checks.ts`).
- `hardwareLimits` (B85) names the hardware whose height limits a parameter: parameter key → a key in the method's own
  `hardware` (`defineMethod` refuses any other). While the method is the piece's (even at a 0 cm plinth, where its family builds nothing), the
  piece's variant of that hardware (`pieceVariant`) limits the parameter to the variant's `heightMm`, in the parameter's
  unit, named by the variant (`Sockel 120`); a variant with no `heightMm`, as every platform variant, limits nothing.
  `methodLimitsFor(design, parameter, registry, variantOf)` lists, in family order, each method's own limit and then its
  hardware's height; `rangeForParameter` and the profile check read that one list. The profile check gives the piece the
  business's default variant of each hardware its methods fit and looks it up in the profile being checked
  (`variantOf`), never in the installed catalog.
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

The profile's `methods` section (see [business-studios.md](business-studios.md#construction-methods)) lists each
family's methods in `allow` or `declined` and sets a default for every kind the family applies to (B91: every profile
states them; a new method or family is a gap until it is added, `npm run profile -- adopt methods.<family>.<method>
--into <business>` or `adopt methods.<family> --all`, and its own parameters with `adopt parameters.<key> --all`). The
catalog port gives `offeredMethods(family)` and `defaultMethod(family, kind)`; the stamp writes a family's default
method only where the piece would not already read it (D3), before the parameters, so the method's own parameters are
stamped after it. `familyDefault` remains what a piece saved before methods existed reads, and the registries' own
profile's default; it is never a studio's choice.

## What a method builds

A method's boards and Make fittings are one entry in `METHOD_PARTS` (`make/method-parts.ts`) for its `parts` key:
`sidesFrom(design)` (where the sides start: 0 beside a frame, the plinth over legs), `boards(context)` (added by
`cabinetBoards`: a frame's rails and bearers, legs' own plinth board) and `fittings(context)` (set out by Make: legs and
their clips). `cabinetBoards` and `make-hardware.ts` call `pieceSidesFrom`, `pieceMethodBoards` and
`pieceMethodFittings` once, over the piece's built methods in family order: never a branch on a method or a kind. A
board a method holds with its own fittings (a plinth board clipped onto legs) is `clipped` with the stage those fittings
go in (their entry's `assembly.stage`, `plinth-board` after `wall`): Make joins it to nothing, puts it in at that stage
and `verifyPiece` holds it by those fittings.

## Drawing a method

Add one entry to `METHOD_MODELS` for its `model3d` key: a builder from `{ design, method, box, prism, materials }` (the
frame's builders and the plinth and hardware materials) to a `THREE.Object3D`,
made from the builders in `viewport/hardware-models.ts` (`cabinetLegMesh`, `buildEntryPrimitivesGroup`), never new
meshes for the same thing. `renderPieceMethods`, called once from `cabinet-layout-renderer.js` after the frame, draws
each of the piece's built methods through its key; there is no branch on a method. `plinth-frame` draws the piece's
plinth-stock boards (or one block under a shaped back); `legs` draws a `cabinetLegMesh` where Make sets out each leg
and the piece's own plinth board.

## Proving it

Walk the family in a test and certify it:

```ts
walkMethodFamily(METHODS, 'base', METHOD_MODELS, { designs: buildabilityDesigns });
assert.deepEqual(certifyFamily(METHODS, 'base', buildabilityDesigns), { plinth: [], legs: [] });
```

The walk takes every method through eight numbered steps and fails with `<family>/<method>: <step>`:

1. a profile offers it (beside the family's default for a kind the method does not apply to);
2. the stamp writes it, on each kind it applies to;
3. the codec saves and reads it;
4. `pieceMethods` reads it;
5. its parameters exist and apply only with it;
6. its hardware keys exist in `HARDWARE`;
7. its `model3d` key is in the models;
8. `certifyMethod` passes: every design of a kind the method applies to, built with the method (`makePiece`), proves
   with no defect (`verifyPiece`). A design that sets out no boards either way (a sink or hob top) is not a piece Make
   sets out and is left out; one that sets out boards as it is and none with the method is a finding (`count`, "The
   piece sets out no boards"): certification fails closed.

`certifyFamily` is the function B59's sweep calls per family; B28 passes its designs (the construction cases and the
golden wardrobes, `base-methods.test.ts`).

## Guards

- No `z.enum` for families or methods: their keys are the registry's (`z.string()` checked against it).
- `method-registry.ts`, `methods.ts` and `base-methods.ts` are in `REGISTRY_FILES` (`scripts/check-architecture.mjs`). Methods never live
  under `src/domain/hardware/` (its keys are scraped as hardware).
- `base-methods.test.ts` greps the board, Make, hardware and viewport files for a branch on the kind or the base method.
- The `joint-methods` and `back-methods` closed lists stay in `scripts/closed-lists.json` until B58 moves them.
