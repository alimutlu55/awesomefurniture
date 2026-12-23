import assert from 'node:assert/strict';
import test from 'node:test';
import { checkField } from '../../src/catalogue/domain/construction/field-descriptors';
import { sketchNodeShapeProblems } from '../../src/design/domain/sketch/sketch-shape';
import { sketchNodeSchema } from '../../src/saving/infrastructure/serialization/sketch-schema';

/** B74: the domain's shape check of a sketch node and the design spec's zod schema are one rule. Each sample is held to
 * both; they must agree on every one, so a change to either that the other does not follow fails here. */
const cell = { fill: 'drawers', count: 4, front: 'open' };
const SAMPLES: readonly [string, unknown, boolean][] = [
  ['four drawers, open', cell, true],
  ['empty, open', { fill: 'empty', front: 'open' }, true],
  ['shelves behind a door hinged left', { fill: 'shelves', count: 3, front: 'door', hinge: 'left' }, true],
  ['a rail behind a mirrored pair', { fill: 'rail', front: 'pair', glass: 'mirror' }, true],
  ['glass', { fill: 'empty', front: 'door', glass: 'glass' }, true],
  ['a split', { axis: 'v', at: 40, a: cell, b: { fill: 'empty', front: 'door' } }, true],
  ['a nested split', { axis: 'h', at: 30, a: cell, b: { axis: 'v', at: 10.5, a: cell, b: cell } }, true],
  ['count 0', { ...cell, count: 0 }, false],
  ['count 1', { ...cell, count: 1 }, true],
  ['count 40', { ...cell, count: 40 }, true],
  ['count 41', { ...cell, count: 41 }, false],
  ['count 2.5', { ...cell, count: 2.5 }, false],
  ['count as text', { ...cell, count: '4' }, false],
  // C5: a space of the fittings it names (a shoe cabinet's racks), and a board across of its own thickness.
  ['a space of fittings', { fill: 'fittings', front: 'pair', items: [{ k: 'shoe', h: 27, y: 0 }, { k: 'shoe', h: 27, y: 27 }] }, true],
  ['a fitting of no kind', { fill: 'fittings', front: 'open', items: [{ k: 'boxes', h: 27, y: 0 }] }, false],
  ['a fitting with no height', { fill: 'fittings', front: 'open', items: [{ k: 'shoe', y: 0 }] }, false],
  ['a fitting with an unknown key', { fill: 'fittings', front: 'open', items: [{ k: 'shoe', h: 27, y: 0, w: 30 }] }, false],
  ['a board across of 25 mm', { axis: 'h', at: 30.25, thicknessMm: 25, a: cell, b: cell }, true],
  ['a board across of 50 mm', { axis: 'h', at: 30, thicknessMm: 50, a: cell, b: cell }, false],
  ['an unknown fill', { fill: 'boxes', front: 'open' }, false],
  ['no fill', { front: 'open' }, false],
  ['no front', { fill: 'empty' }, false],
  ['an unknown front', { fill: 'empty', front: 'flap' }, false],
  ['an unknown hinge', { fill: 'empty', front: 'door', hinge: 'top' }, false],
  ['an unknown glass', { fill: 'empty', front: 'door', glass: 'frosted' }, false],
  ['an unknown key on a space', { ...cell, colour: 'red' }, false],
  ['items not a list', { ...cell, items: 'shoes' }, false],
  ['a split without b', { axis: 'v', at: 40, a: cell }, false],
  ['a split without a', { axis: 'v', at: 40, b: cell }, false],
  ['a split without at', { axis: 'v', a: cell, b: cell }, false],
  ['a split at 0', { axis: 'v', at: 0, a: cell, b: cell }, false],
  ['a split at -5', { axis: 'v', at: -5, a: cell, b: cell }, false],
  ['a split at infinity', { axis: 'v', at: Infinity, a: cell, b: cell }, false],
  ['a split on an unknown axis', { axis: 'x', at: 40, a: cell, b: cell }, false],
  ['an unknown key on a split', { axis: 'v', at: 40, a: cell, b: cell, fill: 'empty' }, false],
  ['a bad space inside a split', { axis: 'h', at: 30, a: cell, b: { ...cell, count: 41 } }, false],
  ['a space with a board\'s key', { ...cell, a: cell }, false],
  ['null', null, false],
  ['a list', [cell], false],
  ['text', 'drawers', false],
  ['a number', 4, false],
];

for (const [name, sample, valid] of SAMPLES) {
  test(`sketch node shape: ${name} is ${valid ? 'accepted' : 'refused'} by the spec's schema and the domain alike`, () => {
    assert.equal(sketchNodeSchema.safeParse(sample).success, valid, 'sketchNodeSchema');
    assert.equal(sketchNodeShapeProblems(sample, 'layout').length === 0, valid, 'sketchNodeShapeProblems');
  });
}

test('sketch node shape: problems name the place they are in', () => {
  assert.deepEqual(sketchNodeShapeProblems({ ...cell, count: 41 }, 'layout').map(p => p.path), ['layout.count']);
  assert.deepEqual(sketchNodeShapeProblems({ axis: 'v', at: 40, a: cell }, 'layout').map(p => p.path), ['layout.b']);
  assert.deepEqual(sketchNodeShapeProblems({ axis: 'h', at: 30, a: cell, b: { axis: 'v', at: 10, a: { fill: 'x', front: 'open' }, b: cell } }, 'layout')
    .map(p => p.path), ['layout.b.a.fill']);
  assert.deepEqual(sketchNodeShapeProblems({ ...cell, colour: 'red' }, 'layout').map(p => p.path), ['layout.colour']);
});

test('a layout field is checked by the same rule, at its own path', () => {
  const field = { kind: 'shaped', problems: sketchNodeShapeProblems, key: 'layout', label: 'Layout', optional: true } as const;
  assert.deepEqual(checkField(field, cell, () => false), []);
  assert.deepEqual(checkField(field, undefined, () => false), []);
  assert.deepEqual(checkField({ ...field, optional: undefined }, undefined, () => false), [{ path: 'layout', message: 'is required' }]);
  assert.deepEqual(checkField(field, { axis: 'v', at: 40, a: { ...cell, count: 41 } }, () => false, 'own[0].layout').map(p => p.path),
    ['own[0].layout.a.count', 'own[0].layout.b']);
});
