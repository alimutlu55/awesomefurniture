import { startingScene } from '../../src/editing/application/projects/editor-scene';
import { JOINT_SYSTEMS } from '../../src/catalogue/domain/construction/joint-methods';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { alone } from './rule-fixtures';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { buildStarterDesign } from '../../src/ideas/application/projects/build-starter-design';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { PIECE_PRESETS, allowsPresetFitting, presetChoice, type PiecePresetId } from '../../src/furniture/domain/piece-presets';
import { furnitureModule } from '../../src/furniture/domain/furniture';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createPresetDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { generateDesignedLayouts } from '../../src/planner/domain/wardrobe-composer';
import { SELECTION_RULES } from '../../src/planner/domain/selection-config';
import { noPlanExplanation } from '../../src/planner/domain/selection-planner';
import { createAddSuggestions } from '../../src/editor/presentation/add-suggestions.js';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { POSSESSION_KEYS, SHELF_POSSESSIONS } from '../../src/design/domain/wardrobe/possessions';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { isSplit, type SketchNode } from '../../src/design/domain/sketch/sketch';
import { drawerFronts } from '../../src/furniture/domain/drawings/drawer-fronts';
import { pieceHardware } from '../../src/furniture/domain/hardware/piece-hardware';
import { HANDLE_ENTRY } from '../../src/catalogue/domain/hardware/handles-hardware';
import { fittingFit } from '../../src/furniture/domain/fitting-fit';
import { fittingMinHeightOf } from '../../src/furniture/domain/wardrobe/fitting-size-values';
import { presetPiece } from '../../src/furniture/domain/new-storage-piece';
import { fitting } from '../../src/design/domain/wardrobe/fittings';
import { frontRailNeeds } from '../../src/furniture/domain/wardrobe/interior-values';
import { DOOR_LIMITS } from '../../src/furniture/domain/wardrobe/door-leaf';
import { openFloorsOf } from '../../src/furniture/domain/wardrobe/open-floor';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { FURNITURE_SETS } from '../../src/spec/domain/sets/furniture-sets';
import { setPieces, type FurnitureSet } from '../../src/spec/domain/sets/furniture-set';
import { doubledBoards } from '../helpers/doubled-boards';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

/** Whether a layout hangs a door anywhere: a sketch front of one leaf or a pair. */
const hangsDoors = (node: SketchNode): boolean => isSplit(node) ? hangsDoors(node.a) || hangsDoors(node.b) : node.front !== 'open';

