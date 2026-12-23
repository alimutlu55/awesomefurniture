import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStudio } from '../../src/design/domain/studio/studio-templates';
import { moveCorner, translateStudio } from '../../src/room/domain/studio-edit';
import { alignments, gapsAround, nearerWallEnds, wallEndsAround, type PlacedBox } from '../../src/room/domain/scene-gaps';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { cornerAngle, snapCorner, wardrobeGap } from '../../src/room/presentation/studio-drag';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

/** The measuring assistant: what a carpenter reads around a wardrobe or a wall while moving or resizing it. */

const bedroom = () => translateStudio(createStudio('bedroom'), 0, -30);
const box = (o: Partial<PlacedBox> = {}): PlacedBox => ({ id: 1, x: -80, z: 0, angle: 0, w: 200, d: 60, h: 230, ...o });
const read = (gaps: ReturnType<typeof gapsAround>) => Object.fromEntries(gaps.map(g => [g.side, g.distance]));

test('gaps to the side wall, the next wardrobe, the wall behind, the room in front and the ceiling', () => {
  const a = box(), b = box({ id: 2, x: 130, w: 120 });
  const gaps = gapsAround(a, [a, b], bedroom(), ['left', 'right', 'back', 'front', 'top']);
  assert.deepEqual(read(gaps), { left: 20, right: 50, back: 0, front: 290, top: 30 });
  assert.equal(gaps.find(g => g.side === 'right')!.target, 'wardrobe');
  assert.equal(gaps.find(g => g.side === 'top')!.target, 'ceiling');
  assert.deepEqual(read(gapsAround(a, [a], undefined, ['left', 'right', 'top'])), {}, 'on an open floor, nothing to measure to');
  const wallCab = box({ id: 3, x: -120, y: 142, w: 60, d: 35, h: 117.4 }), floorBase = box({ id: 4, x: -190, y: 0, w: 60, d: 58, h: 87 });
  assert.equal(gapsAround(wallCab, [wallCab, floorBase], bedroom(), ['left'])[0]?.target, 'wall', 'a wall cabinet ignores a floor cabinet below its height and measures to the wall');
  const underCab = box({ id: 5, x: -120, y: 0, w: 60, d: 58, h: 86 }), upperCab = box({ id: 6, x: -120, y: 142, w: 60, d: 35, h: 70 });
  const vGaps = gapsAround(upperCab, [upperCab, underCab], bedroom(), ['top', 'bottom']);
  assert.deepEqual(read(vGaps), { top: 48, bottom: 56 }, 'vertical gaps measure to the ceiling above and the base cabinet below');
  assert.equal(vGaps.find(g => g.side === 'bottom')!.target, 'wardrobe');
  const floorVGaps = gapsAround(upperCab, [upperCab], bedroom(), ['bottom']);
  assert.deepEqual(read(floorVGaps), { bottom: 142 }, 'with no cabinet below, bottom measures to the floor');
  assert.equal(floorVGaps[0]!.target, 'floor');
});

test('a gap is the smallest of three readings, as a tape at the top, middle and bottom of an opening', () => {
  // The left wall leans in at the front: the gap is smaller there than at the back.
  const room = moveCorner(PLATFORM_STUDIO, bedroom(), 'c4', -186, 320)!, a = box();
  const left = gapsAround(a, [a], room, ['left'])[0]!;
  assert.ok(left.distance < 20, 'smaller than at the back wall: ' + left.distance);
});

test('beside a wardrobe, where the wall behind it ends or a doorway in it starts', () => {
  // One free wall 300 cm long, its room side towards +z; a 60 cm unit against it, 70 cm from its left end.
  const wall = { template: 'custom' as const, openings: [] as { id: string; wall: string; kind: 'door'; offset: number; width: number; height: number; sill: number }[],
    corners: [{ id: 'c1', x: 0, z: 0 }, { id: 'c2', x: 300, z: 0 }], walls: [{ id: 'w1', a: 'c1', b: 'c2', thickness: 10, height: 260 }] };
  const unit = box({ x: 100, z: 35, w: 60, d: 60, h: 215 });
  assert.deepEqual(read(gapsAround(unit, [unit], wall, ['left', 'right'])), {}, 'nothing beside it to hit');
  assert.deepEqual(read(wallEndsAround(unit, wall, ['left', 'right'])), { left: 70, right: 170 });
  wall.openings.push({ id: 'o1', wall: 'w1', kind: 'door', offset: 200, width: 90, height: 205, sill: 0 });
  const ends = wallEndsAround(unit, wall, ['left', 'right']);
  assert.deepEqual(read(ends), { left: 70, right: 25 }, 'to the doorway');
  assert.equal(ends[0]!.target, 'wall-end');
  assert.deepEqual(read(wallEndsAround(box({ x: 200, z: 35, w: 120, d: 60 }), wall, ['left', 'right'])), { left: 140, right: 40 }, 'a doorway it covers is no end');
  assert.deepEqual(read(wallEndsAround(box({ x: 100, z: 135, w: 60, d: 60 }), wall, ['left', 'right'])), {}, 'away from the wall');
  // A wall beside it nearer than the end counts; one farther does not.
  const side = { side: 'right' as const, distance: 10, from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 0 }, target: 'wall' as const };
  assert.deepEqual(read(nearerWallEnds([side], ends)), { right: 10, left: 70 });
  assert.deepEqual(read(nearerWallEnds([{ ...side, distance: 90 }], ends)), { right: 25, left: 70 });
});

