import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { kitchenSpans } from '../../src/domain/kitchen/kitchen-runs';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
const installedPort = () => catalogPort(testCatalog);

/** B52 with joinery installed: base units 92 cm high on a 12 cm plinth (worktop top 96) and a 30 mm overhang. A sink or hob
 * added with a drawer unit selected stands on its worktop, moving along the run keeps it there, and moving it off keeps its
 * last height (own file: it installs a catalog for the whole process). */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testKnown = studioContext(testCatalog);

const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  return { scene, commands: createSceneCommands(() => scene, { studioCtx: installedPort() }) };
};

test('joinery · a drawer unit\'s worktop top is 96, 61 deep', () => {
  const { scene, commands } = room();
  const drawers = commands.addKitchenUnit('drawers')!;
  assert.equal(drawers.state.construction?.worktopOverhangMm, 30);
  const worktop = kitchenSpans(testKnown, scene.wardrobes).find(s => s.kind === 'worktop')!;
  assert.deepEqual([worktop.y + worktop.height, worktop.depth], [96, 61]);
});

for (const fixture of ['sink-top', 'hob-top']) test(`joinery · a ${fixture} added with a drawer unit selected stands on its worktop at 96`, () => {
  const { commands } = room();
  const drawers = commands.addKitchenUnit('drawers')!;
  const added = commands.addKitchenUnit(fixture)!;
  assert.deepEqual([added.x, added.y], [drawers.x, 96]);
  assert.equal(added.state.construction?.worktopOverhangMm, undefined);
});

test('joinery · moving a sink along the run keeps it on the worktop; moving it off keeps its last height', () => {
  const { scene, commands } = room();
  const drawers = commands.addKitchenUnit('drawers')!;
  commands.addKitchenUnit('base');
  scene.activeWardrobe = drawers.id;
  const sink = commands.addKitchenUnit('sink-top')!;
  assert.deepEqual([sink.x, sink.y], [0, 96]);
  assert.ok(commands.commitCabinetMove(sink, { x: 30, z: sink.z, angle: sink.angle }));
  assert.deepEqual([sink.x, sink.y], [30, 96], 'along the run');
  assert.ok(commands.commitCabinetMove(sink, { x: 400, z: sink.z, angle: sink.angle }));
  assert.deepEqual([sink.x, sink.y], [400, 96], 'off the worktop');
  assert.ok(commands.commitCabinetMove(sink, { x: 60, z: sink.z, angle: sink.angle }));
  assert.deepEqual([sink.x, sink.y], [60, 96], 'back onto it');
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
