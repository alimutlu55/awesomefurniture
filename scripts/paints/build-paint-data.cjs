// Builds src/domain/studio/paints/data/<brand>.json from what the harvest scripts read off each brand's own site
// (scripts/paints/README.md). Every row is [code, name, hex without #, collection keys joined by commas]; nothing is
// estimated: a colour without a published value is left out, and a code listed twice with two values fails the build.
//
//   node scripts/paints/build-paint-data.cjs <harvest folder>
const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');

const dir = process.argv[2];
if (!dir) throw new Error('Give the folder the harvest scripts wrote to.');
const out = join(__dirname, '../../src/domain/studio/paints/data');
const read = file => {
  const path = join(dir, file);
  if (!existsSync(path)) throw new Error(`Missing ${path}: run the harvest for it first.`);
  return file.endsWith('.jsonl') ? readFileSync(path, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : JSON.parse(readFileSync(path, 'utf8'));
};
const hexOf = value => {
  const hex = String(value ?? '').replace('#', '').toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(hex)) throw new Error(`Not a colour: ${value}`);
  return hex;
};
// Names some brands publish in capitals ("GOLDEN BRONZE") read as words.
const words = name => name.toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (_, gap, letter) => gap + letter.toUpperCase());

function write(brand, collections, rows) {
  const byCode = new Map();
  for (const { code, name, hex, collection } of rows) {
    const key = code.trim(), had = byCode.get(key);
    if (!key || /[\s:]/.test(key)) throw new Error(`${brand}: code "${code}" cannot be a paint id`);
    if (had && had.hex !== hex) throw new Error(`${brand} ${key}: listed as #${had.hex} and #${hex}`);
    if (had) { if (collection && !had.collections.includes(collection)) had.collections.push(collection); continue; }
    byCode.set(key, { code: key, name: (name ?? '').trim(), hex, collections: collection ? [collection] : [] });
  }
  const data = { brand, collections, rows: [...byCode.values()].map(r => [r.code, r.name, r.hex, r.collections.join(',')]) };
  writeFileSync(join(out, `${brand}.json`), JSON.stringify(data).replace(/\],\[/g, '],\n['));
  console.log(brand, data.rows.length);
}

// Flügger: its colour listing per colour card (harvest-flugger.cjs), NCS in full.
// In the order a card's colours come first in a row: the current cards, then the older and designer ones, then NCS.
const fluggerCards = [[419, 'f32', 'Flügger 32'], [376, 'f80', 'Flügger 80'], [132, 'i22', 'Interior Colors 2022'],
  [383, 'aa', 'Arne Aksel'], [6, 'hist', 'Historical']];
const flugger = [];
for (const [group, key] of fluggerCards) for (const c of read(`flugger-group-${group}.json`)) {
  // Arne Aksel's colours and Interior's "Off White" are named only: their "code" is the name.
  const named = group === 383 || /\s/.test(c.code);
  flugger.push({ code: named ? c.code.replace(/\s+/g, '-') : c.code, name: named ? c.code : c.name, hex: hexOf(c.hex), collection: key });
}
// Flügger lists a few NCS codes twice more: "S3020-G30Y Interior" / "… Exterior" (a wall takes the interior mix, under
// its plain code) and named ones ("S1005-Y30R Soft Summer"), which give the plain code its name when the colour matches.
const ncs = read('flugger-group-3-full.json').map(c => {
  const [code, ...rest] = c.code.split(/\s+/);
  return { code, suffix: rest.join(' '), name: c.name, hex: hexOf(c.hex) };
});
const plain = new Map(ncs.filter(c => !c.suffix).map(c => [c.code, c]));
for (const c of ncs.filter(c => c.suffix && !['Interior', 'Exterior'].includes(c.suffix))) {
  const twin = plain.get(c.code);
  if (twin && twin.hex !== c.hex) throw new Error(`Flügger ${c.code} ${c.suffix}: #${c.hex}, but ${c.code} is #${twin.hex}`);
  if (twin) { twin.name ||= c.suffix; c.twin = true; }
}
for (const c of ncs) {
  if (c.suffix === 'Exterior' || c.twin) continue;
  if (c.suffix === 'Interior' && plain.has(c.code)) throw new Error(`Flügger ${c.code}: listed plain and as Interior`);
  flugger.push({ code: c.code, name: c.name || (c.suffix === 'Interior' ? '' : c.suffix), hex: c.hex, collection: 'ncs' });
}
write('flugger', { ...Object.fromEntries(fluggerCards.map(([, key, name]) => [key, name])), ncs: 'NCS' }, flugger);

// Jotun: the interior colours of Jotun's own colour search (harvest-jotun.cjs, Swedish market). The tag marks the
// year of its Global Colour Collection.
write('jotun', { gcc26: 'Global Colour Collection 2026', gcc27: 'Global Colour Collection 2027' }, read('jotun-se-se.json').map(c => ({
  code: c.code, name: words(c.name), hex: hexOf(c.hex), collection: c.tag ? `gcc${String(c.tag).slice(2)}` : '' })));

// Tikkurila: each Symphony colour's own page: its title and "RGB value 70,93,85 (#465D55)" (harvest-tikkurila.sh).
// Pages titled "TVT H601" are Tikkurila's wood-stain colours, not wall paint: left out.
write('tikkurila', {}, read('tikkurila-raw.jsonl').filter(c => c.rgb && /^[A-Z]\d{3}\b/.test(c.title.trim())).map(c => {
  // Most Symphony colours have a code only ("S387"); some a name too ("M442 Fjord").
  const [, code, name = ''] = /^(\S+)(?:\s+(.*))?$/.exec(c.title.trim()) ?? [];
  return { code, name, hex: hexOf(/#([0-9a-fA-F]{6})/.exec(c.rgb)[1]) };
}));

// Farrow & Ball: each colour's own page, its number and the swatch of its colour schemes (harvest-farrow-ball.py).
write('farrow-ball', {}, read('farrow-ball.json').map(c => ({ code: c.code, name: c.name, hex: hexOf(c.hex) })));

// Dulux: the colours Dulux UK's colour page lists (its full range is behind a search this harvest does not use; harvest-dulux.cjs).
write('dulux', {}, read('dulux-uk.json').map(c => ({ code: c.code, name: c.name, hex: hexOf(c.hex) })));
