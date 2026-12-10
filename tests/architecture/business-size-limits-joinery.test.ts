import assert from 'node:assert/strict';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { activeCatalog } from '../../src/domain/catalog/active-catalog';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { specOffer } from '../../src/application/spec/build-from-spec';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createSketchCommands } from '../../src/application/commands/sketch-commands';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { installCatalog } from '../../src/domain/catalog/active-catalog';
import { furnitureModule } from '../../src/domain/furniture/furniture';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { newSketch } from '../../src/domain/sketch/sketch';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platform = catalogPort(platformCatalog());
const installedPort = () => catalogPort(activeCatalog());

/** B15 with joinery installed: its wardrobes are at most 300 cm wide and 260 cm tall, stamped on each new one and held
 * by typing, the design spec and Sketch; a chest (a storage piece) has its own limits (B53) (own file: it installs a
 * catalog for the whole process). */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
installCatalog({ business: 'joinery', profile, assets: '/businesses/joinery/' });

const sizes = (design: EditorDesign) => {
  const { w, h, d } = furnitureModule(design).sizes(design);
  return { w, h, d };
};
const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const said: string[] = [];
  return { scene, said, commands: createSceneCommands(() => scene, { catalog: installedPort(), report: message => said.push(message) }) };
};

test('joinery · a new wardrobe is at most 300 cm wide and 260 cm tall; typing 350 gives 300', () => {
  const { commands, said } = room();
  const wardrobe = commands.addCabinet();
  assert.ok(wardrobe);
  assert.deepEqual(wardrobe.state.construction?.sizeLimitsMm, { kind: 'wardrobe', w: { max: 3000 }, h: { max: 2600 } });
  assert.deepEqual(sizes(wardrobe.state), { w: [20, 300], h: [180, 260], d: [15, 90] });
  said.length = 0;
  assert.equal(commands.setCabinetSize('w', 350), true);
  assert.equal(wardrobe.state.w, 300);
  assert.equal(commands.setCabinetSize('h', 280), true);
  assert.equal(wardrobe.state.h, 260);
  assert.deepEqual(said, []);
});

test('joinery · the design spec refuses a 320 cm wardrobe with today\'s message and the business numbers', () => {
  const built = buildFromSpec({ specVersion: 1, wardrobes: [{ width: 320 }] }, 'joinery-spec', { offer: specOffer(activeCatalog()) });
  assert.equal(built.ok, false);
  assert.deepEqual(!built.ok && built.problems, [{ path: 'wardrobes[0].width', message: 'A wardrobe\'s width must be 20–300 cm.' }]);
  assert.ok(buildFromSpec({ specVersion: 1, wardrobes: [{ width: 280 }] }, 'joinery-spec', { offer: specOffer(activeCatalog()) }).ok);
});

test('joinery · a sketch 320 cm wide has the problem with the business numbers', () => {
  const { commands } = room();
  const wardrobe = commands.addCabinet();
  assert.ok(wardrobe);
  const sketches = createSketchCommands({ materials: platform.offered('materials').map(entry => entry.item), catalog: installedPort(), offersFitting: furnitureOffer(catalogPort(activeCatalog())).offersFitting, active: () => wardrobe, checkpoint: () => {} });
  const wide = sketches.check(newSketch(320, 230, 60));
  assert.ok(wide.problems.some(problem => problem.path === 'frame' && problem.message === 'The width must be 20–300 cm.'),
    JSON.stringify(wide.problems));
  assert.ok(!sketches.check(newSketch(280, 230, 60)).problems.some(problem => problem.path === 'frame'));
});

test('joinery · a new chest is held to its own limits, never the wardrobe\'s', () => {
  const { commands } = room();
  const chest = commands.addCabinet(false, 'regular', undefined, presetChoice('chest'));
  assert.ok(chest);
  assert.equal(chest.state.piecePreset, 'chest');
  // A chest starts at its own size kind's starting size (B53), which joinery's plinth does not raise, and takes the
  // chest's limits (storage-piece-sizes-joinery.test.ts), not the wardrobe's 300 × 260.
  assert.equal(chest.state.h, 90);
  assert.deepEqual(sizes(chest.state), { w: [20, 120], h: [60, 300], d: [15, 90] });
});