for (const preset of PIECE_PRESETS.slice(0, 2)) for (const empty of [false, true]) test(`piece preset · ${preset.name} ${empty ? 'as an empty carcass starts empty' : 'starts built'} and offers compatible fittings and plans`, () => {
  const scene = startingScene(), undo: number[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: platformPort, checkpoint: () => { undo.push(1); } });
  const piece = commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, preset.id, empty));
  assert.ok(piece, 'added');
  assert.equal(undo.length, 1, 'one undo step');
  assert.equal(piece.name, `${preset.name} ${piece.id}`);
  assert.deepEqual({ w: piece.state.w, h: piece.state.h, d: piece.state.d }, preset.size);
  assert.equal(piece.state.doors, !empty && hangsDoors(preset.layout) ? 'hinged' : preset.doors);
  assert.equal(piece.state.piecePreset, preset.id);
  assert.equal(piece.state.drawerFronts, 'drawerFronts' in preset ? preset.drawerFronts : undefined, 'its drawer fronts as the preset says');
  assert.equal(piece.state.proposal, null);
  for (const k of POSSESSION_KEYS) assert.equal(piece.state.profile.needs[k], (preset.holds as Record<string, number>)[k] ?? 0, k);
  const geometry = createWardrobeGeometry(PLATFORM_STUDIO, () => piece.state);
  const designCommands = createDesignCommands(PLATFORM_STUDIO, () => piece.state, {}, { fittings: undefined, items: platformPort, limits: platformPort.limits });
  if (!empty) {
    // Every preset comes built (C5): its layout's fittings, each one the preset takes.
    const kinds = piece.state.secs.flat().map(item => item.k);
    assert.ok(kinds.length > 0, 'opens furnished');
    for (const kind of kinds) assert.ok(allowsPresetFitting(preset, kind), `${kind} is a fitting the preset takes`);
  } else {
    assert.equal(piece.state.n, 1);
    assert.ok(piece.state.secs.every(items => items.length === 0));
    assert.deepEqual(piece.state.dividers, []);
    const suggestions = createAddSuggestions(PLATFORM_STUDIO, () => piece.state, geometry, PLATFORM_OFFER.offersFitting).addSuggestions().list;
    // Its fittings, and a card for each thing it holds that stands on a shelf (books on a bookcase).
    const onShelves = SHELF_POSSESSIONS.filter(p => p.key in preset.holds).map(p => p.key);
    assert.deepEqual(suggestions.filter(item => item.k !== 'divider').map(item => item.k).sort(), [...preset.fittings, ...onShelves].sort());
    // A rail goes in by its fit (D4) where a rail's least height stands: a 60 cm deep dressing unit takes one, a 45 cm chest
    // does not, and nor does a 75 cm desk, deep enough but too low for a hanging rail.
    const fits = fittingFit(PLATFORM_STUDIO, piece.state, 'short').ok && piece.state.h > fittingMinHeightOf(piece.state, 'short');
    designCommands.addMod('short');
    assert.equal(piece.state.secs.some(items => items.length > 0), fits, fits ? 'a hanging rail fits' : 'a hanging rail is rejected');
  }
  for (const joints of JOINT_SYSTEMS) {
    const mp = makePiece(PLATFORM_STUDIO, alone({ ...piece.state, construction: { joints, back: 'nailed' } }), 1);
    assert.ok(mp, 'Make takes it down');
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(d => d.kind + ': ' + d.what), [], joints);
  }
  if (!empty) return;
  const ideas = generateDesignedLayouts(PLATFORM_STUDIO, geometry.plannerConfig());
  // Auto design plans pieces at least as deep as its rules allow (drawers and folded clothes, SELECTION_RULES.minDepth): a
  // shallower piece (wall shelves, a mirror cabinet) is filled with Add item, and Auto design says why.
  if (piece.state.d * 10 < SELECTION_RULES.minDepth) {
    assert.equal(ideas.length, 0);
    assert.match(noPlanExplanation(geometry.plannerConfig()), /cm deep/);
    return;
  }
  assert.ok(ideas.length, 'Auto design is available on request');
  assert.ok(ideas.every(idea => idea.sections.every(section => section.items.every(item => allowsPresetFitting(preset, item.k)))));
  designCommands.applyProposal(ideas[0]!);
  for (const joints of JOINT_SYSTEMS) {
    const mp = makePiece(PLATFORM_STUDIO, alone({ ...piece.state, construction: { joints, back: 'nailed' } }), 1);
    assert.ok(mp, 'Make takes it down');
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(d => d.kind + ': ' + d.what), [], joints);
  }
});

/** The desk as its preset builds it at a width. */
const DESK = PIECE_PRESETS.find(p => p.id === 'desk')!;
const deskAt = (w: number) => presetPiece(PLATFORM_STUDIO, DESK, { ...DESK.size, w });

test('piece presets · the desk has alike drawers either side of a 60 cm knee space with no board under the feet', () => {
  const desk = deskAt(140), made = makePiece(PLATFORM_STUDIO, alone(desk), 1)!;
  assert.deepEqual(sectionWidths(PLATFORM_STUDIO, desk).map(w => Math.round(w * 10)), [364, 600, 364]);
  const fronts = made.boards.filter(b => b.name === 'Drawer front');
  assert.deepEqual([fronts.length, ...new Set(fronts.map(b => Math.round((b.x1 - b.x0) * 10)))], [6, 389]);
  assert.deepEqual(made.boards.filter(b => b.name === 'Base').map(b => [b.x0, b.x1].map(x => Math.round(x * 10) / 10)), [[1.8, 38.2], [101.8, 138.2]]);
  assert.ok(made.boards.every(b => b.x1 <= 40 || b.x0 >= 100 || b.y0 >= 12), 'nothing low between the drawers');
});

