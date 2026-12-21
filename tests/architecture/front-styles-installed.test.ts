import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { knownItems } from '../../src/domain/catalog/known-items';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { createEditorState } from '../../src/application/projects/editor-state';
import { defaultMaterials } from '../../src/domain/materials/configured-materials';
import { frontStyle, madeStyle, resolveFronts, withFrontStyle } from '../../src/domain/wardrobe/front-styles';
import { createCabinetMaterials } from '../../src/presentation/viewport/cabinet-materials';
import { renderCabinetDoors } from '../../src/presentation/viewport/door-renderer';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { completeProfile } from '../helpers/complete-profile';

/** B20: with a business's catalog installed, a front style is looked up in it: its own style resolves everywhere. Its own
 * file: it installs a catalog for the whole process. */
const testCatalog = catalogFromSource({ business: 'acme', profile: completeProfile({ collections: { 'front-styles': {
  allow: ['shaker'], defaults: { fronts: { wardrobe: 'shaker', kitchen: 'shaker' } },
  own: [{ id: 'shaker-80', name: 'Shaker 80/8', code: 'SH-80', supplier: 'Acme', geometry: 'shaker', build: 'routed', stileMm: 80, railMm: 80, recessMm: 8,
    innerProfile: 'square', decors: ['unicolor_matte'] }],
} } }) as never });
const testKnown = knownItems(testCatalog);
const OWN = 'b:acme:shaker-80';

test('installed · an own style resolves by its id; a platform style the business does not offer is still known', () => {
  assert.equal(frontStyle(OWN, testKnown)?.name, 'Shaker 80/8');
  assert.equal(frontStyle('slab', testKnown)?.key, 'slab', 'saved designs still find the slab');
  assert.equal(frontStyle('b:other:x', testKnown), undefined);
});

test('installed · the design takes its own style, is made in it, and its leaves are drawn from its numbers', () => {
  const design = withFrontStyle({ ...createEditorState(catalogPort(testCatalog)), doors: 'hinged' as const }, OWN, testKnown);
  design.materials = { ...defaultMaterials(), frontDecorId: 'egger-u702-st9', linkedDecors: false };
  assert.equal(resolveFronts(design, testKnown).style, OWN);
  assert.equal(madeStyle(design, testKnown).key, OWN);
  const M = (color: string) => new THREE.MeshStandardMaterial({ color });
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, parent?: THREE.Object3D) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); parent?.add(mesh); return mesh;
  };
  const materials = createCabinetMaterials({ M }, design, testKnown);
  const pivots = renderCabinetDoors(design, createWardrobeGeometry(() => design, testKnown).widths(), new THREE.Group(), box, () => new THREE.Group(), { M }, materials.front, materials.hardware, testKnown);
  for (const pivot of pivots) {
    const mesh = pivot.children.find(c => c instanceof THREE.Mesh) as THREE.Mesh;
    const xs = Array.from(mesh.geometry.getAttribute('position').array as ArrayLike<number>).filter((_, i) => i % 3 === 0), w = Math.max(...xs) - Math.min(...xs);
    // The frame's inner edge, 8 cm in from each side.
    assert.ok(xs.some(x => Math.abs(Math.abs(x - Math.min(...xs)) - 8) < 1e-4) && w > 16, 'its 80 mm stiles');
  }
  assert.equal(madeStyle({ ...design, fronts: { style: 'b:other:x' } }, testKnown).key, 'slab', 'a style this catalog does not know is made as a slab');
});
