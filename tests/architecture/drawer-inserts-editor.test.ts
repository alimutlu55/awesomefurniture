// Drawer inserts as a person and an agent set them: which a drawer is offered, the best first, what refuses one; saved,
// read back, copied; and what an edit that makes the drawer smaller leaves of one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createSketchCommands } from '../../src/application/commands/sketch-commands';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import { createEditorModel } from '../../src/application/projects/editor-model.js';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { createInsertSettling, insertLost } from '../../src/application/projects/insert-settling';
import { partActions } from '../../src/app/agent-actions';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { createSceneDescriber } from '../../src/application/spec/describe-scene';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { drawerInside, insertChoices } from '../../src/domain/make/insert-fit';
import { createProject } from '../../src/domain/project/project';
import { DESIGN_SPEC_VERSION, type DesignSpec } from '../../src/domain/spec/design-spec';
import { DRAWER_INSERTS, drawerInsert, insertGrid } from '../../src/domain/wardrobe/drawer-inserts';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createReportingHistory } from '../../src/presentation/editor/reporting-history';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { PLATFORM_OFFER } from './platform-offer';

const mapper = createEditorMapper({ studioCtx: PLATFORM_STUDIO }), { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: PLATFORM_STUDIO });
const { describeScene } = createSceneDescriber({ studioCtx: PLATFORM_STUDIO });

