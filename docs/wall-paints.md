# Wall paints

Walls take real paint colours from five makers: Flügger, Jotun, Tikkurila, Farrow & Ball and Dulux, about 7,000 colours
with each maker's own code, name and hex. Where they come from, how many and what is left out:
[scripts/paints/README.md](../scripts/paints/README.md).

## The catalogue (domain)

`src/domain/studio/paints/`:

- `data/<brand>.json`: one file per maker, rows of `[code, name, hex, cards]`. Built by `scripts/paints/build-paint-data.cjs`;
  never edited by hand.
- `paint-catalogue.ts`: `PAINT_BRANDS`, `loadPaints()` (the files load the first time wall paint opens, so the editor's
  first load stays as it was), ids (`brand:code`, `PAINT_ID`), labels (`paintLabel`: "Flügger FL0801" over "Clay 01";
  NCS and other code-only colours show the code), `searchPaints` (each word within one field, without accents or spacing:
  `flugger s1002y50r`, `no.229`, `clay 01`) and Popular (`POPULAR_PAINTS`, `popularPaints`, each with its source).
- `paint-family.ts`: the family a colour is browsed under (Whites, Beige & greige, Greys, Greens, Blues, Yellows,
  Terracotta & browns, Pinks & reds, Purples, Deep & dark), from its OKLab lightness, chroma and hue, so every maker sorts
  the same way.

A wall stores its colour as before and, for a maker's paint, its id (`StudioWall.paint`). `paintWalls` sets both
together; a plain colour on its own clears the id; sheen keeps it. Validation, the project codec and the image request
accept it, and the design summary names it ("Flügger S1002-Y50R #e3ded7, matte"). Rooms painted before keep their colour
and show the name of the plain colour it was (`WALL_PAINTS`).

## The panel (presentation)

Paint / Finish on a wall opens `studio-paint-panel.ts`, built from the furniture Finish panel's parts (`decor-picker.css`):

- The title row (Paint, search, Cancel) stays at the top while samples scroll under it. Search finds a maker by name
  ("jotun", "farrow ball") as well as a code or a colour's name: there is no row of brand chips.
- One tile, in Fronts and Inside's place: the selected wall's paint as it is, with its sheen ("This wall · Satin"). A tap
  on a sample paints that wall. While searching, the tile gives its place to the results.
- Rows of large samples, three a line: Popular, then each family. A closed row shows six; its count opens it a page of
  60 at a time (Show more). A tap paints at once, one undo step.
- More, last as in Finish: the sheen (Matte, Eggshell, Satin) and All walls › Use on every wall, which gives every wall
  this wall's colour and sheen in one undo step.

On a phone the drawer opens to the full height of the editor, as Finish does (`decor-picker.css`).

Opening a row replaces that row only (`replaceRow`, in both panels), and `keepRowInPlace` (`panel-rows.ts`) holds its
title where it was. Cards are drawn only near the screen (`content-visibility` on `.mp-card`); rebuilding every row let
the rows above fall back to their placeholder height, and on an iPhone, with no scroll anchoring to hide it, the panel
jumped. `check-mobile-sheets.cjs` checks this with anchoring off and a placeholder unlike the real height.

## Checks

- `tests/paint-catalogue.test.cjs`: the files, ids, colours asked for with their makers' values, families, search, Popular,
  storing, validating and saving a paint.
- `tests/wall-paint.test.cjs`: painting one wall or all, undo, geometry untouched, the renderer.
- `scripts/check-studio-paint.mjs` (in `npm run check:mobile`): the panel at 1440 px and 375 px behind overlapping furniture.

## Known limits

- Hex values are the makers' screen values; a wall in the 3D view is lit, and real paint varies with light and sheen.
- Popular holds only colours a source names: Flügger 32, two NCS whites the owner named, and Tikkurila's most popular list.
  Jotun, Farrow & Ball and Dulux publish no such list that was found.
- Dulux: only the 117 colours its colour page lists. Dulux's own ids are internal, so its colours go by name.
