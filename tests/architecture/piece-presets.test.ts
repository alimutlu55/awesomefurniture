import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import test from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { alone } from './rule-fixtures';
import { startingScene } from '../../src/application/projects/editor-mapper';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { buildStarterDesign } from '../../src/application/projects/build-starter-design';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { PIECE_PRESETS, allowsPresetFitting, presetChoice, type PiecePresetId } from '../../src/domain/furniture/piece-presets';
import { furnitureModule } from '../../src/domain/furniture/furniture';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createPresetDesign } from '../../src/domain/wardrobe/default-design';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { generateDesignedLayouts } from '../../src/domain/planner/wardrobe-composer';
import { SELECTION_RULES } from '../../src/domain/planner/selection-config';
import { noPlanExplanation } from '../../src/domain/planner/selection-planner';
import { createAddSuggestions } from '../../src/presentation/editor/add-suggestions.js';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { POSSESSION_KEYS, SHELF_POSSESSIONS } from '../../src/domain/wardrobe/possessions';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { JOINT_SYSTEMS } from '../../src/domain/make/make-construction';
import { platformStudio } from '../../src/domain/catalog/studio-context';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { isSplit, type SketchNode } from '../../src/domain/sketch/sketch';
import { drawerFronts } from '../../src/domain/drawings/drawer-fronts';
import { pieceHardware } from '../../src/domain/hardware/piece-hardware';
import { HANDLE_ENTRY } from '../../src/domain/hardware/handles-hardware';
import { fittingFit } from '../../src/domain/furniture/fitting-fit';
import { fittingMinHeightOf } from '../../src/domain/wardrobe/fitting-size-values';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_KNOWN });
const platformPort = catalogPort(platformCatalog());

/** Whether a layout hangs a door anywhere: a sketch front of one leaf or a pair. */
const hangsDoors = (node: SketchNode): boolean => isSplit(node) ? hangsDoors(node.a) || hangsDoors(node.b) : node.front !== 'open';

