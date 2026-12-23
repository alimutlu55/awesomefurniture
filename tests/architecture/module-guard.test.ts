// The guard of the module order: a module uses only the modules below it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { connections, moduleIssues, moduleOf } from '../../scripts/architecture/module-guard.mjs';
import { hiddenTypeIssues } from '../../scripts/architecture/module-types.mjs';
import modules from '../../scripts/architecture/modules.json';

const three = [
  { name: 'basics', job: 'Measures' },
  { name: 'furniture', job: 'Shapes one piece' },
  { name: 'build', job: 'Makes the boards' },
];
const files = ['basics/domain/box.ts', 'furniture/domain/door.ts', 'build/domain/boards.ts'];
const down: [string, string] = ['build/domain/boards.ts', 'furniture/domain/door.ts'], up: [string, string] = ['furniture/domain/door.ts', 'build/domain/boards.ts'];

test('a file belongs to the module whose folder it is in', () => {
  assert.equal(moduleOf('furniture/domain/door.ts'), 'furniture');
});

test('a connection to a module that stands above is refused, and says which stands above which', () => {
  const issues = moduleIssues({ modules: three, files, connections: [down, up] });
  assert.equal(issues.length, 1);
  assert.match(issues[0]!, /furniture\/domain\/door\.ts uses build\/domain\/boards\.ts: .* build stands above furniture/);
});

test('a connection to a module below, or inside a module, is fine', () => {
  assert.deepEqual(moduleIssues({ modules: three, files, connections: [down, ['furniture/domain/door.ts', 'basics/domain/box.ts'], ['build/domain/boards.ts', 'build/domain/joints.ts']] }), []);
});

test('every folder of src/ is a module, and every module has its folder', () => {
  assert.match(moduleIssues({ modules: three, files: [...files, 'paint/domain/red.ts'], connections: [] })[0]!, /src\/paint is no module/);
  assert.match(moduleIssues({ modules: three, files: files.slice(0, 2), connections: [] })[0]!, /build has no folder/);
});

test('an import is followed to its file: with and without its ending, a .js that is a .ts, and one with a query', () => {
  const texts: Record<string, string> = {
    'build/domain/boards.ts': "import { a } from '../../furniture/domain/door';\nimport type { B } from '../../basics/domain/box.js';\nimport url from './look.css?inline';\nexport const c = () => import('./later');\nimport 'three';\n",
    'furniture/domain/door.ts': '', 'basics/domain/box.ts': '', 'build/domain/look.css': '', 'build/domain/later.js': '',
  };
  assert.deepEqual(connections(Object.keys(texts), file => texts[file]!).sort(), [
    ['build/domain/boards.ts', 'basics/domain/box.ts'], ['build/domain/boards.ts', 'build/domain/later.js'],
    ['build/domain/boards.ts', 'build/domain/look.css'], ['build/domain/boards.ts', 'furniture/domain/door.ts'],
  ]);
});

test('a type that only a comment of a .js file takes is a connection too', () => {
  const texts: Record<string, string> = {
    'furniture/domain/state.js': "export const state = () => ({\n  /** The chosen board. @type {import('../../build/domain/boards').Board | null} */\n  board: null,\n});\n",
    'build/domain/boards.ts': '',
  };
  assert.deepEqual(connections(Object.keys(texts), file => texts[file]!), [['furniture/domain/state.js', 'build/domain/boards.ts']]);
});

test('a type line that a module above adds may not be used below it, though no import tells', t => {
  const root = mkdtempSync(join(tmpdir(), 'module-types-'));
  t.after(() => { rmSync(root, { recursive: true }); });
  const write = (path: string, text: string) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
  write('tsconfig.json', '{ "compilerOptions": { "strict": true, "types": [], "module": "ESNext", "moduleResolution": "Bundler" } }');
  write('src/basics/domain/lists.ts', "export interface Lists { boards: string }\nexport const list = <K extends keyof Lists>(key: K): K => key;\nexport const mine = list('boards');\n");
  write('src/furniture/domain/door.ts', "import { list } from '../../basics/domain/lists';\ndeclare module '../../basics/domain/lists' { interface Lists { doors: number } }\nexport const doors = list('doors');\n");
  const paths = ['basics/domain/lists.ts', 'furniture/domain/door.ts'];
  assert.deepEqual(hiddenTypeIssues(three.slice(0, 2), paths, root), []);
  write('src/basics/domain/lists.ts', "export interface Lists { boards: string }\nexport const list = <K extends keyof Lists>(key: K): K => key;\nexport const mine = list('doors');\n");
  const issues = hiddenTypeIssues(three.slice(0, 2), paths, root);
  assert.equal(issues.length, 1);
  assert.match(issues[0]!, /basics\/domain\/lists\.ts:3 needs a type line that furniture/);
  // However the line is named, and a name declared for every file too.
  for (const used of ["Lists['doors']", 'Lists["doors"]', 'typeof LEVEL']) {
    write('src/basics/domain/lists.ts', `export interface Lists { boards: string }\nexport type Mine = ${used};\n`);
    write('src/furniture/domain/level.d.ts', 'declare const LEVEL: string;\n');
    assert.match(hiddenTypeIssues(three.slice(0, 2), [...paths, 'furniture/domain/level.d.ts'], root)[0] ?? '', /basics\/domain\/lists\.ts:2 needs a type line that furniture/, used);
  }
});

test('each module has one job, said in one short line', () => {
  assert.equal(new Set(modules.map(module => module.name)).size, modules.length);
  for (const { name, job } of modules) assert.ok(job.length > 0 && job.length <= 60, `${name}: ${job}`);
});
