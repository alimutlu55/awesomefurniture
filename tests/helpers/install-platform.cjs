// The .cjs twin of install-platform.ts (B87): `require('./helpers/install-platform.cjs')` installs the platform's catalog.
// A test that also loads source through `import()` gets a second module instance of the catalog: it awaits `esm` first.
require('./install-platform.ts');
exports.esm = import('./install-platform.ts');
