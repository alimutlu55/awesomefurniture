import { readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { infrastructureCatalogIssues, moduleReferences, workerCatalogIssues } from './architecture/catalog-boundary.mjs';
import { parseSource, sourceFiles } from './architecture/source.mjs';

const root = resolve('src');
const allowed = {
  domain: new Set(['domain']),
  application: new Set(['application', 'domain']),
  infrastructure: new Set(['infrastructure', 'application', 'domain']),
  presentation: new Set(['presentation', 'application', 'domain']),
  app: new Set(['app', 'presentation', 'infrastructure', 'application', 'domain']),
};
const errors = [];
const layer = file => relative(root, file).split(sep)[0];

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

const graph = new Map();
for (const file of sourceFiles('src')) {
  const source = parseSource(file, readFileSync(file, 'utf8'));
  const references = moduleReferences(source, () => {
    errors.push(`${relative(root, resolve(file))}: computed module imports are not allowed`);
  });
  graph.set(file, references);
  for (const { specifier } of references) checkImport(resolve(file), specifier);
  errors.push(...infrastructureCatalogIssues(source));
}
errors.push(...workerCatalogIssues(graph));
if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
else console.log('Architecture dependency boundaries passed.');
