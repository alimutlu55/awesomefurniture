import { PLATFORM_STUDIO, withStamp } from '../helpers/platform-catalog';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import type { EditorCabinet, EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { stampNewPiece } from '../../src/furniture/domain/catalog/stamp';
import { param } from '../../src/furniture/domain/construction/parameters';
import { createKitchenDesign, kitchenInside } from '../../src/furniture/domain/kitchen/kitchen-design';
import { isCoverUnit } from '../../src/design/domain/kitchen/kitchen-units';
import { makePiece } from '../../src/build/domain/make-parts';
import { DEFAULT_CONSTRUCTION } from '../../src/design/domain/make/make-construction';
import { createProject } from '../../src/design/domain/project/project';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { alone } from './rule-fixtures';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { changeParameters } from '../helpers/complete-profile';
/** The platform's offer and limits with kitchen-studio's stamp, as these tests ran before B78: they edit with what the
 * studio does not offer (a knob, end panels, fillers) to check what its stamp gives the pieces. */
const studioStampOnPlatformOffer = () => ({ ...studioContext(platformCatalog()), stamp: testStudio.stamp });

const business = 'kitchen-studio';
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/kitchen-studio.json', import.meta.url), 'utf8'));
// Made before the studio's catalog, which offers its carcass stock: with the registries' items, as the page read it.
const base = createKitchenDesign(PLATFORM_STUDIO, 'base', 'base');
const kitchenScene = (): EditorScene => ({ wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 });
const unit = (id: number, x: number, z = 0, angle = 0): EditorCabinet => ({
  id, name: 'Base ' + id, x, y: 0, z, angle,
  state: { ...createKitchenDesign(testStudio, 'base'), sel: 0, item: -1, divider: -1, space: null, open: false },
});
const savedPlinth = { ...base, plinthHeight: 10 };
assert.equal(param(PLATFORM_STUDIO, savedPlinth, 'plinthHeight'), 10);
const resetStockId = `b:${business}:test-19mm`;
const testProfile = {
  ...profile,
  collections: {
    ...profile.collections,
    materials: {
      ...profile.collections!.materials,
      allow: [...(profile.collections!.materials?.allow ?? []), base.materials!.carcassDecorId],
      declined: profile.collections!.materials?.declined?.filter(id => id !== base.materials!.carcassDecorId),
      own: [...(profile.collections!.materials?.own ?? []), {
        id: 'test-19mm', name: '19 mm oak', supplier: 'Sample stock', code: 'OAK-19', surface: 'Matte',
        category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'drawers'],
        thicknessMm: 19, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1 mm edge band',
        grain: 'vertical', colour: '#b38b5d', description: 'Sample 19 mm stock',
      }],
    },
  },
};
const testCatalog = catalogFromSource({ business, profile: testProfile });
const testStudio = studioContext(testCatalog);
const { sceneToProject } = createEditorMapper({ studioCtx: testStudio });
/** What kitchen-studio stamps on a new base unit's construction: its 30–90 cm widths. */
const baseUnitLimits = { ...DEFAULT_CONSTRUCTION, sizeLimitsMm: { kind: 'baseUnit', w: { min: 300, max: 900 } } };

