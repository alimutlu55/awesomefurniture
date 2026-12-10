# B71 handoff: an own item's values are fixed under its id

## Context

A saved design keeps only the ids of the items it uses (a material, a handle, a hinge); their numbers (a material's
thickness, a hinge's cup) are read from the catalog each time the design opens. So a business that publishes a new
profile version with an own material at 22 mm instead of 19 mm under the same id silently changes every saved design
that uses it (D3). `checkRetirement`, the check a new profile version must pass, only checks that ids stay offered or
retired. This task makes it also refuse an item whose values changed under an id the previous version had: new values
take a new id, and the old one is retired.

Read first, in this order:
1. `CLAUDE.md` ("Guards that must stay green").
2. `docs/multi-tenant-tasks.md`: decision D3, rules 1–15, the B71 and B72 sections.
3. `docs/business-studios.md` and `docs/adding-a-collection.md` (own items, retiring).
4. `src/domain/catalog/retirement.ts`, `src/domain/catalog/resolve-collection.ts` (`known`, `offered`, `retired`,
   `get`), `tests/architecture/catalog-codec.test.ts:320–378`.

## Branch

- Branch: `claude/biz-B71-own-item-values`, made from `origin/feature/business-studios`. The PR targets
  `feature/business-studios`.
- Base check before you start: `git merge-base --is-ancestor 987bbe18 HEAD` succeeds (`987bbe18` is "B68 runs after B67").
- B67 (the spec takes a business's own items) runs beside this task; it touches `known-items.ts`, `front-styles.ts`,
  the spec codec and the agent API, none of this task's files. When the orchestrator tells you the base moved, merge
  `origin/feature/business-studios` (never rebase) and post `Merged base <SHA>`.

## What must not change

- What a catalog resolves to, and every design: this is a check run between two profile versions, nothing reads it at
  design time.
- The existing retirement rules and their messages (an item offered or retired before must stay offered or retired).
- Renaming through a collection's `labels` (B24): a label lives on the entry, not the item, so it stays allowed.

## What exists today (verified by the orchestrator at `987bbe18`)

- `checkRetirement(previous, next)` (`retirement.ts:16–49`) walks each collection of `previous`; for every entry in
  `prev.offered` (24–33) and `prev.retired` (35–44) it refuses the id when `next` neither offers nor retires it, with
  `path: collections.<key>`, `collection`, `id`. It never compares an item's values.
- It has no caller in `src/` yet (B41's publishing will call it); `catalog-codec.test.ts:353, 370, 373` tests it with
  `resolveCatalog` on two inline profiles.
- A resolved collection's entries are `{ id, label, picture?, layer, item }` (`collection-registry.ts:82–88`); `label`
  is the renamable name, `item` the values. `curr.get(id)` gives the entry in `next`.
- Own ids are prefixed in the resolved catalog (`oak` → `b:joinery:oak`), as the existing test shows.

## Decisions

1. **Values are the item.** An entry's `item` in `previous` and in `next` must be equal, compared as data
   (a key-order-independent deep comparison: write one small `sameValues(a, b)` in `retirement.ts`, or reuse a deep-equal
   helper if `src/domain` already has one: `grep -rn "deepEqual\|sameJson\|stableStringify" src/domain`). `label` and
   `picture` on the entry are not compared (renaming and pictures may change; they do not change what is built).
2. **Which entries**: every entry `previous` knew that `next` still knows (offered or retired), in every collection.
   Platform and supplier items resolve from the same code on both sides, so in practice only own items can differ; the
   rule does not need to name layers.
3. **The problem**: `{ path: 'collections.<key>.own', collection: key, id, message: '"<id>" in <key> changed under the
   same id: give the new values a new id and retire this one' }`. One problem per changed item.
4. **Docs**: `docs/business-studios.md` and `docs/adding-a-collection.md` say that an own item's values are fixed under
   its id once published, and how to change one (new id, retire the old).

## Work, in ordered commits

1. **`checkRetirement` compares values** (decisions 1–3), with tests in `catalog-codec.test.ts` beside the existing
   retirement test.
2. **Docs** (decision 4).

## Acceptance criteria

- [ ] v1 has own material `oak` at its default thickness; v2 the same with `thicknessMm` changed: `checkRetirement(v1,
      v2)` returns one problem, `collection: 'materials'`, `id: 'b:joinery:oak'`, `path: 'collections.materials.own'`.
- [ ] v2 that keeps `oak` as it was, retires it, and adds `oak-22` with the new thickness: no problem.
- [ ] v2 that only renames a renamable item through `labels` (a furniture category, as B24's tests do): no problem.
- [ ] The same check over the joinery fixture against itself returns no problem (`resolveCatalog` of
      `tests/fixtures/businesses/joinery.json` twice).
- [ ] An own hinge whose `cupDepthMm` changes is refused the same way (the rule is not about materials only).
- [ ] The existing retirement assertions pass unchanged.
- [ ] `npm run typecheck`, `npm run check:architecture`, `npm run check:boundaries` pass.

## Tests to run

`node --import tsx --test tests/architecture/catalog-codec.test.ts`, the checks above.

## What to report in the PR

- `Worker session: <your session id>` on its own line.
- Each criterion with the test that proves it and its output.
- Differences from the handoff with reasons; what was not verified.
