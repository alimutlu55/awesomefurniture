import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import assert from 'node:assert/strict';
import test from 'node:test';
import { agentGuide } from '../../src/app/agent-api';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { buildFromSpec, specOffer } from '../../src/application/spec/build-from-spec';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformStudio } from '../../src/domain/catalog/studio-context';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createProject } from '../../src/domain/project/project';
import { resolveFronts } from '../../src/domain/wardrobe/front-styles';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createDesignSpecCodec } from '../../src/infrastructure/serialization/design-spec-codec';
import { createDoorStylePicker } from '../../src/presentation/editor/door-style-picker';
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
const testKnown = studioContext(testCatalog);
const { gapChoices } = createDoorStylePicker({ studioCtx: testKnown });
const { projectToScene } = createEditorMapper({ studioCtx: testKnown });
const catalog = catalogPort(testCatalog);

const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 }, said: string[] = [];
  return { scene, said, commands: createSceneCommands(() => scene, { report: message => { said.push(message); }, studioCtx: catalog }) };
};

test('list · the base unit\'s fronts are 1.8 or 2.5 cm: 2.2 is refused with the studio\'s name, 2.5 taken', () => {
  assert.deepEqual(catalog.limits.limitFor(testKnown, 'frontThickness', createKitchenDesign(testKnown, 'base')), { kind: 'list', values: [1.8, 2.5] });
  const { commands, said } = room();
  const base = commands.addKitchenUnit('base')!;
  assert.equal(commands.setKitchenConstruction('frontThickness', 2.2), false);
  assert.equal(said.at(-1), 'Listed Joinery: Front thickness is 1.8 or 2.5 cm here.');
  assert.equal(commands.setKitchenConstruction('frontThickness', 2.5), true, said.at(-1));
  assert.equal(base.state.frontThickness, 2.5);
});

test('list · a saved kitchen unit at 2.0 cm opens with 2.0 and keeps it through save and reload', () => {
  // Saved before the limit: a unit with its own 2.0 cm fronts, not cut from a stock.
  const state = { ...createKitchenDesign(testKnown, 'base'), frontThickness: 2.0 } as EditorState;
  const scene: EditorScene = { wardrobes: [{ id: 1, name: 'Base unit', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 };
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
  assert.equal(resolveFronts(testKnown, wardrobe).reveal, 3, 'the saved gap is the chosen one');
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
  const guide = agentGuide({ studioCtx: studioContext(testCatalog), limits: catalog.limits });
  assert.match(guide, /`fronts\.reveal`: the gap round each leaf, 2, 4 mm\./);
});
