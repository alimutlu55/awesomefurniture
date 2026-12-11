import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultMaterials } from '../../src/domain/materials/configured-materials';
import { createEditorState } from '../../src/application/projects/editor-state';
import { materialSchedule } from '../../src/domain/drawings/material-schedule';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import type { DesignFronts } from '../../src/domain/wardrobe/front-styles';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import * as THREE from 'three';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { createCabinetMaterials } from '../../src/presentation/viewport/cabinet-materials';
import { createFittingRenderer } from '../../src/presentation/viewport/fitting-renderer';
import { makePiece } from '../../src/domain/make/make-parts';
import { hardwareList } from '../../src/domain/drawings/hardware-list';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import type { EditorState } from '../../src/application/projects/editor-scene';

const platform = catalogPort(platformCatalog());

/** Every reader of a front's style reads the made one (madeStyle): the material schedule, 3D, Make and the lists. */

const wardrobe = (fronts: DesignFronts | undefined, frontDecorId = 'egger-u702-st9', frontProfile?: 'slab' | 'micro_shaker') => {
  const design = { ...createEditorState(platform), w: 100, doors: 'hinged' as const, ...(fronts ? { fronts } : {}) };
  design.materials = { ...defaultMaterials(), frontDecorId, linkedDecors: false, ...(frontProfile ? { frontProfile } : {}) };
  return design;
};
const styleRows = (design: ReturnType<typeof wardrobe>) => materialSchedule(placePieces({ pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] }))
  .flatMap(t => t.rows).filter(r => r[1] === 'Front style').map(r => [r[2], r[4]]);

test('the material schedule lists the made style, not the saved frontProfile', () => {
  assert.deepEqual(styleRows(wardrobe({ style: 'shaker' })),
    [['Shaker', '65mm stiles and 65mm rails framing a 6mm recessed centre panel on every door and drawer front; preserve the configured door outlines.']]);
  assert.deepEqual(styleRows(wardrobe(undefined, 'egger-u702-st9', 'micro_shaker')).map(r => r[0]), ['Shaker'], 'a design saved before styles');
  assert.deepEqual(styleRows(wardrobe({ style: 'shaker' }, 'egger-h1318-st10')), [], 'a decor Shaker is not made in: slabs');
  assert.deepEqual(styleRows(wardrobe({ style: 'shaker', overlay: 'full' }, 'egger-h1318-st10', 'micro_shaker')), [], 'nor by its legacy profile');
  assert.deepEqual(styleRows(wardrobe({ style: 'rail' })).map(r => r[0]), ['Handle rail']);
  assert.deepEqual(styleRows(wardrobe({ leaves: { '0.0.0': { style: 'profiled' } } })).map(r => r[0]), ['Profiled edge'], 'a leaf\'s own style');
  assert.deepEqual(styleRows(wardrobe(undefined)), [], 'a plain slab has no row');
});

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
const kitchenUnit = (style: string | undefined, frontDecorId = 'egger-u702-st9') => {
  const unit = createKitchenDesign('base');
  unit.materials = { ...defaultMaterials(), ...unit.materials, frontDecorId };
  if (style) unit.fronts = { style: style as never };
  return unit;
};
const one = (design: EditorDesign) => ({ pieces: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, design }] });

test('kitchen fronts are drawn in their made style; a handle-rail kitchen has no handle in 3D or Make, and its profiles listed', () => {
  const plain = renderFittings(kitchenUnit(undefined)), shaker = renderFittings(kitchenUnit('shaker')), rail = renderFittings(kitchenUnit('rail'));
  assert.equal(plain.styled, 0, 'slab fronts are boxes');
  assert.ok(shaker.styled > 0 && shaker.styled === renderFittings(kitchenUnit('profiled')).styled, 'every front drawn from its style\'s numbers');
  assert.equal(renderFittings(kitchenUnit('shaker', 'egger-h1318-st10')).styled, 0, 'in a decor Shaker is not made in: slabs');
  assert.ok(plain.handles > 0 && rail.handles === 0, `handles: ${plain.handles} as slabs, none as rails`);
  assert.ok(makePiece(one(kitchenUnit(undefined)), 1)!.fittings.some(f => f.kind === 'handle'));
  assert.ok(!makePiece(one(kitchenUnit('rail')), 1)!.fittings.some(f => f.kind === 'handle'), 'Make drills none');
  const rows = hardwareList(placePieces(one(kitchenUnit('rail')))).flatMap(t => t.rows);
  assert.ok(rows.some(r => r[0] === 'Handle rail profile') && !rows.some(r => r[0] === 'Handle'));
});

test('a wardrobe\'s drawer fronts on show take its style; behind doors they stay plain with a finger grip', () => {
  const open = (style: string | undefined) => {
    const design = { ...createEditorState(platform), doors: 'none' as const, ...(style ? { fronts: { style: style as never } } : {}) };
    design.materials = { ...defaultMaterials(), frontDecorId: 'egger-u702-st9', linkedDecors: false };
    design.secs = design.secs.map((bay, i) => i === 0 ? [...bay.filter(it => it.k !== 'drawer'), { k: 'drawer', h: 20 } as never] : bay);
    return design;
  };
  const slab = renderFittings(open(undefined)), rail = renderFittings(open('rail'));
  assert.ok(slab.handles > 0 && rail.handles === 0, `${slab.handles} handles as slabs`);
  assert.ok(renderFittings(open('shaker')).styled > 0);
  assert.ok(!makePiece(one(open('rail')), 1)!.fittings.some(f => f.kind === 'handle'), 'Make drills none');
  assert.ok(hardwareList(placePieces(one(open('rail')))).flatMap(t => t.rows).some(r => r[0] === 'Handle rail profile'));
});
