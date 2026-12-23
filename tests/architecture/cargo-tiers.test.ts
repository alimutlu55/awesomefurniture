import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pieceRunner } from '../../src/catalogue/domain/hardware/piece-runner';
import * as THREE from 'three';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { CARGO_MECHANISM_ENTRY } from '../../src/catalogue/domain/hardware/hardware-registry';
import { cargoPulloutGeometry } from '../../src/furniture/domain/kitchen/cargo-pullout';
import { cargoBracketCount, cargoTierCount, cargoTierOptions, cargoTierRange, isTallCargo } from '../../src/furniture/domain/kitchen/cargo-sizes';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { pulloutRoomOf } from '../../src/furniture/domain/kitchen/kitchen-seats';
import { makePiece } from '../../src/build/domain/make-parts';
import { interiorFloorOf } from '../../src/furniture/domain/wardrobe/carcass';
import type { EditorDesign, EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { updateCargoUI } from '../../src/furniture/presentation/cargo-presenter';
import { createKitchenFittingRenderer } from '../../src/view-3d/presentation/kitchen-fitting-renderer';
import { kitchenShelfSpan } from '../../src/furniture/domain/kitchen/kitchen-shelves';

/** B14: the cargo frame's numbers are the mechanism's (CARGO_MECHANISM_ENTRY.rules.cargo), and the picker marks the
 * basket count that is built (bug 3: it marked 4 where 3 or 5 were built). */

const HEIGHTS = [60, 100, 110, 180, 189, 200];

/** A cargo pull-out `h` high: in a base unit when it fits, else in a tall unit raised to take it. */
function cargoUnit(h: number): EditorDesign {
  const tall = h >= 80, design = createKitchenDesign(PLATFORM_STUDIO, tall ? 'tall' : 'base', tall ? 'cargo-tall' : 'cargo');
  if (tall) design.h = 240;
  design.secs[0] = [{ ...design.secs[0]![0]!, h, tiers: undefined }];
  return design;
}

/** The count the item settings picker marks for this item. */
function markedTiers(item: EditorItem, room = item.h): number[] {
  const container = { innerHTML: '' };
  const icargo = { hidden: true, querySelector: () => container, querySelectorAll: () => [] };
  updateCargoUI({ querySelector: () => icargo } as unknown as HTMLElement, item, room);
  return [...container.innerHTML.matchAll(/data-tiers="(\d+)" class="on"/g)].map(m => Number(m[1]));
}

/** The baskets the kitchen 3D view draws for this item: one transverse separator wire each. */
function drawnBaskets(design: EditorDesign): number {
  const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
  let wires = 0;
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
    if (h === .25 && d === .25 && w > 1) wires++;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    mesh.position.set(x, y, z);
    (parent ?? new THREE.Group()).add(mesh);
    return mesh;
  };
  const item = design.secs[0]![0]!;
  const renderer = createKitchenFittingRenderer({ studioCtx: PLATFORM_STUDIO, runner: pieceRunner(PLATFORM_STUDIO, {}), box, group: new THREE.Group(), d: design.d, rearFace: .6, unit: design.unit as never,
    materials: { front: M('#fff'), inside: M('#eee'), M }, reveal: .3,
    shelfSpan: (x0, x1) => kitchenShelfSpan(PLATFORM_STUDIO, design, x0, x1) });
  renderer.kitchenFitting(item, 0, 10, 40, { bottom: 10, top: design.h - 2 });
  return wires;
}

test('cargo · the frame\'s numbers are the mechanism entry\'s', () => {
  const frame = CARGO_MECHANISM_ENTRY.rules.cargo!;
  assert.deepEqual(frame, { tiers: { min: 2, max: 6 }, tallHeightMm: 1000, baseMaxTiers: 3, tallMinTiers: 3, tierPitchMm: 380, bracketHeightsMm: [1000, 1800],
    basketsMm: [100, 150], slideMm: 12.7, sideMountUpToMm: 200, wideGapMm: 40 });
  assert.deepEqual(cargoTierRange(), { min: 2, max: 6 });
  assert.deepEqual([isTallCargo(99.9), isTallCargo(100)], [false, true]);
  assert.deepEqual([cargoTierOptions(74), cargoTierOptions(100)], [[2, 3], [3, 4, 5, 6]]);
  assert.deepEqual([60, 99, 100, 179, 180, 200].map(cargoBracketCount), [2, 2, 3, 3, 4, 4]);
  assert.deepEqual(HEIGHTS.map(h => cargoTierCount(h)), [2, 3, 3, 5, 5, 5]);
});

test('bug 3 · with no saved tiers the picker marks the count that is built, and the 3D view and Make build it', () => {
  for (const h of HEIGHTS) {
    const design = cargoUnit(h), item = design.secs[0]![0]!, built = cargoTierCount(h);
    assert.deepEqual(markedTiers(item), [built], `${h} cm: the picker marks ${built}`);
    assert.equal(cargoPulloutGeometry(0, 0, 40, h, design.d).baskets.length, built, `${h} cm: the geometry`);
    assert.deepEqual(piecefronts(PLATFORM_STUDIO, design).cargoPullouts.map(c => c.tiers), [built], `${h} cm: the drawings`);
    const make = makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'C', x: 0, y: 0, z: 0, angle: 0, design }] }, 1)!;
    assert.equal(make.fittings.filter(f => f.size?.startsWith('cargo basket')).length, built, `${h} cm: Make`);
    assert.equal(drawnBaskets(design), built, `${h} cm: the 3D view`);
  }
});

test('cargo · under open room the frame gives a board of its height to its guide: the picker marks what is left room for', () => {
  for (const h of [133, 134, 135, 171, 172, 173]) {
    const design = cargoUnit(h), room = pulloutRoomOf(PLATFORM_STUDIO, design, 0, 0, [{ y0: interiorFloorOf(PLATFORM_STUDIO, design), off: 0, w: design.w }]);
    const built = piecefronts(PLATFORM_STUDIO, design).cargoPullouts.map(c => c.tiers);
    assert.ok(room.y1 - room.y0 < h, `${h} cm: its guide's board comes out of its height`);
    assert.deepEqual(markedTiers(design.secs[0]![0]!, room.y1 - room.y0), built, `${h} cm`);
    const make = makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'C', x: 0, y: 0, z: 0, angle: 0, design }] }, 1)!;
    assert.equal(make.fittings.filter(f => f.size?.startsWith('cargo basket')).length, built[0], `${h} cm: Make`);
  }
});

test('cargo · a saved count the frame is made with is marked and built; another is not', () => {
  const design = cargoUnit(180), item = design.secs[0]![0]!;
  item.tiers = 4;
  assert.deepEqual(markedTiers(item), [4]);
  assert.equal(drawnBaskets(design), 4);
  item.tiers = 2;
  assert.deepEqual(markedTiers(item), [5], 'a base frame\'s count on a tall frame: the standard count');
  assert.equal(drawnBaskets(design), 5);
});
