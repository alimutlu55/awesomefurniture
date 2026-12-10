# B67 handoff: the spec and the agent API take a business's own items

## Context

A design spec (the agent API, `#spec=` links, the welcome, starter links) is checked twice: the spec codec accepts any
item the business knows, but `buildFromSpec` then checks the fronts again without the business's items, against the
platform registries. So under joinery a spec whose leaf hangs on the business's own hinge `b:joinery:blum-110` parses
and is then refused as "unknown hinge … use standard, wide, …". This task gives `buildFromSpec` the business's items
through the offer it already takes, makes the items argument required on the fronts checks, and makes every "use …"
list, the codec's texts and the agent guide name what the business offers.

Read first, in this order:
1. `CLAUDE.md` ("Building designs from a description", "Guards that must stay green").
2. `docs/multi-tenant-tasks.md`: decisions D3 and D13, rules 1–15, the B67 section, and B23's "As built" (the offer).
3. `docs/design-spec.md` and `docs/business-studios.md` (known and offered items).
4. `src/application/spec/build-from-spec.ts`, `src/domain/wardrobe/front-styles.ts:169–225`,
   `src/infrastructure/serialization/fronts-schema.ts`, `src/infrastructure/serialization/design-spec-codec.ts`,
   `src/app/agent-api.ts:61–167`, `src/domain/catalog/known-items.ts`.

## Branch

