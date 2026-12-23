/**
 * The guard of the module order. Each folder of src/ is a module; modules.json lists them from the lowest to the highest,
 * each with its one job. A module uses only the modules below it. The connections that went the other way when the guard was
 * made are in known-leaks.json, a list that only gets shorter.
 */
import { posix } from 'node:path';
import { moduleReferences } from './catalog-boundary.mjs';
import { parseSource } from './source.mjs';

/** @typedef {{ name: string, job: string }} Module */
/** A connection between two files, as paths under src/: the first one imports the second. @typedef {[string, string]} Connection */

/** The module of a file: the folder of src/ it is in. @param {string} file */
export const moduleOf = file => file.split('/', 1)[0] ?? '';

/** The imports between the files, types included. @param {readonly string[]} files @param {(file: string) => string} textOf @returns {Connection[]} */
export function connections(files, textOf) {
  const known = new Set(files);
  return files.filter(file => /\.[jt]s$/.test(file)).flatMap(file => {
    const found = moduleReferences(parseSource(file, textOf(file)), () => {}).flatMap(({ specifier }) => {
      if (!specifier.startsWith('.')) return [];
      const base = posix.join(posix.dirname(file), specifier.replace(/\?.*$/, ''));
      return [base, `${base}.ts`, `${base}.js`, `${base}.d.ts`, `${base}/index.ts`, base.replace(/\.js$/, '.ts')].find(path => known.has(path)) ?? [];
    });
    return [...new Set(found)].map(to => /** @type {Connection} */ ([file, to]));
  });
}

/** The connections to a module that stands above, each as `from -> to`. @param {readonly Connection[]} between @param {readonly Module[]} modules */
export function leaks(between, modules) {
  const height = new Map(modules.map(({ name }, index) => [name, index]));
  const heightOf = (/** @type {string} */ file) => height.get(moduleOf(file)) ?? -1;
  return between.filter(([from, to]) => heightOf(from) >= 0 && heightOf(to) > heightOf(from)).map(([from, to]) => `${from} -> ${to}`).sort();
}

/** What is wrong with where the files stand and what they use.
 * @param {{ modules: readonly Module[], files: readonly string[], connections: readonly Connection[], known: readonly string[] }} source @returns {string[]} */
export function moduleIssues({ modules, files, connections: between, known }) {
  const names = new Set(modules.map(({ name }) => name)), folders = new Set(files.map(moduleOf)), issues = [];
  for (const name of names) if (!folders.has(name)) issues.push(`modules.json: ${name} has no folder under src/`);
  for (const folder of folders) if (!names.has(folder)) issues.push(`src/${folder} is no module: put its files in the module whose job they do, or name it with its one job in scripts/architecture/modules.json`);
  const now = leaks(between, modules), before = new Set(known), left = new Set(now);
  for (const leak of now) if (!before.has(leak)) {
    const [from = '', to = ''] = leak.split(' -> ');
    issues.push(`${from} uses ${to}: a module uses only the modules below it, and ${moduleOf(to)} stands above ${moduleOf(from)}`);
  }
  for (const leak of known) if (!left.has(leak)) issues.push(`known-leaks.json: "${leak}" is closed, take it off the list: npm run check:boundaries -- --shorten`);
  return issues;
}
