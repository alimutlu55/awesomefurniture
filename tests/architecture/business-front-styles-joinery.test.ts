import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createEditorState } from '../../src/application/projects/editor-state';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { activeCatalog, installCatalog } from '../../src/domain/catalog/active-catalog';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { knownItems, platformKnownItems } from '../../src/domain/catalog/known-items';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { defaultMaterials } from '../../src/domain/materials/configured-materials';
import { frontsProblems, madeStyle, resolveFronts } from '../../src/domain/wardrobe/front-styles';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { doorStyleHtml } from '../../src/presentation/editor/door-style-picker';
import { createCabinetMaterials } from '../../src/presentation/viewport/cabinet-materials';
import { renderCabinetDoors } from '../../src/presentation/viewport/door-renderer';

/** B20 with joinery installed: its own front styles are offered in its studio only, and drawn from their numbers. Its own
 * file: it installs a catalog for the whole process. */
const fixture = (name: string) => deserializeBusinessProfile(readFileSync(new URL(`../fixtures/businesses/${name}.json`, import.meta.url), 'utf8'));
installCatalog({ business: 'joinery', profile: fixture('joinery'), assets: 'https://assets.example/joinery/' });
const port = catalogPort(activeCatalog());
const SHAKER_80 = 'b:joinery:shaker-80';

function wardrobe(): EditorState {
  const state = { ...createEditorState(port), doors: 'hinged' } as EditorState;
  state.materials = { ...defaultMaterials(), frontDecorId: 'egger-u702-st9', linkedDecors: false };
  return state;
}

test('joinery · its Shaker 80/8 is offered, in the picker, on the piece and on one leaf', () => {
  assert.ok(port.offered('front-styles').some(e => e.id === SHAKER_80));
  assert.ok(doorStyleHtml(port).includes(`data-front-style="${SHAKER_80}"`) && doorStyleHtml(port).includes('>Shaker 80/8<'));
  const state = wardrobe(), commands = createDesignCommands(() => state, {}, { fittings: undefined, items: port, limits: port.limits });
  assert.ok(commands.setFrontStyle(SHAKER_80));
  assert.equal(resolveFronts(state).style, SHAKER_80);
  assert.equal(madeStyle(state).name, 'Shaker 80/8');
  assert.deepEqual(frontsProblems(state.fronts!, undefined, knownItems(activeCatalog())), []);
  assert.ok(commands.setLeafStyle('0.0.0', 'profiled'));
  assert.equal(madeStyle(state, undefined, state.fronts?.leaves?.['0.0.0']?.style).key, 'profiled', 'a leaf of its own style');
});

test('joinery · its own style is not known to the platform or to another studio', () => {
  assert.equal(platformKnownItems().get('front-styles', SHAKER_80), undefined);
  const minimal = resolveCatalog(fixture('minimal') as never, { business: 'minimal' });
  assert.ok(minimal.ok && knownItems(minimal.catalog).get('front-styles', SHAKER_80) === undefined);
  const platform = catalogPort(platformCatalog()), state = { ...createEditorState(platform), doors: 'hinged' } as EditorState;
  assert.equal(createDesignCommands(() => state, {}, { fittings: undefined, items: platform, limits: platform.limits }).setFrontStyle(SHAKER_80), false);
  assert.ok(frontsProblems({ style: SHAKER_80 }, undefined, platformKnownItems()).some(p => p.includes(SHAKER_80)));
});

test('joinery · its leaves are drawn from its numbers: 80 mm stiles', () => {
  const state = wardrobe();
  state.fronts = { style: SHAKER_80 };
  const M = (color: string) => new THREE.MeshStandardMaterial({ color });
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, parent?: THREE.Object3D) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); parent?.add(mesh); return mesh;
  };
  const materials = createCabinetMaterials({ M }, state);
  const pivots = renderCabinetDoors(state, createWardrobeGeometry(() => state).widths(), new THREE.Group(), box, () => new THREE.Group(), { M }, materials.front, materials.hardware);
  assert.ok(pivots.length > 0);
  for (const pivot of pivots) {
    const line = pivot.children.find(c => c instanceof THREE.LineSegments) as THREE.LineSegments;
    const xs = Array.from(line.geometry.getAttribute('position').array as ArrayLike<number>).filter((_, i) => i % 3 === 0), x0 = Math.min(...xs);
    assert.ok(xs.some(x => Math.abs(x - x0 - 8) < 1e-6), 'the frame\'s inner edge 8 cm in');
  }
});
