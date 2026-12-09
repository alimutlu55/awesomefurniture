// Flügger's colours as flugger.dk lists them (https://www.flugger.dk/farver/?group=G): each listing carries every colour's
// code, name and hex ("initialColors"). Pages add up (page=N shows the first N+1 pages), and a listing stops at 1000,
// so NCS is read one blackness at a time (search=S05, S10 …).   node scripts/paints/harvest-flugger.cjs <out folder>
const { writeFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const out = process.argv[2];
const get = url => execFileSync('curl', ['-sS', '-L', '--max-time', '60', '-A', 'Mozilla/5.0', url], { maxBuffer: 1 << 28 }).toString();
function listing(query) {
  for (let page = 4; ; page *= 2) {
    const html = get(`https://www.flugger.dk/farver/?${query}&page=${page}`).replace(/\\"/g, '"');
    const start = html.indexOf('"initialColors":') + 16;
    let depth = 0, end = start;
    for (; end < html.length; end++) { if (html[end] === '[') depth++; else if (html[end] === ']' && !--depth) break; }
    const more = /"initialHasMorePages":(true|false)/.exec(html.slice(end, end + 200));
    if (!more || more[1] === 'false' || page > 256) return JSON.parse(html.slice(start, end + 1));
  }
}
const row = (group, c) => ({ group, code: c.colorCode, name: c.colorName, hex: c.colorHex, href: `https://www.flugger.dk${c.href}` });
// Flügger 32, Flügger 80, Interior Colors 2022, Arne Aksel, Historical.
for (const group of [419, 376, 132, 383, 6]) {
  const rows = listing(`group=${group}`).map(c => row(group, c));
  writeFileSync(`${out}/flugger-group-${group}.json`, JSON.stringify(rows, null, 1)); console.log('Flügger group', group, rows.length);
}
const ncs = new Map();
for (let n = 0; n < 100; n++) {
  const prefix = `S${String(n).padStart(2, '0')}`;
  for (const c of listing(`group=3&search=${prefix}`)) if (c.colorCode.startsWith(prefix)) ncs.set(c.colorCode, row(3, c));
}
writeFileSync(`${out}/flugger-group-3-full.json`, JSON.stringify([...ncs.values()], null, 1)); console.log('Flügger NCS', ncs.size);