- Branch: `claude/biz-B67-spec-own-items`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor d3357b09 HEAD` succeeds (`d3357b09` is "Mark B65 done").
- B68 (per-door pickers and the "offered and not retired" check) may run beside this task. If the orchestrator tells you
  the base moved, merge `origin/feature/business-studios` into your branch (never rebase) and post `Merged base <SHA>`.

## What must not change

- The public app: every message a platform spec gets today, `public/llms.txt` byte for byte (`agent-api.test.ts`
  asserts it equals `agentGuide()`), the published JSON schema (`designSpecJsonSchema()`), golden output, the welcome,
  the starter links, the marketing figures. On the platform the offered lists are the registries' lists in the same
  order (checked below), so every generated text comes out the same.
- What a spec accepts: an item the business **knows** (the codec's `collectionId(known, …)`, the fronts checks' `has`).
  Refusing known items that are not offered (or retired) is B68's shared check; B68 applies it to the spec too (plan
  updated). This task only changes which business's items are known to `buildFromSpec` and what the texts list.
- Saved projects: `project-codec.ts:252` already passes `known`; it keeps doing so.

## What exists today (verified by the orchestrator at `d3357b09`)

- `buildFromSpec(spec, id, options: { sketch?, materials?, offer: SpecOffer })` (`build-from-spec.ts:55–58`);
  `SpecOffer = Pick<FurnitureOffer, 'offersKind' | 'offersShape' | 'offersFitting' | 'fittingLimit'>` (line 37). At
  line 148 it calls `frontsProblems(w.fronts, cabinet.state.n)` **without** `known`.
- `frontsProblems(fronts, bays?, known?)` (`front-styles.ts:179`): with no `known` it falls back to `frontStyle`,
  `frontOverlay`, `HINGE_KINDS` and `findDecor` (lines 182–186). Its "use …" texts always list the platform registries:
  `FRONT_STYLES` (187), `FRONT_OVERLAYS` (188), `HINGE_KINDS` (205), `HINGE_RULES` roles (215).
  `hingeRoleProblem(role, id, known?)` (170) falls back to `findHinge` and lists `HINGE_KINDS` (172).
- Callers of `frontsProblems`: `project-codec.ts:252` (with `known`), `design-spec-codec.ts:79` (with `known`),
  `build-from-spec.ts:148` (without). Tests call it without: `glass-leaves.test.ts:62–64`, `front-commands.test.ts:36,
  56, 82`, `business-accessories.test.ts`.
- The codec's texts list the platform registries even when it is built for a business's `known`:
  `fronts-schema.ts:42–43` (hinge message and `describe`), 45 (style), 48 (handle), 50 (handle finish), 58–61 (style and
  overlay `describe`), 67 (hinge per role); `design-spec-codec.ts:74` (handle `describe`), 76 (finish `describe`). Both
  schemas are cached per `KnownItems` (`fronts-schema.ts:34`, `design-spec-codec.ts:55`).
- `KnownItems` (`known-items.ts:9–17`) has `business`, `has`, `get`, `all` (every known item, retired included); it has no
  list of what is offered. `knownItems(catalog)` (27) is memoized per catalog; `platformKnownItems()` (50).
- `checkSpec(value, { sketch?, known?, materials? })` (`agent-api.ts:157`) parses with `options.known ??
  knownItems(activeCatalog())` and builds with `furnitureOffer(catalogPort(activeCatalog()))` (164). No caller passes
  `known` (`editor.ts:89`, `133`; `agent-api.ts:197`).
- `agentGuide({ priceEstimates })` (`agent-api.ts:64`) lists `FRONT_STYLES`, `FRONT_OVERLAYS`, `HINGES`, `HANDLES`,
  `HANDLE_FINISH_DEFS` (lines 139–148); front decors are not listed ("a front decor id, for a glass or mirror leaf among
  wood ones"). Callers: `createAgentApi`'s `help` (204), `scripts/write-agent-guide.mjs:5` (writes `public/llms.txt`),
  `scripts/marketing-site.ts`, `agent-api.test.ts:20, 24, 70`, `agent-fronts.test.ts:44`.
- Where a `SpecOffer` is made: `spec-worker.ts:24` (`furnitureOffer(catalogPort(catalog))`), `agent-api.ts:164`,
  `app/editor.ts:67` (`furnitureOffer(appCatalog())`, also used for the UI), `app/main.ts:16` and
  `scripts/marketing-site.ts:17` (`furnitureOffer(catalogPort(platformCatalog()))`), `tests/architecture/platform-offer.ts`
  (`PLATFORM_OFFER`), and the scripts `check-make.cjs:15`, `landing-video/capture.mjs:40`, `check-size-drawing-phone.cjs:22`
  (`furnitureOffer(defaultCatalogPort())`) and the others that call `buildFromSpec` (`grep -rn "buildFromSpec(" scripts`).
  The offer then flows unchanged through `buildStarterDesign`, `buildInBackground`, the experience ports
  (`experience.ts:58`) and the marketing figures (`home-figures.ts`, `home-page.ts`).
- The server worker graph (`src/app/worker.ts`) reaches `known-items.ts` and `platform-catalog.ts`, not
  `build-from-spec.ts`, `agent-api.ts` or `active-catalog.ts` (reach script).

The failure, reproduced (joinery installed, `checkSpec` on one 120 × 220 × 60 wardrobe, `doors: 'hinged'`,
`fronts.leaves['0.0'].hingeKind`):

| hingeKind | Today |
|---|---|
| `b:joinery:blum-110` | refused, `wardrobes[0].fronts`: `"0.0": unknown hinge "b:joinery:blum-110": use standard, wide, widest, zero, thick, glass, corner.` |
| `nope` | refused twice: the codec (`…hingeKind`: `Unknown hinge "nope": use standard, …, corner.`) and `buildFromSpec` (same list) |

Already accepted today, kept as guards: `handle: { kind: 'b:joinery:oak-bar' }`, `fronts.hinges = { standard:
'b:joinery:blum-110' }` and a leaf `decor: 'b:joinery:oak'` (`findHinge` and `findDecor` read the installed items). Only
the leaf hinge test (`HINGE_KINDS`, line 184) is wrong. `fronts.hinges = { thick: 'nope' }` gets three messages today,
all listing the 7 platform hinges (`fronts-schema.ts:67`, `:69` and `buildFromSpec`).

What each fixture offers (front items; the platform offers every known item, in registry order):

| | front styles | overlays | hinges | handles | handle finishes | front decors (materials with the `fronts` zone) |
|---|---|---|---|---|---|---|
| platform | 4 | 3 | 7 | 6 | 4 | 207 |
| minimal | 1 (`shaker`) | 3 | 7 | 1 (`knob`) | 1 (`matte_black`) | 1 (`kronospan-k7166-bs`) |
| joinery | 4 | 3 | 9 (+ `b:joinery:blum-110`, `b:joinery:thick-23`) | 7 (+ `b:joinery:oak-bar`) | 4 | 5 |

## Decisions

1. **`KnownItems` names what is offered** (decided by the orchestrator, 2026-12-10): add
   `offered(collection)` to `KnownItems` (`known-items.ts`), returning `collections.get(collection).offered`, typed like
   `all`. It is the same object every codec and check already takes, so no second lookup type is made, and the codec's
   schema caches stay keyed by it. `all` keeps meaning every known item.
2. **The items are required** on `frontsProblems(fronts, bays: number | undefined, known: KnownItems)` and
   `hingeRoleProblem(role, id, known: KnownItems)`. The registry fallbacks (`frontStyle`, `frontOverlay`, `HINGE_KINDS`,
   `findDecor`, `findHinge` in those two functions) go. Tests pass `platformKnownItems()`.
3. **The offer carries the items**: `SpecOffer` becomes
   `Pick<FurnitureOffer, 'offersKind' | 'offersShape' | 'offersFitting' | 'fittingLimit'> & { readonly known: KnownItems }`,
   made by one function in `build-from-spec.ts`:

   ```ts
   /** What a spec is held to under `catalog`: its offer (B23) and the items it knows, from the same catalog. */
   export function specOffer(catalog: CatalogForPort & CatalogForKnownItems): SpecOffer;
   ```

   so the offer and the items can never come from two catalogs, and the places that only pass an offer along
   (`buildStarterDesign`, `buildInBackground`, the experience ports, the marketing figures and home page) do not change.
   `buildFromSpec` calls `frontsProblems(w.fronts, cabinet.state.n, offer.known)`. Every place that makes a `SpecOffer`
   (list above) calls `specOffer(<its catalog>)`: `spec-worker.ts` the installed catalog, `agent-api.ts` and
   `app/editor.ts` `activeCatalog()` (the editor keeps `furnitureOffer(appCatalog())` for its UI and passes
   `specOffer(activeCatalog())` to `buildStarterDesign`), `app/main.ts`, `scripts/marketing-site.ts`, the scripts and
   `PLATFORM_OFFER` `platformCatalog()`. A full `FurnitureOffer` is no longer a `SpecOffer` (it has no `known`), so the
   compiler finds every place.
4. **`checkSpec` reads one catalog**: drop its `known` option; it makes `const offer = specOffer(activeCatalog())` once,
   parses with `parseDesignSpec(value, offer.known)` and builds with `offer`.
5. **Texts name what is offered.** One small helper in `front-styles.ts` (exported, used by the domain checks and the
   codec):

   ```ts
   /** The ids `known` offers in `collection`, joined for a "use …" text. */
   export function offeredIds(known: KnownItems, collection: CollectionKey, keep?: (item) => boolean): string;
   ```

   - `frontsProblems`: unknown style → offered styles; unknown overlay → offered overlays; unknown leaf hinge → offered
     hinges; a style that cannot be hung that way keeps `style.overlays` (it is the style's rule). Hinge roles stay
     `HINGE_RULES` (roles are platform rules, not items).
   - `hingeRoleProblem`: unknown hinge → the offered hinges **of that role** (`keep: h => h.role === role`).
   - `fronts-schema.ts` and `design-spec-codec.ts`: every `oneOfMessage(…)` and `.describe(…)` list above is built from
     `known.offered(…)` (ids and the entries' labels/items), not the registries; the per-role hinge message (line 67)
     lists the offered hinges of that role, as `hingeRoleProblem` does. `frontsSchema` and `designSpecSchema`
     (the platform ones) come out the same.
6. **The agent guide is the business's**: `agentGuide({ priceEstimates, known }: { priceEstimates?: boolean; known:
   KnownItems })` (`known` required). It lists the offered styles (each with its overlays that are offered), overlays,
   hinges (`- \`id\`: name. use.`; an own hinge with no `use` text gets `name (role role).` instead, so no empty
   sentence), handles with their sizes, and handle finishes. Front decors: when the business offers at most 40 materials
   with the `fronts` zone, the `decor` sentence ends with them (`` `id` (label) ``, comma separated); otherwise the
   sentence stays as today. (So the platform's 207 stay out and `llms.txt` is unchanged; minimal lists its one.)
   `createAgentApi`'s `help` passes `knownItems(activeCatalog())`; `write-agent-guide.mjs`, `marketing-site.ts` and the
   tests pass `platformKnownItems()`.

## Work, in ordered commits

1. **`KnownItems.offered`** and `offeredIds`, with a unit test in a new file
   `tests/architecture/known-items-offered.test.ts` (platform: offered equals all for the six front collections, same
   order).
2. **Required items on the fronts checks** (`frontsProblems`, `hingeRoleProblem`): fallbacks removed, "use …" lists from
   `offeredIds`; tests updated to pass `platformKnownItems()`.
3. **`specOffer` and `buildFromSpec` reads `offer.known`**: `SpecOffer` with `known`, every place that makes one,
   `checkSpec` (decision 4).
4. **The codec's texts from the offer** (`fronts-schema.ts`, `design-spec-codec.ts`).
5. **The agent guide from the offer** (decision 6).
6. **Tests under businesses**: `tests/architecture/business-spec-own-items-joinery.test.ts` and
   `tests/architecture/business-agent-guide-minimal.test.ts` (one catalog per file).
7. **Docs**: `docs/design-spec.md` (specs and the guide follow the business's offer), `CLAUDE.md` "Known gaps" only if
   something is left out.

## Acceptance criteria

- [ ] Under joinery (`business-spec-own-items-joinery.test.ts`), through `checkSpec`:
  - the wardrobe above with `fronts.leaves['0.0'].hingeKind = 'b:joinery:blum-110'` builds (`result.ok`), and the built
    project's leaf keeps `b:joinery:blum-110`;
  - with `fronts.hinges = { standard: 'b:joinery:blum-110' }` it builds;
  - with `hingeKind: 'nope'` it is refused, and the message lists the 9 offered hinges, ending
    `b:joinery:blum-110, b:joinery:thick-23.`;
  - with `fronts.hinges = { thick: 'b:joinery:blum-110' }` it is refused as a role mismatch;
    with `fronts.hinges = { thick: 'nope' }` every message about it lists `thick, b:joinery:thick-23` only;
  - a `handle: { kind: 'b:joinery:oak-bar' }` builds.
- [ ] Under minimal (`business-agent-guide-minimal.test.ts`), `agentGuide({ known: knownItems(activeCatalog()) })`:
  the `fronts.style` line names only `shaker`; the handle line only `knob`; the finish list only `matte_black`; the
  `decor` sentence names exactly one front decor, `kronospan-k7166-bs`. A spec with `fronts.style: 'slab'` (known, not
  offered) is still accepted by the codec (B68 refuses it), and one with `'nope'` is refused naming `shaker` only.
- [ ] Platform unchanged: `git diff origin/feature/business-studios -- public/llms.txt` is empty after
  `npm run agents:guide`; `JSON.stringify(designSpecJsonSchema())` is identical to the base's (compare in a script run on
  both commits, report the length); `agent-api.test.ts`, `agent-fronts.test.ts`, `design-spec.test.ts`,
  `design-link.test.ts`, `experience.test.ts`, `glass-leaves.test.ts`, `front-commands.test.ts`,
  `business-accessories.test.ts`, `hinge-choice.test.ts` and `golden.test.ts` pass with no expected value changed.
- [ ] `grep -n "HINGE_KINDS\|FRONT_STYLES\|FRONT_OVERLAYS\|HANDLES\b\|HANDLE_FINISH_DEFS\|HINGES\b" src/infrastructure/serialization/fronts-schema.ts src/infrastructure/serialization/design-spec-codec.ts src/app/agent-api.ts`
      shows no list built for a text (an import kept for another use is named in the PR).
- [ ] The reach script: `src/app/worker.ts` still does not reach `active-catalog.ts`.
- [ ] `npm run typecheck`, `npm run typecheck:editor`, `npm run check:boundaries`, `npm run check:architecture` pass.

## Tests to run

The test files named in the criteria, the two new ones and `known-items-offered.test.ts`, the four checks above, and the
reach script (`docs/handoffs/ORCHESTRATOR.md` has it). Not the full suite: CI runs it.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each acceptance criterion with its evidence (command and the lines of output that show it), including the schema
  comparison and the joinery messages quoted.
- Every place that now calls `specOffer`, and any differences from the handoff with reasons.
- What was not verified, and why.
