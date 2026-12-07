# Business studios

FurniDraw will serve many woodwork businesses from one app. A **business profile** is the configuration one business
enters: its construction numbers, the materials and accessories it offers, the ways of building it allows, and its
name, logo and colour. Everything that differs between businesses is configuration, never code written for one
business. The full plan is [multi-tenant-tasks.md](multi-tenant-tasks.md); the background is
[multi-tenant-investigation.md](multi-tenant-investigation.md).

## The four frameworks

Each is a registry in code, saved in the profile and edited by a generated admin. Only the parameter registry is built so far.

| What differs between businesses | Framework | Built |
|---|---|---|
| A number: board, back, front and shelf thickness, plinth or leg height, setbacks, reveals, rail drop, worktop thickness, unit sizes, size limits | **Parameter registry** (`src/domain/construction/`, [adding-a-parameter.md](adding-a-parameter.md)) | B01 (the ten kitchen settings and the two board stocks; more in B08–B17) |
| A library: materials, finishes, hardware, handles, interior fittings, unit types, presets, furniture kinds | **Collection registry** | Not yet (B02) |
| A way of building: joint method, back fixing, base, edge banding, drawer system, carcass layout | **Method registry** | Not yet (B26–B31) |
| Who the studio is: name, logo, accent colour | **Profile `studio` section** | Not yet (B03, B36) |
