# Studio Context Object Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the hand-threaded `known: KnownItems` with one `StudioContext`, first in every domain signature, bound once at every seam outside the domain, failing at once when missing.

**Architecture:** `StudioContext` merges `CatalogPort` and `KnownItems` into one frozen object built by `studioContext(catalog, source?)`. Call sites are rewritten by symbol with a TypeScript language-service codemod (never by text). Outside `src/domain` only factories, constructors and `src/app` receive it; a new architecture rule holds all of this.

**Tech Stack:** TypeScript 5 + JavaScript (allowJs), node:test via tsx, Playwright checks, TypeScript compiler API for the codemod and the guard.

**Spec:** `docs/superpowers/specs/2026-12-21-studio-context-design.md`

Work in `/Users/alimutlu/Desktop/wardrobeapp/.claude/worktrees/agent-tools`, branch `feature/catalog-from-profile`; `cd` there in every command.

## Global Constraints

- Type `StudioContext`; parameter and port field `studioCtx`; constructor `studioContext`; guard helper `requireStudioCtx`.
- A domain function that needs it takes `studioCtx` as its first parameter.
- Outside `src/domain`, `studioCtx` is a parameter only of `create*` factories, class constructors and modules in `src/app`.
- No default, fallback or module-level context; workers receive `CatalogSource`, never a context.
- Golden tests, `tests/fixtures/editor-baseline.json` hashes and `npm run check:fit` output unchanged.
- Renames/reorders are commits of their own, never mixed with the seam restructuring.
- Files ≤ 400 lines, lines ≤ 240 characters; `scripts/architecture-baseline.json` never grows.

## Review Focus

1. A JavaScript caller still passing the old argument order: wrong object lands in `studioCtx` and fails deep or silently → Task 3 codemod reports every unresolved or short call; Task 7 scanner reports zero.
2. A function passed as a value (`ids.map(lookup)`, a callback table) whose positions shift → Task 3 codemod lists non-call references for hand review; test `non-call references are reported`.
3. Playwright scripts importing modules by URL inside `page.evaluate` (invisible to the language service) → Task 7 scans them and runs the browser checks against the base commit.
4. Two businesses answered in one runtime (the `/mcp` server) → Task 1 test `two contexts answer independently, interleaved`.
5. A context posted to a worker (functions do not survive structured clone) → Task 1 test `a context is never what a worker message carries`.

---

### Task 1: The StudioContext type

**Files:**
- Create: `src/domain/catalog/studio-context.ts`
- Modify: `src/domain/catalog/catalog-port.ts` (temporary: `export type CatalogPort = StudioContext`; `catalogPort = studioContext`)
- Modify: `tests/helpers/platform-catalog.ts` and `.cjs` (add `PLATFORM_STUDIO`; keep `PLATFORM_KNOWN`/`PLATFORM_PORT` as the same object until Task 7)
- Test: `tests/architecture/studio-context.test.ts`

**Interfaces:**
- Produces: `interface StudioContext extends KnownItems { readonly source?: CatalogSource; readonly limits: ParameterLimits; readonly stamp: StampCatalog; offeredMethods(family: string): readonly Method[]; defaultMethod(family: string, kind: string): string | undefined; /** @deprecated until Task 7 */ readonly items: StudioContext }`
- Produces: `studioContext(catalog: CatalogForPort, source?: CatalogSource): StudioContext` (frozen, memoized per catalog and source like `knownItems`)
- Produces: `requireStudioCtx(studioCtx: unknown, who: string): StudioContext` — throws `` `${who} needs the studio context.` `` unless it has `get`, `has`, `limits` and `stamp`
- `CatalogPort.known(c)` is dropped in favour of `all(c)` (same collection list).

- [ ] **Step 1: Write the failing tests**

