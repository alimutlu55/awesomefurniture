# Adding an accessory for a business

A woodwork business can add its own hinges and handles to its studio catalog directly in its business profile
(`collections.hinges.own` and `collections.handles.own`), with no code change and no deploy. Each product is
described by its datasheet numbers, checked against the platform entry's engineering rules, and used everywhere
in the app: Doors & handles, Make, technical drawings, hardware lists, and board-thickness limits.

## New numbers vs. a new mechanism (D7)

- **Own variant (configuration, no code):** Use `collections.<key>.own` when the product works like an existing
  platform mechanism and only differs in its identity and datasheet numbers — for example, a concealed cup hinge
  with a 40 mm cup and 16–22 mm door limits, or an oak bar handle offered in 128 mm and 160 mm centres.
- **New platform entry (code, written once):** Add a `HardwareEntry` in `src/domain/hardware/` (see
  [adding-hardware.md](adding-hardware.md)) when the product introduces a new mechanism, new drilling geometry,
  new motion, or a new assembly stage (for example, a pivot hinge, a pocket door track, or a new lift stay).
  Once added to the platform, every business can offer it or add its own variants of it.

## Shared identity fields (`OWN_PRODUCT_FIELDS`)

Every own hardware product starts with:

| Field | Kind | Notes |
|---|---|---|
| `id` | `code` (max 40) | Local id, namespaced automatically to `b:<business>:<id>`. |
| `name` | `text` (max 60) | Display name shown in panels, Make, drawings and hardware lists. |
| `code` | `code` (max 40) | Maker or workshop SKU (printed beside the name, e.g. `Atelier 110° · ADB-H110`). |
| `supplier` | `text` (max 60) | Supplier or manufacturer name. |
| `picture` | `asset` (optional) | `asset:<relative/path>` resolved against the catalog source's `assets` prefix. |

## Own hinges (`collections.hinges.own`)

| Field | Kind | Rules |
|---|---|---|
| `role` | `choice` | One of `HINGE_ENTRY.variants` (`standard`, `wide`, `widest`, `zero`, `thick`, `glass`, `corner`). Determines which rule slot accepts the hinge. |
| `angleDeg` | `number` (`deg`) | 85–175°, step 1. |
| `loadKg` | `number` (`kg`) | 1–20 kg, step 0.5. |
| `softClose` | `choice` | `yes` or `no`. |
| `cupDiameterMm` | `number` (`mm`, optional) | 26–40 mm for non-glass roles; must be omitted for `glass`. |
| `cupDepthMm` | `number` (`mm`, optional) | Must leave at least 3 mm of board behind the cup (`cupDepthMm <= boardMinMm - 3`); omitted for `glass`. |
| `cupRimMm` | `number` (`mm`, optional) | Boring distance from door edge to cup rim: 3–7 mm; cup centre is `cupDiameterMm / 2 + cupRimMm`. Omitted for `glass`. |
| `boardMinMm` | `number` (`mm`) | Minimum door thickness, within 16–28 mm and `<= boardMaxMm`. |
| `boardMaxMm` | `number` (`mm`) | Maximum door thickness, within 16–28 mm and `>= boardMinMm`. |

### Hinge rule slots

Every hinge rule (`HINGE_RULES`: `corner`, `glass`, `pull-outs`, `by-a-wall`, `doors`) has a slot accepting hinges
with the matching `role`. A business that narrows `allow` must keep the platform hinge (or offer and default its own
hinge) for every role that applies; leaving a rule slot with no offered hinge fails `resolveCatalog` naming the slot.

## Own handles (`collections.handles.own`)

| Field | Kind | Rules |
|---|---|---|
| `role` | `choice` | One of `HANDLE_ENTRY.variants` (`bar`, `knob`, `edge`, `recessed`, `profile`, `full`). Supplies fixing style, edge/face placement, full-span flag and fallback card art. |
| `sizes` | `choice` (multiple, optional) | Subset of the role's platform centre-to-centre sizes (`96`, `128`, `160`, `192`, `320` mm; `recessed` allows `96`–`192`). Must be omitted for roles without centre sizes (`knob`, `profile`, `full`), and non-empty for roles that have them. |
| `projectionMm` | `number` (`mm`) | 0–60 mm, step 1. Flush roles (`recessed`, `profile`) must have `0`. |
