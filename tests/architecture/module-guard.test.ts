// The guard of the module order: a module uses only the modules below it, and the connections that still go against the
// order are on a list that only gets shorter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { connections, leaks, moduleIssues, moduleOf } from '../../scripts/architecture/module-guard.mjs';
import modules from '../../scripts/architecture/modules.json';

const three = [
  { name: 'basics', job: 'Measures', holds: ['domain/geometry', 'domain/wardrobe/sizes.ts'] },
  { name: 'furniture', job: 'Shapes one piece', holds: ['domain/wardrobe'] },
  { name: 'build', job: 'Makes the boards', holds: ['domain/make'] },
];
const files = ['domain/geometry/box.ts', 'domain/wardrobe/sizes.ts', 'domain/wardrobe/door.ts', 'domain/make/boards.ts'];
const down: [string, string] = ['domain/make/boards.ts', 'domain/wardrobe/door.ts'], up: [string, string] = ['domain/wardrobe/door.ts', 'domain/make/boards.ts'];

test('a file belongs to the module that names it, or else to the one that names its folder', () => {
  const module = moduleOf(three);
  assert.equal(module('domain/wardrobe/door.ts'), 'furniture');
  assert.equal(module('domain/wardrobe/sizes.ts'), 'basics');
  assert.equal(module('domain/wardrobe-old/door.ts'), undefined);
});

test('a leak is a connection to a module that stands above', () => {
  assert.deepEqual(leaks([down, up, ['domain/wardrobe/door.ts', 'domain/geometry/box.ts'], ['domain/make/boards.ts', 'domain/make/joints.ts']], three), ['domain/wardrobe/door.ts -> domain/make/boards.ts']);
});

test('a new leak is refused, and says which module stands above which', () => {
  const issues = moduleIssues({ modules: three, files, connections: [down, up], known: [] });
  assert.equal(issues.length, 1);
  assert.match(issues[0]!, /domain\/wardrobe\/door\.ts \(furniture\) uses domain\/make\/boards\.ts \(build\)/);
});

test('a known leak passes, and must leave the list once it is closed', () => {
  assert.deepEqual(moduleIssues({ modules: three, files, connections: [down, up], known: ['domain/wardrobe/door.ts -> domain/make/boards.ts'] }), []);
  assert.match(moduleIssues({ modules: three, files, connections: [down], known: ['domain/wardrobe/door.ts -> domain/make/boards.ts'] })[0]!, /is closed/);
});

test('every file has a module, and every place a module names is there', () => {
  assert.match(moduleIssues({ modules: three, files: [...files, 'domain/paint/red.ts'], connections: [], known: [] })[0]!, /domain\/paint\/red\.ts belongs to no module/);
  assert.match(moduleIssues({ modules: three, files: files.slice(0, 3), connections: [], known: [] })[0]!, /build names domain\/make, which is not there/);
  const twice = [...three, { name: 'layout', job: 'Stands pieces', holds: ['domain/make'] }];
  assert.match(moduleIssues({ modules: twice, files, connections: [], known: [] })[0]!, /domain\/make is named by build and by layout/);
});

test('an import is followed to its file: with and without its ending, a .js that is a .ts, and one with a query', () => {
  const texts: Record<string, string> = {
    'domain/make/boards.ts': "import { a } from '../wardrobe/door';\nimport type { B } from '../geometry/box.js';\nimport url from './look.css?inline';\nexport const c = () => import('./later');\nimport 'three';\n",
    'domain/wardrobe/door.ts': '', 'domain/geometry/box.ts': '', 'domain/make/look.css': '', 'domain/make/later.js': '',
  };
  assert.deepEqual(connections(Object.keys(texts), file => texts[file]!).sort(), [
    ['domain/make/boards.ts', 'domain/geometry/box.ts'], ['domain/make/boards.ts', 'domain/make/later.js'],
    ['domain/make/boards.ts', 'domain/make/look.css'], ['domain/make/boards.ts', 'domain/wardrobe/door.ts'],
  ]);
});

test('each module has one job, said in one short line', () => {
  assert.equal(new Set(modules.map(module => module.name)).size, modules.length);
  for (const { name, job } of modules) assert.ok(job.length > 0 && job.length <= 60, `${name}: ${job}`);
});