```ts
test('a context answers what the port and the items answered', () => {
  const ctx = studioContext(PLATFORM_CATALOG, PLATFORM_SOURCE), items = knownItems(PLATFORM_CATALOG);
  for (const key of COLLECTION_KEYS) {
    assert.deepEqual(ctx.all(key).map(e => e.id), items.all(key).map(e => e.id));
    assert.deepEqual(ctx.offered(key).map(e => e.id), items.offered(key).map(e => e.id));
  }
  assert.equal(ctx.business, PLATFORM_CATALOG.business);
  assert.equal(ctx.source, PLATFORM_SOURCE);
});
test('two contexts answer independently, interleaved', () => {
  const a = studioContext(PLATFORM_CATALOG), b = studioContext(joineryCatalog());
  assert.equal(b.has('decors', 'b:joinery:oak-19'), true);
  assert.equal(a.has('decors', 'b:joinery:oak-19'), false);
  assert.equal(b.has('decors', 'b:joinery:oak-19'), true);
});
test('a context is never what a worker message carries', () => {
  assert.throws(() => structuredClone(studioContext(PLATFORM_CATALOG)));
  assert.doesNotThrow(() => structuredClone(PLATFORM_SOURCE));
});
test('requireStudioCtx refuses what is not a context', () => {
  assert.throws(() => requireStudioCtx(undefined, 'createX'), /createX needs the studio context\./);
  assert.throws(() => requireStudioCtx(knownItems(PLATFORM_CATALOG), 'createX'), /needs the studio context/);
  assert.equal(requireStudioCtx(PLATFORM_STUDIO, 'createX'), PLATFORM_STUDIO);
});
```

`joineryCatalog()` builds from `tests/fixtures` the joinery profile already used by `parameter-fronts-catalog.test.ts`.

- [ ] **Step 2: Run it and see it fail**
Run: `node --import tsx --test tests/architecture/studio-context.test.ts` — Expected: FAIL, cannot find `studio-context`.
- [ ] **Step 3: Implement `studio-context.ts`; point `catalogPort` and the helpers at it**
- [ ] **Step 4: Run the test, then `npx tsc --noEmit` and `npm test`** — Expected: PASS; 4,968 + 4 tests pass.
- [ ] **Step 5: Commit** `git commit -m "Catalog: one studio context holds a business's items, limits, stamp and methods"`

### Task 2: The guard (unit-tested, not yet wired)

**Files:**
- Create: `scripts/architecture/studio-context-rule.mjs`
- Test: `tests/architecture/studio-context-rule.test.ts`

**Interfaces:**
- Produces: `studioContextIssues(source: ts.SourceFile): string[]`, each `` `${file}:${line} ${fix}` `` as `catalogStateIssues` gives them, for:
  `a parameter named known` · `a parameter typed KnownItems or CatalogPort` (both allowed under `src/domain/catalog/`) ·
  `studioCtx must be the first parameter` (in `src/domain/`) · `only a factory, a constructor or src/app takes studioCtx; read it from the ports` (elsewhere in `src/`).
  A factory is a function whose name starts with `create`; a parameter-object factory counts when `studioCtx` is a destructured property.

- [ ] **Step 1: Write the failing tests** — one per rule, on inline sources:

```ts
const issues = (file: string, text: string) => studioContextIssues(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true));
test('known is refused', () => assert.match(issues('src/domain/a.ts', 'export function f(design, known) {}')[0]!, /a parameter named known/));
test('studioCtx first in the domain', () => {
  assert.match(issues('src/domain/a.ts', 'export function f(design, studioCtx) {}')[0]!, /must be the first parameter/);
  assert.deepEqual(issues('src/domain/a.ts', 'export function f(studioCtx, design) {}'), []);
});
test('outside the domain only factories take it', () => {
  assert.match(issues('src/presentation/a.js', 'function draw(studioCtx, x) {}')[0]!, /read it from the ports/);
  assert.deepEqual(issues('src/presentation/a.js', 'export function createA({ studioCtx, dom }) {}'), []);
  assert.deepEqual(issues('src/app/a.ts', 'function boot(studioCtx) {}'), []);
});
test('the catalog module may name KnownItems', () =>
  assert.deepEqual(issues('src/domain/catalog/a.ts', 'function f(known: KnownItems) {}'), []));
```

- [ ] **Step 2: Run and see it fail** — `node --import tsx --test tests/architecture/studio-context-rule.test.ts`: cannot find module.
- [ ] **Step 3: Implement `studioContextIssues`**, walking parameters as `catalogStateIssues` walks declarations.
- [ ] **Step 4: Run and see it pass**; also print the count over `src/` (expected ≈ 1,069 known-parameter issues) for Task 4 to drive to zero.
- [ ] **Step 5: Commit** `git commit -m "Architecture: the studio context rule, tested, not yet enforced"`

