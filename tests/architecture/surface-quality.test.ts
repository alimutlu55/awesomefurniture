import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { getDecor } from '../../src/catalogue/domain/materials/decor-catalog';
import { applyMaterialRelief } from '../../src/view-3d/presentation/material-relief';
import { syncMapTransform } from '../../src/view-3d/presentation/studio-surfaces';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { AMBIENT_SHADE, createAmbientShade } from '../../src/view-3d/presentation/ambient-shade';
import { applyBoardColorRendering } from '../../src/view-3d/presentation/board-color-rendering';

test('material relief maps are mipmapped, anisotropic, and smoothly scaled to avoid sub-pixel sparkle', () => {
  const cases = [
    ['egger-h1180-st37', 12],
    ['egger-f416-st10', 50],
    ['pfleiderer-f76084-sd', 15],
    ['egger-f500-st20', 20],
  ] as const;
  for (const [id, maxRepeat] of cases) {
    const mat = new THREE.MeshStandardMaterial();
    applyMaterialRelief(mat, getDecor(PLATFORM_STUDIO, id));
    const bump = mat.bumpMap;
    assert.ok(bump, `${id} should attach a relief bumpMap`);
    assert.equal(bump.generateMipmaps, true, `${id} relief must generate mipmaps`);
    assert.equal(bump.minFilter, THREE.LinearMipmapLinearFilter, `${id} relief must use trilinear mipmap filtering`);
    assert.ok(bump.anisotropy >= 4, `${id} relief must enable anisotropic filtering`);
    assert.ok(bump.repeat.x <= maxRepeat && bump.repeat.y <= maxRepeat,
      `${id} repeat (${bump.repeat.x.toFixed(1)}, ${bump.repeat.y.toFixed(1)}) must stay within ${maxRepeat}`);
    mat.dispose();
  }
});

test('oak floor syncMapTransform locks colour, normal, and roughness maps to the same repeat and offset', () => {
  const maps = { map: new THREE.Texture(), normalMap: new THREE.Texture(), roughnessMap: new THREE.Texture() };
  syncMapTransform(maps, 1 / 120, 1 / 120, 0.25, -0.5);
  for (const [name, tex] of Object.entries(maps)) {
    assert.deepEqual(tex.repeat.toArray(), [1 / 120, 1 / 120], `${name} repeat must stay synced`);
    assert.deepEqual(tex.offset.toArray(), [0.25, -0.5], `${name} offset must stay synced`);
    tex.dispose();
  }
});

test('slim hardware skips GTAO occlusion and ambient shade blends in linear light space', () => {
  const resources = {
    M: (c: string, o?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: c, ...o }),
  };
  const mats = createCabinetMaterials(PLATFORM_STUDIO, resources, 'Oak');
  assert.equal(mats.hardware.userData.noAmbientShade, true, 'handles should not cast wide GTAO halos');
  assert.equal(mats.accessory.userData.noAmbientShade, true, 'rails should not cast wide GTAO halos');
  mats.owned.forEach(m => m.dispose());

  assert.ok(AMBIENT_SHADE.reach <= 60 && AMBIENT_SHADE.thickness <= 24 && AMBIENT_SHADE.strength <= 0.6);
  const renderer = {
    autoClear: true, getPixelRatio: () => 1, getSize: (to: THREE.Vector2) => to.set(100, 100),
    getRenderTarget: () => null, setRenderTarget() {}, getClearAlpha: () => 1, setClearAlpha() {},
    getClearColor: (to: THREE.Color) => to, setClearColor() {}, clear() {}, render() {},
  } as unknown as THREE.WebGLRenderer;
  const shade = createAmbientShade(renderer, new THREE.Scene(), new THREE.PerspectiveCamera());
  assert.match(shade.tint.fragmentShader, /pow\(max\(linearShade/, 'LAY should encode linear occlusion to sRGB before multiplicative blending');
  shade.dispose();
});

test('solid board color rendering preserves bright swatch response without crushing normal daylight', () => {
  const mat = new THREE.MeshStandardMaterial();
  applyBoardColorRendering(mat, { tint: { value: 0 }, exposure: { value: 1 } }, true);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <opaque_fragment>' } as Parameters<typeof mat.onBeforeCompile>[0];
  mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  assert.ok(!shader.fragmentShader.includes('.62'), 'solid rolloff must not crush normal daylight down from 0.62');
  assert.match(shader.fragmentShader, /min\(boardLuma,\.86\)/);
  mat.dispose();
});