test('piece presets · at another width the desk keeps its knee space first, while its drawers stay wide enough', () => {
  const { kneeSpace } = DESK;
  assert.ok(kneeSpace.beside >= fitting('drawer')!.fits!.minWidth!);
  for (let w = 90; w <= 278; w += .5) {
    const design = deskAt(w), widths = sectionWidths(PLATFORM_STUDIO, design), [left, knees, right] = widths as [number, number, number], room = w - 4 * 1.8;
    assert.deepEqual([...openFloorsOf(design)], [1], `${w}`);
    assert.ok(Math.abs(left - right) < .11, `${w}: ${left} and ${right}`);
    assert.ok(Math.abs(left + knees + right - room) < .01, `${w}`);
    if (room >= kneeSpace.width + 2 * kneeSpace.beside) assert.ok(knees >= kneeSpace.width - 1e-6 && left >= kneeSpace.beside - .06, `${w}: ${widths}`);
    else assert.ok(Math.abs(knees / room - 60 / 132.8) < .01, `${w}: too narrow for it, shared alike`);
  }
});

// Its top is cut in two there, which no top over 25 mm can be, and 25 mm does not hold over so wide a knee space.
test('piece presets · a desk longer than a sheet has two knee spaces side by side, each as wide as one is', () => {
  for (const w of [278.5, 290, 300, 340]) {
    const design = deskAt(w), widths = sectionWidths(PLATFORM_STUDIO, design);
    assert.deepEqual([design.n, ...openFloorsOf(design)], [4, 1, 2], `${w}`);
    assert.ok(widths[1]! >= DESK.kneeSpace.width && Math.abs(widths[1]! - widths[2]!) < .11 && Math.abs(widths[0]! - widths[3]!) < .11, `${w}: ${widths}`);
  }
});

test('piece presets · a desk added at another width has the same bays as one built at it', () => {
  const add = (w: number) => createSceneCommands(() => startingScene(), { studioCtx: platformPort }).addCabinet(false, 'regular', undefined, { ...presetChoice(PLATFORM_STUDIO, 'desk'), w });
  for (const w of [120, 125, 130, 160]) {
    const piece = add(w);
    assert.ok(piece);
    assert.deepEqual([piece.state.w, ...sectionWidths(PLATFORM_STUDIO, piece.state)], [w, ...sectionWidths(PLATFORM_STUDIO, deskAt(w))], `${w}`);
  }
});

test('piece presets · a desk made wider or narrower keeps its knee space, and bays a person has moved are shared alike', () => {
  const scene = startingScene(), commands = createSceneCommands(() => scene, { studioCtx: platformPort });
  const desk = commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'desk'))!, bays = () => sectionWidths(PLATFORM_STUDIO, desk.state);
  for (const w of [130, 120, 160, 140]) {
    assert.ok(commands.setCabinetSize('w', w));
    assert.deepEqual(bays(), sectionWidths(PLATFORM_STUDIO, deskAt(w)), `${w}`);
  }
  desk.state.openFloors = undefined;
  assert.ok(commands.resetCabinet());
  assert.deepEqual(desk.state.openFloors, [1], 'Reset opens it again');
  desk.state.wt = [30, 70, 32.8, ...desk.state.wt.slice(3)];
  const moved = bays();
  assert.ok(commands.setCabinetSize('w', 170));
  bays().forEach((w, i) => assert.ok(Math.abs(w / (170 - 7.2) - moved[i]! / 132.8) < .001, `bay ${i + 1} keeps its share`));
});