test('what it lines up with: centred, flush, fronts in line, tops level', () => {
  const room = bedroom(), mid = box({ x: 0 });
  assert.deepEqual(alignments(mid, gapsAround(mid, [mid], room, ['left', 'right']), [mid]).map(a => a.kind), ['centred']);
  const a = box({ x: -90 }), b = box({ id: 2, x: 110 });
  const kinds = alignments(a, gapsAround(a, [a, b], room, ['left', 'right', 'back']), [a, b]).map(x => x.kind);
  assert.deepEqual(kinds.sort(), ['flush', 'fronts', 'tops'], 'touching its neighbour, fronts in line, tops level');
});

function makeScene(): { scene: EditorScene; commands: ReturnType<typeof createSceneCommands> } {
  const scene: EditorScene = { activeWardrobe: 1, nextWardrobeId: 3, studio: bedroom(), wardrobes: [
    { id: 1, name: 'W1', x: -80, y: 0, z: 0, angle: 0, state: createEditorState(platform) },
    { id: 2, name: 'W2', x: 130, y: 0, z: 0, angle: 0, state: { ...createEditorState(platform), w: 120, n: 1 } }] };
  return { scene, commands: createSceneCommands(() => scene, { studioCtx: platformPort }) };
}

test('dragged close to lining up, a wardrobe snaps: touching its neighbour, or its front in line', () => {
  const { scene, commands } = makeScene();
  const w = scene.wardrobes[0]!;
  Object.assign(w, { x: -34 });
  assert.deepEqual(commands.alignSnap(w, 6), { x: -30, z: 0 }, 'touching the next wardrobe');
  Object.assign(w, { x: -110 });
  assert.deepEqual(commands.alignSnap(w, 6), { x: -110, z: 0 }, 'nothing within reach: stays');
  Object.assign(w, { x: -80, z: 4 });
  assert.deepEqual(commands.alignSnap(w, 6), { x: -80, z: 0 }, 'front in line with its neighbour');
});

test('pressed against the wall behind it, a dragged wardrobe still slides along it', () => {
  const { scene, commands } = makeScene();
  commands.previewTranslation(1, { x: -60, y: 0, z: -8 });
  assert.equal(scene.wardrobes[0]!.x, -60, 'moved along the wall');
  assert.equal(scene.wardrobes[0]!.z, 0, 'not into it');
});

test('a dragged corner shows its angle and snaps straight or parallel to another wall', () => {
  const room = bedroom();
  assert.equal(cornerAngle(room, 'c2')!.label, '90°');
  assert.equal(cornerAngle(room, 'c2')!.info, false, 'square: shown green');
  const leaning = moveCorner(PLATFORM_STUDIO, room, 'c2', 230, -30)!;
  assert.match(cornerAngle(leaning, 'c2')!.label, /^\d+(\.5)?°$/, 'a plain reading when not square');
  assert.equal(cornerAngle(leaning, 'c2')!.info, true);
  // Two walls along a diagonal meet at c9: dragged near their line, it snaps straight (one straight run).
  const run = { template: 'custom' as const, openings: [], corners: [{ id: 'c1', x: 0, z: 0 }, { id: 'c9', x: 50, z: 50 }, { id: 'c2', x: 100, z: 100 }],
    walls: [{ id: 'w1', a: 'c1', b: 'c9', thickness: 12, height: 260 }, { id: 'w2', a: 'c9', b: 'c2', thickness: 12, height: 260 }] };
  const straight = snapCorner(run, 'c9', { x: 52, z: 49 }, { x: null, z: null, ray: null, join: null }, 4);
  assert.ok(Math.abs(straight.at.x - 50.5) < 1e-9 && Math.abs(straight.at.z - 50.5) < 1e-9, 'on the line: ' + JSON.stringify(straight.at));
  assert.equal(straight.guides[0]!.label, 'Straight');
  assert.equal(cornerAngle({ ...run, corners: run.corners.map(c => c.id === 'c9' ? { ...c, ...straight.at } : c) }, 'c9')!.label, '180°');
  // A free wall drawn near the direction of a wall at 30° snaps parallel to it.
  const free = { template: 'custom' as const, openings: [], corners: [{ id: 'c1', x: 0, z: 0 }, { id: 'c2', x: 173.2, z: 100 }, { id: 'c5', x: 0, z: 300 }, { id: 'c6', x: 100, z: 300 }],
    walls: [{ id: 'w1', a: 'c1', b: 'c2', thickness: 12, height: 260 }, { id: 'w5', a: 'c5', b: 'c6', thickness: 12, height: 260 }] };
  const parallel = snapCorner(free, 'c6', { x: 130, z: 377.5 }, { x: null, z: null, ray: null, join: null }, 4);
  assert.equal(parallel.guides[0]?.label, 'Parallel');
  const dx = parallel.at.x, dz = parallel.at.z - 300;
  assert.ok(Math.abs(Math.atan2(dz, dx) * 180 / Math.PI - 30) < .01, 'at 30°, parallel to the other wall');
});

