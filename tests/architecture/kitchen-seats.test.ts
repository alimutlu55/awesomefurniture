import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onCargoFrame } from '../../src/furniture/domain/kitchen/kitchen-seats';
import { isTallCargo } from '../../src/furniture/domain/kitchen/cargo-sizes';
import * as THREE from 'three';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { applianceAllocations } from '../../src/documents/domain/appliance-setout';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { KITCHEN_PRESETS, createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { makePiece } from '../../src/build/domain/make-parts';
import { interiorFloorOf, wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { hasTrait } from '../../src/design/domain/wardrobe/fittings';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { createFittingRenderer } from '../../src/view-3d/presentation/fitting-renderer';
import { alone } from './rule-fixtures';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platform = studioContext(platformCatalog());

/** An appliance over another fitting or over room left empty stands on a fixed shelf of its own (kitchen-seats.ts): cut, made,
 * drawn in 3D and allowed for in the appliance's space, by one rule. */

const r = (v: number) => Math.round(v * 1000) / 1000;
type Box = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };
const rounded = (b: Box): Box => ({ x0: r(b.x0), x1: r(b.x1), y0: r(b.y0), y1: r(b.y1), z0: r(b.z0), z1: r(b.z1) });
const unit = (kind: Parameters<typeof createKitchenDesign>[1], preset?: string) => Object.assign(createEditorState(platform), createKitchenDesign(PLATFORM_STUDIO, kind, preset as never)) as EditorDesign;
const boardsOf = (state: EditorDesign) => { const placed = placePieces(PLATFORM_STUDIO, alone(state)); return pieceBoards(PLATFORM_STUDIO, placed[0]!, placed); };
const fixedShelves = (state: EditorDesign) => boardsOf(state).filter(b => b.name === 'Shelf' && b.note === 'fixed').map(rounded);
/** Every fitting of a unit with where its space is, from the unit's left face and the floor. */
function spaces(state: EditorDesign) {
  const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state as never), stock = wardrobePanelThickness(PLATFORM_STUDIO, state), out: { k: string; x0: number; x1: number; y0: number; y1: number }[] = [];
  let left = stock;
  geometry.widths().forEach((sw: number, i: number) => {
    geometry.computeLayout(i).forEach((pos: { y0: number; y1: number; off: number; w: number }, j: number) =>
      out.push({ k: state.secs[i]![j]!.k, x0: left + pos.off, x1: left + pos.off + pos.w, y0: pos.y0, y1: pos.y1 }));
    left += sw + stock;
  });
  return out;
}
/** The boards of carcass thickness the 3D view draws inside the unit, from its left face, the floor and its rear. */
function drawnBoards(state: EditorDesign): Box[] {
  const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
  const materials = createCabinetMaterials(PLATFORM_STUDIO, { M }, state), geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => state as never), group = new THREE.Group();
  const stock = wardrobePanelThickness(PLATFORM_STUDIO, state), out: Box[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
    if (material === materials.panel && Math.abs(h - stock) < 1e-9 && w > 10 && d > state.d - 5) out.push(rounded({ x0: x - w / 2 + state.w / 2, x1: x + w / 2 + state.w / 2, y0: y - h / 2, y1: y + h / 2, z0: z - d / 2 + state.d / 2, z1: z + d / 2 + state.d / 2 }));
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    mesh.position.set(x, y, z);
    (parent ?? group).add(mesh);
    return mesh;
  };
  const renderer = createFittingRenderer({ studioCtx: PLATFORM_STUDIO,
    resources: { M, wood: () => M('#d9c8b0'), shade: c => c },
    mp: materials.panel, md: materials.drawer, mf: materials.front, door: materials.door, mh: materials.hardware,
    h: state.h, d: state.d, box, geometry, group, getRenderDesign: () => state, garment: () => {},
  });
  let bayL = -state.w / 2 + stock;
  geometry.widths().forEach((sw, i) => {
    geometry.computeLayout(i).forEach((pos, j) => renderer.mod(state.secs[i]![j]!, bayL + pos.off + pos.w / 2, pos.y0, pos.w));
    bayL += sw + stock;
  });
  return out;
}

