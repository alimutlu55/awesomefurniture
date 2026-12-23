// A drawer's own front (its style and handle, not the piece's): set by the fitting's command, saved, cut and counted by Make
// and the lists, drawn in 3D, and read back by agents; a drawer behind a door stays a plain board.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { closedKitchen } from '../helpers/closed-kitchen';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { defaultMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { fittingFront, showsFronts, shownFronts } from '../../src/furniture/domain/drawings/drawer-fronts';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { fittingCapabilities } from '../../src/furniture/domain/part-capabilities';
import { designToSketch } from '../../src/furniture/domain/sketch/sketch-read';
import { sketchToDesign } from '../../src/furniture/domain/sketch/sketch-design';
import { PUSH_TO_OPEN } from '../../src/catalogue/domain/wardrobe/handles';
import { runSpecSteps } from '../../src/spec/application/spec-steps';
import { createPieceDescriber } from '../../src/spec/application/describe-piece';
import type { ItemEdit } from '../../src/furniture/application/commands/command-types';
import { renderFittings } from './front-style-probe';
import { PLATFORM_OFFER } from './platform-offer';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
import { worked } from '../helpers/worked';

const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const materials = () => ({ ...defaultMaterials(), frontDecorId: 'egger-u702-st9', linkedDecors: false });
/** One bay with two drawers and a shelf over them. */
const chest = (doors: 'none' | 'hinged' = 'none') => ({ ...createEditorState(PLATFORM_STUDIO), n: 1, w: 90, h: 120, wt: [1, 1, 1, 1, 1, 1], doors, materials: materials(),
  secs: [[{ k: 'drawer', h: 24, id: 'a' }, { k: 'drawer', h: 24, id: 'b' }, { k: 'shelf', h: 30, id: 'c' }], [], [], [], [], []], dividers: [] }) as unknown as EditorDesign;
const drawers = () => { const unit = Object.assign(createEditorState(PLATFORM_STUDIO), closedKitchen('base', PLATFORM_STUDIO, 'drawers')) as EditorDesign; unit.materials = { ...unit.materials, ...materials() }; return unit; };
const one = (design: EditorDesign) => ({ pieces: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, design }] });
const edit = (design: EditorDesign, index: number, change: ItemEdit) => {
  const said: string[] = [];
  createDesignCommands(PLATFORM_STUDIO, worked(() => design), { toast: (m: string) => said.push(m) } as never, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits }).editItem(0, index, change);
  return said;
};
const handles = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, one(design), 1)!.fittings.filter(f => f.kind === 'handle').length;
const listed = (design: EditorDesign) => hardwareList(PLATFORM_STUDIO, placePieces(PLATFORM_STUDIO, one(design))).flatMap(t => t.rows).filter(r => r[0] === 'Handle').map(r => r.join(' '));

for (const [name, make] of [['a wardrobe', chest], ['a kitchen drawer unit', drawers]] as const) {
  test(`${name}: one drawer's own style and handle change that drawer alone, in Make, the lists and 3D`, () => {
    const design = make(), before = renderFittings(design), count = handles(design);
    assert.ok(count > 1);
    edit(design, 0, { style: 'shaker' });
    assert.equal(design.secs[0]![0]!.style, 'shaker');
    const fronts = cabinetBoards(PLATFORM_STUDIO, design).filter(b => b.stock === 'front');
    assert.equal(fronts.filter(b => b.style === 'shaker').length, 1, 'one front is cut in it');
    assert.equal(fittingFront(PLATFORM_STUDIO, design, 0, 0)?.style, 'shaker');
    assert.equal(fittingFront(PLATFORM_STUDIO, design, 0, 1)?.style, undefined);
    const styled = renderFittings(design);
    assert.equal(before.styled, 0);
    assert.ok(styled.styled > 0, '3D draws its frame');
    assert.equal(styled.handles, before.handles);
    edit(design, 0, { style: 'rail' });
    assert.equal(handles(design), count - 1, 'a front that is its own grip takes no handle');
    assert.equal(renderFittings(design).handles, before.handles - 1);
    edit(design, 0, { style: null });
    assert.equal('style' in design.secs[0]![0]!, false);

    edit(design, 1, { handle: { kind: 'knob' } });
    assert.ok(listed(design).some(r => /knob/i.test(r)) && listed(design).some(r => !/knob/i.test(r)), listed(design).join('\n'));
    edit(design, 1, { handle: { finish: PUSH_TO_OPEN as never } });
    assert.equal(handles(design), count - 1, 'push to open on one drawer');
    assert.equal(renderFittings(design).handles, before.handles - 1);
    edit(design, 1, { handle: null });
    assert.equal(handles(design), count);
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, makePiece(PLATFORM_STUDIO, one(design), 1)!), []);
  });
}

