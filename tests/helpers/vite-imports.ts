/**
 * What Vite answers when it serves the app, answered for Node: a file asked for with `?raw` is its text, a stylesheet a
 * module loads is nothing, and `import.meta.env` is there with no variable set. Import this file before the app's modules
 * that need it, and those with `await import()`: a file's own imports are read before its first line runs.
 */
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAW = /\?raw$/, STYLESHEET = /\.css$/, APP = new URL('../../src/', import.meta.url).href;

registerHooks({
  resolve(specifier, context, next) {
    if (!RAW.test(specifier) && !STYLESHEET.test(specifier)) return next(specifier, context);
    return { url: new URL(specifier, context.parentURL).href, format: 'module', shortCircuit: true };
  },
  load(url, context, next) {
    if (RAW.test(url)) return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(fileURLToPath(url), 'utf8')), shortCircuit: true };
    if (STYLESHEET.test(url)) return { format: 'module', source: '', shortCircuit: true };
    const loaded = next(url, context);
    // On the first line, so that the lines of the file keep their numbers.
    return url.startsWith(APP) && String(loaded.source).includes('import.meta.env') ? { ...loaded, source: 'import.meta.env = {};' + String(loaded.source) } : loaded;
  },
});