test('every kitchen preset: what stands on a board has one under it, and nothing blocks its drawings', () => {
  let seats = 0;
  for (const preset of KITCHEN_PRESETS) {
    const state = unit(preset.unit as never, preset.key), name = preset.unit + '/' + preset.key;
    if (!state.secs?.length) continue;
    const boards = boardsOf(state), floor = interiorFloorOf(PLATFORM_STUDIO, state), stock = wardrobePanelThickness(PLATFORM_STUDIO, state);
    for (const s of spaces(state)) {
      if (!hasTrait(s.k, 'seated')) continue;
      const over = s.y0 > floor + .01, stands = s.y0 + (over ? stock : 0);
      assert.ok(boards.some(b => b.stock === 'carcass' && Math.abs(b.y1 - stands) < 1e-6 && b.x0 <= s.x0 + 1e-6 && b.x1 >= s.x1 - 1e-6), `${name}: the ${s.k} at ${s.y0} stands on a board`);
      if (over) seats++;
    }
    // A tall pull-out frame's guide is screwed to a board over it: the unit's top, the board the fitting over it stands on, or one it brings.
    const guided = spaces(state).filter(s => onCargoFrame(s.k) && isTallCargo(s.y1 - s.y0));
    for (const s of guided) assert.ok(boards.some(b => b.stock === 'carcass' && b.y0 <= s.y1 + .01 && b.y1 >= s.y1 - .01 && b.x0 <= s.x0 + 1e-6 && b.x1 >= s.x1 - 1e-6), `${name}: the ${s.k} has a board over it`);
    const brought = guided.filter(s => s.y1 < state.h - stock - .01 && !spaces(state).some(q => Math.abs(q.y0 - s.y1) < .01 && hasTrait(q.k, 'seated')));
    assert.equal(fixedShelves(state).length, spaces(state).filter(s => hasTrait(s.k, 'seated') && s.y0 > floor + .01).length + brought.length, `${name}: one fixed shelf for each`);
    const findings = validateForManufacture(PLATFORM_STUDIO, alone(state)).findings.filter(f => f.id.startsWith('fitting-seat') || f.id.startsWith('appliance-space'));
    assert.deepEqual(findings.map(f => f.message), [], name);
  }
  // The oven unit's oven, the oven tower's oven and microwave, the laundry tower's dryer.
  assert.ok(seats >= 4, `the presets hold ${seats} fittings over another`);
});

test('the oven tower: a fixed shelf under the oven and the microwave, over room left empty, cut, made and drawn alike', () => {
  const state = unit('tall', 'oven-tower');
  const at = (y0: number): Box => ({ x0: 1.8, x1: 58.2, y0, y1: r(y0 + 1.8), z0: .6, z1: 57.5 });
  // The oven stands on its two pan drawers and the microwave on the oven, each on a fixed shelf; the room over the
  // microwave is left empty. Designer review: the microwave lowered, its top at about 1.8 m (it was 2 m), the oven at hip height.
  const shelves = [at(67.8), at(127.8)];
  assert.deepEqual(fixedShelves(state), shelves, 'the drawings');
  assert.deepEqual(makePiece(PLATFORM_STUDIO, alone(state), 1)!.boards.filter(b => b.note === 'fixed').map(rounded), shelves, 'Make');
  assert.deepEqual(drawnBoards(state), shelves, 'the 3D view');
  // Nothing under the pan drawer at the bottom: it runs on the sides, over the base.
  assert.ok(!fixedShelves(state).some(b => b.y0 < 30));
});

test('an appliance\'s space starts on its shelf: the oven tower\'s oven has 582 mm, its microwave 362 mm', () => {
  const state = unit('tall', 'oven-tower'), placed = placePieces(PLATFORM_STUDIO, alone(state));
  const spaces = applianceAllocations(PLATFORM_STUDIO, placed[0]!).map(a => ({ name: a.name, y: r(a.y), height: r(a.height) }));
  assert.deepEqual(spaces, [{ name: 'Oven', y: 69.6, height: 58.2 }, { name: 'Microwave', y: 129.6, height: 36.2 }]);
  // At the bottom of a unit it stands on the base: the whole space is the appliance's.
  const under = placePieces(PLATFORM_STUDIO, alone(unit('base', 'dishwasher')));
  assert.deepEqual(applianceAllocations(PLATFORM_STUDIO, under[0]!).map(a => [r(a.y), r(a.height)]), [[9.8, 74.4]]);
});

test('an oven whose space over its shelf is lower than an oven takes blocks the drawings, with the numbers', () => {
  const state = unit('base', 'oven-under');
  const blocked = (s: EditorDesign) => validateForManufacture(PLATFORM_STUDIO, alone(s)).findings.filter(f => f.id.startsWith('appliance-space'));
  assert.deepEqual(blocked(state), [], '600 mm over a drawer leaves 582 mm');
  // The drawer 20 mm higher, the oven 20 mm lower: 562 mm over the shelf, where an oven takes 580.
  state.secs[0]![0]!.h += 2; state.secs[0]![1]!.h -= 2;
  const [finding] = blocked(state);
  assert.ok(finding, 'a finding');
  assert.equal(finding.severity, 'critical');
  assert.equal(finding.limit, 580);
  assert.equal(finding.measured, 562);
  assert.equal(validateForManufacture(PLATFORM_STUDIO, alone(state)).ready, false);
});
