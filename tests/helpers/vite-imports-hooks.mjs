/**
 * What Vite answers when it serves the app, answered for Node: a file asked for with `?raw` is its text, a stylesheet a
 * module loads is nothing, and `import.meta.env` is there with no variable set. The same two hooks serve both ways Node
 * takes them (vite-imports.ts): asked in the app's own thread the next hook answers at once, in a thread beside it later.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAW = /\?raw$/, STYLESHEET = /\.css$/, APP = new URL('../../src/', import.meta.url).href;

export function resolve(specifier, context, next) {
  if (!RAW.test(specifier) && !STYLESHEET.test(specifier)) return next(specifier, context);
  return { url: new URL(specifier, context.parentURL).href, format: 'module', shortCircuit: true };
}

export function load(url, context, next) {
  if (RAW.test(url)) return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(fileURLToPath(url), 'utf8')), shortCircuit: true };
  if (STYLESHEET.test(url)) return { format: 'module', source: '', shortCircuit: true };
  const loaded = next(url, context);
  if (!url.startsWith(APP)) return loaded;
  return loaded instanceof Promise ? loaded.then(withEnv) : withEnv(loaded);
}

/** A module that reads `import.meta.env` finds it empty: set on its first line, so that the lines of the file keep their numbers. */
function withEnv(loaded) {
  const { source } = loaded, text = typeof source === 'string' ? source : Buffer.from(source ?? '').toString();
  return text.includes('import.meta.env') ? { ...loaded, source: 'import.meta.env = {};' + text } : loaded;
}
