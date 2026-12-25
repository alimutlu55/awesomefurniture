import { singleBoardSpec } from '../../furniture/domain/kitchen/installation-parts';
import * as THREE from 'three';
import { sinkWithTap } from './sink-model';
import { HOB_MODELS } from './hob-models';
import { hobKindOf } from '../../design/domain/kitchen/hob-kinds';
import { kitchenUnit } from '../../design/domain/kitchen/kitchen-units';
import { boardBox, boardSeed, boardUVs } from './board-geometry';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../catalogue/domain/studio-context';

interface Ports {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  /** The cabinet's group: the fixture is drawn in it, cabinet-centred, its underside at y = 0. */
  group: THREE.Group;
  interactive?: boolean;
  design: Pick<EditorDesign, 'w' | 'h' | 'd' | 'unit' | 'product' | 'materials' | 'fin' | 'frontThickness' | 'plinthHeight' | 'shape' | 'hobKind'>;
  /** The hit-box material, the unit's own board materials (fillers & shelves use front stock, end panels carcass) and the shared material factory. */
  hitMaterial: THREE.Material;
  panel: THREE.Material | undefined;
  front: THREE.Material | undefined;
  M: (color: string, options?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
  /** Materials this fixture made, so the cabinet disposes them with its own. */
  owned: THREE.Material[];
  hits: THREE.Object3D[];
  /** Measurement label and fine stroke helpers of the cabinet renderer; null when nothing is focused. */
  measure: { format(cm: number): string; label(p: THREE.Vector3, text: string, cls: string): HTMLElement;
    bindRuler(el: HTMLElement, a: THREE.Vector3, b: THREE.Vector3, axis: string): void } | null;
}

/** A standalone board piece (filler, end panel, wall shelf) or worktop appliance (sink, hob): drawn from its single
 * domain board spec (using boardBox + boardUVs for eased edges and true-scale grain) or appliance model, with a hit
 * box so it is picked, moved and sized like any cabinet. Returns true when it drew one. */
export function drawKitchenFixture(ports: Ports): boolean {
  const { group, design, hitMaterial, panel, front, M, owned, hits, measure, interactive = true, studioCtx } = ports;
  const kind = kitchenUnit(design.unit).fixture, slab = singleBoardSpec(studioCtx, design);
  if (!kind && !slab) return false;
  const { w, d } = design;
  if (slab) {
    const material = slab.stock === 'front' ? front : panel;
    const sw = slab.x1 - slab.x0, sh = slab.y1 - slab.y0, sd = slab.z1 - slab.z0;
    const sloped = !!(design.shape && kind !== 'shelf');
    const geometry = sloped ? new THREE.BoxGeometry(sw, sh, sd) : boardBox(sw, sh, sd);
    if (sloped) {
      const frontHeight = design.shape!.top[0]!.y, backHeight = design.shape!.back?.[0] ?? frontHeight;
      const position = geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < position.count; i++) if (position.getY(i) > 0) {
        const t = (position.getZ(i) + d / 2) / d;
        position.setY(i, backHeight + (frontHeight - backHeight) * t - (slab.y0 + slab.y1) / 2);
      }
      geometry.computeVertexNormals();
    }
    if (material?.userData?.board) {
      const grain = slab.role === 'shelf' && material.userData.grainDirection !== 'none' ? 'horizontal' : material.userData.grainDirection;
      boardUVs(geometry, boardSeed(slab.x0, slab.y0, slab.z0), grain, material.userData.boardMapping);
    }
    const board = new THREE.Mesh(geometry, material ?? hitMaterial);
    board.position.set(0, (slab.y0 + slab.y1) / 2, (slab.z0 + slab.z1) / 2 - d / 2);
    board.castShadow = board.receiveShadow = true;
    if (!kind) board.userData.installationPart = true;
    group.add(board);
  } else {
    const steel = M('#c4c8cc', { metalness: .85, roughness: .28 }), basin = M('#7d8389', { metalness: .8, roughness: .4 });
    const glass = M('#141619', { metalness: .25, roughness: .1 }), ring = M('#5d636a', { metalness: .4, roughness: .5 });
    owned.push(steel, basin, glass, ring);
    if (kind === 'sink') sinkWithTap(group, 0, 0, w, d, 0, { steel, basin, drain: glass });
    else HOB_MODELS[hobKindOf(design).look](group, 0, 0, w, d, 0, { glass, ring, steel });
  }
  if (!interactive && slab && !kind) return true;
  const height = Math.max(6, design.h), hit = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), hitMaterial);
  hit.position.set(0, height / 2, 0);
  hit.userData.i = 0;
  group.add(hit);
  hits.push(hit);
  if (measure) {
    const V = THREE.Vector3;
    const ruler = (a: THREE.Vector3, b: THREE.Vector3, axis: string, key: string, size: number) => {
      const el = measure.label(a.clone().add(b).multiplyScalar(.5), key.toUpperCase() + ' ' + measure.format(size),
        'lbl dim dimension-scrubber scrub-' + key);
      measure.bindRuler(el, a, b, axis);
    };
    if (slab && !kind) ruler(new V(-w / 2, 0, d / 2), new V(-w / 2, design.h, d / 2), 'height-left', 'h', design.h);
    ruler(new V(-w / 2, 0, d / 2), new V(w / 2, 0, d / 2), 'under', 'w', w);
    ruler(new V(w / 2, 0, -d / 2), new V(w / 2, 0, d / 2), 'depth-right', 'd', d);
  }
  return true;
}
