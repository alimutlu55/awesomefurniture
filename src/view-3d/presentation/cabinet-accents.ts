import { ventilationGrille } from '../../furniture/domain/kitchen/ventilation';
import type { BoxBuilder } from './frame-geometry';
import { cabinetLighting } from '../../furniture/domain/kitchen/cabinet-lighting';
import * as THREE from 'three';
import { LIGHT_UNITS } from './three-compat';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { partitionLines } from '../../furniture/domain/boards/split-boards';
import { wardrobePanelThickness } from '../../furniture/domain/wardrobe/carcass';
import { floorRuns } from '../../furniture/domain/wardrobe/open-floor';
import { sectionWidths } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

/** A piece's own lighting, under the studio's items. */
export function createCabinetAccents({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createCabinetAccents');

  function addCabinetLighting(design: EditorDesign, group: THREE.Group) {
    if (!resolveMaterials(design).integratedLed) return;
    const material = new THREE.MeshBasicMaterial({ color: '#fff1cb', toneMapped: false });
    for (const segment of cabinetLighting(studioCtx, design)) {
      const { a, b, z } = segment;
      const start = new THREE.Vector3(a.x - design.w / 2, a.y, z - design.d / 2), end = new THREE.Vector3(b.x - design.w / 2, b.y, z - design.d / 2);
      const strip = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, start.distanceTo(end), 6), material);
      strip.position.copy(start).add(end).multiplyScalar(.5);
      strip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize());
      strip.userData.integratedLed = true; group.add(strip);
      const light = new THREE.PointLight(0xffe2b5, .3 * LIGHT_UNITS, 150, 1); light.position.copy(strip.position).y -= 2; group.add(light);
    }
    (group.userData.ownedMaterials ??= []).push(material);
  }

  /** The soft contact shadow on the floor under a piece: one under each stretch of floor board, so the floor of a bay open to
   * it is lit as the room's is. `placeDrawn` lays it on the floor. */
  function addFloorShadow(design: EditorDesign, group: THREE.Group, material: THREE.Material) {
    const stock = wardrobePanelThickness(studioCtx, design);
    for (const run of floorRuns(design, partitionLines(sectionWidths(studioCtx, design), stock), stock)) {
      const x0 = run.x0 - stock, x1 = run.x1 + stock, shadow = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * 1.45, design.d * 2.7), material);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.x = (x0 + x1 - design.w) / 2;
      shadow.userData.floorShadow = material.opacity;
      group.add(shadow);
    }
  }
  return { addCabinetLighting, addFloorShadow };
}

/** Puts a drawn piece where it stands. Its shadow stays on the floor, fainter the higher the piece hangs over it. */
export function placeDrawn(group: THREE.Object3D, { x, y = 0, z, angle }: { readonly x: number; readonly y?: number | undefined; readonly z: number; readonly angle: number }) {
  group.position.set(x, y, z);
  group.rotation.y = angle * Math.PI / 180;
  for (const part of group.children) {
    if (!part.userData.floorShadow) continue;
    part.position.y = .12 - y;
    ((part as THREE.Mesh).material as THREE.Material).opacity = part.userData.floorShadow * Math.exp(-Math.max(0, y) / 22);
  }
  group.updateMatrixWorld(true);
}

export function addCabinetVentilation(design: EditorDesign, box: BoxBuilder, material: THREE.Material) {
  const vent = ventilationGrille(design);
  if (!vent) return;
  for (let y = vent.y0; y < vent.y1; y += 1) {
    const height = Math.min(.4, vent.y1 - y);
    box(vent.width, height, .3, 0, y + height / 2, vent.z - design.d / 2 + .15, material);
  }
}