test('a wall pushed towards a wardrobe shows the gap to it', () => {
  const room = bedroom(), w = room.walls[0]!;
  const gap = wardrobeGap(room, w, [{ id: 1, x: -80, z: 60, angle: 0, w: 200, d: 60 }], new Set())!;
  assert.equal(gap.text, '60 cm');
  assert.equal(wardrobeGap(room, w, [{ id: 1, x: -80, z: 0, angle: 0, w: 200, d: 60 }], new Set()), null, 'touching: nothing to read');
  assert.equal(wardrobeGap(room, w, [{ id: 1, x: -80, z: 0, angle: 0, w: 200, d: 60 }], new Set([1])), null, 'one going with the wall is left out');
});

test('a quarter turn from its neighbour (an L-shaped run), a piece lines its side up with the front, and says so', async () => {
  const { cornerMoves } = await import('../../src/room/domain/scene-gaps');
  // A along the back wall facing +z, its front at z = 30; B a quarter turn, its side 3 cm short of A's front plane.
  const a = box({ id: 1, x: 0, z: 0, w: 200, d: 60 }), b = box({ id: 2, x: -150, z: 33 + 30, angle: 90, w: 60, d: 60 });
  const moves = cornerMoves(b, a).across.map(m => Math.round(m.move * 10) / 10);
  assert.ok(moves.includes(-3) || moves.includes(3), 'a move of 3 cm puts a side in A\'s front plane: ' + moves);
  const lined = box({ ...b, z: 30 + 30 });
  assert.ok(alignments(lined, [], [a, lined]).some(x => x.kind === 'fronts' && x.other === 1), 'in line: the fronts guide shows');
  assert.deepEqual(cornerMoves(box({ id: 3, x: 0, z: 0 }), a).across, [], 'not a quarter turn: nothing');
  const { scene, commands } = makeScene();
  // W1's front is at z = d / 2; the turned W2 (120 wide along z) is 2 cm short of putting its side there.
  const front = scene.wardrobes[0]!.state.d / 2;
  scene.wardrobes[1]!.angle = 90; Object.assign(scene.wardrobes[1]!, { x: 60, z: front + 60 + 2, state: { ...scene.wardrobes[1]!.state, w: 120, d: 60 } });
  assert.deepEqual(commands.alignSnap(scene.wardrobes[1]!, 6), { x: 60, z: front + 60 }, 'the turned piece is pulled into line');
});

test('gaps in a large scene: pieces beyond reach are culled without changing a reading, and it stays fast', () => {
  const room = bedroom(), a = box();
  const near = [a, box({ id: 2, x: 130, w: 120 })];
  const crowd = [...near, ...Array.from({ length: 400 }, (_, i) => box({ id: 10 + i, x: 2000 + (i % 20) * 250, z: 2000 + Math.floor(i / 20) * 250 }))];
  const sides = ['left', 'right', 'back', 'front', 'top'] as const;
  assert.deepEqual(gapsAround(a, crowd, room, sides), gapsAround(a, near, room, sides), 'far pieces never change a gap');
  const t0 = performance.now();
  for (let n = 0; n < 200; n++) gapsAround(a, crowd, room, sides);
  const each = (performance.now() - t0) / 200;
  assert.ok(each < 4, 'one pointer move with 400 pieces in the scene takes ' + each.toFixed(2) + ' ms');
});
