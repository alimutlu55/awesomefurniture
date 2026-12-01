# Wall paint colours: where they come from

`src/domain/studio/paints/data/<brand>.json` holds each maker's colours as the maker publishes them: its code, its name
and the hex its own site gives for the colour. Nothing is estimated or converted: a colour without a published value is
left out. Read on 2026-12-01.

| Maker | Colours | Read from |
|---|---|---|
| Flügger | 2343: Flügger 32 (32), Flügger 80 (80), Interior Colors 2022 (82), Arne Aksel (10), Historical (101), NCS (2050, interior mixes) | flugger.dk/farver, the listing of each colour card (`initialColors`: code, name, hex) |
| Jotun | 1000 interior colours | jotun.com, the search behind "All interior colours" (Swedish market, Jotun Lady); 26 wood stains and panel lacquers without a hex left out |
| Tikkurila | 3220 Symphony colours | tikkurila.com, each colour's own page ("RGB value 70,93,85 (#465D55)"), found through the sitemap; 210 TVT wood-stain colours left out |
| Farrow & Ball | 301, archive colours included | farrow-ball.com/paint/all-paint-colours, then each colour's page: its number and the swatch of its own colour schemes |
| Dulux | 117 | dulux.co.uk/en/colour-details?showAllColors=true; the full range is behind a search these scripts do not use |

Not covered: Flügger 1350, Flügger 900 and the exterior, facade, floor and furniture-paint cards; Jotun's other markets;
Tikkurila's RAL, wood and exterior colours; the rest of Dulux's range. Popular (`POPULAR_PAINTS` in
`paint-catalogue.ts`) lists where each of its colours comes from.

## Running it again

The harvests read the makers' sites (allow their hosts in the cloud environment first) and write to one folder; the
build turns that folder into the data files and fails on a code listed twice with two values.

```bash
mkdir -p /tmp/paints
node scripts/paints/harvest-flugger.cjs /tmp/paints
node scripts/paints/harvest-jotun.cjs /tmp/paints
bash scripts/paints/harvest-tikkurila.sh /tmp/paints
python3 scripts/paints/harvest-farrow-ball.py /tmp/paints
node scripts/paints/harvest-dulux.cjs /tmp/paints
node scripts/paints/build-paint-data.cjs /tmp/paints
```

`tests/paint-catalogue.test.cjs` checks every file loads, every id and colour is valid, and that each maker still has at
least as many colours as above; a harvest that lost colours fails it.
