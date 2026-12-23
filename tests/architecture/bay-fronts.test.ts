import type { LeafSettings } from '../../src/design/domain/wardrobe/front-settings';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER as offer } from './platform-offer';
import { previewRefit } from '../../src/ideas/application/commands/preview-refit';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, bayAlone, type ChosenInside, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createCabinetStates, createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createProject } from '../../src/design/domain/project/project';
import type { EditorDesign, EditorItem } from '../../src/design/domain/wardrobe/editor-design';
import { cabinetDoorLeaves, cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { DOOR_LIMITS } from '../../src/furniture/domain/wardrobe/door-leaf';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';

/** Doors go with their bays when bays are added, taken out or laid out anew (bay-fronts.ts), and the design can be saved. */
const { sceneToProject } = createEditorMapper({ studioCtx: S }), { serializeProject } = createProjectCodec({ studioCtx: S });
const widths = (s: EditorDesign): number[] => createWardrobeGeometry(S, () => s).widths();
const rail: EditorItem = { k: 'long', h: 150, y: 0 };
const piece = (leaves: Record<string, LeafSettings>, over: Partial<EditorDesign> = {}): EditorDesign => ({ ...createEditorState(S), w: 300, h: 230, d: 60, n: 3, wt: [100, 100, 100, 100, 100, 100],
  secs: [[], [], [], [], [], []], dividers: [], doors: 'hinged', fronts: { leaves }, ...over });
const PAIR = { leaves: 2 }, OPEN = { leaves: 0 };
const all = (): Record<string, LeafSettings> => ({ '0.0': PAIR, '1.0': PAIR, '2.0': PAIR });

function editor(state: EditorDesign, chosen: Partial<ChosenInside> = {}) {
  const scene = { wardrobes: [{ id: 1, name: 'Piece 1', x: 0, y: 0, z: 0, angle: 0, state, chosen: { ...nothingChosen(), ...chosen } }], activeWardrobe: 1, nextWardrobeId: 2 } as EditorScene, said: string[] = [];
  const effects = { report: (m: string) => { said.push(m); } };
  return { said, state: () => scene.wardrobes[0]!.state, chooseBay: (bay: number) => { scene.wardrobes[0]!.chosen = bayAlone({ bay }); }, save: () => serializeProject(sceneToProject(createProject('p', 'Piece'), scene)),
    scene: createSceneCommands(() => scene, { studioCtx: S, ...effects }),
    design: createDesignCommands(S, () => scene.wardrobes[0]!, effects, { fittings: undefined, items: S, limits: S.limits }) };
}
/** Each bay's doors from left to right: the leaves that hang on it, 0 where it is open. */
const doorsOf = (s: EditorDesign) => cabinetDoors(S, s, widths(s)).map(d => d.of);

test('an empty wardrobe takes a section more or less, and its open section stays the open one', () => {
  const e = editor(piece({ '0.0': PAIR, '1.0': OPEN, '2.0': PAIR }));
  e.design.changeSections(1);
  assert.deepEqual([e.state().n, doorsOf(e.state())], [4, [2, 2, 0, 2]], 'the first is two, each with the leaves its width takes');
  e.save();
  e.chooseBay(0);
  e.design.changeSections(-1);
  assert.deepEqual([e.state().n, doorsOf(e.state())], [3, [2, 0, 2]]);
  e.chooseBay(2);
  e.design.changeSections(-1);
  assert.deepEqual([e.state().n, doorsOf(e.state())], [2, [2, 2]], 'an open section joined with a closed one is closed');
  e.save();
});

test('with fittings inside it is the same: Sections + and - keep each door on its section', () => {
  const folded: EditorItem = { k: 'folded', purpose: 'folded', h: 22.8 }, secs = [[folded], [], [{ ...folded }], [], [], []], e = editor(piece({ '0.0': { ...PAIR, handle: { kind: 'knob' } }, '1.0': OPEN, '2.0': PAIR }, { secs, w: 240 }), { bay: 1 });
  e.design.changeSections(1);
  assert.deepEqual([e.state().n, doorsOf(e.state()), e.said], [4, [2, 0, 0, 2], []]);
  assert.deepEqual(e.state().fronts?.leaves?.['0.0']?.handle, { kind: 'knob' }, 'its own handle stays with it');
  e.save();
  const less = editor(piece(all(), { secs: [[], [], [{ k: 'folded', purpose: 'folded', h: 22.8 }], [], [], []], w: 180 }));
  less.design.changeSections(-1);
  assert.equal(less.state().n, 2, less.said.join());
  assert.ok(Object.keys(less.state().fronts?.leaves ?? {}).every(key => Number(key.split('.')[0]) < 2));
  less.save();
});

test('a door over two sections stays one when the section beside them goes', () => {
  const e = editor(piece({ '0.0': PAIR, '1.0': { leaves: 2, join: ['right'] }, '2.0': {} }, { w: 180, n: 3 }));
  assert.deepEqual(doorsOf(e.state()), [2, 2]);
  e.chooseBay(0);
  e.design.changeSections(-1);
  assert.equal(e.state().n, 2);
  assert.deepEqual([doorsOf(e.state()), e.state().fronts?.leaves?.['0.0']], [[2, 2], { leaves: 2 }], 'the joined section keeps the door of its left half; the last one gets its own');
  e.save();
});

test('Reset, another shape and a plan with fewer sections leave no door on a section that is gone', () => {
  const { resetCabinetState } = createCabinetStates({ studioCtx: S }), fresh = (preset?: string) => createEditorState(S, preset);
  const reset = editor(resetCabinetState(piece(all()), fresh) as EditorDesign);
  assert.ok(reset.state().n < 3);
  reset.save();
  for (const shape of ['sloped', 'regular'] as const) {
    const e = editor(piece(all()));
    assert.equal(e.scene.applyShapeTemplate(shape), true, shape);
    e.save();
  }
  const plan = editor(piece(all()));
  plan.design.applyProposal({ title: 'Plan', summary: '', sections: [{ width: 146, items: [rail] }, { width: 146.4, items: [] }], dividers: [] } as never);
  assert.deepEqual([plan.state().n, doorsOf(plan.state())], [2, [2, 2]]);
  plan.save();
});

test('a design left with a door on a section it no longer has can be saved again', () => {
  const e = editor(piece(all(), { n: 2 }));
  assert.doesNotThrow(e.save);
});

test('a copy of a fitting that needs a floor board passes a section open to the floor by', () => {
  const s = piece({}, { doors: 'none', openFloors: [1], secs: [[{ k: 'drawer', h: 20, y: 0 }, { k: 'drawer', h: 20, y: 20 }], [], [], [], [], []], h: 45 }), e = editor(s, { item: 1 });
  e.design.duplicateItem();
  assert.deepEqual([e.state().secs.slice(0, 3).map(bay => bay.length), e.said], [[2, 0, 1], []]);
});

/** No leaf wider than one that hangs true. */
const hangs = (s: EditorDesign, text: string) => {
  for (const leaf of cabinetDoorLeaves(S, s, widths(s))) assert.ok(leaf.x1 - leaf.x0 < DOOR_LIMITS.width + 1e-6, `${text}: ${leaf.bay}.${leaf.row} is ${(leaf.x1 - leaf.x0).toFixed(1)} cm wide`);
};
/** A piece whose doors were all put on in Fronts, which writes down how many leaves each has. */
const closed = (w: number, n: number) => { const e = editor(piece({}, { w, n, doors: 'none' })); assert.ok(e.design.putAllDoors()); return e; };
const plan = (...sections: number[]) => ({ title: 'Plan', summary: '', sections: sections.map(width => ({ width, items: [] })), dividers: [] }) as never;

test('a door nobody touched gets the leaves its section needs once the sections share the width anew', () => {
  for (const [w, n, delta] of [[170, 3, -1], [200, 4, -1], [122, 3, -1], [280, 5, -1], [186, 2, 1]] as const) {
    const e = closed(w, n);
    e.design.changeSections(delta);
    assert.equal(e.state().n, n + delta);
    hangs(e.state(), `${w} cm, ${n} sections, ${delta}`);
    assert.ok(doorsOf(e.state()).every(of => of > 0), `${w} cm: every section still has its door`);
    e.save();
  }
  // Under 60 cm between its uprights and over it on them: the door is measured, not the section.
  const byHand = closed(186, 2);
  assert.ok(byHand.design.splitBay());
  hangs(byHand.state(), 'a bay split by hand');
});

test('a plan of Auto design hangs doors that carry, with other sections or as many at other widths', () => {
  for (const [n, sections] of [[3, [54.6, 60]], [2, [54.6, 60]]] as const) {
    const e = closed(120, n);
    e.design.applyProposal(plan(...sections));
    assert.deepEqual([e.state().n, doorsOf(e.state())], [2, [1, 2]]);
    hangs(e.state(), `${n} sections before the plan`);
    e.save();
  }
});

test('a door that is a pair now is made on both leaves as the one was', () => {
  const e = closed(200, 4);
  e.design.setLeafHandle('3.0.0', { kind: 'knob' });
  e.chooseBay(0);
  e.design.changeSections(-1);
  const last = cabinetDoorLeaves(S, e.state(), widths(e.state())).filter(leaf => leaf.bay === 2);
  assert.deepEqual(last.map(leaf => leaf.handle?.kind), ['knob', 'knob']);
});

test('a door over two sections still closes the one left to it when the other is joined', () => {
  const e = closed(170, 4);
  assert.ok(e.design.doorAcross('2.0', '3.0'));
  e.design.setLeafStyle('2.0.1', 'shaker');
  e.chooseBay(1);
  e.design.changeSections(-1);
  assert.deepEqual([e.state().n, doorsOf(e.state())], [3, [1, 1, 1]], 'no section is left open');
  hangs(e.state(), 'the section left');
  const open = editor(piece({ '0.0': OPEN, '1.0': { ...PAIR, join: ['right'] }, '2.0': {} }, { w: 120 }));
  open.chooseBay(0);
  open.design.changeSections(-1);
  assert.deepEqual(cabinetDoors(S, open.state(), widths(open.state())).map(d => [d.of, d.openings.length]), [[2, 2]], 'joined with an open one it is that door still, over both');
});

test('a door over every section stays a pair when they are fewer, and is a door on each once it is too wide for one', () => {
  const whole = closed(120, 3);
  assert.ok(whole.design.doorAcross('0.0', '2.0'));
  whole.design.changeSections(-1);
  assert.deepEqual([whole.state().n, doorsOf(whole.state())], [2, [2]]);
  hangs(whole.state(), 'the pair');
  const wide = closed(200, 4);
  assert.ok(wide.design.doorAcross('2.0', '3.0'));
  wide.design.setLeafHandle('2.0', { kind: 'knob' });
  wide.chooseBay(0);
  wide.design.changeSections(-1);
  assert.deepEqual([wide.state().n, doorsOf(wide.state())], [3, [2, 2, 2]]);
  hangs(wide.state(), 'the two doors made of one');
  assert.deepEqual(cabinetDoorLeaves(S, wide.state(), widths(wide.state())).map(leaf => leaf.handle?.kind), [undefined, undefined, 'knob', 'knob', 'knob', 'knob']);
  wide.save();
});

test('a wardrobe made narrower and planned again keeps each section as it was closed', async () => {
  const PLAIN = { openByDefault: true };
  const narrowed = async (leaves: Record<string, LeafSettings>, ...sections: number[]) => {
    const { state } = editor(piece({}, { fronts: { leaves, ...PLAIN } })), scene = { wardrobes: [{ id: 1, name: 'Piece 1', x: 0, y: 0, z: 0, angle: 0, state: state(), chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 } as unknown as EditorScene;
    const made = await previewRefit(scene, 270, offer, async () => [{ ...plan(...sections) as object, metrics: { valid: true } } as never]);
    assert.ok(made);
    return made.wardrobes[0]!.state;
  };
  const four = [65.3, 65.3, 65.2, 65.2], three = [87.6, 87.6, 87.6];
  assert.deepEqual(doorsOf(await narrowed({ '1.0': PAIR, '2.0': PAIR }, ...four)), [0, 2, 2, 2], 'the open first section leaves the others closed');
  assert.deepEqual(doorsOf(await narrowed({ '0.0': PAIR, '2.0': PAIR }, ...three)), [2, 0, 2]);
  const own = await narrowed({ '0.0': PAIR, '1.0': PAIR, '2.0': { ...PAIR, handle: { kind: 'knob' } } }, ...four);
  assert.deepEqual([own.fronts?.leaves?.['0.0']?.handle, own.fronts?.leaves?.['3.0']?.handle], [undefined, { kind: 'knob' }]);
});
