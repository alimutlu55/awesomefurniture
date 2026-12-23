import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStudio } from '../../src/design/domain/studio/studio-templates';
import { wallFace } from '../../src/design/domain/studio/studio';
import { createSurfaceShapeBackend } from '../../src/room/presentation/shape-editor-backend';
import type { Studio } from '../../src/design/domain/studio/studio';

/** A wall's Size (the Shape editor) offers its length inside the room, and typing it resizes the wall, not its outline. */
function backend(withLength = true) {
  const studio: Studio = createStudio('bedroom'), calls: [string, number][] = [], reports: string[] = [];
  const sceneCommands = {
    editStudio: () => true, followCeilings: () => false,
    ...withLength ? { resizeWallLength: (id: string, length: number) => { calls.push([id, length]); return true; } } : {},
  };
  const callbacks = { redraw() {}, rebuild() {}, refresh() {}, report(m: string) { reports.push(m); }, history() {}, viewChanged() {} };
  const model = { scene: { studio, wardrobes: [] }, snapshot: () => '', restore() {} } as never;
  return { studio, calls, reports, shape: createSurfaceShapeBackend({ studioCtx: PLATFORM_STUDIO, model, sceneCommands, callbacks }) };
}

test('a wall with nothing picked offers its length inside the room, and typing it resizes the wall', () => {
  const { studio, calls, shape } = backend(), wall = studio.walls[0]!, length = wallFace(studio, wall)!.length;
  const s = shape.read({ kind: 'wall', id: wall.id })!;
  const field = shape.fields(s, s.points, null).find(f => f.key === 'length');
  assert.ok(field, 'a Length field');
  assert.equal(field.label, 'Length');
  assert.ok(Math.abs(field.value - length) < 1e-6, 'its value is the wall length inside the room');
  assert.equal(shape.field('length', length - 1.3, s, null), true);
  assert.deepEqual(calls, [[wall.id, length - 1.3]], 'the typed length goes to the wall, exactly');
});

test('no Length field where something on the wall is picked or nothing can resize walls', () => {
  const { studio, shape } = backend(), wall = studio.walls[0]!, s = shape.read({ kind: 'wall', id: wall.id })!;
  assert.equal(shape.fields(s, s.points, { kind: 'edge', index: 0 }).some(f => f.key === 'length' && f.label === 'Length' && f.hint), false);
  const none = backend(false), t = none.shape.read({ kind: 'wall', id: wall.id })!;
  assert.equal(none.shape.fields(t, t.points, null).some(f => f.key === 'length'), false);
});

test("a wall's first size is its length: no Width that only cuts the wall short, no From the left on a whole wall", () => {
  const { studio, shape } = backend(), wall = studio.walls[0]!, s = shape.read({ kind: 'wall', id: wall.id })!;
  const keys = shape.fields(s, s.points, null).map(f => f.key);
  assert.equal(keys[0], 'length', 'Length comes first');
  assert.equal(keys.includes('width'), false, 'the outline Width looked like the wall size but cut the wall within its face');
  assert.equal(keys.includes('left'), false, 'a wall over its whole face has nowhere to move along it');
  assert.ok(keys.includes('height') && keys.includes('thickness'));
});

test('a length out of range says why instead of quietly going back', () => {
  const { studio, calls, reports, shape } = backend(), wall = studio.walls[0]!, s = shape.read({ kind: 'wall', id: wall.id })!;
  assert.equal(shape.field('length', 3, s, null), false);
  assert.deepEqual(calls, []);
  assert.equal(reports.length, 1);
  assert.match(reports[0]!, /long/);
});

test("a picked edge's Length sets that edge, not the wall's length", () => {
  const { studio, calls, shape } = backend(), wall = studio.walls[0]!, s = shape.read({ kind: 'wall', id: wall.id })!;
  assert.equal(shape.field('length', 100, s, { kind: 'edge', index: 0 }), undefined, 'left to the drawing, which shapes the edge');
  assert.deepEqual(calls, []);
});
