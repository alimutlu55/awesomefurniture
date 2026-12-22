import { ventilationGrille } from '../../domain/kitchen/ventilation';
import type { MountedBoard } from '../../domain/drawings/cabinet-boards';
import { cableGrommets } from '../../domain/make/cable-grommets';
import type { BoxBuilder } from './frame-geometry';
import { cableGrommetMesh } from './hardware-models';
import { linear } from './studio-look';
import { cabinetLighting } from '../../domain/kitchen/cabinet-lighting';
import * as THREE from 'three';
import { LIGHT_UNITS } from './three-compat';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { resolveMaterials } from '../../domain/materials/configured-materials';
import { partitionLines } from '../../domain/drawings/split-boards';
import { wardrobePanelThickness } from '../../domain/wardrobe/carcass';
import { floorRuns } from '../../domain/wardrobe/open-floor';
import { sectionWidths } from '../../domain/wardrobe/shape/wardrobe-shape';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** A piece's own lighting and cable grommets, under the studio's items. */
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

  /** Each cable hole's grommet where Make bores it: the ring on its board and the dark of the opening. Never what a tap meets. */
  function addCableGrommets(design: EditorDesign, boards: readonly MountedBoard[], group: THREE.Group) {
    const grommets = cableGrommets(studioCtx, design, boards);
    if (!grommets.length) return;
    const ring = new THREE.MeshLambertMaterial({ color: linear('#3c3e42') }), opening = new THREE.MeshBasicMaterial({ color: linear('#121314') }), disc = new THREE.CylinderGeometry(1, 1, 1, 40);
    for (const { fitting: { at, axis }, hole } of grommets) {
      const mesh = cableGrommetMesh(hole.d, new THREE.Vector3().setComponent(axis, 1), disc, ring, opening);
      mesh.position.set(at[0] - design.w / 2, at[1], at[2] - design.d / 2);
      mesh.traverse(o => { o.raycast = () => undefined; });
      mesh.userData.cableGrommet = true;
      group.add(mesh);
    }
    (group.userData.ownedMaterials ??= []).push(ring, opening);
  }

  /** What is cut through the carcass and shows: a hood's ventilation grille, and the cable grommets. */
  function addCarcassOpenings(design: EditorDesign, boards: readonly MountedBoard[], group: THREE.Group, box: BoxBuilder, metal: THREE.Material) {
    addCabinetVentilation(design, box, metal);
    addCableGrommets(design, boards, group);
  }

  /** The soft contact shadow on the floor under a piece whose cabinet stands `floorY` above the floor: one under each
   * stretch of floor board, so the floor of a bay open to it is lit as the room's is. */
  function addFloorShadow(design: EditorDesign, group: THREE.Group, material: THREE.Material, floorY: number) {
    material.opacity *= Math.exp(-Math.max(0, floorY) / 22);
    const stock = wardrobePanelThickness(studioCtx, design);
    for (const run of floorRuns(design, partitionLines(sectionWidths(studioCtx, design), stock), stock)) {
      const x0 = run.x0 - stock, x1 = run.x1 + stock, shadow = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * 1.45, design.d * 2.7), material);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set((x0 + x1 - design.w) / 2, .12 - floorY, 0);
      shadow.userData.floorShadow = true;
      group.add(shadow);
    }
  }
  return { addCabinetLighting, addCableGrommets, addCarcassOpenings, addFloorShadow };
}

function addCabinetVentilation(design: EditorDesign, box: BoxBuilder, material: THREE.Material) {
  const vent = ventilationGrille(design);
  if (!vent) return;
  for (let y = vent.y0; y < vent.y1; y += 1) {
    const height = Math.min(.4, vent.y1 - y);
    box(vent.width, height, .3, 0, y + height / 2, vent.z - design.d / 2 + .15, material);
  }
}