test('reset replaces stock-backed construction together with the cabinet finish', () => {
  const priorDefaults = resolveCatalog({
    ...changeParameters(testProfile, { carcassThickness: { defaults: { wardrobe: 19, kitchen: 19 } } }),
    collections: { ...testProfile.collections, materials: {
      ...testProfile.collections.materials,
      defaults: { ...testProfile.collections.materials.defaults, carcass: { wardrobe: resetStockId, kitchen: resetStockId } },
    } },
  }, { business });
  assert.ok(priorDefaults.ok);
  const known = studioContext(testCatalog);
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });
  for (const original of [createInitialDesign(), createKitchenDesign(known, 'base', 'drawers')]) {
    const stamped = stampNewPiece(withStamp(known, priorDefaults.catalog), original);
    assert.deepEqual(stamped.skipped, []);
    const cabinet = unit(1, 0);
    cabinet.state = { ...stamped.design, sel: 0, item: -1, divider: -1, space: null, open: false };
    const scene: EditorScene = { wardrobes: [cabinet], activeWardrobe: 1, nextWardrobeId: 2 };
    const project = createProject('reset-stock', 'Reset stock');
    const save = () => serializeProject(sceneToProject(project, scene));
    assert.equal(cabinet.state.materials?.carcassDecorId, resetStockId);
    assert.equal(param(known, cabinet.state, 'carcassThickness'), 19);
    save();

    assert.equal(createSceneCommands(() => scene, { studioCtx: testStudio }).resetCabinet(), true);
    const reopened = projectToScene(deserializeProject(save()))!.wardrobes[0]!.state;
    // The stock-backed construction is gone; a kitchen unit keeps only the studio's base unit widths (B15).
    assert.deepEqual(reopened.construction, original.product === 'kitchen' ? baseUnitLimits : undefined);
    const sides = makePiece(known, alone(reopened), 1)!.parts.filter(part => part.name === 'Side');
    assert.equal(sides.length, 2);
    for (const side of sides) {
      assert.equal(Math.round(side.cut.thickness * 10), 18);
      assert.equal(known.get('materials', side.decorId)?.item.thicknessMm, 18);
    }
  }
});

test('new kitchen units save the plinth and keep the original carcass', () => {
  const scene = kitchenScene();
  const commands = createSceneCommands(() => scene, { studioCtx: testStudio });
  const added = commands.addKitchenUnit('base');
  assert.ok(added);
  assert.equal(added.state.h, base.h + 2);
  assert.equal(param(testStudio, added.state, 'plinthHeight'), 10);
  assert.equal(param(PLATFORM_STUDIO, savedPlinth, 'plinthHeight'), 10);
  assert.equal(added.state.h - param(testStudio, added.state, 'plinthHeight'), base.h - param(testStudio, base, 'plinthHeight'));
  assert.deepEqual(added.state.secs, base.secs);
  // No carcass stock: the construction holds only the studio's base unit widths (B15).
  assert.deepEqual(added.state.construction, baseUnitLimits);
  const json = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('kitchen', 'Kitchen'), scene));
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
  const commands = createSceneCommands(() => scene, { studioCtx: studioStampOnPlatformOffer() });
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
  // The corner leaves 54 mm past the front: its knobs stand 34 mm out of it (cornerLeast).
  for (const [x, z, angle] of [[63, 0, 0], [59, 66.2, -90]] as const) {
    const { scene, commands, owner } = editedRun();
    const neighbour = unit(scene.nextWardrobeId++, owner.x + x, owner.z + z, angle);
    neighbour.state = structuredClone(owner.state);
    scene.wardrobes.push(neighbour);
    const extension = commands.extendKitchenRun(1);
    assert.ok(extension);
    assert.equal(x === 63 ? extension.state.unit === 'filler' : isCoverUnit(extension.state), true);
    assert.equal(extension.state.h, 91);
    assert.equal(param(testStudio, extension.state, 'plinthHeight'), 13);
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
    const commands = createSceneCommands(() => scene, { studioCtx: studioStampOnPlatformOffer() });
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
      assert.equal(added.state.h, createKitchenDesign(testStudio, preset).h);
      assert.equal(added.state.plinthHeight, undefined);
    }
    const defaults = profile.collections!.materials!.defaults!;
    assert.equal(added.state.materials?.carcassDecorId, defaults.carcass!.kitchen);
    assert.equal(added.state.materials?.frontDecorId, defaults.fronts!.kitchen);
    assert.equal(added.state.materials?.handleKind, profile.collections!.handles!.defaults!.fronts!.kitchen);
  }
});
