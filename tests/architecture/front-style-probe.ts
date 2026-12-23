import type { StudioContext } from '../../src/catalogue/domain/studio-context';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import * as THREE from 'three';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { fittingPanels, sectionDividerBoards, sectionUprights } from '../../src/furniture/domain/geometry/shared-board-spans';
import { interiorFloorOf, wardrobePanelThickness, wardrobeShelfThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { createFittingRenderer } from '../../src/view-3d/presentation/fitting-renderer';
import { createDoorRenderer } from '../../src/view-3d/presentation/door-renderer';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';

const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
const boxIn = (group: THREE.Object3D) => (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z); (parent ?? group).add(mesh); return mesh;
};
const stateOf = (design: EditorDesign): EditorState => ({ ...design, sel: 0, item: -1, divider: -1, space: null, open: false });
/** Every handle under `group`, where it is on the piece: x from its left face, y from the floor (cm). */
function handlesIn(group: THREE.Object3D, w: number): { x: number; y: number }[] {
  group.updateMatrixWorld(true);
  const out: { x: number; y: number }[] = [];
  group.traverse(o => { if (o.userData.handle) { const p = o.getWorldPosition(new THREE.Vector3()); out.push({ x: p.x + w / 2, y: p.y }); } });
  return out;
}

/** The fittings' 3D (a kitchen unit's fronts, a wardrobe's drawers), each placed as the layout renderer places it (its
 * bay's centre, the shared boards' spans): its handles (count and where), and its front meshes drawn from a style. */
export function renderFittings(design: EditorDesign, known: StudioContext = PLATFORM_STUDIO) {
  const state = stateOf(design), geometry = createWardrobeGeometry(known, () => state), group = new THREE.Group(), materials = createCabinetMaterials(known, { M }, state);
  const renderer = createFittingRenderer({ studioCtx: known, resources: { M, wood: () => M('#d9c8b0'), shade: c => c },
    mp: materials.panel, md: materials.drawer, mf: materials.front, door: materials.door, mh: materials.hardware,
    h: state.h, d: state.d, box: boxIn(group), geometry, group, getRenderDesign: () => state, garment: () => {} });
  const stock = wardrobePanelThickness(known, state), iy = interiorFloorOf(known, state);
  let x = -state.w / 2 + stock;
  geometry.widths().forEach((sw, i) => {
    const lay = geometry.computeLayout(i), rects = geometry.sectionDividers(i).map(q => ({ ...geometry.dividerRect(q), orientation: q.orientation }));
    const panels = fittingPanels(lay.map((q, j) => ({ ...q, k: state.secs[i]![j]!.k, thickness: wardrobeShelfThickness(known, state, state.secs[i]![j]) })), iy,
      (x0, x1) => iy + geometry.ceilingTop(i, x0, x1), sectionDividerBoards(rects, iy), sectionUprights(sw, rects, iy), wardrobeShelfThickness(known, state));
    lay.forEach((pos, j) => {
      const it = state.secs[i]![j]!, ix = x + (pos.off ?? 0) + pos.w / 2;
      renderer.mod(it, ix, pos.y0, pos.w, undefined, undefined, undefined, undefined, undefined, undefined, undefined, [], panels[j]!.front);
    });
    x += sw + stock;
  });
  let styled = 0;
  group.traverse(o => { if (o instanceof THREE.Mesh && o.geometry.type !== 'BoxGeometry' && (o.material === materials.front || o.material === materials.door)) styled++; });
  const at = handlesIn(group, state.w);
  return { handles: at.length, at, styled };
}

/** The handles 3D draws on a piece's doors (hinged or sliding; a kitchen unit's too), where each is on the piece. */
export function renderDoorHandles(design: EditorDesign, known: StudioContext = PLATFORM_STUDIO): { x: number; y: number }[] {
  const { renderCabinetDoors } = createDoorRenderer({ studioCtx: known });
  const state = stateOf(design), group = new THREE.Group(), materials = createCabinetMaterials(known, { M }, state);
  renderCabinetDoors(state, createWardrobeGeometry(known, () => state).widths(), group, boxIn(group), () => new THREE.Group(), { M }, materials.front, materials.hardware);
  return handlesIn(group, state.w);
}