test('a drawer keeps its own handle while the piece is push to open', () => {
  const design = chest();
  design.materials = { ...design.materials!, handleFinish: PUSH_TO_OPEN as never };
  assert.equal(handles(design), 0);
  edit(design, 0, { handle: { kind: 'knob', finish: 'matte_black' } });
  assert.equal(handles(design), 1);
  assert.equal(renderFittings(design).handles, 1);
});

test('a drawer behind a door is a plain board whatever its own style, and its Front says why', () => {
  const design = chest('hinged');
  Object.assign(design.secs[0]![0]!, { style: 'shaker', handle: { kind: 'knob' } });
  const front = cabinetBoards(PLATFORM_STUDIO, design).find(b => b.name === 'Drawer front')!;
  assert.equal(front.style, undefined);
  assert.equal(renderFittings(design).handles, 0);
  assert.deepEqual(fittingCapabilities(PLATFORM_STUDIO, design, 0, 0)?.front, { blocked: 'Behind a door it is a plain board with a finger grip' });
});

test('its own style and handle are saved, copied with it, and gone when it becomes a fitting with no front', () => {
  const design = chest();
  edit(design, 0, { style: 'shaker', handle: { kind: 'bow', finish: 'matte_black' } });
  const own = { style: design.secs[0]![0]!.style, handle: design.secs[0]![0]!.handle };
  const codec = createProjectCodec({ studioCtx: PLATFORM_STUDIO });
  const saved = codec.serializeProject(sceneToProject(createProject('p', 'P'), { wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: design, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 }));
  const back = projectToScene(codec.deserializeProject(saved))!.wardrobes[0]!.state.secs[0]!;
  assert.deepEqual({ style: back[0]!.style, handle: back[0]!.handle }, own);
  assert.equal('style' in back[1]!, false, 'the one beside it follows the piece');
  createDesignCommands(PLATFORM_STUDIO, worked(() => design), {}, { fittings: undefined, items: PLATFORM_STUDIO, limits: PLATFORM_STUDIO.limits }).duplicateItem(0, 0);
  assert.equal(design.secs[0]!.filter(it => it.style === 'shaker' && it.handle?.kind === 'bow').length, 2);
  edit(design, 0, { kind: 'shelf' });
  assert.deepEqual([design.secs[0]![0]!.style, design.secs[0]![0]!.handle], [undefined, undefined]);
});

test('a shelf has no front to change; a piece shows fronts by its drawers alone', () => {
  const design = chest();
  edit(design, 2, { style: 'shaker' });
  assert.equal(design.secs[0]![2]!.style, undefined);
  assert.equal(showsFronts(design), true);
  assert.equal(shownFronts(PLATFORM_STUDIO, design).length, 2);
  assert.equal(showsFronts({ ...design, secs: [[{ k: 'shelf', h: 30 }]] } as never), false);
});

test('a drawer\'s own front survives a Sketch edit', () => {
  const design = chest();
  edit(design, 0, { style: 'shaker', handle: { kind: 'knob' } });
  const read = designToSketch(PLATFORM_STUDIO, design, PLATFORM_OFFER.offersFitting);
  assert.ok(read.ok);
  const again = sketchToDesign(PLATFORM_STUDIO, read.sketch, PLATFORM_OFFER.offersFitting, design, PLATFORM_STUDIO.offered('materials').map(entry => entry.item)).design;
  assert.deepEqual(again.secs.flat().filter(it => it.style || it.handle).map(it => [it.k, it.style, it.handle]), [['drawer', 'shaker', { kind: 'knob' }]]);
});

test('an agent gives one drawer its own style and handle, reads them back, and is refused where nothing has a front', () => {
  const design = chest(), run = (...steps: object[]) => runSpecSteps(design, steps as never, PLATFORM_OFFER, 'steps');
  assert.deepEqual(run({ do: 'fitting-style', bay: 1, fitting: 2, style: 'shaker' }, { do: 'fitting-handle', bay: 1, fitting: 2, kind: 'bow', size: 128, finish: 'satin_nickel' }, { do: 'door-style', style: 'profiled' }), []);
  const { ownSettings } = createPieceDescriber({ studioCtx: PLATFORM_STUDIO });
  assert.deepEqual(ownSettings(design, design.secs[0]![1]!), { front: { style: 'shaker', handle: 'bow 128 satin_nickel' } });
  assert.deepEqual(ownSettings(design, design.secs[0]![0]!), {});
  assert.deepEqual(run({ do: 'fitting-style', bay: 1, fitting: 2, style: 'piece' }, { do: 'fitting-handle', bay: 1, fitting: 2, kind: 'piece' }), []);
  assert.deepEqual(ownSettings(design, design.secs[0]![1]!), {});
  assert.match(run({ do: 'fitting-style', bay: 1, fitting: 3, style: 'shaker' })[0]!.message, /no front/);
});
