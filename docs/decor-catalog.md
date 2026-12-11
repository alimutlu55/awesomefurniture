# Board SKU catalog

`src/domain/materials/decor-catalog.ts` is the shared source for the picker, Three.js materials,
Gemini prompt, and Material & Hardware Schedule. It contains 12 board decor/structure combinations
and a separate 38mm H1318 ST10 laminate worktop stock item. PM and ST9 are distinct IDs.
`ConfiguredMaterialsState` stores carcass/front IDs, linked selection, pulls, internal metal finish,
and an optional worktop ID. Only catalog IDs and compatible target zones pass persistence and API validation.

New editor cabinets store explicit material IDs. Documents without materials retain their original
geometry and resolve legacy Oak/White/Walnut/Graphite/Sage to a documented manufacturer decor.
The old `fin`/`finish` fields remain for version-1 document/pricing compatibility; once `materials`
exists it owns the appearance. Per-fitting legacy finish overrides also resolve through the catalog.
Changing a SKU is a normal undoable command and triggers the existing render/autosave workflow.

## Families: `category` and `family`

A decor's `category` (`DecorCategory`) is the platform family it is made as: `CATEGORY_PHYSICS` gives each its look, and
the zones a new decor takes, glass doors and the browser's type filters (`material-browser.ts`) read it. The eight
families are the platform items of the `material-families` collection (B82), named by `MATERIAL_FAMILIES`. A business's
own family is based on one of them; a material it enters in that family keeps the base family as its `category` and the
own family's id as `family`, so every behaviour reads it as the base family. A front style is made in a material when it
names either (`madeIn`). Mirror against glass is `isMirror` (how the decor is made), never its name. See
[business-studios.md](business-studios.md#own-finishes-and-material-families).

## The wider collection

`src/domain/materials/decor-collection.ts` adds 118 Egger decors (woodgrains across ST9 to ST40 Feelwood, unicolors
in ST9, ST7 and PerfectSense Matt (PM), stones, textiles and brushed metals) and 25 Kronospan Kronodesign decors
(Standard and Contempo woodgrains, Tessea textiles, Bureau Structure colours). Each code, structure and name was checked
on 2026-11-29 against the decor's own page on egger.com or kronospan.com; codes whose pages no longer exist were left
out rather than guessed. Every row is `[code, structure, name, hex]`, where `hex` is the mean sRGB of the official scan.
Structures carry the manufacturer's own name and a roughness (`STRUCTURES`). PM rows are lacquered MDF and only they say
anti-fingerprint. Stones and metals are fronts only, as in the library; stones also become 38 mm worktops and 12 mm
backsplashes through `decor-catalog.ts`. The scans and their source URLs are in `public/textures/decors/README.md`.
Woods filter into light or dark by the scan's luminance (`material-browser.ts`); search finds brand, code and structure
(`egger st10`, `H1145`, `kronospan`). `tests/architecture/decor-collection.test.ts` checks every scan exists and is listed.

Not covered: Swiss Krono, Pfleiderer, Fenix and Cleaf beyond what was already in the library, Egger's TM (PerfectSense
Matt Omnipore) variants, and physical repeat sizes of Egger scans other than the 2311 × 1300 mm full-board images.

## Sources and stock specification

Manufacturer decor names and surface structures were checked on 2026-10-22:

- [Egger H1318 ST10 Natural Wild Oak](https://www.egger.com/en/furniture-interior-design/decors/H1318_10?country=GB)
- [Egger H3170 ST12 Natural Kendal Oak](https://www.egger.com/en/furniture-interior-design/decors/H3170_12?country=GB)
- [Egger H3734 ST9 Natural Dijon Walnut](https://www.egger.com/en/furniture-interior-design/decors/H3734_9?country=GB)
- [Egger U702 PM Cashmere Grey](https://www.egger.com/en/furniture-interior-design/decors/U702_PM?country=GB)
- [Egger decorative product/texture overview](https://www.egger.com/get_download/2af31a26-55b3-45c6-9a0e-27d963dcabdd/Product_Decors_and_Services_Brochure_2024.pdf)
- [Egger U638 ST9 Sage Green](https://www.egger.com/en/furniture-interior-design/decors/U638_9?country=GB)
- [Kronospan Cashmere, BS Bureau Structure](https://www.kronospan.com/en_US/decors/view/kronodesign/color/K5981/) (current regional page prefixes the code K5981; the catalog uses the 5981 trade designation).
- [Swiss Krono D3025 OW Sonoma Oak, 18mm sample](https://sklep.swisskrono.pl/produkt/d3025-ow-dab-sonoma-probka-plyty-laminowanej/)

The 18mm boards, 38mm laminate worktop and edge treatments are this configurator's chosen stock
specification, rather than a claim that every manufacturer supplies every thickness in every region.
Each stock thickness is its own `BoardDecorSKU` item (preserving derived IDs such as `-worktop-38`, `-backing-6`,
`-backsplash-12` and `-compact-12`). `stocksOf(items, id, zone?)` (`src/domain/materials/material-stocks.ts`) groups
all stocks of the same board by `manufacturer`, `code` and `surfaceStructure`, sorted by `thicknessMm`. Alongside the
display string `edgeBandingSpec`, every item carries structured `edgeBand: { thicknessMm, matching }` set at the source
where the item is defined (concealed, postformed, polished-glass and exposed-core edges have `thicknessMm: 0`), ready
for B29's edge-banding deductions.
PM denotes the lacquered PerfectSense product, not ST9 melamine with an anti-fingerprint coating.
Back panels remain the separately dimensioned 6mm backing in the cutting list. Untouched legacy
wardrobe doors remain 16mm; selecting materials makes solid doors 18mm. Unselected legacy worktops
remain 40mm. Selecting the 38mm worktop updates run geometry, appliance level, dimensions and cuts.
Different worktop selections split continuous runs. Glass doors retain their separate construction.

## Appearance and swatches

Base colors are sampled from the official manufacturer images stored in `public/textures/decors/`;
roughness remains an approximation rather than a measured BRDF. The three Egger woodgrains use actual
1024×576 full-board scans, approximately 2311×1300mm with grain along the image's horizontal axis.
Swiss Krono D3025 uses its own manufacturer grain image, whose grain axis is vertical. Its 60cm preview
tile width is an estimate because the source does not state physical repeat dimensions. Board UVs
account for each image's grain axis, upright panels and horizontal shelves/worktops. Unicolors use
manufacturer-sampled solid colors and matching thumbnail images. Source URLs are in the asset README.
Sample boundaries use mirrored wrapping to avoid abrupt cut lines on larger panels. Swiss Krono's
full-repeat asset server was unavailable during verification; its store sample remains the source.

Catalog boards retain PBR shading and shadows but bypass the room's photographic exposure/filmic tone
mapping. Diffuse illumination supplies neutral shape shading capped at the source albedo, and specular
highlights are bounded to prevent matte black becoming grey or woodgrain becoming pale. Room and
hardware lighting keep their existing photographic rendering. Carcass backs and plinths share the same
board reflectance; artificial per-part color multipliers have been removed.

The Finish panel (More › Finish, `presentation/editor/material-panel.ts`) holds the piece's boards only: Fronts, Inside
(the carcass; drawer interiors and back panels follow it unless set under More), and Worktop on units that sit under one
(base units, fillers, end panels; a tall or wall unit has none). Each tile shows that part's finish and its name. Below
it, large real samples (the scan, code with structure, and name) are grouped by type (White & grey, Light wood, Dark
wood, Colours, Stone, Textile...; every family of `material-browser.ts`) in a grid of three, six per type until its count
opens the rest. The magnifier opens one search across every family in the title row, in the title's place, with Cancel to close it (a
second tap never closes it). Inside starts with "Same as fronts" (the fronts' decor, when a carcass
can take it); Worktop ends with the backsplash. A choice changes that part only (`setOwnDecor` unlinks fronts from the
carcass). More holds the designer palettes, drawer interiors and back panels.

Doors & handles (More › Doors & handles, `presentation/editor/handles-panel.ts`, mounted by `bindings/cabinet.js`) holds
the rest: the door choice for pieces whose doors are whole fronts, the door style, the handle as pictures (push to open
among them), its colour as round swatches, its size, the side the doors hang, and the metal of the fittings inside. The
leaf toolbar's Handle opens it. 

A finish chosen in either panel goes on the selected piece only. Each panel's title row (its name, search, and with two or more
pieces Select) stays at the top while the samples scroll under it. Select sits beside
search (`piece-picker.ts`): it closes the panel, and a frosted bar takes the toolbar's place at the bottom: ×, the finish,
how many are selected, and Apply. The selected piece is picked from the start; a tap on another piece picks it (a small
tick on its middle, from its visible boards, kept at the edge of the view when the piece is partly out of
it) or lets it go, and the measurements give way meanwhile. Apply gives
the picked pieces the finish in one undo step (`paintSomePieces`); × or Escape leaves without painting. Edge-banding specifications remain in the
manufacturing schedule and locked prompt.
Textures share decoded images, have independent GPU ownership, and retain sampled fallbacks on load failure.

The image preparation step attaches available curated swatches after the three geometry references.
Each is deduplicated by SKU and labeled with its precise cabinet/module and target zones; the final
text instruction remains last. Missing assets leave textual descriptors intact. No arbitrary remote
URL from a request is fetched. The server validates swatch IDs against selected, textured catalog entries.
API consumers can omit `decorSwatches` for text-only material guidance.

The final Gemini text contains `serializeDecorPromptManifest` for each cabinet, exact SKU and structure,
board thickness, grain, edging and tactile descriptors. Handleless mode explicitly says zero visible
handles and 2mm shadow gaps. `LOG_LEVEL=debug` retains the existing full outgoing-body logging,
including this text and optional swatches, without API-key headers. Normal logs do not dump image data.

## Manufacturing and verification

The shared technical drawing model includes a paginated Material & Hardware Schedule. The viewer and
PDF use this same model. Cutting rows distinguish carcass, front and door SKUs, with actual cut thickness;
hardware rows replace pulls with push-to-open mechanisms in handleless mode. Hinge/runner drilling and
load ratings remain supplier-confirmed items.

`tests/architecture/decor-catalog.test.ts` covers linked/contrasting commands, validated persistence,
PBR colors/roughness, absent handles, the actual outgoing Gemini body/debug log, swatch scope/order,
manufacturing codes and worktop thickness. Provider calls are mocked; no paid render is required by tests.

Run `npm run check` for the full automated checks. With Vite running on port 5177, `npm run check:decors`
also checks the three-column picker at desktop/375px widths, undo/redo, real WebGL capture and attached swatches.
`verify-decor-colors.mjs` compares all 13 lit variants with the manufacturer swatches at three exposures,
requiring at most four sRGB levels of difference per channel on the lit reference face. It also checks
every fallback against the average source image color. Screenshots and pixel measurements are saved together.
Use `DECOR_TEST_URL` to select another development server and `DECOR_TEST_OUTPUT` for screenshots.
