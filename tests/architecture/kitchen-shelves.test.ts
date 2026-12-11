import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEditorState } from '../../src/application/projects/editor-state';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { pieceBoards } from '../../src/domain/drawings/unit-detail';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { constructionOf, type Construction } from '../../src/domain/make/make-construction';
import { makePiece } from '../../src/domain/make/make-parts';
import { wardrobePanelThickness, wardrobeShelfThickness } from '../../src/domain/wardrobe/carcass';
import { createCabinetMaterials } from '../../src/presentation/viewport/cabinet-materials';
import { createFittingRenderer } from '../../src/presentation/viewport/fitting-renderer';
import { alone } from './rule-fixtures';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platform = catalogPort(platformCatalog());

/** B14: a kitchen cupboard's shelves are cut and drawn to one span (kitchen-shelves.ts), its back gap measured from the
 * back's face (bug 2: a 25 mm back ran 5 mm into the shelf). */

const r = (v: number) => Math.round(v * 1000) / 1000;
type Box = { x0: number; x1: number; z0: number; z1: number; thickness: number };
const unit = (construction: Partial<Construction> = {}, kind: 'base' | 'tall' = 'base') => {
  const state = Object.assign(createEditorState(platform), createKitchenDesign(kind)) as EditorState;
  state.construction = constructionOf({ construction: { ...constructionOf(state), ...construction } });
  return state;
};
const rounded = (b: Box) => ({ x0: r(b.x0), x1: r(b.x1), z0: r(b.z0), z1: r(b.z1), thickness: r(b.thickness) });

/** The shelves as the drawings cut them (cabinetBoards through pieceBoards), from the left face and the rear. */
function cutShelves(state: EditorState): Box[] {
  const placed = placePieces(alone(state));
  return pieceBoards(placed[0]!, placed).filter(b => b.name === 'Shelf').map(b => rounded({ ...b, thickness: b.y1 - b.y0 }));
}
/** The shelves Make sets out. */
const madeShelves = (state: EditorState): Box[] => makePiece(alone(state), 1)!.boards.filter(b => b.name === 'Shelf')
  .map(b => rounded({ ...b, thickness: b.y1 - b.y0 }));
/** The shelves the 3D view draws, from the left face and the rear. */
function drawnShelves(state: EditorState): Box[] {
  const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
  const materials = createCabinetMaterials({ M }, state), geometry = createWardrobeGeometry(() => state as never), group = new THREE.Group();
  const shelf = wardrobeShelfThickness(state), out: Box[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
    if (material === materials.panel && Math.abs(h - shelf) < 1e-9 && w > 10) out.push(rounded({ x0: x - w / 2 + state.w / 2, x1: x + w / 2 + state.w / 2, z0: z - d / 2 + state.d / 2, z1: z + d / 2 + state.d / 2, thickness: h }));
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    mesh.position.set(x, y, z);
    (parent ?? group).add(mesh);
    return mesh;
  };
  const renderer = createFittingRenderer({
    resources: { M, wood: () => M('#d9c8b0'), shade: c => c },
    mp: materials.panel, md: materials.drawer, mf: materials.front, door: materials.door, mh: materials.hardware,
    h: state.h, d: state.d, box, geometry, group, getRenderDesign: () => state, garment: () => {},
  });
  const stock = wardrobePanelThickness(state);
  let bayL = -state.w / 2 + stock;
  geometry.widths().forEach((sw, i) => {
    geometry.computeLayout(i).forEach((pos, j) => renderer.mod(state.secs[i]![j]!, bayL + pos.off + pos.w / 2, pos.y0, pos.w));
    bayL += sw + stock;
  });
  return out;
}

test('kitchen shelves · the default base unit\'s shelves stay 55.4 × 52 × 1.8 at x 2.3–57.7, z 2–54, cut, made and drawn', () => {
  const state = unit(), shelf = { x0: 2.3, x1: 57.7, z0: 2, z1: 54, thickness: 1.8 };
  assert.deepEqual(cutShelves(state), [shelf, shelf], 'the drawings');
  assert.deepEqual(madeShelves(state), [shelf, shelf], 'Make');
  assert.deepEqual(drawnShelves(state), [shelf, shelf], 'the 3D view');
});

test('bug 2 · a 25 mm back: the shelf starts 1.4 cm in front of the back\'s face, in the drawings, Make and 3D', () => {
  const state = unit({ backThicknessMm: 25 });
  const shelf = { x0: 2.3, x1: 57.7, z0: 3.9, z1: 54, thickness: 1.8 };
  assert.deepEqual(cutShelves(state), [shelf, shelf], 'the drawings');
  assert.deepEqual(madeShelves(state), [shelf, shelf], 'Make');
  assert.deepEqual(drawnShelves(state), [shelf, shelf], 'the 3D view');
  const back = placePieces(alone(state)), backBoard = pieceBoards(back[0]!, back).find(b => b.name === 'Back')!;
  assert.ok(backBoard.z1 <= shelf.z0 - 1.4 + 1e-9, `the back (z ${backBoard.z0}–${backBoard.z1}) stays behind the shelf`);
});

test('kitchen shelves · the insets move the cut and drawn shelves together', () => {
  const state = unit({ kitchenShelfBackGapMm: 30, kitchenShelfFrontInsetMm: 60, kitchenShelfSideGapMm: 2 });
  const shelf = { x0: 2, x1: 58, z0: 3.6, z1: 52, thickness: 1.8 };
  assert.deepEqual(cutShelves(state), [shelf, shelf]);
  assert.deepEqual(drawnShelves(state), [shelf, shelf]);
});
