import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { sceneToProject } from '../../src/application/projects/editor-mapper';
import type { EditorCabinet, EditorScene } from '../../src/application/projects/editor-scene';
import { installCatalog } from '../../src/domain/catalog/active-catalog';
import { param } from '../../src/domain/construction/parameters';
import { createKitchenDesign, isCoverUnit, kitchenInside } from '../../src/domain/kitchen/kitchen-design';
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
const testProfile = {
  ...profile,
  collections: {
    ...profile.collections,
    materials: {
      ...profile.collections!.materials,
      allow: [...(profile.collections!.materials?.allow ?? []), base.materials!.carcassDecorId],
    },
  },
};
installCatalog({ business, profile: testProfile });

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

function editedRun() {
  const scene = kitchenScene();
  const commands = createSceneCommands(() => scene);
  const owner = commands.addKitchenUnit('base');
  assert.ok(owner);
  assert.equal(commands.setKitchenConstruction('plinthHeight', 13), true);
  assert.equal(commands.paintPiece(owner.id, { kind: 'decor', zone: 'carcass', id: base.materials!.carcassDecorId }), 1);
  assert.equal(commands.paintPiece(owner.id, { kind: 'handles', handle: 'knob', finish: 'matte_black' }), 1);
  assert.equal(owner.state.h, 91);
  return { scene, commands, owner };
}

test('a narrowed copy keeps the edited plinth', () => {
  const { scene, commands, owner } = editedRun();
  scene.wardrobes.push(unit(scene.nextWardrobeId++, owner.x + 105, owner.z));
  const narrow = commands.extendKitchenRun(1);
  assert.equal(narrow?.state.w, 45);
  assert.equal(narrow.state.plinthHeight, 13);
});

test('a solid filler and a corner cover match the edited unit they extend', () => {
  for (const [x, z, angle] of [[63, 0, 0], [59, 64.8, -90]] as const) {
    const { scene, commands, owner } = editedRun();
    const neighbour = unit(scene.nextWardrobeId++, owner.x + x, owner.z + z, angle);
    neighbour.state = structuredClone(owner.state);
    scene.wardrobes.push(neighbour);
    const extension = commands.extendKitchenRun(1);
    assert.ok(extension);
    assert.equal(x === 63 ? extension.state.unit === 'filler' : isCoverUnit(extension.state), true);
    assert.equal(extension.state.h, 91);
    assert.equal(param(extension.state, 'plinthHeight'), 13);
    assert.deepEqual(extension.state.materials, owner.state.materials);
    if (isCoverUnit(extension.state)) assert.equal(extension.state.secs[0]![0]!.h, kitchenInside(base.h, base.unit));
    scene.activeWardrobe = extension.id;
    assert.equal(commands.resetCabinet(), true);
    assert.equal(extension.state.h, 91);
    assert.equal(extension.state.plinthHeight, 13);
    assert.deepEqual(extension.state.materials, owner.state.materials);
  }
});

test('an end panel and a filler added beside a unit match its edited appearance and height', () => {
  for (const preset of ['end-panel', 'filler']) {
    const { commands, owner } = editedRun();
    const panel = commands.addKitchenUnit(preset);
    assert.ok(panel);
    assert.equal(panel.state.h, 91);
    assert.equal(panel.state.plinthHeight, 13);
    assert.deepEqual(panel.state.materials, owner.state.materials);
  }
});

test('a filler matches the cabinet it touches when a different cabinet is selected', () => {
  for (const extend of [false, true]) {
    const { scene, commands, owner } = editedRun();
    const selected = unit(scene.nextWardrobeId++, owner.x - 60, owner.z);
    scene.wardrobes.push(selected);
    scene.activeWardrobe = selected.id;
    if (extend) scene.wardrobes.push(unit(scene.nextWardrobeId++, owner.x + 63, owner.z));
    const filler = extend ? commands.extendKitchenRun(1) : commands.addKitchenUnit('filler');
    assert.ok(filler);
    assert.ok(filler.x > owner.x);
    assert.equal(filler.state.unit, 'filler');
    assert.equal(filler.state.h, 91);
    assert.equal(filler.state.plinthHeight, 13);
    assert.deepEqual(filler.state.materials, owner.state.materials);
  }
});

test('standalone installation parts take applicable business defaults', () => {
  for (const preset of ['end-panel', 'filler'] as const) {
    const scene = kitchenScene();
    const commands = createSceneCommands(() => scene);
    const added = commands.addKitchenUnit(preset);
    assert.ok(added);
    if (preset === 'filler') {
      const base = commands.addKitchenUnit('base');
      assert.ok(base);
      assert.equal(added.state.h, 88);
      assert.equal(added.state.h, base.state.h);
      assert.equal(added.state.plinthHeight, 10);
      assert.equal(added.state.plinthHeight, base.state.plinthHeight);
    } else {
      assert.equal(added.state.h, createKitchenDesign(preset).h);
      assert.equal(added.state.plinthHeight, undefined);
    }
    const defaults = profile.collections!.materials!.defaults!;
    assert.equal(added.state.materials?.carcassDecorId, defaults.carcass!.kitchen);
    assert.equal(added.state.materials?.frontDecorId, defaults.fronts!.kitchen);
    assert.equal(added.state.materials?.handleKind, profile.collections!.handles!.defaults!.fronts!.kitchen);
  }
});
