import * as THREE from 'three';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { createCabinetMaterials } from '../../src/presentation/viewport/cabinet-materials';
import { createFittingRenderer } from '../../src/presentation/viewport/fitting-renderer';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import type { EditorState } from '../../src/application/projects/editor-scene';

const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
/** The fittings' 3D (a kitchen unit's fronts, a wardrobe's drawers): its handles, and its front meshes drawn from a style. */
export function renderFittings(design: EditorDesign) {
  const state: EditorState = { ...design, sel: 0, item: -1, divider: -1, space: null, open: false };
  const geometry = createWardrobeGeometry(() => state), group = new THREE.Group(), materials = createCabinetMaterials({ M }, state);
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z); (parent ?? group).add(mesh); return mesh;
  };
  const renderer = createFittingRenderer({ resources: { M, wood: () => M('#d9c8b0'), shade: c => c },
    mp: materials.panel, md: materials.drawer, mf: materials.front, door: materials.door, mh: materials.hardware,
    h: state.h, d: state.d, box, geometry, group, getRenderDesign: () => state, garment: () => {} });
  geometry.widths().forEach((_, i) => geometry.computeLayout(i).forEach((pos, j) => renderer.mod(state.secs[i]![j]!, 0, pos.y0, pos.w)));
  let handles = 0, styled = 0;
  group.traverse(o => { if (o.userData.handle) handles++; if (o instanceof THREE.Mesh && o.geometry.type !== 'BoxGeometry' && (o.material === materials.front || o.material === materials.door)) styled++; });
  return { handles, styled };
}
