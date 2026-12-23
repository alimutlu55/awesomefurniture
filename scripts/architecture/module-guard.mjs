/**
 * The guard of the module order. Each folder of src/ is a module; modules.json lists them from the lowest to the highest,
 * each with its one job. A module uses only the modules below it, without exception: what it needs from one above is handed
 * to it, through a port it declares itself.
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

/** What is wrong with where the files stand and what they use.
 * @param {{ modules: readonly Module[], files: readonly string[], connections: readonly Connection[] }} source @returns {string[]} */
export function moduleIssues({ modules, files, connections: between }) {
  const height = new Map(modules.map(({ name }, index) => [name, index])), folders = new Set(files.map(moduleOf)), issues = [];
  for (const { name } of modules) if (!folders.has(name)) issues.push(`modules.json: ${name} has no folder under src/`);
  for (const folder of folders) if (!height.has(folder)) issues.push(`src/${folder} is no module: put its files in the module whose job they do, or name it with its one job in scripts/architecture/modules.json`);
  for (const [from, to] of between) {
    const user = moduleOf(from), used = moduleOf(to), at = height.get(user), above = height.get(used);
    if (at !== undefined && above !== undefined && above > at) issues.push(`${from} uses ${to}: a module uses only the modules below it, and ${used} stands above ${user}`);
  }
  return issues;
}