test('a shoe cabinet starter opens built and carries its fitting context through saved projects and Reset', () => {
  const starter = buildStarterDesign({ kind: 'piece', preset: 'shoe-cabinet' }, 'shoe-starter', PLATFORM_OFFER);
  assert.ok(starter);
  const scene = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(starter)));
  assert.ok(scene);
  const state = scene.wardrobes[0]!.state;
  assert.equal(state.piecePreset, 'shoe-cabinet');
  assert.deepEqual(state.secs.flat().map(item => item.k), ['shoe', 'shoe', 'shoe', 'shoe'], 'its racks');
  assert.equal(state.doors, 'hinged', 'behind a pair of doors');
  assert.equal(createSceneCommands(() => scene, { studioCtx: platformPort }).resetCabinet(), true);
  assert.equal(state.profile.needs.shoes, 16);
  assert.equal(state.profile.needs.short, 0);
  assert.equal(state.piecePreset, 'shoe-cabinet');
  assert.deepEqual(state.secs.flat().map(item => item.k), ['shoe', 'shoe', 'shoe', 'shoe'], 'Reset builds it again');
});

test('piece presets · the chest starter opens the built chest: four overlay drawers with handles', () => {
  const starter = buildStarterDesign({ kind: 'piece', preset: 'chest' }, 'chest-starter', PLATFORM_OFFER);
  assert.ok(starter);
  const scene = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(starter)))!;
  const state = scene.wardrobes[0]!.state;
  assert.deepEqual(state.secs.flat().map(item => item.k), ['drawer', 'drawer', 'drawer', 'drawer']);
  assert.equal(state.drawerFronts, 'overlay');
  const fronts = drawerFronts(PLATFORM_STUDIO, state);
  assert.equal(fronts.length, 4);
  for (const f of fronts) {
    assert.ok(f.overlay && !f.behindDoor, 'an overlay front on show');
    assert.ok(f.z0 >= state.d - 1e-6, 'standing on the carcass edge');
  }
  assert.ok(pieceHardware(PLATFORM_STUDIO, state).some(entry => entry.key === HANDLE_ENTRY.key), 'with handles');
});

test('piece presets · an unknown preset adds nothing special', () => {
  assert.deepEqual(presetChoice(PLATFORM_STUDIO, 'no-such-piece'), {});
  assert.deepEqual(presetChoice(PLATFORM_STUDIO, undefined), {});
});

test('piece presets · a design whose preset nothing knows opens and resets without throwing, keeping its preset, size and kind', () => {
  const scene = startingScene(), commands = createSceneCommands(() => scene, { studioCtx: platformPort });
  const piece = commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'chest'))!;
  Object.assign(piece.state, { piecePreset: 'no-such-piece', w: 96, h: 88, d: 44 });
  const state = piece.state;
  assert.doesNotThrow(() => createWardrobeGeometry(PLATFORM_STUDIO, () => state).plannerConfig(), 'opens');
  assert.doesNotThrow(() => furnitureModule(state).sizes(PLATFORM_STUDIO, state));
  assert.equal(commands.resetCabinet(), true);
  assert.equal(state.piecePreset, 'no-such-piece');
  assert.deepEqual({ w: state.w, h: state.h, d: state.d }, { w: 96, h: 88, d: 44 });
  assert.equal(furnitureModule(state).key, 'wardrobe');
  assert.equal(state.product, undefined);
  assert.deepEqual(createEditorState(platformPort, 'no-such-piece' as PiecePresetId), createEditorState(platformPort), 'a new piece of it is a plain wardrobe');
  assert.equal(createPresetDesign(PLATFORM_STUDIO, 'no-such-piece' as PiecePresetId), undefined);
});

