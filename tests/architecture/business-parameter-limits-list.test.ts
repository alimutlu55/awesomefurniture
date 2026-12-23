import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import assert from 'node:assert/strict';
import test from 'node:test';
import { agentGuide } from '../../src/assistants/app/agent-api';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { specOffer } from '../../src/spec/application/spec-offer';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createProject } from '../../src/design/domain/project/project';
import { resolveFronts } from '../../src/furniture/domain/wardrobe/front-styles';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { createDoorStylePicker } from '../../src/doors/presentation/door-style-picker';
import { completeProfile } from '../helpers/complete-profile';

/** B69 with a listed limit (own file: it installs a catalog for the whole process): fronts 1.8 or 2.5 cm (with an own
 * 25 mm front material), reveals 2 or 4 mm. A new kitchen unit's reveal is its hinge's 3 mm, so the kitchen takes a
 * default among the values (checkParameterChoice asks for one). */
const OAK = {
  name: 'Listed Oak', code: 'LO-OAK', supplier: 'Listed Joinery', surface: 'Oiled', category: 'natural_veneer', construction: 'plywood',
  zones: ['fronts'], edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm matching oak lipping', grain: 'vertical',
  colour: '#b38b5d', description: 'Oiled oak veneered plywood',
};
const profile = completeProfile({
  studio: { name: 'Listed Joinery' },
  parameters: {
    frontThickness: { values: [1.8, 2.5], defaults: { wardrobe: 1.8, kitchen: 1.8 } },
    frontReveal: { values: [2, 4], defaults: { kitchen: 2 } },
  },
  collections: { materials: {
    own: [{ id: 'oak', ...OAK, thicknessMm: 18 }, { id: 'oak-25', ...OAK, name: 'Listed Oak 25mm', thicknessMm: 25 }],
    defaults: { fronts: { wardrobe: 'b:listed:oak', kitchen: 'b:listed:oak' } },
  } },
});
const testCatalog = catalogFromSource({ business: 'listed', profile: profile as never });
const testStudio = studioContext(testCatalog);
const { gapChoices } = createDoorStylePicker({ studioCtx: testStudio });
const { projectToScene } = createEditorMapper({ studioCtx: testStudio });
const catalog = studioContext(testCatalog);

const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 }, said: string[] = [];
  return { scene, said, commands: createSceneCommands(() => scene, { report: message => { said.push(message); }, studioCtx: catalog }) };
};

test('list · the base unit\'s fronts are 1.8 or 2.5 cm: 2.2 is refused with the studio\'s name, 2.5 taken', () => {
  assert.deepEqual(catalog.limits.limitFor(testStudio, 'frontThickness', createKitchenDesign(testStudio, 'base')), { kind: 'list', values: [1.8, 2.5] });
  const { commands, said } = room();
  const base = commands.addKitchenUnit('base')!;
  assert.equal(commands.setKitchenConstruction('frontThickness', 2.2), false);
  assert.equal(said.at(-1), 'Listed Joinery: Front thickness is 1.8 or 2.5 cm here.');
  assert.equal(commands.setKitchenConstruction('frontThickness', 2.5), true, said.at(-1));
  assert.equal(base.state.frontThickness, 2.5);
});

test('list · a saved kitchen unit at 2.0 cm opens with 2.0 and keeps it through save and reload', () => {
  // Saved before the limit: a unit with its own 2.0 cm fronts, not cut from a stock.
  const state = { ...createKitchenDesign(testStudio, 'base'), frontThickness: 2.0 } as EditorDesign;
  const scene: EditorScene = { wardrobes: [{ id: 1, name: 'Base unit', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 };
  const known = studioContext(testCatalog), save = (s: EditorScene) => serializeProject(sceneToProject(createProject('saved', 'Saved'), s));
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });
  const opened = projectToScene(deserializeProject(save(scene)))!;
  assert.equal(opened.wardrobes[0]!.state.frontThickness, 2.0);
  const again = projectToScene(deserializeProject(save(opened)))!;
  assert.equal(again.wardrobes[0]!.state.frontThickness, 2.0);
  // Only an edit must land inside the list.
  const said: string[] = [], commands = createSceneCommands(() => again, { report: message => { said.push(message); }, studioCtx: catalog });
  assert.equal(commands.setKitchenConstruction('frontThickness', 2.1), false);
  assert.equal(said.at(-1), 'Listed Joinery: Front thickness is 1.8 or 2.5 cm here.');
  assert.equal(again.wardrobes[0]!.state.frontThickness, 2.0);
});

test('list · the door-style picker offers 2 and 4 mm, and still shows a saved 3 mm, in order', () => {
  const wardrobe = createInitialDesign();
  wardrobe.doors = 'hinged';
  assert.deepEqual(gapChoices(wardrobe, catalog.limits), [2, 4]);
  wardrobe.fronts = { ...wardrobe.fronts, reveal: 3 };
  assert.deepEqual(gapChoices(wardrobe, catalog.limits), [2, 3, 4]);
  assert.equal(resolveFronts(testStudio, wardrobe).reveal, 3, 'the saved gap is the chosen one');
});

test('list · a spec\'s reveal keeps to 2 or 4 mm; the agent guide lists them', () => {
  const offer = specOffer(testCatalog);
  const spec = (reveal: number) => createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 120, doors: 'hinged', fronts: { reveal } }] });
  const three = buildFromSpec(spec(3), 'three', { offer });
  assert.equal(three.ok, false);
  assert.deepEqual(three.ok ? [] : three.problems, [{ path: 'wardrobes[0].fronts.reveal', message: 'Listed Joinery: Front reveal is 2 or 4 mm here.' }]);
  const four = buildFromSpec(spec(4), 'four', { offer });
  assert.ok(four.ok, JSON.stringify(four.ok ? '' : four.problems));
  assert.equal(projectToScene(four.project)!.wardrobes[0]!.state.fronts?.reveal, 4);
  const guide = agentGuide({ studioCtx: studioContext(testCatalog) });
  assert.match(guide, /`fronts\.reveal`: the gap round each leaf, 2, 4 mm\./);
});
