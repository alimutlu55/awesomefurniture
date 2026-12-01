// Jotun's interior colours from the search behind jotun.com's "All interior colours" page (Swedish market, where the
// Jotun Lady range is sold), nine a page.   node scripts/paints/harvest-jotun.cjs <out folder>
const { writeFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const out = process.argv[2], base = 'https://www.jotun.com', market = 'se-se';
const get = page => {
  for (let n = 0; ; n++) {
    try {
      return JSON.parse(execFileSync('curl', ['-sS', '--max-time', '60', '-A', 'Mozilla/5.0',
        `${base}/api/v2/search/colour?pageUrl=/${market}/decorative/colours/interior/all-interior-colours&page=${page}`]).toString());
    } catch (error) { if (n >= 4) throw error; execFileSync('sleep', [String(3 * (n + 1))]); }
  }
};
// The search's order is not stable from one page to the next, so one pass misses some colours: passes are repeated,
// keeping every colour seen, until a whole pass finds nothing new.
const all = new Map(), skipped = new Set();
for (let pass = 1; pass <= 8; pass++) {
  const before = all.size + skipped.size;
  for (let page = 1; ; page++) {
    const j = get(page);
    for (const c of j.results) {
      // Wood stains and panel lacquers have no hex: not wall paint.
      if (!c.colourHexCode) { skipped.add(`${c.colourCode} ${c.colourName}`); continue; }
      all.set(c.colourCode, { brand: 'Jotun', code: c.colourCode, name: c.colourName, hex: `#${c.colourHexCode.toLowerCase()}`, tag: c.tag, href: base + c.link });
    }
    if (!j.count || page * 9 >= j.total || page > 200) break;
  }
  console.log(`pass ${pass}: ${all.size} colours, ${skipped.size} without a hex`);
  if (all.size + skipped.size === before) break;
}
writeFileSync(`${out}/jotun-se-se.json`, JSON.stringify([...all.values()], null, 1));
console.log('Jotun', all.size, 'without a hex:', skipped.size);
