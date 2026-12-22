import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RUNNER_ENTRY } from '../../src/domain/hardware/hardware-registry';
import { runnerGeometry } from '../../src/domain/hardware/piece-runner';

const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? sources(join(dir, e.name)) : /\.(ts|js)$/.test(e.name) ? [join(dir, e.name)] : []);

test('only the hardware registry reads the runner entry\'s numbers: everything else asks the piece\'s runner (pieceRunner)', () => {
  // What a list says of any runner is not a number a drawer is built to.
  const said = /^\.(key|name|display\.listLine)\b/;
  const found = sources('src').filter(file => !file.startsWith(join('src', 'domain', 'hardware'))).flatMap(file => {
    const code = readFileSync(file, 'utf8').replace(/^import[^;]*;/gm, '').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    return [...[...code.matchAll(/\bRUNNER_ENTRY\b/g)].filter(m => !said.test(code.slice(m.index + m[0].length))).map(() => `${file}: RUNNER_ENTRY`),
      ...[...code.matchAll(/\b(?:requireH|h)ardware\(['"]runner['"]\)|\bRUNNER_[A-Z]+\b/g)].filter(m => m[0] !== 'RUNNER_ENTRY' && m[0] !== 'RUNNER_MOUNTINGS').map(m => `${file}: ${m[0]}`)];
  });
  assert.deepEqual(found, []);
});

test('every platform runner states its geometry, its lengths from the shortest', () => {
  for (const product of RUNNER_ENTRY.variants!) {
    const { lengths } = runnerGeometry(product);
    assert.ok(lengths.length > 0, product.key);
    assert.deepEqual(lengths.map(l => l.lengthMm), lengths.map(l => l.lengthMm).sort((p, q) => p - q), product.key);
  }
});
