// The colours Dulux UK's colour page lists (dulux.co.uk/en/colour-details?showAllColors=true): each tile's Dulux id,
// name and hex. Dulux's full range is behind a search this does not use.   node scripts/paints/harvest-dulux.cjs <out folder>
const { writeFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const url = 'https://www.dulux.co.uk/en/colour-details?showAllColors=true';
const html = execFileSync('curl', ['-sS', '-L', '--compressed', '--max-time', '60', '-A', 'Mozilla/5.0', url], { maxBuffer: 1 << 28 }).toString();
const rows = new Map();
for (const m of html.matchAll(/data-ccid="(\d+)" data-label="([^"]*)" data-hex="(#[0-9A-Fa-f]{6})"/g)) {
  rows.set(m[1], { brand: 'Dulux', code: m[1], name: m[2].replace(/&amp;/g, '&').replace(/&#39;/g, '’'), hex: m[3].toLowerCase(), href: url });
}
writeFileSync(`${process.argv[2]}/dulux-uk.json`, JSON.stringify([...rows.values()], null, 1));
console.log('Dulux', rows.size);