/** A piece of `preset` alone in the editor. */
function editor(preset: string, size: object = {}) {
  const scene = startingScene(), said: string[] = [], report = (m: string) => { said.push(m); };
  const sceneCommands = createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, report });
  const cabinet = sceneCommands.addCabinet(false, 'regular', undefined, { ...presetChoice(PLATFORM_STUDIO, preset), ...size })!, state = cabinet.state as EditorState;
  return { scene, cabinet, state, said, sceneCommands, commands: createDesignCommands(PLATFORM_STUDIO, () => state, { report }, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits }) };
}
const first = { bay: 0, item: 0 };
const kitchenDrawers = (size: object = {}) => ({ ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'), ...size, sel: 0, item: -1, divider: -1, space: null, open: false }) as EditorState;
const names = (choices: readonly { key: string }[]) => choices.map(c => c.key);

test('a drawer is offered the inserts for what it stores first, then those for where it stands, then the rest', () => {
  const { state } = editor('chest'), item = state.secs[0]![0]!, order = (design = state) => names(insertChoices(PLATFORM_STUDIO, design, first));
  assert.deepEqual(order(), ['socks', 'jewellery', 'cutlery', 'spices']);
  assert.deepEqual(insertChoices(PLATFORM_STUDIO, state, first).map(c => c.suits), [true, true, false, false]);
  item.purpose = 'accessories';
  assert.deepEqual(order(), ['jewellery', 'socks', 'cutlery', 'spices']);
  item.purpose = 'utensils';
  assert.deepEqual(order(), ['cutlery', 'socks', 'jewellery', 'spices']);
  assert.deepEqual(names(insertChoices(PLATFORM_STUDIO, kitchenDrawers(), first)).slice(0, 2), ['cutlery', 'spices']);
  const wardrobe = editor('shoe-cabinet');
  wardrobe.state.secs[0]!.forEach((_, i) => assert.deepEqual(insertChoices(PLATFORM_STUDIO, wardrobe.state, { bay: 0, item: i }), [], 'a shoe tray takes none'));
});

test('a drawer takes an insert that fits and keeps what it stores; one that does not is refused with what it needs', () => {
  const { state, commands, said } = editor('chest'), item = state.secs[0]![0]!;
  assert.ok(commands.editItem(0, 0, { insert: 'cutlery' }));
  assert.equal(item.insert, 'cutlery');
  assert.equal(item.purpose, 'folded', 'what it stores is the person\'s');
  assert.deepEqual(said, []);
  assert.ok(commands.editItem(0, 0, { insert: null }));
  assert.equal('insert' in item, false, 'none is saved as nothing');
  delete item.purpose;
  commands.editItem(0, 0, { insert: 'cutlery' });
  assert.deepEqual([item.purpose, said.pop()], ['utensils', 'This drawer now stores: Cutlery & utensils'], 'said, where it stored nothing');
  const bench = editor('storage-bench');
  assert.equal(bench.commands.editItem(0, 0, { insert: 'socks' }), false);
  assert.match(bench.said.join(), /^Socks and underwear: Needs a drawer \d+(\.\d)? cm higher$/);
  assert.equal(bench.commands.editItem(0, 0, { insert: 'cutlery' }), false);
  assert.match(bench.said.at(-1)!, /^Cutlery: Needs a drawer \d+(\.\d)? cm deeper$/);
  assert.equal('insert' in bench.state.secs[0]![0]!, false);
});

test('a drawer made another fitting keeps no insert, a copy of a drawer has it too', () => {
  const { state, commands } = editor('dressing-drawers'), at = state.secs.findIndex(items => items.some(it => it.k === 'drawer')), item = state.secs[at]!.findIndex(it => it.k === 'drawer');
  commands.editItem(at, item, { insert: 'jewellery' });
  const held = () => state.secs.flat().filter(it => it.insert).length;
  commands.deleteItem(at, item === 0 ? 1 : 0);
  commands.duplicateItem(at, state.secs[at]!.findIndex(it => it.insert));
  assert.equal(held(), 2, 'the copy has it');
  commands.editItem(at, state.secs[at]!.findIndex(it => it.insert), { kind: 'shoe' });
  assert.equal(held(), 1);
});

test('it is saved and opened again, and a design saved without one opens as it was', () => {
  const { scene, state, commands } = editor('chest'), open = (from: EditorScene) => mapper.projectToScene(deserializeProject(serializeProject(mapper.sceneToProject(createProject('p', 'P'), from))))!;
  assert.ok(open(scene).wardrobes[0]!.state.secs.flat().every(it => !('insert' in it)));
  commands.editItem(0, 1, { insert: 'socks' });
  assert.deepEqual(open(scene).wardrobes[0]!.state.secs.flat().map(it => it.insert), state.secs.flat().map(it => it.insert));
  assert.equal(open(scene).wardrobes[0]!.state.secs[0]![1]!.insert, 'socks');
});

const settled = (before: EditorScene, scene: EditorScene) => createInsertSettling({ studioCtx: PLATFORM_STUDIO }).settleInserts(before, scene).map(insertLost);

test('a drawer made smaller has fewer compartments; where the insert no longer goes in it is taken out and said', () => {
  const { scene, state, commands, sceneCommands } = editor('chest'), across = () => {
    const fit = insertGrid(drawerInsert('jewellery')!, drawerInside(PLATFORM_STUDIO, state, first)!);
    return fit.ok ? fit.grid.across.length : 0;
  };
  commands.editItem(0, 0, { insert: 'jewellery' });
  const wide = across();
  let before = structuredClone(scene);
  sceneCommands.setCabinetSize('w', 50);
  assert.deepEqual(settled(before, scene), []);
  assert.equal(state.secs[0]![0]!.insert, 'jewellery');
  assert.ok(across() < wide && across() >= 2, `${wide} to ${across()}`);
  commands.editItem(0, 0, { insert: 'cutlery' });
  before = structuredClone(scene);
  assert.deepEqual(settled(before, scene), [], 'nothing changed: nothing looked at');
  sceneCommands.setCabinetSize('d', 38);
  const said = settled(before, scene);
  assert.equal(said.length, 1);
  assert.match(said[0]!, /^Drawer insert taken out\. Cutlery: Needs a drawer \d+(\.\d)? cm deeper\.$/);
  assert.equal('insert' in state.secs[0]![0]!, false);
});

const built = (spec: object) => buildFromSpec({ specVersion: DESIGN_SPEC_VERSION, room: { width: 400, depth: 300 }, ...spec } as DesignSpec, 'inserts', { offer: PLATFORM_OFFER });

test('an agent puts one in, reads it back, takes it out, and is told what stops another', () => {
  const change = (insert: string, piece = 'chest') => ({ storage: [{ piece, against: 1, steps: [{ do: 'change-fitting', bay: 1, fitting: 1, insert }] }] });
  const made = built(change('jewellery'));
  assert.ok(made?.ok, JSON.stringify(made));
  const read = describeScene(mapper.projectToScene(made.project)!).wardrobes[0]!.sections[0]!.fittings;
  assert.deepEqual(read.map(f => f.insert), ['jewellery', ...read.slice(1).map(() => undefined)]);
  const out = built({ storage: [{ piece: 'chest', against: 1, steps: [...change('jewellery').storage[0]!.steps, ...change('none').storage[0]!.steps] }] });
  assert.ok(out?.ok && !mapper.projectToScene(out.project)!.wardrobes[0]!.state.secs.flat().some(it => it.insert));
  const refused = built(change('socks', 'storage-bench'));
  assert.ok(refused && !refused.ok);
  assert.match(refused.problems[0]!.message, /none.*"socks": Needs a drawer .* higher/);
  // Before choosing: the values that go in this drawer, the best first, and the others with what stops them.
  const bench = built({ storage: [{ piece: 'storage-bench', against: 1 }] });
  assert.ok(bench?.ok);
  const insert = (partActions(mapper.projectToScene(bench.project)!, { piece: 1, bay: 1, fitting: 1 }, PLATFORM_OFFER).actions.find(a => a.do === 'change-fitting')!.fields as Readonly<Record<string, Readonly<Record<string, unknown>>>>).insert!;
  assert.equal((insert.values as string[])[0], 'none');
  assert.ok(!(insert.values as string[]).includes('socks'));
  assert.match((insert.notNow as Record<string, string>).socks!, /^Needs a drawer .* higher$/);
});

test('an agent is told of an insert something it did later left no room for', () => {
  const steps = (...list: object[]) => ({ storage: [{ piece: 'chest', against: 1, steps: list }] });
  const made = built(steps({ do: 'change-fitting', bay: 1, fitting: 1, insert: 'socks' }, { do: 'fitting-height', bay: 1, fitting: 1, height: 15 }));
  assert.ok(made?.ok, JSON.stringify(made));
  assert.match(made.also.map(one => one.said).join(), /Drawer insert taken out\. Socks and underwear: Needs a drawer .* higher\./);
});

test('drawn again in Sketch the drawer keeps it', () => {
  const { cabinet, state, commands } = editor('chest');
  commands.editItem(0, 0, { insert: 'jewellery' });
  const sketches = createSketchCommands({ active: () => cabinet, checkpoint: () => {}, studioCtx: PLATFORM_STUDIO }), read = sketches.read();
  assert.ok(read.ok, JSON.stringify(read));
  assert.deepEqual(sketches.apply(cabinet, read.sketch).problems, []);
  assert.deepEqual(cabinet.state.secs.flat().map(it => it.insert), state.secs.flat().map(it => it.insert));
  assert.equal(cabinet.state.secs.flat().filter(it => it.insert).length, 1);
});

test('the editor takes a lost insert out with the edit that lost it, says so, and undo brings both back', async () => {
  const model = createEditorModel(PLATFORM_STUDIO, editor('chest').scene), said: string[] = [], state = () => model.scene.wardrobes[0]!.state as EditorState;
  const { history } = createReportingHistory(PLATFORM_STUDIO, model, undefined, undefined, words => { said.push(...words); });
  const effects = { checkpoint: () => history.checkpoint(model.snapshot()), discardCheckpoint: history.discardCheckpoint }, done = () => new Promise<void>(r => { setImmediate(r); });
  createDesignCommands(PLATFORM_STUDIO, state, effects, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits }).editItem(0, 0, { insert: 'cutlery' });
  await done();
  assert.deepEqual([state().secs[0]![0]!.insert, said], ['cutlery', []]);
  createSceneCommands(() => model.scene, { studioCtx: PLATFORM_STUDIO, ...effects }).setCabinetSize('d', 38);
  await done();
  assert.equal(state().secs[0]![0]!.insert, undefined);
  assert.match(said.join(), /Drawer insert taken out\. Cutlery/);
  history.undo();
  assert.deepEqual([state().secs[0]![0]!.insert, state().d > 38], ['cutlery', true]);
});

test('every insert says what it holds', () => { for (const def of DRAWER_INSERTS) assert.ok(def.holds.length > 10 && def.stores.length && def.stands.length); });
