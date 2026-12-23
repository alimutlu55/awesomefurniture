import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { kitchenSpans } from '../../src/furniture/domain/kitchen/kitchen-runs';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';

/** B52 with joinery installed: base units 92 cm high on a 12 cm plinth (worktop top 96) and a 30 mm overhang. A sink or hob
 * added with a drawer unit selected stands on its worktop, and stays on it however it is moved (own file: it installs a catalog for the whole process). */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testStudio = studioContext(testCatalog);

const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  return { scene, commands: createSceneCommands(() => scene, { studioCtx: testStudio }) };
};

test('joinery · a drawer unit\'s worktop top is 96, 61 deep', () => {
  const { scene, commands } = room();
  const drawers = commands.addKitchenUnit('drawers')!;
  assert.equal(drawers.state.construction?.worktopOverhangMm, 30);
  const worktop = kitchenSpans(testStudio, scene.wardrobes).find(s => s.kind === 'worktop')!;
  assert.deepEqual([worktop.y + worktop.height, worktop.depth], [96, 61]);
});

for (const fixture of ['sink-top', 'hob-top']) test(`joinery · a ${fixture} added with a drawer unit selected stands on its worktop at 96`, () => {
  const { commands } = room();
  const drawers = commands.addKitchenUnit('drawers')!;
  assert.ok(commands.setCabinetSize('w', 100));
  const added = commands.addKitchenUnit(fixture)!;
  assert.deepEqual([added.x, added.y], [drawers.x, 96]);
  assert.equal(added.state.construction?.worktopOverhangMm, undefined);
});

test('joinery · moving a sink along the run keeps it on the worktop; moved off, it stays at the end of it', () => {
  const { scene, commands } = room();
  const drawers = commands.addKitchenUnit('drawers')!;
  commands.addKitchenUnit('base');
  scene.activeWardrobe = drawers.id;
  const sink = commands.addKitchenUnit('sink-top')!;
  assert.equal(sink.y, 96);
  assert.ok(commands.commitCabinetMove(sink, { x: 30, z: sink.z, angle: sink.angle }));
  assert.deepEqual([sink.x, sink.y], [30, 96], 'along the run');
  assert.ok(commands.commitCabinetMove(sink, { x: 400, z: sink.z, angle: sink.angle }));
  assert.deepEqual([sink.x, sink.y], [47, 96], 'the last place with 3 cm of worktop beside it (the worktop ends at x 90)');
});

test('joinery · a sink beside the raised run at 90 goes onto its worktop in one move, at 96', () => {
  const { scene, commands } = room();
  const drawers = commands.addKitchenUnit('drawers')!;
  commands.addKitchenUnit('base');
  scene.activeWardrobe = drawers.id;
  const sink = commands.addKitchenUnit('sink-top')!;
  Object.assign(sink, { x: 400, y: 90 });
  assert.ok(commands.commitCabinetMove(sink, { x: 30, z: sink.z, angle: sink.angle }));
  assert.deepEqual([sink.x, sink.y], [30, 96]);
});
