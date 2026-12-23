import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import type { StudioContext } from '../../src/catalogue/domain/studio-context';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import * as THREE from 'three';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { makePiece } from '../../src/build/domain/make-parts';
import { wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { fitting } from '../../src/design/domain/wardrobe/fittings';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { createFittingRenderer } from '../../src/view-3d/presentation/fitting-renderer';
import { alone } from './rule-fixtures';

/** B49: a drawer's own front behind the doors as the drawings cut it, Make sets it out and the 3D view draws it. Each
 * list holds one thickness per inner front (cm); `z` is where the drawings put the first one, from the back. */
export function innerFrontThicknesses(state: EditorState, known: StudioContext = PLATFORM_STUDIO) {
  const placed = placePieces(known, alone(state));
  const cut = pieceBoards(known, placed[0]!, placed).filter(b => b.name === 'Drawer front');
  const make = makePiece(known, alone(state), 1)!.boards.filter(b => b.name === 'Drawer front');
  const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
  const materials = createCabinetMaterials(known, { M }, state), geometry = createWardrobeGeometry(known, () => state), group = new THREE.Group();
  let drawn: number[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
    if (material === materials.front) drawn.push(d);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    (parent ?? group).add(mesh);
    return mesh;
  };
  const renderer = createFittingRenderer({ studioCtx: known,
    resources: { M, wood: () => M('#d9c8b0'), shade: c => c },
    mp: materials.panel, md: materials.drawer, mf: materials.front, door: materials.door, mh: materials.hardware,
    h: state.h, d: state.d, box, geometry, group, getRenderDesign: () => state, garment: () => {},
  });
  const view: number[] = [], stock = wardrobePanelThickness(known, state);
  let bayL = -state.w / 2 + stock;
  geometry.widths().forEach((sw, i) => {
    geometry.computeLayout(i).forEach((pos, j) => {
      const it = state.secs[i]![j]!;
      drawn = [];
      renderer.mod(it, bayL + pos.off + pos.w / 2, pos.y0, pos.w);
      if (fitting(it.k)?.innerFront && (it.k === 'drawer' || it.k === 'sdrawer')) view.push(drawn[drawn.length - 1]!);
    });
    bayL += sw + stock;
  });
  group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return {
    drawings: cut.map(b => round(b.z1 - b.z0)), make: make.map(b => round(b.cut.thickness)), view: view.map(round),
    z: cut[0] ? [round(cut[0].z0), round(cut[0].z1)] : [],
  };
}

/** The handoff's piece: a 100 cm wardrobe, two bays, hinged doors, three drawers in its first bay. */
export const drawersBehindDoors = (state: EditorState): EditorState => Object.assign(state, {
  w: 100, n: 2, wt: [1, 1, 1, 1, 1, 1], doors: 'hinged',
  secs: [[{ k: 'drawer', h: 20 }, { k: 'drawer', h: 20 }, { k: 'drawer', h: 20 }], [], [], [], [], []],
});