test('no storage piece has two boards one right over the other: not at the size it opens with, any width, or in a ready-made set', () => {
  for (const preset of PIECE_PRESETS) {
    const own = createEditorState(PLATFORM_STUDIO, preset.id), [least, most] = furnitureModule(own).sizes(PLATFORM_STUDIO, own).w;
    assert.deepEqual(doubledBoards(PLATFORM_STUDIO, own), [], preset.id);
    for (let w = least; w <= Math.min(most, 300); w += 20) assert.deepEqual(doubledBoards(PLATFORM_STUDIO, createEditorState(PLATFORM_STUDIO, preset.id, false, { w })), [], `${preset.id} ${w} cm wide`);
  }
  for (const set of FURNITURE_SETS as readonly FurnitureSet[]) for (const { piece } of setPieces(set)) {
    if (!('storage' in piece)) continue;
    const { piece: id, width: w, keeps } = piece.storage;
    assert.deepEqual(doubledBoards(PLATFORM_STUDIO, createEditorState(PLATFORM_STUDIO, id, false, { w, keeps })), [], `${set.id}: ${id}`);
  }
  // The racks of a shoe cabinet stand one on another from its floor to its top.
  const racks = createEditorState(PLATFORM_STUDIO, 'shoe-cabinet').secs[0]!;
  assert.equal(new Set(racks.map(it => it.h)).size, 1, 'alike');
});

test('lockers: each has a coat rail under a shelf and room under the coats, as many as stand in the width, one door each', () => {
  assert.equal(createEditorState(PLATFORM_STUDIO, 'lockers').n, 2);
  const LEAST = fitting('long')!.fits.minWidth, board = 1.8;
  for (let w = 50; w <= 300; w += 5) {
    const piece = createEditorState(PLATFORM_STUDIO, 'lockers', false, { w }), label = `${w} cm wide`, widths = sectionWidths(PLATFORM_STUDIO, piece).slice(0, piece.n);
    for (const items of piece.secs.slice(0, piece.n)) {
      assert.deepEqual(items.map(it => it.k), ['long', 'shelf'], label);
      assert.ok(items[0]!.h >= 140 && !items[0]!.front, `${label}: a coat on a rail from side to side, shoes or a bag under it`);
    }
    assert.ok(widths.every(width => width >= LEAST - 1e-6), `${label}: ${widths}`);
    const inside = widths.reduce((sum, width) => sum + width, 0);
    if (piece.n < 6) assert.ok((inside - board) / (piece.n + 1) < LEAST, `${label}: another would be too narrow for its rail`);
    const made = makePiece(PLATFORM_STUDIO, alone(piece), 1)!, doors = made.boards.filter(b => b.stock === 'door');
    assert.ok(doors.every(d => d.x1 - d.x0 <= DOOR_LIMITS.width), label);
    if (widths.every(width => width + 2 * board <= DOOR_LIMITS.width)) assert.equal(doors.length, piece.n, `${label}: one door each`);
    assert.deepEqual([doubledBoards(PLATFORM_STUDIO, piece), verifyPiece(PLATFORM_STUDIO, made).map(d => d.kind + ': ' + d.what)], [[], []], label);
  }
  assert.equal(createEditorState(PLATFORM_STUDIO, 'lockers', false, { w: 145 }).n, 3);
  // Too narrow for a rail, it is a cupboard to fill, never a rail no hanger goes on.
  assert.deepEqual(createEditorState(PLATFORM_STUDIO, 'lockers', false, { w: 40 }).secs.flat(), []);
  // In a shallower piece, a business's own, the rail faces the front and each is as wide as that needs.
  const shallow = presetPiece(PLATFORM_STUDIO, PIECE_PRESETS.find(p => p.id === 'lockers')!, { w: 180, h: 190, d: 50 });
  assert.equal(shallow.n, 3);
  assert.ok(shallow.secs.slice(0, 3).every(items => items[0]!.front) && sectionWidths(PLATFORM_STUDIO, shallow).slice(0, 3).every(width => width >= frontRailNeeds().width));
});