### Task 3: The codemod (kept in the scratchpad, not committed)

**Files:**
- Create: `/private/tmp/claude-501/s/996526139380/scratchpad/tools/studio-codemod.mjs`
- Create: `/private/tmp/claude-501/s/996526139380/scratchpad/tools/studio-codemod.test.mjs` (fixture project of three files)

**Interfaces:**
- Produces: `node studio-codemod.mjs --project <tsconfig> [--write] [--only src/domain]` printing `changed N signatures, M calls`, then one line per finding: `short-call`, `spread-call`, `non-call-reference`, `unresolved` with `file:line`.
- Uses a temporary `tsconfig.codemod.tmp.json` extending `tsconfig.editor.json` with `include` `src/**/*`, `tests/**/*`, `scripts/**/*`, `allowJs`, removed afterwards.
- For each function declaration, arrow or method with a parameter named `known`: rename it to `studioCtx`, move it to index 0, retype `KnownItems`/`CatalogPort` as `StudioContext` (TS and JSDoc), and for every reference from `languageService.findReferences` that is a call, move the argument at the old index to index 0.

- [ ] **Step 1: Write the failing fixture test**: `f(a, known)` called as `f(x, k)` from a `.js` and a `.ts` file becomes `f(studioCtx, a)` / `f(k, x)`; `g(a, known, opt = 1)` called `g(x, k, 2)` becomes `g(k, x, 2)`; `ids.map(h)` where `h(id, known)` is reported `non-call-reference`; `f(x)` is reported `short-call`; `f(...args)` is reported `spread-call`.
- [ ] **Step 2: Run and see it fail** — `node --test /private/tmp/claude-501/s/996526139380/scratchpad/tools/studio-codemod.test.mjs`.
- [ ] **Step 3: Implement**; apply all edits per file from the end backwards so positions stay valid.
- [ ] **Step 4: Run and see it pass.**
- [ ] **Step 5: Dry run on the repo**: `node …/studio-codemod.mjs --project tsconfig.codemod.tmp.json` — save the findings to `scratchpad/codemod-findings.txt`. No commit (the tool stays out of the repo).

### Task 4: Domain signatures: rename and reorder (mechanical commit)

**Files:** every `src/domain` file with a `known` parameter and every caller in `src`, `tests`, `scripts` (the codemod writes them).

**Interfaces:**
- Consumes: Task 1 `StudioContext`; Task 3 codemod.
- Produces: every domain function takes `studioCtx: StudioContext` first. Factories too: `createWardrobeGeometry(studioCtx, getDesign, getBudget = () => 900, options = {})`, `createCabinetGeometry(studioCtx, getCabinets, getObstacles = () => [])`, `createKitchenDesign(studioCtx, kind, preset?)`, `evaluate(studioCtx, model, packs = RULE_PACKS)`, piece constructors `new X(studioCtx, data)`.

