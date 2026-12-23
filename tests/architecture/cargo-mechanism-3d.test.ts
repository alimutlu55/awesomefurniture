import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pieceRunner } from '../../src/catalogue/domain/hardware/piece-runner';
import * as THREE from 'three';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { cargoPulloutGeometry } from '../../src/furniture/domain/kitchen/cargo-pullout';
import { isTallCargo } from '../../src/furniture/domain/kitchen/cargo-sizes';
import { pulloutRoom } from '../../src/furniture/domain/kitchen/kitchen-seats';
import { cargoTravel } from '../../src/catalogue/domain/make/cargo-travel';
import { kitchenShelfSpan } from '../../src/furniture/domain/kitchen/kitchen-shelves';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createKitchenFittingRenderer } from '../../src/view-3d/presentation/kitchen-fitting-renderer';
import { DRAWER_SLIDE, slidingPart } from '../../src/view-3d/presentation/drawer-slide';

/**
 * A pull-out frame opens on its runners, as Make sets them out (make-hardware.ts): the cabinet member of each runner
 * stays screwed to the carcass (the side panel of a narrow cargo, the base of a wider one, the top too for a tall one),
 * and the frame, its baskets, its front and the moving member travel together, as far as Make opens it (cargoTravel).
 */

const CX = 0, FLOOR = 10;

function drawn(design: EditorDesign) {
  const M = (color: string) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color) });
  const group = new THREE.Group(), item = design.secs[0]![0]!, sw = design.w - 3.6, top = design.h - 2;
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    (parent ?? group).add(mesh);
    return mesh;
  };
  const renderer = createKitchenFittingRenderer({ studioCtx: PLATFORM_STUDIO, runner: pieceRunner(PLATFORM_STUDIO, {}), box, group, d: design.d, rearFace: .6, unit: design.unit as never,
    materials: { front: M('#fff'), inside: M('#eee'), M } as never, reveal: .3, shelfSpan: (x0, x1) => kitchenShelfSpan(PLATFORM_STUDIO, design, x0, x1) });
  // The fixed boards a frame brings for its runners are cut in its space and drawn with it (kitchen-seats.ts).
  const room = pulloutRoom(item, { y0: FLOOR, w: sw }, undefined, { floor: FLOOR, ceiling: top, stock: 1.8 });
  renderer.kitchenFitting(item, CX, FLOOR, sw, { bottom: FLOOR, top }, undefined, room.boards);
  const slide = group.getObjectByName(DRAWER_SLIDE)!;
  const extent = (m: THREE.Object3D) => ({ x0: m.position.x - m.scale.x / 2, x1: m.position.x + m.scale.x / 2, y0: m.position.y - m.scale.y / 2, y1: m.position.y + m.scale.y / 2 });
  const fixed = group.children.filter(o => o !== slide).map(extent), moving = slide?.children.map(extent) ?? [];
  const geo = cargoPulloutGeometry(CX, room.y0, sw, room.y1 - room.y0, design.d, { tiers: item.tiers, basketStyle: item.basketStyle, mount: item.cargoMount, isTall: isTallCargo(item.h) });
  return { group, slide, fixed, moving, geo, sw, hung: room.boards[0]?.y0 ?? top };
}

for (const [name, design] of [
  ['narrow cargo', { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'cargo'), w: 20 }],
  ['wide cargo', { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'cargo'), w: 40 }],
  ['tall cargo', createKitchenDesign(PLATFORM_STUDIO, 'tall', 'cargo-tall')],
  ['larder', createKitchenDesign(PLATFORM_STUDIO, 'tall', 'larder')],
] as [string, EditorDesign][]) test(`${name}: opens on its runners, its cabinet members staying on the carcass`, () => {
  const { group, slide, fixed, moving, geo, sw, hung } = drawn(design);
  assert.ok(slide, 'something travels');
  assert.equal(slidingPart(group, 0).part, slide, 'the editor slides the frame, not the whole fitting');
  assert.equal(slidingPart(group, 0).travel, cargoTravel(geo), 'as far as Make opens it');
  assert.ok(moving.length > 10, 'the frame, its baskets, its front and the moving members travel');
  assert.ok(fixed.length >= 1, 'a runner member stays');
  const near = (a: number, b: number) => Math.abs(a - b) < .05;
  if (geo.mount === 'left') assert.ok(fixed.some(b => near(b.x0, CX - sw / 2)), 'on the left side panel\'s inner face');
  else if (geo.mount === 'right') assert.ok(fixed.some(b => near(b.x1, CX + sw / 2)), 'on the right side panel\'s inner face');
  else {
    assert.ok(fixed.some(b => near(b.y0, FLOOR)), 'standing on the base');
    if (geo.isTall) assert.ok(fixed.some(b => near(b.y1, hung) && b.y1 - b.y0 < 5), 'and hung under the board over it');
  }
});
