// Waste bins in the editor's commands: the widths a cabinet with them can have, the kitchen fitted to its wall round it, what
// Add item says where no set goes in, the tall or the low set taken, saved and read back, and a sink over them.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { PLATFORM_OFFER } from './platform-offer';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCabinetSizeRange } from '../../src/layout/application/commands/cabinet-size-range';
import { createRunFit } from '../../src/layout/application/commands/run-fit';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createTactileEdits } from '../../src/layout/application/commands/tactile-edits';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, type EditorCabinet, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createSceneDescriber } from '../../src/spec/application/describe-scene';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { keepIn } from '../../src/spec/domain/keep-in';
import { createKitchenDesign, kitchenInside } from '../../src/furniture/domain/kitchen/kitchen-design';
import { newPlaces } from '../../src/layout/domain/kitchen/worktop-places';
import { type WorktopUnit, worktopsOf } from '../../src/layout/domain/kitchen/on-worktop';
import { purposeDef } from '../../src/design/domain/wardrobe/purposes';
import { createProject } from '../../src/design/domain/project/project';
import { DESIGN_SPEC_VERSION, type DesignSpec } from '../../src/spec/domain/design-spec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createAddSuggestions } from '../../src/editor/presentation/add-suggestions.js';
import { worked } from '../helpers/worked';
import { editsOf } from '../helpers/edits';

const mapper = createEditorMapper({ studioCtx: PLATFORM_STUDIO }), { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: PLATFORM_STUDIO });
const { limits } = PLATFORM_STUDIO, { describeScene } = createSceneDescriber({ studioCtx: PLATFORM_STUDIO });

/** One base unit of `preset` in the editor, `size` its own. */
function editor(preset: string, size: object = {}) {
  const state = { ...createKitchenDesign(PLATFORM_STUDIO, 'base', preset), ...size };
  const cabinet: EditorCabinet = { id: 1, name: 'U1', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }, said: string[] = [];
  const scene: EditorScene = { wardrobes: [cabinet], activeWardrobe: 1, nextWardrobeId: 2 };
  const report = (m: string) => { said.push(m); };
  return { scene, state, said, resize: createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, report }).setCabinetSize,
    commands: createDesignCommands(PLATFORM_STUDIO, worked(() => state), { report }, { fittings: undefined, items: PLATFORM_STUDIO, limits }) };
}

test('waste bins · a cabinet with them takes only the widths a set is made for, the nearest to the one asked, and says so', () => {
  const { state, said, resize } = editor('bins');
  for (const [asked, given] of [[59.9, 59.9], [54, 50], [57, 60], [20, 40], [44, 45], [150, 60], [60.4, 60.4], [48, 50]] as const) {
    said.length = 0;
    resize('w', asked);
    assert.equal(state.w, given, `${asked} asked`);
    assert.deepEqual(said, asked === given ? [] : ['What it holds is made for set widths: this cabinet can be 40, 45, 50, 60 cm wide']);
  }
  assert.equal(state.secs[0]![0]!.k, 'bins', 'the bins stay in it');
});

test('waste bins · its width slider reaches the narrowest and the widest set, over the widths between them', () => {
  for (const w of [40, 50, 60]) {
    const { scene } = editor('bins', { w });
    assert.deepEqual(createCabinetSizeRange(PLATFORM_STUDIO, () => scene)()!.w, [39.9, 60.4], `from ${w} cm`);
  }
});

test('waste bins · the Size panel settles on a set\'s cabinet too, typed or dragged past it', () => {
  const { scene, state } = editor('bins', { w: 50 }), activeCabinet = () => scene.wardrobes[0]!;
  const model = { scene, activeCabinet, snapshot: () => JSON.stringify(scene), restore: (before: string) => { Object.assign(state, JSON.parse(before).wardrobes[0].state); } };
  const edits = createTactileEdits({ model, history: editsOf(model).history, studioCtx: PLATFORM_STUDIO });
  for (const [asked, given] of [[55, 50], [56, 60], [58, 60], [30, 40], [50, 50]] as const) {
    edits.beginDimension('w'); edits.previewDimension(asked - state.w); edits.finish();
    assert.equal(state.w, given, `${asked} asked`);
  }
});

const built = (spec: Partial<DesignSpec>) => {
  const made = buildFromSpec({ specVersion: DESIGN_SPEC_VERSION, room: { width: 400, depth: 300 }, ...spec }, 'ready-made', { offer: PLATFORM_OFFER });
  assert.ok(made?.ok, JSON.stringify(made));
  return mapper.projectToScene(made.project)!;
};

test('waste bins · Fit to wall leaves the cabinet with them as wide as its set and shares the length among the others', () => {
  const scene = built({ room: { width: 200, depth: 300 }, kitchen: [{ unit: 'drawers', against: 1, from: 0 }, { unit: 'bins', against: 1 }, { unit: 'drawers', against: 1 }] as never });
  scene.activeWardrobe = scene.wardrobes[0]!.id;
  const fitted = createRunFit({ studioCtx: PLATFORM_STUDIO }).fitRunToWall(scene);
  assert.ok(fitted.ok, fitted.ok ? '' : fitted.message);
  const widths = fitted.scene.wardrobes.map(p => p.state.w);
  assert.equal(widths[1], 60);
  assert.ok(Math.abs(widths.reduce((a, b) => a + b, 0) - 200) < 2, 'the row reaches the wall: ' + widths);
});

