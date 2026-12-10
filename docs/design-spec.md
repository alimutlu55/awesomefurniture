# Design specs: building designs from a description

Agents (and people) describe the result they want; the app builds it with the editor's own commands and
reports back what it built. No clicking, no coordinates.

| Part | File | What it does |
|---|---|---|
| Spec | `src/domain/spec/design-spec.ts` | The description's types: room, ceilings, wardrobes. Versioned (`specVersion: 1`). |
| Codec | `src/infrastructure/serialization/design-spec-codec.ts` | `parseDesignSpec` checks a spec (every problem with its path); `designSpecJsonSchema(known)` publishes its JSON Schema for the items a business knows, generated from the same definition. |
| Interpreter | `src/application/spec/build-from-spec.ts` | `buildFromSpec(spec, id)` builds it: `{ ok, project, report }` or `{ ok: false, problems }`. Nothing half-built. |
| Report | `src/application/spec/describe-scene.ts` | `describeScene(scene)`: the design as a carpenter describes it, in the spec's terms. Versioned (`reportVersion: 1`). |

## The spec

```json
{
  "specVersion": 1,
  "name": "Under the stairs",
  "room": { "width": 380, "depth": 115, "height": 260, "openings": [{ "wall": 4, "kind": "door", "width": 80 }] },
  "ceilings": [{ "wall": 1, "shape": "landing", "points": [[95, 205], [185, 205], [320, 105], [380, 105]] }],
  "wardrobes": [{ "against": 1, "fill": true, "for": { "short": 20, "pants": 10 } }]
}
```

