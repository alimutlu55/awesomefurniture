import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { goldenWardrobes, welcomeSpaces } from './rule-fixtures';
import { renderFittings } from './front-style-probe';
import { KITCHEN_PRESETS, createKitchenDesign, kitchenPreset } from '../../src/domain/kitchen/kitchen-design';
import { defaultMaterials, resolveMaterials } from '../../src/domain/materials/configured-materials';
import { FRONT_STYLES, styleGrips } from '../../src/domain/wardrobe/front-styles';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { createCabinetMaterials } from '../../src/presentation/viewport/cabinet-materials';
import { renderCabinetDoors } from '../../src/presentation/viewport/door-renderer';
import { makePiece } from '../../src/domain/make/make-parts';
import { hardwareList } from '../../src/domain/drawings/hardware-list';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

/**
 * On every leaf, 3D, Make and the hardware list agree on the style a front is made in, whether it is its own grip and
 * whether it has a handle: over the golden and welcome designs and every kitchen preset, in every platform style (in a
 * decor every platform style is made in).
 */

const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
const box = (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); mesh.position.set(x, y, z); parent?.add(mesh); return mesh;
};

/** The handles 3D draws on a piece: on its doors (hinged or sliding) and its fittings' fronts (drawers, kitchen fronts). */
function drawnHandles(design: EditorDesign): number {
  const state = { ...design, sel: 0, item: -1, divider: -1, space: null, open: false };
  const materials = createCabinetMaterials({ M }, state), widths = createWardrobeGeometry(() => state).widths(), group = new THREE.Group();
  let doors = 0;
  if (design.product !== 'kitchen') for (const pivot of renderCabinetDoors(state, widths, group, box, () => new THREE.Group(), { M }, materials.front, materials.hardware))
    pivot.traverse(o => { if (o.userData.handle) doors++; });
  return doors + renderFittings(design).handles;
}

function counts(design: EditorDesign) {
  const input = { pieces: [{ id: 1, name: 'P', x: 0, y: 0, z: 0, angle: 0, design }] };
  const make = makePiece(input, 1)?.fittings.filter(f => f.kind === 'handle').length ?? 0;
  const rails = hardwareList(placePieces(input)).flatMap(t => t.rows).filter(r => r[0] === 'Handle rail profile').reduce((n, r) => n + Number(r[2]), 0);
  return { drawn: drawnHandles(design), make, rails };
}

const styled = (design: EditorDesign, style: string): EditorDesign => ({ ...design, fronts: { ...design.fronts, style: style as never },
  materials: { ...resolveMaterials(design), frontDecorId: 'egger-u702-st9', linkedDecors: false } });

/** Kitchen presets whose slab fronts already differ between 3D and Make, for reasons that are not a front style's. */
const KNOWN_SLAB_DIFFERENCES = ['oven-under', 'dishwasher', 'fridge-under', 'fridge', 'fridge-tall', 'oven-tower', 'laundry-tower',
  'laundry-cleaning', 'laundry-baskets'].map(key => `kitchen ${key}`);

const pieces: [string, EditorDesign][] = [
  ...goldenWardrobes(),
  ...welcomeSpaces().flatMap(([name, input]) => input.pieces.map((p, i) => [`${name} ${i}`, p.design] as [string, EditorDesign])),
  ...KITCHEN_PRESETS.map(p => [`kitchen ${p.key}`, { ...createKitchenDesign(kitchenPreset(p.key)!.unit, p.key), materials: { ...defaultMaterials() } }] as [string, EditorDesign]),
];

test('3D, Make and the hardware list agree on every front\'s grip and handle, in every platform style', () => {
  let checked = 0;
  const differ: string[] = [];
  for (const [name, design] of pieces) {
    const plain = counts(styled(design, 'slab'));
    assert.equal(plain.rails, 0, `${name}: a slab has no rail profile`);
    // Where 3D and Make differ as slabs (an appliance's front: its handle drawn, none drilled; a laundry tower's basket
    // front: drilled, not drawn), the difference is not the style's: those pieces are named below.
    if (plain.make !== plain.drawn) differ.push(name);
    for (const style of FRONT_STYLES) {
      const key = style.key, c = counts(styled(design, key));
      checked++;
      if (plain.make !== plain.drawn) {
        // There, a style that is not its own grip changes nothing; a handle-rail style takes every drilled handle off.
        if (!styleGrips(style)) assert.deepEqual(c, plain, `${name} in ${key}: as a slab`);
        else assert.ok(c.make === 0 && c.drawn <= plain.drawn && c.rails >= plain.make, `${name} in ${key}: ${JSON.stringify(c)}`);
        continue;
      }
      assert.equal(c.make, c.drawn, `${name} in ${key}: Make drills the handles 3D draws`);
      // Every front that took a handle as a slab has, in this style, its handle or its rail profile: never both, never neither.
      assert.equal(c.drawn + c.rails, plain.drawn, `${name} in ${key}: each front has a handle or a grip (${c.drawn} + ${c.rails} of ${plain.drawn})`);
      if (styleGrips(style)) assert.ok(c.rails > 0 || plain.drawn === 0, `${name}: handle-rail fronts are listed by their profile`);
    }
  }
  assert.deepEqual(differ, KNOWN_SLAB_DIFFERENCES);
  assert.ok(checked >= 4 * 20, `${checked} pieces and styles`);
});
