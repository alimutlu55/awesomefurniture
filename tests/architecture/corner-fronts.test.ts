import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { closedKitchen } from '../helpers/closed-kitchen';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pieceRunner } from '../../src/catalogue/domain/hardware/piece-runner';
import * as THREE from 'three';
import { frontRevealOf } from '../../src/furniture/domain/wardrobe/front-values';
import { cornerCabinetWidths } from '../../src/furniture/domain/kitchen/corner-widths';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { interiorFloorOf } from '../../src/furniture/domain/wardrobe/carcass';
import { PANEL } from '../fixtures/platform-carcass';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createKitchenFittingRenderer } from '../../src/view-3d/presentation/kitchen-fitting-renderer';
import { createDoorRenderer } from '../../src/view-3d/presentation/door-renderer';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { pieceOperations } from '../../src/documents/domain/plan-operations';
import { technicalDrawings } from '../../src/documents/domain/technical-drawings';
import { kitchenShelfSpan } from '../../src/furniture/domain/kitchen/kitchen-shelves';
const { renderCabinetDoors } = createDoorRenderer({ studioCtx: PLATFORM_STUDIO });

const design = { ...closedKitchen('base', PLATFORM_STUDIO), w: 117.9 };
const subject = { id: 1, x: 0, y: 0, z: 0, angle: 0, state: design };
// The return: an empty unit with no doors, so the counts below are the subject's own.
const empty = closedKitchen('base', PLATFORM_STUDIO, 'base');
const right = { id: 2, x: 29.95, y: 0, z: 59, angle: 270, state: { ...empty, secs: empty.secs.map(() => []) as typeof empty.secs, doors: 'none' as const } };
const left = { ...right, x: -29.95, angle: 90 };
type Neighbours = Parameters<typeof cornerCabinetWidths>[2];

/** Render real front meshes and pulls: the fronts the fittings own (kitchen-fitting-renderer.ts) and the unit's doors
 * (door-renderer.ts, clipped where the return covers them). The supplied box builder only supplies their Three.js geometry. */
function render(d: EditorDesign, neighbours: Neighbours, handleless = false) {
  if (handleless) d = { ...d, materials: { ...d.materials!, handleFinish: 'handleless_tip_on' } };
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial();
  const box = (w: number, h: number, depth: number, x: number, y: number, z: number, m: THREE.Material, parent: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), m);
    mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  };
  const prism = (outline: { x: number; y: number }[], t: number, z: number, m: THREE.Material, parent: THREE.Object3D = group) => {
    const shape = new THREE.Shape(outline.map(p => new THREE.Vector2(p.x, p.y))), mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }), m);
    mesh.position.z = z - t / 2; parent.add(mesh); return mesh;
  };
  const widths = cornerCabinetWidths(PLATFORM_STUDIO, { ...subject, state: d }, neighbours);
  const renderer = createKitchenFittingRenderer({ studioCtx: PLATFORM_STUDIO, runner: pieceRunner(PLATFORM_STUDIO, {}), box, group, d: d.d, rearFace: .6, unit: d.unit, faceWidths: widths, cabinetWidth: d.w, handleless, reveal: frontRevealOf(d),
    shelfSpan: (x0, x1) => kitchenShelfSpan(PLATFORM_STUDIO, d, x0, x1), materials: { front: material, inside: material, M: () => material } });
  const editing = { ...d, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => editing);
  for (const [j, pos] of geometry.computeLayout(0).entries()) renderer.kitchenFitting(d.secs[0]![j]!, -d.w / 2 + PANEL + pos.off + pos.w / 2,
    pos.y0, pos.w, { bottom: interiorFloorOf(PLATFORM_STUDIO, d), top: d.h - PANEL }, { left: -d.w / 2 + PANEL, right: d.w / 2 - PANEL });
  renderCabinetDoors({ ...editing, open: false } as never, geometry.widths(), group, box as never, prism as never, { M: () => material } as never, material, material, undefined, [], widths);
  group.updateMatrixWorld(true);
  const handles: number[] = [];
  group.traverse(o => {
    // Posts and rail are one draw now. Count the mounted handle, independent of how its metal is shaped.
    if (o instanceof THREE.Group && o.userData.handle && o.children.some(c => c instanceof THREE.Mesh && c.geometry.getAttribute('position').count > 0))
      handles.push(o.getWorldPosition(new THREE.Vector3()).x + d.w / 2);
  });
  const result = { handles, fixed: group.children.filter(o => o.userData.fixedCornerReturn).length };
  group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  new Set([material, ...renderer.owned]).forEach(m => m.dispose());
  return result;
}

