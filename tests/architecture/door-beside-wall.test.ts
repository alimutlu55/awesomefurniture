import { leafSwing } from '../../src/furniture/domain/drawings/leaf-swing';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLATFORM_OFFER } from './platform-offer';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createEngineReport } from '../../src/spec/application/engine-report';
import { drawingInputOf } from '../../src/layout/application/scene-input';
import { createEngineService } from '../../src/checks/application/engine-service';
import { createOfferedFixes } from '../../src/checks/application/offered-fixes';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { swing } from '../../src/checks/domain/drawings/manufacturing-rules/swing';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { makePlacedPiece } from '../../src/build/domain/make-parts';
import { PUSH_TO_OPEN } from '../../src/catalogue/domain/wardrobe/handles';
import { readPiece } from '../../src/checks/domain/practice/read-piece';
import { STOP_90 } from '../../src/furniture/domain/wardrobe/hinges';
import { hinge } from '../../src/furniture/domain/wardrobe/hinge-rules';
import { buildModel } from '../../src/checks/domain/build-model';
import { manufacturingPack } from '../../src/checks/domain/rules/manufacturing-pack';
import { evaluate, RULE_PACKS } from '../../src/checks/domain/rules/rule-packs';
import { fixAsActions } from '../../src/spec/application/fix-actions';
import { asAgent, tap } from '../helpers/comfort';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { MENU_KINDS, hasTrait, suits } from '../../src/design/domain/wardrobe/fittings';
import { fittingHeightsOf } from '../../src/furniture/domain/wardrobe/fitting-size-values';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { createDoorRenderer } from '../../src/view-3d/presentation/door-renderer';

/** A door beside a wall hangs on the hinge it would have anywhere else, stopped square where the wall is nearer than it
 * needs to open wider. One answer, read off the room each time, for Make, the lists, the plan and the 3D view. */

const S = PLATFORM_STUDIO, { projectToScene } = createEditorMapper({ studioCtx: S }), { parseDesignSpec } = createDesignSpecCodec({ studioCtx: S });
const { renderCabinetDoors } = createDoorRenderer({ studioCtx: S });

/** A wardrobe, 60 cm wide unless told, with one door, hinged on its left, `from` cm from the left wall of a wide room. */
function besideWall(from: number, change: (state: EditorDesign) => void = () => {}, width = 60): EditorScene {
  const built = buildFromSpec(parseDesignSpec({ specVersion: 1, room: { width: 400, depth: 300 }, wardrobes: [{ against: 1, from, width, doors: 'hinged' }] }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const scene = projectToScene(built.project)! as EditorScene, { state } = scene.wardrobes[0]!;
  Object.assign(state, { n: 1, secs: [[], [], [], [], [], []], dividers: [] });
  change(state);
  return scene;
}
const placed = (scene: EditorScene) => placePieces(S, drawingInputOf(scene));
/** What every reader says of the first piece's first door: its hinge and how far it opens. */
function read(scene: EditorScene) {
  const pieces = placed(scene), piece = pieces.find(p => p.id === scene.wardrobes[0]!.id)!, design = piece.design, made = makePlacedPiece(S, piece, pieces)!;
  const f = piecefronts(S, design).fronts.find(q => q.opens === 'side')!, rows = hardwareList(S, pieces).flatMap(t => t.rows);
  const mat = new THREE.MeshStandardMaterial(), box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, g?: THREE.Object3D) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); g?.add(mesh); return mesh;
  };
  const pivots = renderCabinetDoors(design as never, createWardrobeGeometry(S, () => design as never).widths(), new THREE.Group(),
    box as never, (() => new THREE.Group()) as never, { M: () => mat } as never, mat, mat, undefined, [], [], piece.sides);
  const degrees = (angle: number) => Math.round(angle * 180 / Math.PI);
  return {
    bought: made.buy.filter(b => b.kind === 'hinge').map(b => b.size),
    make: made.motions.flatMap(m => m?.kind === 'swing' ? [degrees(m.angle)] : []),
    view: pivots.flatMap(p => p.userData.frontMotion?.motion.kind === 'swing' ? [degrees(p.userData.frontMotion.motion.angle)] : []),
    plan: leafSwing(S, piece, f).angle,
    said: readPiece(S, piece, pieces, drawingInputOf(scene).studio).fronts.map(q => q.stopsAt90 ?? false),
    listed: rows.filter(r => /hinge|stop/i.test(r[0]!)).map(r => r[0]!),
    swings: swing(S, drawingInputOf(scene), pieces),
  };
}
const name = (role: string) => hinge(S, role).name, size = (role: string) => hinge(S, role).size;

