import { type StudioContext, studioContext } from '../../src/catalogue/domain/studio-context';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createItemCommands } from '../../src/furniture/application/commands/item-commands';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { makePiece } from '../../src/build/domain/make-parts';
import { wardrobePanelThickness } from '../../src/furniture/domain/wardrobe/carcass';
import { hasTrait } from '../../src/design/domain/wardrobe/fittings';
import { railRadius } from '../../src/furniture/domain/wardrobe/interior-values';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { createFittingRenderer } from '../../src/view-3d/presentation/fitting-renderer';
import type { EditorDesign, EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { alone } from './rule-fixtures';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platform = studioContext(platformCatalog());

/** B14's rail piece: a 100 cm wardrobe, two bays, hinged doors, a short hang in bay 1 and a long hang in bay 2. */
export const railsBehindDoors = (state: EditorState): EditorState => Object.assign(state, {
  w: 100, n: 2, wt: [1, 1, 1, 1, 1, 1], doors: 'hinged',
  secs: [[{ k: 'short', h: 100 }], [{ k: 'long', h: 170 }], [], [], [], []],
});

const round = (v: number) => Math.round(v * 1000) / 1000;

/** How far each hanging rail hangs below the top of its fitting's space, as the drawings draw it, the wardrobe rules'
 * clearances measure it, Make sets it out and the 3D view draws it, in bay order (cm). `radius` is the 3D rail's. */
export function railDrops(state: EditorState, known: StudioContext = PLATFORM_STUDIO) {
  const geometry = createWardrobeGeometry(known, () => state), stock = wardrobePanelThickness(known, state);
  const spaces: { i: number; j: number; top: number }[] = [];
  geometry.widths().forEach((_, i) => geometry.computeLayout(i).forEach((pos, j) => {
    if (hasTrait(state.secs[i]![j]!.k, 'hanging')) spaces.push({ i, j, top: pos.y1 });
  }));
  const drawn = piecefronts(known, state).inside.filter(r => r.kind === 'rail');
  const make = makePiece(known, alone(state), 1)!.fittings.filter(f => f.kind === 'rail');
  const clearances = spaces.map(s => s.top - geometry.railDrop(s.i, s.j)!.y);
  // The 3D view: the cylinders the fitting renderer draws for each hanging fitting.
  const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
  const materials = createCabinetMaterials(known, { M }, state), group = new THREE.Group();
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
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
  const view: number[] = [], radii: number[] = [];
  let bayL = -state.w / 2 + stock;
  geometry.widths().forEach((sw, i) => {
    geometry.computeLayout(i).forEach((pos, j) => {
      const it = state.secs[i]![j]!;
      if (!hasTrait(it.k, 'hanging')) return;
      const before = group.children.length;
      renderer.mod(it, bayL + pos.off + pos.w / 2, pos.y0, pos.w);
      const rail = group.children.slice(before).find(o => o instanceof THREE.Mesh && o.geometry instanceof THREE.CylinderGeometry) as THREE.Mesh | undefined;
      if (!rail) return;
      view.push(pos.y1 - rail.position.y);
      radii.push((rail.geometry as THREE.CylinderGeometry).parameters.radiusTop);
    });
    bayL += sw + stock;
  });
  group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  return {
    drawings: drawn.map((r, k) => round(spaces[k]!.top - r.y0)),
    clearances: clearances.map(round),
    make: make.map((f, k) => round(spaces[k]!.top - f.at[1])),
    view: view.map(round),
    radius: [...new Set(radii.map(round))],
    expectedRadius: railRadius(),
  };
}

/** What Add item puts in the first bay when `k` is chosen. */
export function addItem(design: EditorDesign, k: 'short' | 'long', known: StudioContext = PLATFORM_STUDIO): EditorItem {
  const rules = createWardrobeGeometry(known, () => design as never);
  const effects = { changed: () => {}, report: () => {} };
  const commands = createItemCommands({ studioCtx: known, materials: () => platform.offered('materials').map(entry => entry.item), getDesign: () => design as never, run: fn => fn(), effects: effects as never, rules: rules as never,
    callbacks: { addShelfBoard: () => {} } as never, limits: platform.limits });
  Object.assign(design, { sel: 0, item: -1, space: null });
  commands.addMod(k);
  const added = design.secs[0]!.find(it => it.k === k);
  assert.ok(added, `Add item added a ${k}`);
  return added;
}