- [ ] **Step 1: Run the codemod with `--write --only src/domain`.**
- [ ] **Step 2: Resolve every finding in `codemod-findings.txt` by hand** (each `non-call-reference` becomes an arrow passing `studioCtx`; each `short-call` gets the caller's own context).
- [ ] **Step 3: Verify** — `npx tsc --noEmit`, `npm run typecheck:editor`, `npm run check:architecture` (line lengths), `npm test`, `npm run check:fit`. Expected: all pass, golden tests unchanged, fit `0 defects` with the same counts as before (1,345 pieces, 1,943 cases).
- [ ] **Step 4: Commit** `git commit -m "Domain: the studio context comes first (rename and reorder only)"`

### Task 5: Seams in application, infrastructure and app

**Files:** `src/application/**`, `src/infrastructure/**`, `src/app/**` with a `studioCtx` (formerly `known`) parameter on a non-factory.

**Interfaces:**
- Consumes: Task 4 domain signatures.
- Produces: commands and services read `studioCtx` from the ports their `create*` receives (`createSceneCommands(getScene, { studioCtx, report })`, the codec's `createProjectCodec({ studioCtx })`, the spec builder's options). The `catalog: CatalogPort` port field becomes `studioCtx`.

- [ ] **Step 1: Enforce the rule for these layers only**: run `studioContextIssues` over `src/application`, `src/infrastructure`, `src/app`; save the list.
- [ ] **Step 2: Convert each listed function** to read the context from its factory's ports; remove the parameter and the argument at its callers.
- [ ] **Step 3: Verify** — the step-1 list is empty; `npx tsc --noEmit`; `npm test` (goldens unchanged).
- [ ] **Step 4: Commit** `git commit -m "Commands, codec and spec builder take the studio context once, when created"`

### Task 6: Seams in presentation; JavaScript factories fail at once

**Files:** `src/presentation/**` (factories' `.ports.d.ts` gain `studioCtx: StudioContext`; `known` port fields renamed); every `.js` `create*` factory taking it.

**Interfaces:**
- Consumes: Task 5 commands.
- Produces: every presentation factory takes `studioCtx` in its parameter object and calls `requireStudioCtx(studioCtx, '<factory name>')` on its first line; inner helpers read it from the closure.

- [ ] **Step 1: Write the failing test** in `tests/architecture/studio-context.test.ts`:

```ts
test('every factory that takes the studio context refuses to start without it', () => {
  for (const [name, create] of STUDIO_FACTORIES) assert.throws(() => create({}), new RegExp(`${name} needs the studio context`));
});
```

`STUDIO_FACTORIES` is gathered from the guard: every `create*` whose parameter object destructures `studioCtx` (scan `src/presentation`, import each).

- [ ] **Step 2: Run and see it fail.**
- [ ] **Step 3: Convert presentation** as Task 5 did; add `requireStudioCtx` to each factory (`createWardrobeGeometry` and `createCabinetGeometry` replace their own throws with it).
- [ ] **Step 4: Verify** — the test passes; the guard over `src/presentation` is empty; `npm run typecheck:editor`; `npm test`.
- [ ] **Step 5: Commit** `git commit -m "Editor: every factory takes the studio context once and refuses to start without it"`

### Task 7: Remove the old names, enforce the rule, scripts and docs

**Files:**
- Delete: `src/domain/catalog/catalog-port.ts` (callers import `studio-context`); `.items` and `@deprecated` members
- Modify: `tests/helpers/platform-catalog.{ts,cjs}` (only `PLATFORM_SOURCE`, `PLATFORM_CATALOG`, `PLATFORM_STUDIO`, `pageCatalogOf`); `PageCatalog.port` → `PageCatalog.studioCtx`
- Modify: `scripts/check-boundaries.mjs` (run `studioContextIssues` beside `catalogStateIssues`)
- Modify: `scripts/lib/platform-mount.mjs` (`specOffer.studioCtx`), every Playwright script's `pageKnown` → `pageStudioCtx`
- Modify: `docs/business-studios.md` (the active catalog section), `CLAUDE.md` rows naming `active-catalog.ts`, `catalogPort`, `install-platform`

- [ ] **Step 1: Wire the guard**; run `npm run check:boundaries` — Expected: FAIL only on what remains.
- [ ] **Step 2: Remove the old names and fix what the guard and `tsc` list.**
- [ ] **Step 3: Scan the untyped callers**: rerun `scratchpad/tools/known-arity.mjs` (updated for `studioCtx` first) over `scripts/` and `tests/` — Expected: no findings other than the known name clashes (`page.evaluate`, `openSpaces`, …).
- [ ] **Step 4: Verify** — `npm run check:boundaries`, `npx tsc --noEmit`, `npm test`.
- [ ] **Step 5: Commit** `git commit -m "Catalog: the port and the bare items are gone; the studio context rule is enforced"`

### Task 8: Full verification

- [ ] **Step 1:** `npm run check` — Expected: every stage passes; 4,968 + new tests; goldens and baseline hashes unchanged.
- [ ] **Step 2:** Browser checks against the base: Vite on 4173 for the branch and on 4174 for `ec5f098d` in a scratch worktree; run `zsh scratchpad/tools/run-checks.sh` for each — Expected: identical result lines (20 of 21 matched before this plan).
- [ ] **Step 3:** In the running editor, add a wardrobe, a kitchen unit and a storage piece, open Make on each, open/close the doors; screenshot each.
- [ ] **Step 4:** Report the before/after counts (`known` parameters 1,069 → 0; `studioCtx` parameters outside the domain → factories only) and anything not verified. Remove the scratch worktree.
