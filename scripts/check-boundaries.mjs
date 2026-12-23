import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { catalogStateIssues, moduleReferences } from './architecture/catalog-boundary.mjs';
import { connections, leaks, moduleIssues } from './architecture/module-guard.mjs';
import { studioContextIssues } from './architecture/studio-context-rule.mjs';
import { layerOf, parseSource, sourceFiles } from './architecture/source.mjs';

const root = resolve('src');
const allowed = {
  domain: new Set(['domain']),
  application: new Set(['application', 'domain']),
  infrastructure: new Set(['infrastructure', 'application', 'domain']),
  presentation: new Set(['presentation', 'application', 'domain']),
  app: new Set(['app', 'presentation', 'infrastructure', 'application', 'domain']),
};
const errors = [];
const layer = file => layerOf(`src/${relative(root, file).split(sep).join('/')}`);

function checkImport(file, specifier) {
  const from = layer(file);
  if (!specifier.startsWith('.')) {
    if (from === 'domain' || from === 'application') {
      errors.push(`${relative(root, file)}: ${from} cannot import external module ${specifier}`);
    }
    return;
  }
  const to = layer(resolve(dirname(file), specifier));
  if (!allowed[from]?.has(to)) errors.push(`${relative(root, file)}: ${from} cannot import ${specifier}`);
}

for (const file of sourceFiles('src')) {
  const source = parseSource(file, readFileSync(file, 'utf8'));
  const references = moduleReferences(source, () => {
    errors.push(`${relative(root, resolve(file))}: computed module imports are not allowed`);
  });
  for (const { specifier } of references) checkImport(resolve(file), specifier);
  errors.push(...catalogStateIssues(source));
  errors.push(...studioContextIssues(source));
}

// The module order. `--shorten` takes the closed leaks off the list; it never adds one.
const KNOWN_LEAKS = 'scripts/architecture/known-leaks.json';
const modules = JSON.parse(readFileSync('scripts/architecture/modules.json', 'utf8'));
let known = JSON.parse(readFileSync(KNOWN_LEAKS, 'utf8'));
const files = readdirSync('src', { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
  .map(entry => relative('src', resolve(entry.parentPath, entry.name)).split(sep).join('/')).sort();
const between = connections(files, file => readFileSync(`src/${file}`, 'utf8'));
if (process.argv.includes('--shorten')) {
  const left = new Set(leaks(between, modules));
  known = known.filter(leak => left.has(leak));
  writeFileSync(KNOWN_LEAKS, JSON.stringify(known, null, 1) + '\n');
}
errors.push(...moduleIssues({ modules, files, connections: between, known }));

if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
else console.log(`Architecture dependency boundaries passed. ${known.length} known leaks between modules are left to close.`);
