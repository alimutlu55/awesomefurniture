// No module imports itself in a circle at run time: a module in a loop can be read before it has loaded, and which one
// depends on the file that was loaded first. STILL_LOOPED lists the files of the loops not yet taken out; it only shrinks.
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runtimeLoops } from '../helpers/runtime-imports';

const STILL_LOOPED = new Set<string>([
  'domain/drawings/cabinet-boards.ts', 'domain/drawings/hinge-posts.ts', 'domain/drawings/overall-size.ts', 'domain/fit/cargo-body.ts', 'domain/fit/fitting-bodies.ts', 'domain/fit/fitting-solids.ts',
  'domain/geometry/wardrobe-geometry.js', 'domain/geometry/wardrobe-rules/ceiling.js', 'domain/geometry/wardrobe-rules/clearances.js', 'domain/geometry/wardrobe-rules/dividers.js',
  'domain/geometry/wardrobe-rules/measurements.js', 'domain/geometry/wardrobe-rules/movement.js', 'domain/geometry/wardrobe-rules/sizes.js', 'domain/geometry/wardrobe-rules/spaces.js',
  'domain/kitchen/kitchen-fronts.ts', 'domain/kitchen/owned-fronts.ts', 'domain/make/back-construction.ts', 'domain/make/drawer-film.ts', 'domain/make/drawer-installation.ts',
  'domain/make/front-motions.ts', 'domain/make/leg-places.ts', 'domain/make/make-hardware.ts', 'domain/make/make-joints.ts', 'domain/make/make-measures.ts', 'domain/make/make-timeline.ts',
  'domain/make/method-parts.ts', 'domain/make/piece-hinges.ts', 'domain/wardrobe/door-columns.ts', 'domain/wardrobe/door-groups.ts', 'domain/wardrobe/door-hinges.ts', 'domain/wardrobe/door-layout.ts',
  'domain/wardrobe/door-room.ts', 'domain/wardrobe/drawer-fronts.ts', 'domain/wardrobe/front-styles.ts', 'domain/wardrobe/hinge-spacers.ts', 'domain/wardrobe/hinges.ts',
  'domain/wardrobe/interior-values.ts', 'domain/wardrobe/made-fronts.ts', 'domain/wardrobe/sliding-doors.ts',
]);

function folder(t: TestContext, files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'loops-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(root, name), text);
  return root;
}

test('no module under src reaches itself through run-time imports', () => {
  const groups = runtimeLoops('src').filter(group => group.some(file => !STILL_LOOPED.has(file)));
  assert.equal(groups.length, 0, `loops of ${groups.map(group => group.length).join(', ')} files:\n\n${groups.map(group => group.join('\n')).join('\n\n')}`);
});

test('a circle of types alone is no loop', t => {
  const root = folder(t, {
    'a.ts': "import type { B } from './b';\nexport type { C } from './b';\nexport interface A { b: B }\n",
    'b.ts': "import { type A } from './a.js';\nexport { type A as C } from './a';\nexport interface B { a: A }\n",
  });
  assert.deepEqual(runtimeLoops(root), []);
});

test('two files that need each other at run time are one loop', t => {
  const root = folder(t, { 'b.js': "import { a } from './a';\nexport const b = () => a;\n", 'a.ts': "export * from './b.js';\nexport const a = 1;\n" });
  assert.deepEqual(runtimeLoops(root), [['a.ts', 'b.js']]);
});
