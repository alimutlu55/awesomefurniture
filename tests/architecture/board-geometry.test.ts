// The boards drawn in 3D are three's own rounded boxes, vertex for vertex, with the grain laid over them: the board cache
// lays their vertices itself (it leaves out the UVs three works out for a box, which `boardUVs` writes over).
import test from 'node:test';
import assert from 'node:assert/strict';
import type * as THREE from 'three';
import { boardBox, boardUVs, createBoardGeometryCache } from '../../src/presentation/viewport/board-geometry';

/** All that is drawn of a geometry, and all it says of itself. */
const drawn = (g: THREE.BufferGeometry & { readonly parameters?: unknown }) => ({ type: g.type, parameters: g.parameters, index: g.index, groups: g.groups, box: g.boundingBox,
  attributes: Object.entries(g.attributes).map(([name, at]) => [name, at.itemSize, at.normalized, Array.from(at.array)]) });

test('a board from the cache is three\'s rounded box with the grain of the board', () => {
  const cache = createBoardGeometryCache(), oak = { sizeCm: [231.1, 130], grainAxis: 'v' } as const;
  const boards: readonly (readonly [number, number, number])[] = [[1.8, 230, 58], [96.4, 1.8, 58], [60, 72.4, 1.9], [240, .4, 90], [12.34, 1.6, 45.67], [.03, 50, 50], [200, .02, 60]];
  for (const [w, h, d] of boards) for (const [seed, grain, mapping] of [[0, undefined, undefined], [7.3, 'vertical', oak], [41, 'horizontal', { ...oak, plies: 9 }]] as const) {
    assert.deepEqual(drawn(cache.get(w, h, d, seed, grain, mapping)), drawn(boardUVs(boardBox(w, h, d), seed, grain, mapping)), JSON.stringify([w, h, d, seed, grain]));
  }
});

test('two boards of the same size share no vertex the one could move for the other', () => {
  const cache = createBoardGeometryCache(), a = cache.get(60, 1.8, 40, 1), b = cache.get(60, 1.8, 40, 2), before = drawn(b);
  assert.notEqual(a, b);
  for (const at of Object.values(a.attributes)) at.array.fill(99);
  a.clearGroups();
  assert.deepEqual(drawn(b), before);
  assert.deepEqual(drawn(cache.get(60, 1.8, 40, 3)), drawn(boardUVs(boardBox(60, 1.8, 40), 3)), 'nor does a board made afterwards take the change');
});
