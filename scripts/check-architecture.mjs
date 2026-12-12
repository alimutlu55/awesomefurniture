// Architecture rules that keep the code modular. Runs in `npm run check` (and so in CI).
//
// Rules (each failure message says what to do):
//   1. A source file has at most MAX_LINES lines.            Split it by concern.
//   2. A line has at most MAX_LINE characters.               Break it up; name the parts.
//   3. No hand-written list of fitting kinds tested against a kind, e.g. ['drawer','sdrawer'].includes(k).
//      Give the kinds a trait in src/domain/wardrobe/fittings.ts and ask hasTrait(k, trait).
//   4. No hand-written list of possessions, e.g. ['short','long','pants'].
//      Use POSSESSION_KEYS / POSSESSIONS from src/domain/wardrobe/possessions.ts.
//   5. No hand-written list of hardware kinds, e.g. ['confirmat','cam','dowel','hinge'].includes(k).
//      Use HARDWARE, hardware(key), or hardwareByCategory(category) from src/domain/hardware/hardware-registry.ts.
//   6. The domain layer has no HTML or UI copy markup. Build markup in src/presentation.
//   7. No business comparisons or own-ID literals outside the catalog. Install only at entry points.
//   8. Uses of legacy construction constants stay at or below their per-file baselines.
//   9. No platform default (a parameter, destructuring, `??` or `||` default that names the platform's catalog, items,
//      ports or studio) in any src/ file (PLATFORM_DEFAULT_FOLDERS in platform-defaults.mjs). Pass it in.
//  10. No front style or geometry key named, and no style's numbers read by name, outside the front style registry, the
//      geometries and their drawings (front-styles.mjs). Ask madeStyle, styleGrips, styleOverlays, styleLabel or the geometry.
//  11. A reader of a parameter's saved field without its fallback (`savedField(` outside a definition's `saved`) belongs to
//      an entry that declares `unsaved` (saved-fields.mjs, B91). Read it through saved ?? fallback, or declare unsaved.
//  12. No new product branch (`isKitchen(`, `product === 'kitchen'`) outside the kitchen's own files (src/domain/kitchen/,
//      kitchen-*.ts): ask the furniture module (furniture-module.ts) or the fitting. Older ones are counted per file.
//  13. No new fitting kind compared by name (`it.k === 'fridge'`) outside fittings.ts and the planner: give the kinds a
//      trait or a field in fittings.ts and ask it. Older ones are counted per file.
//   The same baseline tracks planned numeric exports and closed collection lists in configurability.test.ts.
//
// Older code that predates a rule is listed in scripts/architecture-baseline.json with its current
// count. A listed file may never get worse; when you improve it, lower or remove its entry. Never
// raise a number or add a file to make the check pass: fix the code instead.
//
//   node scripts/check-architecture.mjs           check
//   node scripts/check-architecture.mjs --report  also list every counted occurrence
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { businessCodeIssues, hostRuleIssues, publicBusinessId } from './architecture/business-code.mjs';
import { constantUseIssues, constantUseLines } from './architecture/constant-uses.mjs';
import { featureSurfaceIssues } from './architecture/features.mjs';
import { savedFieldIssues } from './architecture/saved-fields.mjs';
import { platformDefaultIssues } from './architecture/platform-defaults.mjs';
import { frontStyleIssues, frontStyleKeys } from './architecture/front-styles.mjs';
import { parseSource, sourceFiles } from './architecture/source.mjs';

const MAX_LINES = 400, MAX_LINE = 240;
const ROOT = 'src', REGISTRY_FILES = new Set(['src/domain/wardrobe/fittings.ts', 'src/domain/wardrobe/possessions.ts', 'src/domain/wardrobe/purposes.ts', 'src/domain/make/make-construction.ts',
  'src/domain/construction/parameter-registry.ts', 'src/domain/kitchen/kitchen-parameters.ts', 'src/domain/make/board-parameters.ts',
  'src/domain/construction/method-registry.ts', 'src/domain/construction/methods.ts', 'src/domain/construction/base-methods.ts']);
