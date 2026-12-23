/**
 * Has Node answer what Vite answers when it serves the app (vite-imports-hooks.mjs). Import this file before the app's
 * modules that need it, and those with `await import()`: a file's own imports are read before its first line runs.
 */
import module from 'node:module';
import * as hooks from './vite-imports-hooks.mjs';

// Node has `registerHooks` from 22.15 on, and package.json allows 22.12: before, the hooks go in a thread of their own.
// Read off the module, since an import of a name it has not is an error.
const { registerHooks } = module as Partial<typeof module>;
if (registerHooks) registerHooks(hooks as Parameters<typeof registerHooks>[0]);
else module.register('./vite-imports-hooks.mjs', import.meta.url);
