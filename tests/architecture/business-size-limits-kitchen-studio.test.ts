import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createCabinetSizeRange } from '../../src/application/commands/cabinet-size-range';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorCabinet, EditorScene } from '../../src/application/projects/editor-scene';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { furnitureModule } from '../../src/domain/furniture/furniture';
import { rectangleStudio } from '../../src/domain/studio/studio-templates';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
const installedPort = () => catalogPort(testCatalog);

/** B15 with kitchen-studio installed: its base units are 30–90 cm wide, stamped on each new one and held by typing,
 * the size fields and sliders, Fill the gap and placement; wall and tall units keep the platform's (own file: it installs
 * a catalog for the whole process). */
const text = readFileSync(new URL('../fixtures/businesses/kitchen-studio.json', import.meta.url), 'utf8');
const profile = deserializeBusinessProfile(text);
const testCatalog = catalogFromSource({ business: 'kitchen-studio', profile });
const testKnown = studioContext(testCatalog);

const sizes = (design: EditorDesign) => {
  const { w, h, d } = furnitureModule(design).sizes(testKnown, design);
  return { w, h, d };
};
const kitchen = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const said: string[] = [];
  return { scene, said, commands: createSceneCommands(() => scene, { studioCtx: installedPort(), report: message => said.push(message) }) };
};

test('kitchen-studio · a new base unit is stamped with its 30–90 cm widths', () => {
  const { commands } = kitchen();
  const base = commands.addKitchenUnit('base');
  assert.ok(base);
  assert.equal(base.state.w, 60);
  assert.deepEqual(base.state.construction?.sizeLimitsMm, { kind: 'baseUnit', w: { min: 300, max: 900 } });
  assert.deepEqual(sizes(base.state), { w: [30, 90], h: [70, 100], d: [30, 80] });
  const drawers = commands.addKitchenUnit('drawers');
  assert.ok(drawers);
  assert.deepEqual(sizes(drawers.state).w, [30, 90]);
  // Wall and tall units are unchanged.
  const upper = commands.addKitchenUnit('upper'), tall = commands.addKitchenUnit('tall');
  assert.ok(upper && tall);
  assert.equal(upper.state.construction?.sizeLimitsMm, undefined);
  assert.deepEqual(sizes(upper.state).w, [30, 150]);
  assert.deepEqual(sizes(tall.state).w, [30, 100]);
});

test('kitchen-studio · typing a width past the limits stops at 90 and 30 cm, with no message', () => {
  const { commands, scene, said } = kitchen();
  const base = commands.addKitchenUnit('base');
  assert.ok(base);
  said.length = 0;
  assert.equal(commands.setCabinetSize('w', 120), true);
  assert.equal(base.state.w, 90);
  assert.equal(commands.setCabinetSize('w', 20), true);
  assert.equal(base.state.w, 30);
  assert.deepEqual(said, []);
  // The size fields and sliders offer the same range.
  assert.deepEqual(createCabinetSizeRange(installedPort(), () => scene)()!.w, [30, 90]);
});

test('kitchen-studio · Fill the gap widens an 80 cm base unit to 90 cm between walls 110 cm apart', () => {
  const { commands, scene } = kitchen();
  const base = commands.addKitchenUnit('base');
  assert.ok(base);
  const unit: EditorCabinet = { ...base, x: 0, z: 29 + 0.5, state: { ...base.state, w: 80 } };
  scene.wardrobes = [unit];
  scene.activeWardrobe = unit.id;
  scene.studio = rectangleStudio(110, 200);
  assert.equal(commands.fillableSpace(), 10);
  assert.equal(commands.fillSpace(), true);
  assert.equal(unit.state.w, 90);
});

test('kitchen-studio · a profile that also offers the corner unit is refused, naming it, its 100 cm and baseUnitMaxWidth', () => {
  const withCorner = JSON.parse(text);
  withCorner.collections['kitchen-presets'].allow.push('corner');
  withCorner.collections['kitchen-presets'].declined = withCorner.collections['kitchen-presets'].declined.filter((id: string) => id !== 'corner');
  const result = resolveCatalog(deserializeBusinessProfile(JSON.stringify(withCorner)), { business: 'kitchen-studio' });
  assert.equal(result.ok, false);
  assert.deepEqual(!result.ok && result.problems, [{
    path: 'collections.kitchen-presets',
    message: 'offers Corner pull-out at 100 cm wide, outside Base cabinet widths 30–90 cm (parameters.baseUnitMaxWidth): leave it out or widen the limit',
  }]);
});
