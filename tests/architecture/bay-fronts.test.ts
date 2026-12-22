import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { createCabinetStates, createEditorState } from '../../src/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { createProject } from '../../src/domain/project/project';
import type { EditorItem } from '../../src/domain/wardrobe/editor-design';
import { cabinetDoors } from '../../src/domain/wardrobe/door-layout';
import type { LeafSettings } from '../../src/domain/wardrobe/front-styles';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';

/** Doors go with their bays when bays are added, taken out or laid out anew (bay-fronts.ts), and the design can be saved. */
const { sceneToProject } = createEditorMapper({ studioCtx: S }), { serializeProject } = createProjectCodec({ studioCtx: S });
const widths = (s: EditorState): number[] => createWardrobeGeometry(S, () => s).widths();
const rail: EditorItem = { k: 'long', h: 150, y: 0 };
const piece = (leaves: Record<string, LeafSettings>, over: Partial<EditorState> = {}): EditorState => ({ ...createEditorState(S), w: 300, h: 230, d: 60, n: 3, wt: [100, 100, 100, 100, 100, 100],
  secs: [[], [], [], [], [], []], dividers: [], sel: 0, item: -1, divider: -1, space: null, doors: 'hinged', fronts: { leaves }, ...over });
const PAIR = { leaves: 2 }, OPEN = { leaves: 0 };
const all = (): Record<string, LeafSettings> => ({ '0.0': PAIR, '1.0': PAIR, '2.0': PAIR });

function editor(state: EditorState) {
  const scene = { wardrobes: [{ id: 1, name: 'Piece 1', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 } as EditorScene, said: string[] = [];
  const effects = { report: (m: string) => { said.push(m); } };
  return { said, state: () => scene.wardrobes[0]!.state, save: () => serializeProject(sceneToProject(createProject('p', 'Piece'), scene)),
    scene: createSceneCommands(() => scene, { studioCtx: S, ...effects }),
    design: createDesignCommands(S, () => scene.wardrobes[0]!.state, effects, { fittings: undefined, items: S, limits: S.limits }) };
}
/** Each bay's doors from left to right: the leaves that hang on it, 0 where it is open. */
const doorsOf = (s: EditorState) => cabinetDoors(S, s, widths(s)).map(d => d.of);

test('an empty wardrobe takes a section more or less, and its open section stays the open one', () => {
  const e = editor(piece({ '0.0': PAIR, '1.0': OPEN, '2.0': PAIR }));
  e.design.changeSections(1);
  assert.deepEqual([e.state().n, doorsOf(e.state())], [4, [2, 2, 0, 2]], 'the first is two, each with the leaves its width takes');
  e.save();
  e.state().sel = 0;
  e.design.changeSections(-1);
  assert.deepEqual([e.state().n, doorsOf(e.state())], [3, [2, 0, 2]]);
  e.state().sel = 2;
  e.design.changeSections(-1);
  assert.deepEqual([e.state().n, doorsOf(e.state())], [2, [2, 2]], 'an open section joined with a closed one is closed');
  e.save();
});

test('with fittings inside it is the same: Sections + and - keep each door on its section', () => {
  const folded: EditorItem = { k: 'folded', purpose: 'folded', h: 22.8 }, secs = [[folded], [], [{ ...folded }], [], [], []], e = editor(piece({ '0.0': { ...PAIR, handle: { kind: 'knob' } }, '1.0': OPEN, '2.0': PAIR }, { secs, sel: 1, w: 240 }));
  e.design.changeSections(1);
  assert.deepEqual([e.state().n, doorsOf(e.state()), e.said], [4, [2, 0, 0, 2], []]);
  assert.deepEqual(e.state().fronts?.leaves?.['0.0']?.handle, { kind: 'knob' }, 'its own handle stays with it');
  e.save();
  const less = editor(piece(all(), { secs: [[], [], [{ k: 'folded', purpose: 'folded', h: 22.8 }], [], [], []], sel: 0, w: 180 }));
  less.design.changeSections(-1);
  assert.equal(less.state().n, 2, less.said.join());
  assert.ok(Object.keys(less.state().fronts?.leaves ?? {}).every(key => Number(key.split('.')[0]) < 2));
  less.save();
});

test('a door over two sections stays one when the section beside them goes', () => {
  const e = editor(piece({ '0.0': PAIR, '1.0': { leaves: 2, join: ['right'] }, '2.0': {} }, { w: 180, n: 3 }));
  assert.deepEqual(doorsOf(e.state()), [2, 2]);
  e.state().sel = 0;
  e.design.changeSections(-1);
  assert.equal(e.state().n, 2);
  assert.deepEqual([doorsOf(e.state()), e.state().fronts?.leaves?.['0.0']], [[2, 2], { leaves: 2 }], 'the joined section keeps the door of its left half; the last one gets its own');
  e.save();
});

test('Reset, another shape and a plan with fewer sections leave no door on a section that is gone', () => {
  const { resetCabinetState } = createCabinetStates({ studioCtx: S }), fresh = (preset?: string) => createEditorState(S, preset);
  const reset = editor(resetCabinetState(piece(all()), fresh) as EditorState);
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
  const s = piece({}, { doors: 'none', openFloors: [1], secs: [[{ k: 'drawer', h: 20, y: 0 }, { k: 'drawer', h: 20, y: 20 }], [], [], [], [], []], h: 45, item: 1 }), e = editor(s);
  e.design.duplicateItem();
  assert.deepEqual([e.state().secs.slice(0, 3).map(bay => bay.length), e.said], [[2, 0, 1], []]);
});