test('waste bins · Add item offers them in every floor cabinet, greyed with what they need where no set goes in', () => {
  const card = (size: object, preset = 'base') => {
    const { state } = editor(preset, size);
    return createAddSuggestions(PLATFORM_STUDIO, worked(() => state), createWardrobeGeometry(PLATFORM_STUDIO, () => state), PLATFORM_OFFER.offersFitting).addSuggestions().list;
  };
  const hint = (size: object, preset?: string) => { const c = card(size, preset).find(l => l.k === 'bins')!; return c.fit ? '' : c.hint; };
  assert.equal(hint({}), '');
  assert.equal(hint({ w: 30 }), 'Needs 36.2 cm width');
  assert.equal(hint({ w: 55 }), 'Needs a width up to 46.8 cm, or from 56.2 cm');
  assert.equal(hint({ w: 80 }), 'Made up to 56.8 cm wide');
  assert.equal(hint({ d: 40 }), 'Needs 45.6 cm depth');
  assert.equal(hint({ h: 48 }), 'Needs 37 cm height');
  assert.equal(hint({}, 'drawers'), 'Takes the whole cabinet front');
  const ranked = card({}).filter(l => l.fit).sort((a, b) => b.s - a.s).map(l => l.k);
  assert.ok(ranked.indexOf('bins') < 3, 'among the first three in an empty 60 cm base cabinet: ' + ranked);
});

test('waste bins · added to an empty cabinet they are its whole front; a refusal says what they need', () => {
  const { state, commands } = editor('base');
  commands.addMod('bins');
  assert.deepEqual(state.secs[0]!.map(it => [it.k, it.h]), [['bins', kitchenInside(state.h, 'base')]]);
  const narrow = editor('base', { w: 55 });
  narrow.commands.addMod('bins');
  assert.equal(narrow.state.secs[0]!.length, 0);
  assert.match(narrow.said.join(), /Needs a width up to 46\.8 cm, or from 56\.2 cm/);
});

test('waste bins · the low set taken is saved and read back, the tall one is saved as nothing; other fittings have no set', () => {
  const { scene, state, commands } = editor('bins');
  assert.ok(commands.editItem(0, 0, { set: 'low' }));
  assert.equal(state.secs[0]![0]!.set, 'low');
  const spec = built({ kitchen: [{ unit: 'bins', against: 1, steps: [{ do: 'change-fitting', bay: 1, fitting: 1, set: 'low' }] }] as never });
  assert.equal(spec.wardrobes[0]!.state.secs[0]![0]!.set, 'low', 'an agent takes it too');
  const read = (from: EditorScene) => describeScene(from).wardrobes[0]!.sections[0]!.fittings[0]!;
  assert.deepEqual([read(spec).kind, read(spec).set, read(built({ kitchen: [{ unit: 'bins', against: 1 }] as never })).set], ['bins', 'low', 'tall'], 'and reads it back');
  const again = mapper.projectToScene(deserializeProject(serializeProject(mapper.sceneToProject(createProject('bins', 'Bins'), scene))))!;
  assert.equal(again.wardrobes[0]!.state.secs[0]![0]!.set, 'low');
  commands.editItem(0, 0, { set: 'tall' });
  assert.equal('set' in state.secs[0]![0]!, false);
  const drawers = editor('drawers');
  drawers.commands.editItem(0, 0, { set: 'low' });
  assert.equal('set' in drawers.state.secs[0]![0]!, false);
});

test('waste bins · a new sink stands over a cabinet with the low set, not over one with the tall set', () => {
  const unit = (id: number, x: number, state: object): WorktopUnit => ({ id, x, y: 0, z: 0, angle: 0, state: { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'bins'), ...state } });
  const at = (left: 'low' | undefined, right: 'low' | undefined) => {
    const with_ = (set: 'low' | undefined) => { const d = createKitchenDesign(PLATFORM_STUDIO, 'base', 'bins'); return { secs: [[{ ...d.secs[0]![0]!, ...(set ? { set } : {}) }], ...d.secs.slice(1)] }; };
    const units = [unit(1, 0, with_(left)), unit(2, 60, with_(right))];
    const sink = { id: 3, x: 0, y: 86, z: 0, angle: 0, state: createKitchenDesign(PLATFORM_STUDIO, 'sink-top', 'sink-top') };
    return newPlaces(PLATFORM_STUDIO, worktopsOf(PLATFORM_STUDIO, units), sink, units)[0]!.x;
  };
  assert.ok(at('low', undefined) < 30 && at(undefined, 'low') > 30);
});

test('waste bins · a cabinet filled for waste gets them, and one no set goes in is refused with the widths there are', () => {
  const bins = purposeDef('waste')!.kept!, place = (state: EditorCabinet['state'], own: object = {}) => keepIn(PLATFORM_STUDIO, { ...state, secs: [[]] }, 0, 'waste', {
    width: state.w - 3.6, height: 72, floor: 10, hung: false, behindRow: false, offers: () => true, ...own });
  assert.deepEqual(bins, { pullout: true });
  const plan = place(editor('bins').state);
  assert.ok('fittings' in plan, JSON.stringify(plan));
  assert.deepEqual([plan.fittings.map(f => [f.kind, f.from, f.height, f.purpose]), plan.shelves], [[['bins', 0, 72, 'waste']], []]);
  assert.deepEqual(place(editor('bins', { w: 55 }).state), { refused: 'Waste & recycling: waste bins, which come out of a cabinet that stands on the floor, away from the corner. Needs a width up to 46.8 cm, or from 56.2 cm.' });
  assert.match((place(editor('bins').state, { hung: true }) as { refused: string }).refused, /stands on the floor, away from the corner\.$/);
});
