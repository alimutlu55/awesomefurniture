import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { studioContextCallIssues } from '../../scripts/architecture/studio-context-calls.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

test('a JavaScript call to a context-first function without the context first is found, wherever the module came from', () => {
  const root = mkdtempSync(join(tmpdir(), 'ctx-calls-'));
  mkdirSync(join(root, 'src'));
  mkdirSync(join(root, 'scripts'));
  writeFileSync(join(root, 'src/rules.ts'), 'export function f(studioCtx: object, d: number) { return d; }\nexport const g = (d: number) => d;\n');
  writeFileSync(join(root, 'src/index.ts'), "export { f } from './rules';\n");
  writeFileSync(join(root, 'scripts/page.cjs'), [
    "const { f, g } = require('../src/rules.ts');",
    'f(known, 1); f(1); f(design, known); g(1);',
    "page.evaluate(async () => { const { f: h } = await import('/src/index.ts'); h(pageStudioCtx, 2); h(2); });",
  ].join('\n'));
  writeFileSync(join(root, 'scripts/typed.ts'), "import { f } from '../src/rules';\nf(1 as never, 2);\n");
  assert.deepEqual(studioContextCallIssues(root, 'scripts/page.cjs'), [
    'scripts/page.cjs:2 f(1)',
    'scripts/page.cjs:2 f(design, known)',
    'scripts/page.cjs:3 h(2)',
  ]);
  assert.deepEqual(studioContextCallIssues(root, 'scripts/typed.ts'), [], 'TypeScript callers are the compiler\'s');
});

test('every JavaScript and in-page call to a context-first function passes the context first', () => {
  const files = execFileSync('git', ['ls-files', 'src', 'tests', 'scripts'], { cwd: ROOT, encoding: 'utf8' }).split('\n')
    .filter(f => /\.([cm]?js|m?ts)$/.test(f) && !f.endsWith('.d.ts'));
  assert.deepEqual(files.flatMap(f => studioContextCallIssues(ROOT, f)), []);
});
