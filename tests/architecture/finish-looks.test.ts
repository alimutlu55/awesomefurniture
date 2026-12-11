import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ACCESSORY_FINISH_CATALOG, accessoryDescription, defaultMaterials, hardwareDescription, withAccessoryFinish, withHandleFinish } from '../../src/domain/materials/configured-materials';
import { HANDLE_FINISH_DEFS, PUSH_TO_OPEN, findHandleFinish, handleFinishDef, handleLabel, resolveHandle } from '../../src/domain/wardrobe/handles';
import { createCabinetMaterials } from '../../src/presentation/viewport/cabinet-materials';

// B82: every platform finish draws as it did before the finishes became items with a sheen and a frame colour. The
// expected values are the ones `cabinet-materials.ts` wrote by key before B82; no catalog is installed in this file.

const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
const drawn = (handleFinish: string, internalAccessoryFinish = 'anodized_champagne') => {
  const made = createCabinetMaterials({ M }, { fin: 'Oak', materials: { ...defaultMaterials(), handleFinish, internalAccessoryFinish } });
  const look = (m: THREE.Material) => {
    const s = m as THREE.MeshStandardMaterial;
    return { colour: '#' + s.color.getHexString(), metalness: s.metalness, roughness: s.roughness };
  };
  return { hardware: look(made.hardware), accessory: look(made.accessory), frame: made.door.userData.frameColor as string };
};

const BEFORE_HANDLES: Record<string, { colour: string; metalness: number; roughness: number; frame: string }> = {
  matte_black: { colour: '#242426', metalness: .35, roughness: .75, frame: '#242426' },
  brushed_brass: { colour: '#b99a57', metalness: .8, roughness: .4, frame: '#242426' },
  anodized_champagne: { colour: '#c2b69c', metalness: .8, roughness: .4, frame: '#c2b69c' },
  handleless_tip_on: { colour: '#242426', metalness: .8, roughness: .4, frame: '#242426' },
};
const BEFORE_ACCESSORIES: Record<string, string> = { matte_black: '#242426', brushed_steel: '#b9bdc2', anodized_champagne: '#c2b69c' };

test('every platform handle finish draws its old colour, metalness, roughness and sliding frame colour', () => {
  assert.deepEqual(HANDLE_FINISH_DEFS.map(f => f.key), Object.keys(BEFORE_HANDLES));
  for (const [key, before] of Object.entries(BEFORE_HANDLES)) {
    const { hardware, frame } = drawn(key);
    assert.deepEqual({ ...hardware, frame }, before, key);
  }
});

test('every platform accessory finish draws its old colour at the one sheen the fittings always had', () => {
  assert.deepEqual(ACCESSORY_FINISH_CATALOG.map(f => f.key), Object.keys(BEFORE_ACCESSORIES));
  for (const [key, colour] of Object.entries(BEFORE_ACCESSORIES)) {
    assert.deepEqual(drawn('brushed_brass', key).accessory, { colour, metalness: .8, roughness: .4 }, key);
  }
});

test('an unknown finish id draws as the platform\'s first finish and never throws', () => {
  assert.equal(findHandleFinish('b:gone:bronze'), undefined);
  assert.equal(handleFinishDef('b:gone:bronze'), HANDLE_FINISH_DEFS[0]);
  assert.deepEqual(drawn('b:gone:bronze', 'b:gone:steel'), { ...drawn('matte_black', 'matte_black') });
  assert.equal(withHandleFinish({}, 'b:gone:bronze'), null, 'an unknown id is not set');
  assert.equal(withAccessoryFinish({}, 'b:gone:steel'), null);
});

test('platform finishes keep their words in the hardware list, the material schedule and the image prompt', () => {
  const label = (finish: string) => handleLabel(resolveHandle({ handleFinish: finish })).split(' · ').at(-1);
  assert.deepEqual(['matte_black', 'brushed_brass', 'anodized_champagne'].map(label), ['matte black', 'brushed brass', 'anodized champagne']);
  assert.equal(hardwareDescription('brushed_brass'), 'brushed brass pulls; preserve configured positions and orientation');
  assert.match(hardwareDescription(PUSH_TO_OPEN), /^Flush handleless push-to-open fronts/);
  assert.deepEqual(ACCESSORY_FINISH_CATALOG.map(f => accessoryDescription(f.key)), ['matte black', 'brushed steel', 'anodized champagne']);
  assert.ok(resolveHandle({ handleFinish: PUSH_TO_OPEN }).none);
});