const baseline = JSON.parse(readFileSync('scripts/architecture-baseline.json', 'utf8'));
const report = process.argv.includes('--report');

const files = sourceFiles(ROOT);
const publicId = publicBusinessId();
const frontKeys = frontStyleKeys();

const kinds = [...readFileSync('src/domain/wardrobe/fittings.ts', 'utf8').matchAll(/^ {2}\{ key: '([a-z]+)'/gm)].map(m => m[1]);
const possessions = [...readFileSync('src/domain/wardrobe/possessions.ts', 'utf8').matchAll(/key: '([a-z]+)', label:/g)].map(m => m[1]);
const hardwareKeys = readdirSync('src/domain/hardware')
  .filter(f => f.endsWith('.ts'))
  .flatMap(f => [...readFileSync(join('src/domain/hardware', f), 'utf8').matchAll(/^ {2}key: '([a-zA-Z]+)'/gm)].map(m => m[1]));
if (kinds.length < 5 || possessions.length < 5 || hardwareKeys.length < 15) throw new Error('Could not read the registries; update the patterns in check-architecture.mjs.');

const RULES = {
  fileLines: { what: `files longer than ${MAX_LINES} lines`, fix: 'Split the file by concern.' },
  longLines: { what: `lines longer than ${MAX_LINE} characters`, fix: 'Break the line up and name its parts.' },
  kindLists: { what: 'hand-written lists of fitting kinds', fix: 'Give the kinds a trait in src/domain/wardrobe/fittings.ts and use hasTrait(kind, trait).' },
  possessionLists: { what: 'hand-written lists of possessions', fix: 'Use POSSESSION_KEYS or POSSESSIONS from src/domain/wardrobe/possessions.ts.' },
  hardwareLists: { what: 'hand-written lists of hardware kinds', fix: 'Use HARDWARE, hardware(key), or hardwareByCategory(category) from src/domain/hardware/hardware-registry.ts.' },
  productBranches: { what: "product branches (isKitchen(, product === 'kitchen')", fix: 'Ask the furniture module (src/domain/furniture/furniture-module.ts) or the fitting what differs, not the product.' },
  kindNames: { what: 'fitting kinds compared by name', fix: 'Give the kinds a trait or a field in src/domain/wardrobe/fittings.ts and ask it.' },
  domainMarkup: { what: 'HTML markup in the domain layer', fix: 'Build markup in src/presentation; the domain returns data.' },
};

function measure(file, text) {
  const lines = text.split('\n'), found = {};
  const add = (rule, line, detail) => (found[rule] ??= []).push(`${file}:${line} ${detail}`);
  if (lines.length > MAX_LINES) add('fileLines', lines.length, `${lines.length} lines`);
  lines.forEach((l, i) => { if (l.length > MAX_LINE) add('longLines', i + 1, `${l.length} characters`); });
  const at = index => text.slice(0, index).split('\n').length;
  if (!REGISTRY_FILES.has(file) && !file.startsWith('src/domain/hardware/')) {
    for (const m of text.matchAll(/\[(\s*'[a-zA-Z]+'\s*(?:,\s*'[a-zA-Z]+'\s*)+)\]\.includes\(([^()]*(?:\([^()]*\))?[^()]*)\)/g)) {
      const items = [...m[1].matchAll(/'([a-zA-Z]+)'/g)].map(x => x[1]);
      if (items.length >= 2 && items.every(i => kinds.includes(i)) && /(^|\.)k!?$|kind$|^k$/.test(m[2].trim())) add('kindLists', at(m.index), `[${items}]`);
      if (items.length >= 2 && items.every(i => hardwareKeys.includes(i))) add('hardwareLists', at(m.index), `[${items}]`);
    }
    for (const m of text.matchAll(/\[(\s*'[a-zA-Z]+'\s*(?:,\s*'[a-zA-Z]+'\s*){2,})\]/g)) {
      const items = [...m[1].matchAll(/'([a-zA-Z]+)'/g)].map(x => x[1]);
      if (items.filter(i => possessions.includes(i)).length >= 4 && items.every(i => possessions.includes(i))) add('possessionLists', at(m.index), `[${items}]`);
      if (items.length >= 3 && items.every(i => hardwareKeys.includes(i))) add('hardwareLists', at(m.index), `[${items}]`);
    }
  }
  const base = file.split('/').pop();
  if (!file.includes('/kitchen/') && !base.startsWith('kitchen')) for (const m of text.matchAll(/\bisKitchen\(|\bproduct\s*[!=]==?\s*'kitchen'|'kitchen'\s*[!=]==?\s*[\w.?]*product\b/g)) add('productBranches', at(m.index), m[0]);
  if (file !== 'src/domain/wardrobe/fittings.ts' && !file.startsWith('src/domain/planner/')) {
    for (const m of text.matchAll(/(?:\.k|\bk|\bkind)!?\s*[!=]==?\s*'([a-zA-Z]+)'|'([a-zA-Z]+)'\s*[!=]==?\s*[\w.?!]*(?:\.k|\bk|\bkind)\b/g)) {
      if (kinds.includes(m[1] ?? m[2])) add('kindNames', at(m.index), m[0]);
    }
  }
  if (file.startsWith('src/domain/')) for (const m of text.matchAll(/['"`][^'"`\n]*<(?:b|i|svg|span|div|small|strong|br)\b[^'"`\n]*['"`]/g)) add('domainMarkup', at(m.index), m[0].slice(0, 60));
  return found;
}

const errors = [];
// B89's host rule also holds the dev server, which resolves hosts outside src/.
const HOST_RULE_SCRIPTS = ['scripts/business-directory.ts'];
for (const file of HOST_RULE_SCRIPTS) errors.push(...hostRuleIssues(parseSource(file, readFileSync(file, 'utf8'))));
const sourcesByFile = new Map();
let listed = 0;
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const source = parseSource(file, text);
  sourcesByFile.set(file, source);
  errors.push(...businessCodeIssues(source, publicId));
  errors.push(...hostRuleIssues(source));
  errors.push(...platformDefaultIssues(source));
  errors.push(...frontStyleIssues(source, frontKeys));
  const uses = constantUseLines(source);
  const limits = baseline.constantUses?.[file];
  errors.push(...constantUseIssues(file, uses, limits));
  for (const [name, lines] of uses) {
    if (report) for (const line of lines) console.log(`  constantUses: ${file}:${line} ${name}`);
    if (limits?.[name]) listed++;
  }

  // Keep the original size and handwritten-list rules scoped to implementation .js and .ts files.
  if (!/\.(js|ts)$/.test(file) || file.endsWith('.d.ts')) continue;
  const found = measure(file, text);
  for (const [rule, items] of Object.entries(found)) {
    const allowed = baseline[rule]?.[file] ?? 0, count = rule === 'fileLines' ? Number(items[0].split(' ')[1]) : items.length;
    if (report) items.forEach(i => console.log(`  ${rule}: ${i}`));
    if (allowed) listed++;
    if (count <= allowed) continue;
    const amount = rule === 'fileLines' ? `${count} lines, limit ${allowed || MAX_LINES}` : `${count} ${RULES[rule].what}${allowed ? `, limit ${allowed}` : ''}`;
    errors.push(`${file}: ${amount}. ${RULES[rule].fix}\n    ${items.slice(0, 3).join('\n    ')}`);
  }
}
const existingFiles = new Set(files);
for (const [rule, entries] of Object.entries(baseline)) {
  if (rule.startsWith('_')) continue;
  for (const file of Object.keys(entries)) if (!existingFiles.has(file)) errors.push(`scripts/architecture-baseline.json lists ${file} under ${rule}, but it does not exist. Remove the entry.`);
}
errors.push(...featureSurfaceIssues(sourcesByFile));
errors.push(...savedFieldIssues(sourcesByFile));
if (errors.length) {
  console.error(`Architecture check failed:\n\n${errors.join('\n\n')}\n\nSee the rules at the top of scripts/check-architecture.mjs and in CLAUDE.md.`);
  process.exit(1);
}
console.log(`Architecture rules passed (${files.length} files; ${listed} older entries held at or below their baseline).`);
