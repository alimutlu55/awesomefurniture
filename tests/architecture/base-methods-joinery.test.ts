import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { pieceMethods } from '../../src/domain/construction/piece-methods';
import { cuttingList } from '../../src/domain/drawings/cutting-list';
import { hardwareList } from '../../src/domain/drawings/hardware-list';
import { placePieces, type DrawingInput } from '../../src/domain/drawings/room-pieces';
import { inspect } from '../../src/domain/engine/inspect';
import { kitchenSpans } from '../../src/domain/kitchen/kitchen-runs';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createMakePanelTabs } from '../../src/presentation/make/make-panel-tabs';
import { alone } from './rule-fixtures';

/** B28 with joinery installed (own file: it installs a catalog for the whole process): joinery puts its wardrobes on its
 * own Sockel 120 legs at its 12 cm plinth, with a plinth board set back 6 cm; its kitchen units stand on them too. */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testStudio = studioContext(testCatalog);
const { hardwareDisplay } = createMakePanelTabs({ studioCtx: testStudio });
const catalog = studioContext(testCatalog);
const blocking = (input: DrawingInput) => inspect(testStudio, input, { profiles: [] }).evaluation.findings.filter(f => f.severity === 'blocking');

function newWardrobe(over: Partial<EditorDesign> = {}) {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const added = createSceneCommands(() => scene, { studioCtx: catalog }).addCabinet();
  assert.ok(added);
  return { ...added.state, ...over } as EditorDesign;
}

test('joinery · a wardrobe on 120 mm Sockel 120 legs with its own plinth board', () => {
  // joinery starts a wardrobe at 240 × 240 × 60 (B51), whose one 2254 × 2374 mm back is larger than a sheet on any base
  // (a manufacturing finding of its own); the handoff's 200 × 230 × 60 piece, one bay, on joinery's 12 cm plinth.
  const stamped = newWardrobe();
  assert.deepEqual([stamped.w, stamped.h, stamped.d, stamped.n, stamped.plinthHeight], [240, 240, 60, 1, 12]);
  const design = newWardrobe({ w: 200, h: 230 });
<<<<<<< HEAD
  assert.deepEqual(pieceMethods(design), { base: 'legs', corner: 'butt', 'top-edge': 'square', carcass: 'top-over-sides', joints: 'confirmat', back: 'nailed', skirting: 'taken-off' });
=======
  assert.deepEqual(pieceMethods(design), { base: 'legs', corner: 'butt', 'top-edge': 'square', carcass: 'top-over-sides', joints: 'confirmat', back: 'nailed', 'drawer-box': 'knock-down' });
>>>>>>> origin/feature/makers-review
  const mp = makePiece(testStudio, alone(design), 1)!;
  // The front row stands behind the plinth board: 60 − 6 (setback) − 1.9 (joinery's 19 mm carcass stock) − 2.2 (half the
  // leg's 44 mm foot) = 49.9 cm.
  const legs = mp.fittings.filter(f => f.kind === 'leg'), clips = mp.fittings.filter(f => f.kind === 'plinthClip');
  assert.deepEqual(legs.map(f => [f.at[0], f.at[2], f.size, f.item]), [[5, 5, '120', 'b:joinery:sockel-120'],
    [195, 5, '120', 'b:joinery:sockel-120'], [5, 49.9, '120', 'b:joinery:sockel-120'], [195, 49.9, '120', 'b:joinery:sockel-120']]);
  const legLine = mp.buy.find(line => line.kind === 'leg')!;
  assert.equal(hardwareDisplay(legLine).name, 'Sockel 120 · SK120');
  const boards = mp.boards.filter(b => b.name === 'Plinth board');
  assert.equal(boards.length, 1);
  const [board] = boards;
  assert.deepEqual([board!.x1 - board!.x0, board!.y1 - board!.y0, design.d - board!.z1], [200, 12, 6]);
  assert.equal(clips.length, 2);
  assert.ok(clips.every(f => mp.boards[f.boards[0]!] === board));
  assert.ok(mp.boards.filter(b => b.name === 'Side').every(b => b.y0 === 12), 'the sides stand from 12 cm');
  assert.equal(mp.boards.some(b => b.name === 'Plinth rail' || b.name === 'Plinth bearer'), false);
  assert.deepEqual(verifyPiece(testStudio, mp), []);
  assert.deepEqual(blocking(alone(design)), []);
  const pieces = placePieces(testStudio, alone(design));
  const rows = hardwareList(testStudio, pieces).flatMap(table => table.rows);
  assert.ok(rows.some(row => row[0] === 'Sockel 120 · SK120'), JSON.stringify(rows));
  assert.ok(rows.some(row => /Plinth clip/.test(row[0] ?? '')), JSON.stringify(rows));
  assert.ok(cuttingList(testStudio, pieces).flatMap(table => table.rows).some(row => row[1] === 'Plinth board' && row[3] === '2000' && row[4] === '120'));

  const two = makePiece(testStudio, alone(newWardrobe({ w: 200, h: 230, n: 3, wt: [1, 1, 1] })), 1)!;
  assert.equal(two.fittings.filter(f => f.kind === 'leg').length, 8);
  assert.equal(two.fittings.filter(f => f.kind === 'plinthClip').length, 4);
  assert.deepEqual(verifyPiece(testStudio, two), []);
});

test('joinery · a kitchen run of three base units on 120 mm legs', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene, { studioCtx: catalog });
  const units = [0, 60, 120].map((x, i) => {
    const added = commands.addKitchenUnit('base');
    assert.ok(added);
    return { id: i + 1, name: `K${i + 1}`, x, y: 0, z: 0, angle: 0, design: added.state as EditorDesign };
  });
  const input: DrawingInput = { pieces: units };
  for (const { id, design } of units) {
    assert.equal(design.plinthHeight, 12);
    const mp = makePiece(testStudio, input, id)!;
    assert.deepEqual(mp.fittings.filter(f => f.kind === 'leg').map(f => f.size), ['120', '120', '120', '120']);
    assert.equal(mp.boards.some(b => b.stock === 'plinth'), false, 'no plinth board of its own');
    assert.deepEqual(verifyPiece(testStudio, mp), []);
  }
  const plinths = kitchenSpans(testStudio, units.map(u => ({ id: u.id, x: u.x, y: u.y, z: u.z, angle: u.angle, state: u.design }))).filter(s => s.kind === 'plinth');
  assert.deepEqual(plinths.map(s => [s.units, s.height]), [[[1, 2, 3], 12]]);
  assert.deepEqual(blocking(input), []);
});
