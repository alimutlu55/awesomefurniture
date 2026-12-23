import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { DESIGN_SPEC_VERSION, type DesignSpec } from '../../src/spec/domain/design-spec';
import { createSeveralCommands } from '../../src/editor/application/commands/several-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { assertDecorZone } from '../../src/catalogue/domain/materials/configured-materials';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const { lineUpPieces } = createSeveralCommands({ studioCtx: PLATFORM_STUDIO });

/** Two wardrobes on one wall, the second 60 cm deep beside one 45 cm deep, and a chest on another wall. */
function room(): EditorScene {
  const spec = { specVersion: DESIGN_SPEC_VERSION, room: { width: 420, depth: 320 },
    wardrobes: [{ against: 1, from: 10, width: 120, height: 220, depth: 45 }, { against: 1, from: 150, width: 120, height: 220, depth: 60 }],
    storage: [{ piece: 'chest', against: 2, from: 40 }] } as unknown as DesignSpec;
  const built = buildFromSpec(spec, 'ready-made', { offer: PLATFORM_OFFER });
  assert.ok(built && built.ok, built && !built.ok ? JSON.stringify(built.problems) : 'it builds');
  return projectToScene(built.project)!;
}
const frontOf = (piece: EditorScene['wardrobes'][number]) => { const a = piece.angle * Math.PI / 180; return piece.x * Math.sin(a) + piece.z * Math.cos(a) + piece.state.d / 2; };

test('Line up puts the fronts of the picked pieces in line with the one that stands furthest out, and leaves the source as it was', () => {
  const scene = room(), [a, b] = scene.wardrobes, before = JSON.stringify(scene);
  assert.ok(Math.abs(frontOf(a!) - frontOf(b!)) > 10, 'they start with fronts apart');
  const lined = lineUpPieces(scene, [a!.id, b!.id]);
  assert.ok(lined.ok, lined.ok ? '' : lined.message);
  assert.equal(lined.changed, 1);
  const [a2, b2] = lined.scene.wardrobes;
  assert.ok(Math.abs(frontOf(a2!) - frontOf(b2!)) < .06, 'fronts in one line');
  assert.deepEqual([b2!.x, b2!.z], [b!.x, b!.z], 'the deeper one stays against its wall: the other comes forward to it');
  assert.equal(JSON.stringify(scene), before, 'worked out on a copy');
});

test('Line up says why it does nothing: one piece, pieces facing different ways, pieces already in line', () => {
  const scene = room(), [a, b, chest] = scene.wardrobes;
  assert.deepEqual(lineUpPieces(scene, [a!.id]), { ok: false, message: 'Select two or more pieces to line up.' });
  assert.deepEqual(lineUpPieces(scene, [a!.id, chest!.id]), { ok: false, message: 'These pieces face different ways.' });
  const lined = lineUpPieces(scene, [a!.id, b!.id]);
  assert.ok(lined.ok);
  assert.deepEqual(lineUpPieces(lined.scene, [a!.id, b!.id]), { ok: false, message: 'They are already in line, or there is no room to move them.' });
});

test('Duplicate copies each picked piece, as Duplicate copies one', () => {
  const scene = room(), [a, , chest] = scene.wardrobes;
  const copied = createSeveralCommands({ studioCtx: PLATFORM_OFFER.studioCtx }).duplicatePieces(scene, [a!.id, chest!.id]);
  assert.ok(copied.ok, copied.ok ? '' : copied.message);
  assert.equal(copied.changed, 2);
  assert.equal(copied.scene.wardrobes.length, 5);
  assert.equal(copied.scene.activeWardrobe, scene.activeWardrobe, 'the selection is as it was');
  assert.equal(scene.wardrobes.length, 3, 'worked out on a copy');
});

test('a choice of the Finish or Doors panel goes to every piece in scope in one undo step; Copy finish gives one piece\'s whole look to others', () => {
  const scene = room(), checkpoints: number[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: PLATFORM_OFFER.studioCtx, checkpoint: () => { checkpoints.push(1); } } as never);
  const ids = scene.wardrobes.map(piece => piece.id), decor = PLATFORM_OFFER.studioCtx.offered('materials').map(entry => entry.item).find(item => item.id !== scene.wardrobes[0]!.state.materials?.carcassDecorId)!;
  const changed = commands.paintSomePieces(ids, { kind: 'decor', zone: 'carcass', id: decor.id });
  assert.ok(changed >= 2, changed + ' pieces took the decor');
  assert.equal(checkpoints.length, 1, 'one undo step for all of them');
  // A look copied from the first piece: the others end with its materials.
  const [first, second] = scene.wardrobes;
  const other = PLATFORM_OFFER.studioCtx.offered('materials').map(entry => entry.item).find(item => item.id !== decor.id && item.id !== first!.state.materials?.frontDecorId)!;
  assert.equal(commands.paintSomePieces([first!.id], { kind: 'decor', zone: 'fronts', id: other.id }), 1, 'the first piece alone takes other fronts');
  assert.notEqual(second!.state.materials?.frontDecorId, other.id);
  assert.equal(commands.paintSomePieces([first!.id, second!.id], { kind: 'match', from: first!.id }), 1, 'the source itself is left out');
  assert.equal(second!.state.materials?.frontDecorId, other.id);
  assert.equal(second!.state.materials?.carcassDecorId, first!.state.materials?.carcassDecorId);
});

test('a change on several pieces: a piece that cannot take a decor stays as it was, and any other fault is heard', () => {
  const scene = room(), { studioCtx } = PLATFORM_OFFER;
  const commands = createSceneCommands(() => scene, { studioCtx, checkpoint() {} } as never), ids = scene.wardrobes.map(piece => piece.id);
  const glass = studioCtx.offered('materials').map(entry => entry.item).find(item => !item.allowedZones.includes('carcass'))!;
  assert.equal(commands.changePieces(ids, piece => { assertDecorZone(studioCtx, glass.id, 'carcass'); piece.state.w = 1; }), 0);
  assert.throws(() => commands.changePieces(ids, piece => (piece as unknown as { setDoors(): void }).setDoors()), TypeError);
});