test('5 cm from a wall a door hangs on the standard hinge stopped at 90°, and Make, the lists, the plan and the 3D view all say so', () => {
  const door = read(besideWall(5));
  assert.deepEqual(door.bought, [size('standard') + ' + ' + STOP_90]);
  assert.deepEqual(door.listed, [name('standard'), STOP_90]);
  assert.deepEqual([door.make, door.view, door.plan], [[90], [90], 90]);
  assert.deepEqual(door.said, [true], 'an agent is told the same');
  assert.deepEqual(door.swings, [], 'it opens square with its handle clear of the wall');
});

test('30 cm from the wall it opens as far as its hinge does, with no stop; so it does once the piece is moved away', () => {
  const door = read(besideWall(30));
  assert.deepEqual([door.bought, door.listed], [[size('standard')], [name('standard')]]);
  assert.deepEqual([door.make, door.view, door.plan, door.said, door.swings], [[110], [110], 110, [false], []]);
  // Nothing was saved on the piece: its room says it each time.
  const scene = besideWall(5), before = JSON.stringify(scene.wardrobes[0]!.state);
  assert.equal(read(scene).plan, 90);
  scene.wardrobes[0]!.x += 25;
  assert.equal(read(scene).plan, 110);
  assert.equal(JSON.stringify(scene.wardrobes[0]!.state), before);
});

test('the stop starts where the wall is nearer than the door reaches past square, its handle standing out of it', () => {
  // A 60 cm leaf at 110° stands 20.5 cm past its hinge, its bar handle 3 cm more.
  assert.deepEqual([22, 25].map(from => read(besideWall(from)).plan), [90, 110]);
  // Without a handle the leaf alone needs the room.
  const pushed = (state: EditorDesign) => { state.materials = { ...state.materials, handleFinish: PUSH_TO_OPEN } as never; };
  assert.deepEqual([19, 22].map(from => read(besideWall(from, pushed)).plan), [90, 110]);
});

test('beside another cabinet the hinge is the one it was: 155°, no stop', () => {
  const scene = besideWall(100), [c] = scene.wardrobes;
  scene.wardrobes.push({ ...structuredClone(c!), id: 2, x: c!.x - 60 });
  const door = read(scene);
  assert.deepEqual([door.bought, door.make, door.view, door.plan], [[size('wide')], [155], [155], 155]);
});

test('a hinge chosen for the door or for doors by a wall is kept, with the stop', () => {
  const own = read(besideWall(5, state => { state.fronts = { ...state.fronts, leaves: { '0.0': { hingeKind: 'widest' } } }; }));
  assert.deepEqual([own.bought, own.plan], [[size('widest') + ' + ' + STOP_90], 90]);
  const chosen = read(besideWall(5, state => { state.fronts = { ...state.fronts, hinges: { wide: 'widest' } }; }));
  assert.deepEqual([chosen.bought, chosen.plan], [[size('widest') + ' + ' + STOP_90], 90]);
});

test('over a basket it is the zero-protrusion hinge, stopped the same', () => {
  const door = read(besideWall(5, state => { state.secs = [[{ k: 'basket', h: 32 }], [], [], [], [], []] as never; }));
  assert.deepEqual([door.bought, door.make, door.view], [[size('zero') + ' + ' + STOP_90], [90], [90]]);
});

test('against the wall Design check asks for 40 mm, and its button puts that strip on in one undo step, as an agent\'s action does', () => {
  const scene = besideWall(0), id = scene.wardrobes[0]!.id, found = (s: EditorScene) => evaluate(S, buildModel(S, drawingInputOf(s)), [manufacturingPack]).findings.filter(f => f.id.includes('swing:'));
  const [f, ...more] = found(scene);
  assert.ok(f);
  assert.deepEqual(more, []);
  assert.deepEqual([f.limit, f.measured], [{ value: 40, unit: 'mm' }, { value: 0, unit: 'mm' }]);
  const fix = f.fixes[0]!;
  assert.deepEqual(fix, { label: 'Add a 40 mm filler strip', action: { kind: 'wall-strip', piece: id, side: 'left', width: 4 } });
  assert.deepEqual(fixAsActions(fix.action, 1), [{ do: 'filler-strip', piece: 1, side: 'left', width: 4 }]);
  const tapped = tap(scene, fix.action), agent = asAgent(scene, fix.action);
  assert.deepEqual([tapped.done, tapped.undo, tapped.said], [true, 1, []]);
  assert.deepEqual(agent.problems, []);
  for (const after of [tapped.scene, agent.scene!]) {
    const { state } = after.wardrobes[0]!;
    assert.deepEqual([state.wallStrips, state.w], [{ left: 4 }, 56], 'the carcass gives way to the strip, its other side stays');
    assert.deepEqual(found(after), [], 'the door opens square');
    assert.deepEqual(evaluate(S, buildModel(S, drawingInputOf(after)), RULE_PACKS).findings.filter(q => /left over|filler/.test(q.title + q.why)), [], 'and nothing asks for the strip that is there');
    assert.equal(read(after).plan, 90);
  }
});