- Centimetres. Walls are numbered from 1: 1 at the back (the wardrobe wall), 2 right, 3 front, 4 left.
- `from` along a wall is measured inside the room from the wall's left end, as you face the wall.
- `room`: a built-in room (`template`) or a rectangle (`width` × `depth`), wall `height` and `thickness`, `openings`.
- `ceilings`: what comes down along a wall (`shape`), optionally with its own `points` and `depth`.
- `wardrobes`: `against` a wall, `fill` its free stretch (default without a `width`) or stand at `from`;
  `width`, `height`, `depth`, `shape`; `for` what it should hold, planned by Auto design; or `layout`, its front as drawn
  (a tree of boards and spaces, built by the sketch's own code; see [sketch](sketch.md)), whose spaces decide the doors.
- A wardrobe's `doors` (`none`, the default, `hinged`, `glass`), its `fronts` and its `handle`:
  - `fronts.style`, `fronts.overlay`, `fronts.reveal` (mm): how the fronts are made and hung (`FRONT_STYLES`,
    `FRONT_OVERLAYS`, and the `frontReveal` parameter's range: 2, 3 or 4 mm). Defaults (slab, full overlay, 2 mm) are never
    written.
  - `fronts.leaves`: per door opening `"bay.row"` (bays from 0 on the left, rows from 0 at the bottom) or per leaf
    `"bay.row.leaf"`: `leaves` (1 or 2; wider than the hinged-leaf limit gets 2 automatically), `hinge` side,
    `hingeKind` (`HINGES`; chosen by situation when left out), `decor` (a glass or mirror leaf among wood ones) and, on an
    opening, `join` (`["up"]`, `["right"]`: its door carries on over the opening above or to its right; see [doors](doors.md)).
  - `fronts.openByDefault: true`: only the openings given `leaves` get doors.
  - `handle`: `kind` and `size` (`HANDLES`, centre-to-centre mm or `"full"`) and `finish` (`HANDLE_FINISHES`); left out
    a 128 mm bar. A size the kind does not come in is refused with the sizes it does.
  The same fields are saved with the cabinet (`fronts` on the cabinet, the handle in its materials).
- Allowed names come from the registries (`STUDIO_TEMPLATES`, `CEILING_SHAPES`, `SHAPE_TEMPLATES`,
  `POSSESSIONS`, `FRONT_STYLES`, `HINGES`, `HANDLES`). Add an entry there and the spec, its schema, the agent guide
  (`npm run agents:guide` rewrites `public/llms.txt`) and the tests follow.
- Under a business studio the spec follows the business's catalog (B67). Its front items (styles, overlays, hinges,
  handles, finishes, decors) are checked against the items the catalog **knows** (`KnownItems`: the platform's and the
  business's own, retired included), both by the codec and when the design is built: `buildFromSpec` reads them from
  its offer, `SpecOffer.known`, which `specOffer(catalog)` (`build-from-spec.ts`) makes with the offer from the same
  catalog. Every "use …" text, the schema's descriptions and the agent guide name what the business **offers**
  (`KnownItems.offered`, `offeredIds`); an unknown hinge for a role (`fronts.hinges`) names the offered hinges of that
  role. The guide lists the offered front decors only when there are 40 or fewer. On the platform the offered lists
  are the registries' in their order, so the schema and `public/llms.txt` are unchanged. A known item the business
  does not offer is still accepted here; refusing it is B68's check.
- The schema an agent is given is the business's too (B70): `schema()` and the WebMCP tools that take a spec publish
  `designSpecJsonSchema(knownItems(activeCatalog()))`, the same items `help()` names, so on a business's host it names
  its own hinges, styles and materials. The codec and the schema take `known` with no default; tests that want the
  platform's call `designSpecSchemaFor(platformKnownItems())`.

## The report

Walls with inside lengths and openings; ceilings with their points; each wardrobe with the wall it stands
against and where, its size and top, sections and fittings, gaps (left, right, back, front, top), what it holds
of what it was asked for, and warnings (for example under 60 cm in front for hinged doors). An agent reads it to
check its work and adjust the spec.

## Storing designs (backend)

- What is stored is the ordinary **project document** (`project-codec.ts`) with a **revision**, through
  `ProjectRepository` (`application/ports/project-repository.ts`): IndexedDB today; the HTTP adapter is
  described in `src/infrastructure/persistence/http/README.md`. A design built from a spec is saved like any
  other, and conflicting saves are refused by revision.
- The spec and the report are plain, versioned JSON with a checked shape, so a backend can store them beside
  the project (the request that made it, and what it became) and validate them with the same rules
  (`parseDesignSpec`, `designSpecJsonSchema`). A saved design reopens to the same report (tested).

## Agents in the browser (`src/app/agent-api.ts`)

The editor welcomes AI agents that use a browser:

- **Finding it**: `/llms.txt` (generated by `npm run agents:guide` from the same code as `help()`; a test
  fails when they differ), a `<link rel="help">` and description in the page head, a short note for assistants
  in the page text, and a console message.
- **Functions** on `window.furnidraw`, ready before the editor starts and kept when it cannot (agents' browsers often have no WebGL; then `build` shows nothing and returns `shown: false` with a `link` for the person, and the page says so in words): `help()`, `schema()`, `example()`, `check(spec)`, `build(spec)`
  (shows it in the editor as one undo step and tells the person), `describe()`, `link(spec)`.
- **WebMCP**: the same functions as tools (`design_guide`, `check_design`, `build_design`, `describe_design`,
  `design_link`) where the browser offers `document.modelContext` / `navigator.modelContext` (experimental;
  detected, never assumed).
- **Design links**: `#spec=` with the spec as JSON (URL-encoded or not) or base64url JSON opens that design, on loading or when the link changes. An assistant in a chat that cannot run JavaScript gives the person such a link; the page says why when one cannot be built (shown for 12 s, long enough to copy back).

## Next

An MCP server running the interpreter headless, answering with the report and a design link, for agents that
do not use a browser.

Known gap: Auto design plans a shaped wardrobe with its own sections, as in the editor, so a wardrobe filling
the wall under stairs loses the sections that followed the stairs' steps once it is planned.
