// Every front opens (C1): each cut front gets its motion from how it opens (fronts.ts frontMotionKind, front-motions.ts
// frontMotions). Walked over every fitting in the registry whose front opens and is cut from board, in every kitchen unit
// it goes in, and over the presets named in the task: doors swing (an appliance's too), a flap lifts, a dishwasher's
// door drops, drawers and pull-outs slide; an appliance's own face and a fixed panel stay. Angles come from the hardware.
import { frontOf } from '../../src/furniture/domain/boards/board-measures';
import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { closedKitchen } from '../helpers/closed-kitchen';
import { fittingFit } from '../../src/furniture/domain/fitting-fit';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FITTINGS, fitting, kitchenFrontOpening } from '../../src/design/domain/wardrobe/fittings';
import { createKitchenDesign, kitchenInside } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { frontMotionKind, kitchenFrontMotion, piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { frontMotions, tiltAngle, tiltPoint, type Motion } from '../../src/build/domain/front-motions';
import { APPLIANCE_KIT_ENTRY, LIFT_FITTING_ENTRY } from '../../src/catalogue/domain/hardware/hardware-registry';
import { resolveHinge } from '../../src/furniture/domain/wardrobe/hinges';
import { clampedFront } from '../../src/furniture/domain/boards/front-weight';
import { frontSolids } from '../../src/build/domain/wardrobe/front-travel';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { alone } from './rule-fixtures';

type FittingShape = { key: string; kitchen?: object; fits: { maxWidth?: number; minWidth?: number }; ownFront?: boolean };

/** A kitchen unit of `unit` holding one fitting of `kind`, filling it. */
function holding(kind: string, unit: KitchenUnitKey): EditorDesign {
  const def = fitting(kind) as unknown as FittingShape, base = closedKitchen(unit, PLATFORM_STUDIO);
  const w = Math.min(def.fits.maxWidth ?? 60, Math.max(60, def.fits.minWidth ?? 0));
  return { ...base, w, item: -1, dividers: [], secs: [[{ k: kind, h: kitchenInside(base.h, unit) }]] } as unknown as EditorDesign;
}

/** The cut fronts of a piece (doors and fronts the cutting list cuts), each with the front it is and its motion. */
function cutFronts(design: EditorDesign) {
  const placed = placePieces(PLATFORM_STUDIO, alone(design)), piece = placed[0]!, boards = pieceBoards(PLATFORM_STUDIO, piece, placed), motions = frontMotions(PLATFORM_STUDIO, piece, placed, boards);
  const { fronts } = piecefronts(PLATFORM_STUDIO, design);
  return boards.flatMap((b, i) => b.stock === 'door' || b.stock === 'front' ? [{ b, front: frontOf(fronts, b), motion: motions[i] ?? null, piece }] : []);
}

const kinds = (motion: readonly { motion: Motion | null }[]) => motion.map(m => m.motion?.kind ?? 'none');
const tiltOf = (m: Motion | null) => m?.kind === 'tilt' ? m : undefined;

test('the motion table: each type of front has its motion, an own face none', () => {
  assert.equal(frontMotionKind({ type: 'hinged' }), 'swing');
  assert.equal(frontMotionKind({ type: 'lift-up' }), 'tilt-top');
  assert.equal(frontMotionKind({ type: 'drop-down' }), 'tilt-bottom');
  assert.equal(frontMotionKind({ type: 'drawer' }), 'slide');
  assert.equal(frontMotionKind({ type: 'pull-out' }), 'slide');
  assert.equal(frontMotionKind({ type: 'sliding' }), 'glide');
  assert.equal(frontMotionKind({ type: 'fixed' }), null);
  assert.equal(frontMotionKind({ type: null }), null);
  assert.equal(frontMotionKind({ type: 'own-face' }), null, 'an oven\'s own door is the appliance\'s');
});

// Every fitting whose front opens and is cut from board, in every kitchen unit it goes in.
const opening = (FITTINGS as readonly FittingShape[]).filter(f => f.kitchen && !f.ownFront && kitchenFrontMotion(f.key) !== null);
test('the walk covers the fronts of every kind of motion', () => {
  const seen = new Set(opening.map(f => kitchenFrontMotion(f.key)));
  for (const k of ['swing', 'tilt-top', 'tilt-bottom', 'slide'] as const) assert.ok(seen.has(k), k);
});
for (const def of opening) for (const unit of (['base', 'upper', 'tall'] as const).filter(u => fittingFit(PLATFORM_STUDIO, closedKitchen(u, PLATFORM_STUDIO), def.key, 0, def.fits.minWidth ?? 0).ok)) {
  test(`${def.key} in a ${unit} unit: each of its cut fronts has a motion`, () => {
    const own = cutFronts(holding(def.key, unit)).filter(c => c.front?.item && c.front.opens === kitchenFrontOpening(def.key));
    assert.ok(own.length > 0, `${def.key}: a front is cut`);
    for (const c of own) {
      assert.ok(c.motion, `${def.key} in ${unit}: ${c.b.name} moves`);
      const want = kitchenFrontMotion(def.key);
      assert.equal(c.motion!.kind, want === 'tilt-top' || want === 'tilt-bottom' ? 'tilt' : want, `${def.key} in ${unit}: ${c.b.name}`);
    }
  });
}

test('appliances with their own face do not move: an oven, a microwave and a hood', () => {
  for (const [kind, unit] of [['oven', 'base'], ['microwave', 'upper'], ['hood', 'upper']] as const) {
    const fronts = piecefronts(PLATFORM_STUDIO, holding(kind, unit)).fronts.filter(f => f.item);
    assert.ok(fronts.length > 0 && fronts.every(f => frontMotionKind(f) === null), `${kind}: its own face stays`);
    assert.equal(kitchenFrontMotion(kind), null, kind);
  }
});

const preset = (key: string) => {
  const p = (u: KitchenUnitKey, k?: string): EditorDesign => createKitchenDesign(PLATFORM_STUDIO, u, k);
  const units: Record<string, KitchenUnitKey> = { fridge: 'tall', 'fridge-tall': 'tall', 'fridge-under': 'base', upper: 'upper', lift: 'upper',
    dishwasher: 'base', corner: 'base', drawers: 'base', cargo: 'base', 'cargo-tall': 'tall' };
  return p(units[key]!, key);
};

test('Fridge housing, Tall fridge-freezer and Under-counter fridge: their doors swing, as far as their hinge opens', () => {
  for (const key of ['fridge', 'fridge-tall', 'fridge-under']) {
    const design = preset(key), doors = cutFronts(design).filter(c => c.front?.label);
    assert.ok(doors.length >= 1, `${key}: a fridge door`);
    for (const c of doors) {
      assert.equal(c.motion?.kind, 'swing', `${key}: ${c.b.name} swings`);
      const hinge = resolveHinge(PLATFORM_STUDIO, c.front!, design, clampedFront(PLATFORM_STUDIO, design, c.front!, c.b), c.piece.sides);
      assert.ok(c.motion?.kind === 'swing' && Math.abs(c.motion.angle - hinge.angle * Math.PI / 180) < 1e-9, `${key}: the angle is its hinge's`);
    }
  }
  // A split fridge (fridge over freezer) gives two doors, each swinging.
  const split = { ...preset('fridge-tall'), fridgeSplit: 80 } as EditorDesign;
  assert.deepEqual(kinds(cutFronts(split).filter(c => c.front?.label)), ['swing', 'swing']);
});

test('Wall cabinet and a sink base unit: their doors swing', () => {
  assert.ok(kinds(cutFronts(preset('upper'))).every(k => k === 'swing'));
  const sink = holding('sink', 'base');
  assert.ok(cutFronts(sink).length > 0 && kinds(cutFronts(sink)).every(k => k === 'swing'), 'the doors under the sink swing');
});

test('Corner pull-out: the door swings and the blind panel stays', () => {
  const fronts = cutFronts(preset('corner'));
  assert.equal(fronts.find(c => c.front?.name === 'Corner pull-out door')?.motion?.kind, 'swing');
  assert.equal(fronts.find(c => c.front?.name === 'Corner blind panel')?.motion, null);
});

test('Lift-up wall cabinet lifts about its top edge as far as its lift fitting opens', () => {
  const [flap] = cutFronts(preset('lift'));
  const tilt = tiltOf(flap!.motion);
  assert.ok(tilt && tilt.edge === 'top', 'it tilts about its top');
  assert.equal(tilt!.pivot[0], flap!.b.y1);
  assert.ok(LIFT_FITTING_ENTRY.motion && 'maxAngleDeg' in LIFT_FITTING_ENTRY.motion);
  assert.ok(Math.abs(tilt!.angle - LIFT_FITTING_ENTRY.motion.maxAngleDeg * Math.PI / 180) < 1e-9, 'its angle is the lift fitting\'s');
  // Opened, its lower edge comes out in front of the unit and up.
  const [y, z] = tiltPoint(tilt!, 1, flap!.b.y0, flap!.b.z1);
  assert.ok(z > flap!.b.z1 + 10 && y > flap!.b.y0 + 10, 'its lower edge rises out');
});

test('Dishwasher drops about its bottom edge as far as the appliance lets it', () => {
  const door = cutFronts(preset('dishwasher')).find(c => c.front?.label);
  const tilt = tiltOf(door!.motion);
  assert.ok(tilt && tilt.edge === 'bottom', 'it drops about its bottom');
  assert.ok(APPLIANCE_KIT_ENTRY.motion && 'maxAngleDeg' in APPLIANCE_KIT_ENTRY.motion);
  assert.equal(tilt!.angle, tiltAngle('bottom'));
  assert.ok(Math.abs(tilt!.angle - APPLIANCE_KIT_ENTRY.motion.maxAngleDeg * Math.PI / 180) < 1e-9);
  // Open, the door lies flat in front of the unit at the height of its lower edge.
  const [y, z] = tiltPoint(tilt!, 1, door!.b.y1, door!.b.z1);
  assert.ok(Math.abs(y - door!.b.y0) < 1e-6 && z > door!.b.z1 + 40, 'it lies flat');
});

test('drawers and cargo slide', () => {
  for (const key of ['drawers', 'cargo', 'cargo-tall']) {
    const fronts = cutFronts(preset(key)).filter(c => c.front?.opens === 'pull');
    assert.ok(fronts.length > 0 && fronts.every(c => c.motion?.kind === 'slide' && c.motion.by > 0), `${key}: slides`);
  }
});

test('a tilting front is held as boxes round its slanted board, closed exactly where it was', () => {
  const [flap] = cutFronts(preset('lift')), tilt = tiltOf(flap!.motion)!, pose = { x: 0, y: 0, z: 0, angle: 0 };
  const shut = frontSolids([flap!.b], pose, tilt, 0), open = frontSolids([flap!.b], pose, tilt, 1);
  assert.equal(shut.length, open.length);
  assert.ok(Math.abs(Math.min(...shut.map(s => s.bottom)) - flap!.b.y0) < 1e-9 && Math.abs(Math.max(...shut.map(s => s.top)) - flap!.b.y1) < 1e-9);
  assert.ok(Math.min(...open.map(s => s.bottom)) > flap!.b.y0 + 10, 'open, it is up out of the way');
});

// The editor and Make open a door to one angle: the hinge resolveHinge chooses with the room beside the piece (a door at
// an end beside another cabinet takes the wide hinge, one by a wall is stopped square), in both.
import * as THREE from 'three';
import { createDoorRenderer } from '../../src/view-3d/presentation/door-renderer';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { NOTHING_BESIDE } from '../../src/furniture/domain/wardrobe/door-room';
import { type SideRoom, TIGHT_SIDE } from '../../src/furniture/domain/wardrobe/hinge-rules';
const { renderCabinetDoors } = createDoorRenderer({ studioCtx: PLATFORM_STUDIO });

test('a door beside another cabinet, or by a wall, opens to the same angle in the editor as in Make', () => {
  const design = { ...createEditorState(studioContext(platformCatalog())), doors: 'hinged' as const, dividers: [], secs: [[], [], [], [], [], []] } as unknown as EditorDesign;
  const cabinet = { left: { piece: TIGHT_SIDE / 2, wall: Infinity }, right: NOTHING_BESIDE }, wall = { left: { piece: Infinity, wall: TIGHT_SIDE / 2 }, right: NOTHING_BESIDE };
  const angles = (room?: SideRoom) => {
    const placed = placePieces(PLATFORM_STUDIO, alone(design)).map(p => room ? { ...p, sides: room } : p), boards = pieceBoards(PLATFORM_STUDIO, placed[0]!, placed);
    const make = frontMotions(PLATFORM_STUDIO, placed[0]!, placed, boards).flatMap(m => m?.kind === 'swing' ? [m.angle] : []).sort();
    const mat = new THREE.MeshStandardMaterial(), box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, g?: THREE.Object3D) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); g?.add(mesh); return mesh;
    };
    const pivots = renderCabinetDoors(design as never, createWardrobeGeometry(PLATFORM_STUDIO, () => design as never).widths(), new THREE.Group(),
      box as never, (() => new THREE.Group()) as never, { M: () => mat } as never, mat, mat, undefined, [], [], room);
    const editor = pivots.map(p => (p.userData.frontMotion.motion as Motion)).flatMap(m => m.kind === 'swing' ? [m.angle] : []).sort();
    return { make, editor };
  };
  const open = angles(), beside = angles(cabinet), byWall = angles(wall);
  assert.ok(byWall.make.length > 0);
  assert.deepEqual(beside.editor, beside.make, 'beside a cabinet: the editor opens each door as far as Make does');
  assert.deepEqual(byWall.editor, byWall.make, 'by a wall: the same');
  assert.deepEqual(open.editor, open.make, 'in the open: the same');
  assert.ok(Math.max(...beside.make) > Math.max(...open.make), 'a cabinet changes the hinge at that end');
  assert.ok(Math.min(...byWall.make) < Math.min(...open.make), 'a wall stops the door at that end');
});