// A narrow wardrobe in a corner, its section 45.4 cm wide: made 4 cm narrower, the clothes in it would have no room, so the
// strip was offered and then refused.
test('where the inside needs the piece as wide as it is, the strip stays in words: nothing to tap, no action for an agent', () => {
  /** The finding on the door by the wall, as the panel shows it and as an agent is told it. */
  const shown = (scene: EditorScene) => {
    const service = createEngineService({ studioCtx: S, currency: () => 'eur' });
    service.refresh(scene);
    const told = createEngineReport({ studioCtx: S }).engineReport(drawingInputOf(scene), 'eur', { includePrices: false, asActions: true }).findings.filter(f => f.title.includes('then meets wall'));
    return { panel: service.current()!.evaluation.findings.filter(f => f.id.includes('swing:')), told };
  };
  const scene = besideWall(0, state => { state.secs[0]!.push({ k: 'short', h: 100, y: 0, purpose: 'short' }); }, 49), { panel: [f, ...more], told } = shown(scene);
  assert.ok(f);
  assert.deepEqual(more, []);
  const strip = { label: 'Add a 40 mm filler strip', action: { kind: 'wall-strip' as const, piece: scene.wardrobes[0]!.id, side: 'left' as const, width: 4 } };
  assert.equal(tap(scene, strip.action).done, false, 'the editor refuses it');
  assert.deepEqual(f.fixes.map(x => x.action.kind), ['select-piece']);
  assert.match(f.why, /a filler at least 40 mm wide beside it gives its handle room/);
  assert.deepEqual(told.map(t => [t.fixes, t.apply]), [[[], undefined]]);
  // Said as the rule alone, a finding gets the words of the button it loses.
  const input = drawingInputOf(scene), bare = { ...f, why: 'A door opens clear of walls', fixes: [strip, ...f.fixes] }, all = { revision: '', ready: true, counts: { blocking: 0, warning: 1, advice: 0 } };
  assert.deepEqual(createOfferedFixes({ studioCtx: S }).offered(input, { ...all, findings: [bare] }).findings, [{ ...bare, why: 'A door opens clear of walls. Add a 40 mm filler strip.', fixes: f.fixes }]);
  // Where it goes on, it is offered to both.
  const goes = shown(besideWall(0));
  assert.deepEqual(goes.panel.map(q => q.fixes.map(x => x.action.kind)), [['wall-strip', 'select-piece']]);
  assert.deepEqual(goes.told.map(t => t.apply), [[{ fix: strip.label, actions: [{ do: 'filler-strip', piece: 1, side: 'left', width: 4 }] }]]);
});

test('whatever pulls out behind a door stopped by a wall still comes out: drawers, baskets, racks, trays', () => {
  const kinds: string[] = MENU_KINDS.filter(k => suits(k, 'wardrobe') && hasTrait(k, 'pullout'));
  assert.ok(kinds.includes('drawer') && kinds.length >= 3, kinds.join());
  // One of each alone, and inner drawers one over another.
  const inside = [...kinds.map(k => [k]), ['drawer', 'drawer', 'drawer']];
  for (const ks of inside) for (const side of ['left', 'right'] as const) {
    const scene = besideWall(side === 'left' ? 5 : 335, state => {
      const height = (k: string) => { const { min, max } = fittingHeightsOf(state, k); return Math.min(max, Math.max(min, 25)); };
      state.secs = [ks.map(k => ({ k, h: height(k) })), [], [], [], [], []] as never;
      state.fronts = { ...state.fronts, leaves: { '0.0': { hinge: side } } };
    });
    const pieces = placed(scene), made = makePlacedPiece(S, pieces[0]!, pieces)!, told = `${ks.join()} ${side}`;
    assert.deepEqual(made.buy.filter(b => b.kind === 'hinge').map(b => b.size), [size('zero') + ' + ' + STOP_90], told);
    assert.deepEqual(made.opens.flatMap(m => m?.kind === 'swing' ? [Math.round(m.angle * 180 / Math.PI)] : []), [90], told);
    assert.deepEqual(verifyPiece(S, made).map(f => f.what), [], told);
  }
});
