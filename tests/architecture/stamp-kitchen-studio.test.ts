import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { sceneToProject } from '../../src/application/projects/editor-mapper';
import type { EditorCabinet, EditorScene } from '../../src/application/projects/editor-scene';
import { installCatalog } from '../../src/domain/catalog/active-catalog';
import { stampNewPiece } from '../../src/domain/catalog/stamp';
import { param } from '../../src/domain/construction/parameters';
import { createKitchenDesign, isCoverUnit } from '../../src/domain/kitchen/kitchen-design';
import { createProject } from '../../src/domain/project/project';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { serializeProject } from '../../src/infrastructure/serialization/project-codec';

const business = 'kitchen-studio';
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/kitchen-studio.json', import.meta.url), 'utf8'));
const base = createKitchenDesign('base', 'base');
const kitchenScene = (): EditorScene => ({ wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 });
const unit = (id: number, x: number, z = 0, angle = 0): EditorCabinet => ({
  id, name: 'Base ' + id, x, y: 0, z, angle,
  state: { ...createKitchenDesign('base'), sel: 0, item: -1, divider: -1, space: null, open: false },
});
const savedPlinth = { ...base, plinthHeight: 10 };
assert.equal(param(savedPlinth, 'plinthHeight'), 10);
installCatalog({ business, profile });

test('new kitchen units save the plinth and keep the original carcass', () => {
  const scene = kitchenScene();
  const commands = createSceneCommands(() => scene);
  const added = commands.addKitchenUnit('base');
  assert.ok(added);
  assert.equal(added.state.h, base.h + 2);
  assert.equal(param(added.state, 'plinthHeight'), 10);
  assert.equal(param(savedPlinth, 'plinthHeight'), 10);
  assert.equal(added.state.h - param(added.state, 'plinthHeight'), base.h - param(base, 'plinthHeight'));
  assert.deepEqual(added.state.secs, base.secs);
  assert.equal(added.state.construction, undefined);
  const json = serializeProject(sceneToProject(createProject('kitchen', 'Kitchen'), scene));
  assert.equal(JSON.parse(json).wardrobes[0].plinthHeight, 10);

  assert.equal(commands.setKitchenConstruction('plinthHeight', 13), true);
  const copy = commands.duplicateKitchenUnit(added.id);
  assert.ok(copy);
  assert.deepEqual(JSON.parse(JSON.stringify(copy.state)), JSON.parse(JSON.stringify(added.state)));
  scene.activeWardrobe = added.id;
  assert.equal(commands.arrayKitchenUnit(1, -1), 1);
  assert.deepEqual(JSON.parse(JSON.stringify(scene.wardrobes.at(-1)!.state)), JSON.parse(JSON.stringify(added.state)));

  const { w, h, d } = added.state;
  scene.activeWardrobe = added.id;
  assert.equal(commands.resetCabinet(), true);
  assert.equal(added.state.plinthHeight, 10);
  assert.deepEqual({ w: added.state.w, h: added.state.h, d: added.state.d }, { w, h, d });
});

test('a narrowed copy keeps its plinth, while a solid filler and a corner cover take the defaults', () => {
  const make = (second: EditorCabinet) => {
    const scene = { ...kitchenScene(), wardrobes: [unit(1, 0), second], activeWardrobe: 1, nextWardrobeId: 3 };
    scene.wardrobes[0]!.state.plinthHeight = 8;
    const created = createSceneCommands(() => scene).extendKitchenRun(1);
    assert.ok(created, `gap beside ${second.x}, ${second.z}`);
    return created.state;
  };
  const narrow = make(unit(2, 105));
  assert.equal(narrow.w, 45);
  assert.equal(narrow.plinthHeight, 8);
  const filler = make(unit(2, 63));
  assert.equal(filler.unit, 'filler');
  assert.equal(filler.plinthHeight, 10);
  assert.equal(filler.materials?.worktopDecorId, profile.collections!.materials!.defaults!.worktop!.kitchen);
  const wardrobe = unit(1, 0), neighbour = unit(2, 59, 64.8, -90);
  for (const piece of [wardrobe, neighbour]) Object.assign(piece.state, stampNewPiece(piece.state).design);
  wardrobe.state.materials!.handleKind = 'knob';
  const corner = { ...kitchenScene(), wardrobes: [wardrobe, neighbour], activeWardrobe: 1, nextWardrobeId: 3 };
  const cover = createSceneCommands(() => corner).extendKitchenRun(1);
  assert.ok(cover && isCoverUnit(cover.state));
  assert.equal(cover.state.plinthHeight, 10);
  assert.equal(cover.state.materials?.handleKind, 'edge');
});

test('new end panels take finish defaults while inheriting their owner\'s size', () => {
  const owner = unit(1, 0);
  const scene = { ...kitchenScene(), wardrobes: [owner], activeWardrobe: 1, nextWardrobeId: 2 };
  const panel = createSceneCommands(() => scene).addKitchenUnit('end-panel');
  assert.ok(panel);
  assert.equal(panel.state.h, owner.state.h);
  assert.equal(panel.state.materials?.carcassDecorId, profile.collections!.materials!.defaults!.carcass!.kitchen);
});
