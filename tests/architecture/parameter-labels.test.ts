import test from 'node:test';
import assert from 'node:assert/strict';
import { PARAMETERS } from '../../src/furniture/domain/construction/parameters';

/** Every parameter has its own label (B56): a business's form and the editor never show two values under one name. */
function repeatedLabels(list: readonly { key: string; label: string }[]): string[] {
  const byLabel = new Map<string, string[]>();
  for (const p of list) byLabel.set(p.label, [...byLabel.get(p.label) ?? [], p.key]);
  return [...byLabel].filter(([, keys]) => keys.length > 1).map(([label, keys]) => `"${label}": ${keys.join(', ')}`);
}

test('parameter labels · no two parameters share a label', () => {
  assert.deepEqual(repeatedLabels(PARAMETERS), [], 'parameters that share a label');
});

test('parameter labels · a repeat names both keys', () => {
  assert.deepEqual(repeatedLabels([{ key: 'carcassThickness', label: 'Panel thickness' }, { key: 'shelfThickness', label: 'Panel thickness' }]),
    ['"Panel thickness": carcassThickness, shelfThickness']);
});
