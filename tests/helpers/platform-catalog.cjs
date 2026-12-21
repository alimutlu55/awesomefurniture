// The .cjs twin of platform-catalog.ts (B87): `const { PLATFORM_STUDIO } = require('./helpers/platform-catalog.cjs')`.
// A test that also loads source through `import()` gets a second module instance of the registries: it awaits `esm` and
// takes the items from there for what it imports.
module.exports = require('./platform-catalog.ts');
module.exports.esm = import('./platform-catalog.ts');