test('the covered cupboard leaf is a fixed corner panel with no handle; the accessible door keeps its handle', () => {
  const r = render(design, [right]);
  assert.equal(r.fixed, 1); assert.equal(r.handles.length, 1); assert.ok(r.handles[0]! < 59.9);
  const l = render(design, [left]);
  assert.equal(l.fixed, 1); assert.equal(l.handles.length, 1); assert.ok(l.handles[0]! > 58);
  assert.equal(render(design, [left, { ...right, id: 3 }]).handles.length, 0);
});

test('standalone and elevated unrelated cabinets retain their normal handles; handleless finish remains handleless', () => {
  assert.equal(render(design, []).handles.length, 2);
  assert.equal(render(design, [{ ...right, y: 142 }]).handles.length, 2);
  assert.equal(render(design, [right], true).handles.length, 0);
});

test('a 25 mm offset at the corner does not leave a handle on the covered panel', () => {
  const offset = { ...right, z: right.z + 2.5 };
  assert.deepEqual(render(design, [offset]), render(design, [right]));
});

test('a dedicated corner pull-out keeps one accessible door handle and no handle on its blind panel', () => {
  const corner = { ...closedKitchen('base', PLATFORM_STUDIO, 'corner'), w: 117.9 };
  assert.equal(render(corner, [right]).handles.length, 1);
  const mirrored = { ...corner, secs: corner.secs.map(items => items.map(it => ({ ...it, ax: 'r' as const }))) };
  assert.equal(render(mirrored, [left]).handles.length, 1);
});

test('installed drawings and hardware reserve the strip and leave only the exposed front operational', () => {
  const widths = cornerCabinetWidths(PLATFORM_STUDIO, subject, [right]);
  const before = piecefronts(PLATFORM_STUDIO, design).fronts, after = piecefronts(PLATFORM_STUDIO, design, widths).fronts;
  assert.equal(before.length, 2);
  // The doors are leaves of the unit (door-layout.ts): their widths are the leaves' own, the reveals between them taken.
  // The strip is the 50 mm its bar handles need to be passed (cornerLeast); the door beside it keeps its half of the 3 mm
  // joint there too, as a corner unit's own door does, or it could not open.
  assert.deepEqual(after.map(f => Math.round((f.x1 - f.x0) * 10)), [546, 578, 50]);
  assert.deepEqual(after.map(f => f.opens), ['side', 'fixed', 'fixed']);
  const pieces = placePieces(PLATFORM_STUDIO, { pieces: [subject, right].map(p => ({ ...p, name: 'Cabinet', design: p.state })) });
  const hardware = hardwareList(PLATFORM_STUDIO, pieces).flatMap(t => t.rows);
  assert.equal(hardware.find(r => r[0] === 'Handle')![2], '1');
  assert.equal(hardware.find(r => r[0] === 'Concealed hinge, 110°')![2], '2');
  assert.equal(pieceOperations(PLATFORM_STUDIO, pieces.find(p => p.id === 1)!, pieces).length, 1, 'fixed panel has no opening envelope');
  assert.equal(pieceOperations(PLATFORM_STUDIO, pieces.find(p => p.id === 1)!).length, 2, 'standalone cabinet retains two doors');
  const shop = technicalDrawings(PLATFORM_STUDIO, { pieces: pieces.map(p => ({ ...p })) }).find(s => s.title === 'K1  Base cabinet')!;
  const front = shop.views.find(v => v.title === 'Front')!;
  assert.equal(front.items.filter(i => i.kind === 'line' && i.stroke === 'swing').length, 1, 'fixed panel has no hinge triangle');
});
