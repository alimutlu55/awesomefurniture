/**
 * The guard of the module order. modules.json lists the modules from the lowest to the highest, each with its one job and
 * the places under src/ it holds. A module uses only the modules below it. The connections that went the other way when the
 * guard was made are in known-leaks.json, a list that only gets shorter.
 */
import { posix } from 'node:path';
import { moduleReferences } from './catalog-boundary.mjs';
import { parseSource } from './source.mjs';

/** @typedef {{ name: string, job: string, holds: string[] }} Module */
/** A connection between two files, as paths under src/: the first one imports the second. @typedef {[string, string]} Connection */

/** The module of a file: the one that names it, or else the one that names the closest folder around it.
 * @param {readonly Module[]} modules @returns {(file: string) => string | undefined} */
export function moduleOf(modules) {
  const places = new Map(modules.flatMap(module => module.holds.map(place => /** @type {const} */ ([place, module.name]))));
  return file => {
    for (let place = file; place !== '.'; place = posix.dirname(place)) if (places.has(place)) return places.get(place);
    return undefined;
  };
}

/** The imports between the files, types included. @param {readonly string[]} files @param {(file: string) => string} textOf @returns {Connection[]} */
export function connections(files, textOf) {
  const known = new Set(files);
  return files.filter(file => /\.[jt]s$/.test(file)).flatMap(file => {
    const found = moduleReferences(parseSource(file, textOf(file)), () => {}).flatMap(({ specifier }) => {
      if (!specifier.startsWith('.')) return [];
      const base = posix.join(posix.dirname(file), specifier.replace(/\?.*$/, ''));
      return [base, `${base}.ts`, `${base}.js`, base.replace(/\.js$/, '.ts')].find(path => known.has(path)) ?? [];
    });
    return [...new Set(found)].map(to => /** @type {Connection} */ ([file, to]));
  });
}

/** The connections to a module that stands above, each as `from -> to`. @param {readonly Connection[]} between @param {readonly Module[]} modules */
export function leaks(between, modules) {
  const module = moduleOf(modules), height = new Map(modules.map(({ name }, index) => [name, index]));
  const heightOf = (/** @type {string} */ file) => height.get(module(file) ?? '') ?? -1;
  return between.filter(([from, to]) => heightOf(from) >= 0 && heightOf(to) > heightOf(from)).map(([from, to]) => `${from} -> ${to}`).sort();
}

/** What is wrong with where the files stand and what they use.
 * @param {{ modules: readonly Module[], files: readonly string[], connections: readonly Connection[], known: readonly string[] }} source @returns {string[]} */
export function moduleIssues({ modules, files, connections: between, known }) {
  const module = moduleOf(modules), issues = [], namedBy = new Map();
  for (const { name, holds } of modules) for (const place of holds) {
    if (namedBy.has(place)) issues.push(`modules.json: ${place} is named by ${namedBy.get(place)} and by ${name}`);
    namedBy.set(place, name);
    if (!files.some(file => file === place || file.startsWith(`${place}/`))) issues.push(`modules.json: ${name} names ${place}, which is not there`);
  }
  for (const file of files) if (!module(file)) issues.push(`${file} belongs to no module: name it in scripts/architecture/modules.json`);
  const now = leaks(between, modules), before = new Set(known), left = new Set(now);
  for (const leak of now) if (!before.has(leak)) {
    const [from = '', to = ''] = leak.split(' -> ');
    issues.push(`${from} (${module(from)}) uses ${to} (${module(to)}): a module uses only the modules below it, and ${module(to)} stands above ${module(from)}`);
  }
  for (const leak of known) if (!left.has(leak)) issues.push(`known-leaks.json: "${leak}" is closed, take it off the list: npm run check:boundaries -- --shorten`);
  return issues;
}