for (const preset of PIECE_PRESETS.slice(0, 2)) for (const empty of [false, true]) test(`piece preset · ${preset.name} ${empty ? 'as an empty carcass starts empty' : 'starts built'} and offers compatible fittings and plans`, () => {
  const scene = startingScene(), undo: number[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: platformPort, checkpoint: () => { undo.push(1); } });
  const piece = commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_KNOWN, preset.id, empty));
  assert.ok(piece, 'added');
  assert.equal(undo.length, 1, 'one undo step');
  assert.equal(piece.name, `${preset.name} ${piece.id}`);
  assert.deepEqual({ w: piece.state.w, h: piece.state.h, d: piece.state.d }, preset.size);
  assert.equal(piece.state.doors, !empty && hangsDoors(preset.layout) ? 'hinged' : preset.doors);
  assert.equal(piece.state.piecePreset, preset.id);
  assert.equal(piece.state.drawerFronts, 'drawerFronts' in preset ? preset.drawerFronts : undefined, 'its drawer fronts as the preset says');
  assert.equal(piece.state.proposal, null);
  for (const k of POSSESSION_KEYS) assert.equal(piece.state.profile.needs[k], (preset.holds as Record<string, number>)[k] ?? 0, k);
  const geometry = createWardrobeGeometry(PLATFORM_KNOWN, () => piece.state);
  const designCommands = createDesignCommands(PLATFORM_KNOWN, () => piece.state, {}, { fittings: undefined, items: platformPort, limits: platformPort.limits });
  if (!empty) {
    // Every preset comes built (C5): its layout's fittings, each one the preset takes.
    const kinds = piece.state.secs.flat().map(item => item.k);
    assert.ok(kinds.length > 0, 'opens furnished');
    for (const kind of kinds) assert.ok(allowsPresetFitting(preset, kind), `${kind} is a fitting the preset takes`);
  } else {
    assert.equal(piece.state.n, 1);
    assert.ok(piece.state.secs.every(items => items.length === 0));
    assert.deepEqual(piece.state.dividers, []);
    const suggestions = createAddSuggestions(PLATFORM_KNOWN, () => piece.state, geometry, PLATFORM_OFFER.offersFitting).addSuggestions().list;
    // Its fittings, and a card for each thing it holds that stands on a shelf (books on a bookcase).
    const onShelves = SHELF_POSSESSIONS.filter(p => p.key in preset.holds).map(p => p.key);
    assert.deepEqual(suggestions.filter(item => item.k !== 'divider').map(item => item.k).sort(), [...preset.fittings, ...onShelves].sort());
    // A rail goes in by its fit (D4) where a rail's least height stands: a 60 cm deep dressing unit takes one, a 45 cm chest
    // does not, and nor does a 75 cm desk, deep enough but too low for a hanging rail.
    const fits = fittingFit(PLATFORM_KNOWN, piece.state, 'short').ok && piece.state.h > fittingMinHeightOf(piece.state, 'short');
    designCommands.addMod('short');
    assert.equal(piece.state.secs.some(items => items.length > 0), fits, fits ? 'a hanging rail fits' : 'a hanging rail is rejected');
  }
  for (const joints of JOINT_SYSTEMS) {
    const mp = makePiece(PLATFORM_KNOWN, alone({ ...piece.state, construction: { joints, back: 'nailed' } }), 1);
    assert.ok(mp, 'Make takes it down');
    assert.deepEqual(verifyPiece(PLATFORM_KNOWN, mp).map(d => d.kind + ': ' + d.what), [], joints);
  }
  if (!empty) return;
  const ideas = generateDesignedLayouts(PLATFORM_KNOWN, geometry.plannerConfig());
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
    const mp = makePiece(PLATFORM_KNOWN, alone({ ...piece.state, construction: { joints, back: 'nailed' } }), 1);
    assert.ok(mp, 'Make takes it down');
    assert.deepEqual(verifyPiece(PLATFORM_KNOWN, mp).map(d => d.kind + ': ' + d.what), [], joints);
  }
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
  const fronts = drawerFronts(PLATFORM_KNOWN, state);
  assert.equal(fronts.length, 4);
  for (const f of fronts) {
    assert.ok(f.overlay && !f.behindDoor, 'an overlay front on show');
    assert.ok(f.z0 >= state.d - 1e-6, 'standing on the carcass edge');
  }
  assert.ok(pieceHardware(PLATFORM_KNOWN, state).some(entry => entry.key === HANDLE_ENTRY.key), 'with handles');
});

test('piece presets · an unknown preset adds nothing special', () => {
  assert.deepEqual(presetChoice(PLATFORM_KNOWN, 'no-such-piece'), {});
  assert.deepEqual(presetChoice(PLATFORM_KNOWN, undefined), {});
});

test('piece presets · a design whose preset nothing knows opens and resets without throwing, keeping its preset, size and kind', () => {
  const scene = startingScene(), commands = createSceneCommands(() => scene, { studioCtx: platformPort });
  const piece = commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_KNOWN, 'chest'))!;
  Object.assign(piece.state, { piecePreset: 'no-such-piece', w: 96, h: 88, d: 44 });
  const state = piece.state;
  assert.doesNotThrow(() => createWardrobeGeometry(PLATFORM_KNOWN, () => state).plannerConfig(), 'opens');
  assert.doesNotThrow(() => furnitureModule(state).sizes(PLATFORM_KNOWN, state));
  assert.equal(commands.resetCabinet(), true);
  assert.equal(state.piecePreset, 'no-such-piece');
  assert.deepEqual({ w: state.w, h: state.h, d: state.d }, { w: 96, h: 88, d: 44 });
  assert.equal(furnitureModule(state).key, 'wardrobe');
  assert.equal(state.product, undefined);
  assert.deepEqual(createEditorState(platformPort, 'no-such-piece' as PiecePresetId), createEditorState(platformPort), 'a new piece of it is a plain wardrobe');
  assert.equal(createPresetDesign(PLATFORM_KNOWN, 'no-such-piece' as PiecePresetId), undefined);
});
