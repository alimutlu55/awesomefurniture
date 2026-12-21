# Studio context object — design

Approved 2026-12-21 (option 2 of the brainstorm: one context, bound at the seams).

## Intent

The catalog now comes from the profile with no global (branch `feature/catalog-from-profile`), but it is handed over as a
bare `known: KnownItems` threaded by hand: 1,069 parameters (domain 771, application 95, presentation 150,
infrastructure 40, app 13) and about 2,400 forwarding calls, in inconsistent positions, with JavaScript letting a missing
argument through. Replace it with one studio context object, in one position, bound once at every seam, failing at once
when it is missing.

## Goals

- One type, `StudioContext`, is what a business's profile resolves to for code that reads it: the items (`has`, `get`,
  `all`, `offered`), the limits, the stamp, the methods and the source. It replaces `CatalogPort` and, outside the catalog
  module, `KnownItems`.
- One name: the parameter and port field are `studioCtx`. (`Studio` and `studio` already mean the room: 260 parameters.)
- One position: a domain function that needs it takes `studioCtx` as its **first** parameter. A contract's callback (a
  registry entry's `saved`, a rule pack's `evaluate`) takes it after what every implementation reads, so an implementation
  that does not need it leaves it out (amended after review: 97 implementations took it first only to ignore it).
- Bound at the seams: outside `src/domain`, only factories (`create*`), class constructors and entry composition
  (`src/app`) receive it; every other function reads it from the factory's ports. Domain factories and classes (geometry,
  pieces) take it first, at construction.
- Fails at once: every JavaScript factory that takes it calls `requireStudioCtx(studioCtx, 'createX')`, which throws.
- Guarded: the architecture check refuses a parameter named `known` or typed `KnownItems`/`CatalogPort` outside
  `src/domain/catalog`, a `studioCtx` that is not first in a domain function, and a `studioCtx` parameter outside a
  factory, constructor or `src/app` in the other layers.

## Non-goals

- No behaviour change. Golden tests, recorded hashes and `check:fit` output stay identical.
- The design stays plain data: no context carried on the design (it is saved, snapshotted for undo and posted to workers).
- Workers still receive the catalog **source** and build their own context; a context is never posted.
- No dependency-injection library.

## Anti-goals

- A second way to reach the catalog (a default, a fallback to the platform, a module-level context).
- Argument-order bugs in untyped callers: call sites are rewritten by symbol (TypeScript language service), never by text.

## Approaches considered

1. One context, one position (rename and reorder only): consistent, but every middle layer still forwards it.
2. **One context, bound at the seams (chosen):** the same, plus application, presentation and infrastructure read it from
   their factory ports, so forwarding stops outside the domain. Most work, biggest reduction.
3. Context carried on the design: fewest parameters, but breaks plain-data designs, undo snapshots and worker messages.

## Constraints

Project rules apply: renames and reorders in their own commits, separate from the seam restructuring; files ≤ 400 lines,
lines ≤ 240 characters; the architecture ratchet never grows; `npm run check` green before the branch leaves.

## Left to the builder

Which presentation and application helpers become methods of their factory versus read `ports.studioCtx` directly; the
order in which seams are converted.
