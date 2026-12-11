import '../helpers/install-platform';
import test from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { alone } from './rule-fixtures';
import { startingScene } from '../../src/application/projects/editor-mapper';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { buildStarterDesign } from '../../src/application/projects/build-starter-design';
import { projectToScene } from '../../src/application/projects/editor-mapper';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { PIECE_PRESETS, allowsPresetFitting, presetChoice, type PiecePresetId } from '../../src/domain/furniture/piece-presets';
import { furnitureModule } from '../../src/domain/furniture/furniture';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createPresetDesign } from '../../src/domain/wardrobe/default-design';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { generateDesignedLayouts } from '../../src/domain/planner/wardrobe-composer';
import { createAddSuggestions } from '../../src/presentation/editor/add-suggestions.js';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { POSSESSION_KEYS } from '../../src/domain/wardrobe/possessions';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { JOINT_SYSTEMS } from '../../src/domain/make/make-construction';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platformPort = catalogPort(platformCatalog());

for (const preset of PIECE_PRESETS) test(`piece preset · ${preset.name} starts ${'layout' in preset ? 'furnished' : 'empty'} and offers compatible fittings and plans`, () => {
  const scene = startingScene(), undo: number[] = [];
  const commands = createSceneCommands(() => scene, { catalog: platformPort, checkpoint: () => { undo.push(1); } });
  const piece = commands.addCabinet(false, 'regular', undefined, presetChoice(preset.id));
  assert.ok(piece, 'added');
  assert.equal(undo.length, 1, 'one undo step');
  assert.equal(piece.name, `${preset.name} ${piece.id}`);
  assert.deepEqual({ w: piece.state.w, h: piece.state.h, d: piece.state.d }, preset.size);
  assert.equal(piece.state.doors, preset.doors);
  assert.equal(piece.state.piecePreset, preset.id);
  assert.equal(piece.state.n, 1);
  assert.equal(piece.state.proposal, null);
  for (const k of POSSESSION_KEYS) assert.equal(piece.state.profile.needs[k], (preset.holds as Record<string, number>)[k] ?? 0, k);
  const geometry = createWardrobeGeometry(() => piece.state);
  const designCommands = createDesignCommands(() => piece.state, {}, { fittings: undefined, items: platformPort, limits: platformPort.limits });
  if ('layout' in preset) {
    // A preset with a layout (the dressings, B81) opens with its layout's fittings, each one the preset takes.
    const kinds = piece.state.secs.flat().map(item => item.k);
    assert.ok(kinds.length > 0, 'opens furnished');
    for (const kind of kinds) assert.ok(allowsPresetFitting(preset, kind), `${kind} is a fitting the preset takes`);
  } else {
    assert.ok(piece.state.secs.every(items => items.length === 0));
    assert.deepEqual(piece.state.dividers, []);
    const suggestions = createAddSuggestions(() => piece.state, geometry, PLATFORM_OFFER.offersFitting).addSuggestions().list;
    assert.deepEqual(suggestions.filter(item => item.k !== 'divider').map(item => item.k).sort(), [...preset.fittings].sort());
    designCommands.addMod('short');
    assert.ok(piece.state.secs.every(items => items.length === 0), 'hanging rail is rejected');
  }
  const ideas = generateDesignedLayouts(geometry.plannerConfig());
  assert.ok(ideas.length, 'Auto design is available on request');
  assert.ok(ideas.every(idea => idea.sections.every(section => section.items.every(item => allowsPresetFitting(preset, item.k)))));
  designCommands.applyProposal(ideas[0]!);
  for (const joints of JOINT_SYSTEMS) {
    const mp = makePiece(alone({ ...piece.state, construction: { joints, back: 'nailed' } }), 1);
    assert.ok(mp, 'Make takes it down');
    assert.deepEqual(verifyPiece(mp).map(d => d.kind + ': ' + d.what), [], joints);
  }
});

test('a shoe cabinet starter stays empty and carries its fitting context through saved projects and Reset', () => {
  const starter = buildStarterDesign({ kind: 'piece', preset: 'shoe-cabinet' }, 'shoe-starter', PLATFORM_OFFER);
  assert.ok(starter);
  const scene = projectToScene(deserializeProject(serializeProject(starter, platformKnownItems()), platformKnownItems()));
  assert.ok(scene);
  const state = scene.wardrobes[0]!.state;
  assert.equal(state.piecePreset, 'shoe-cabinet');
  assert.ok(state.secs.every(items => items.length === 0));
  assert.equal(createSceneCommands(() => scene, { catalog: platformPort }).resetCabinet(), true);
  assert.equal(state.profile.needs.shoes, 16);
  assert.equal(state.profile.needs.short, 0);
  assert.equal(state.piecePreset, 'shoe-cabinet');
});

test('piece presets · an unknown preset adds nothing special', () => {
  assert.deepEqual(presetChoice('no-such-piece'), {});
  assert.deepEqual(presetChoice(undefined), {});
});

test('piece presets · a design whose preset nothing knows opens and resets without throwing, keeping its preset, size and kind', () => {
  const scene = startingScene(), commands = createSceneCommands(() => scene, { catalog: platformPort });
  const piece = commands.addCabinet(false, 'regular', undefined, presetChoice('chest'))!;
  Object.assign(piece.state, { piecePreset: 'no-such-piece', w: 96, h: 88, d: 44 });
  const state = piece.state;
  assert.doesNotThrow(() => createWardrobeGeometry(() => state).plannerConfig(), 'opens');
  assert.doesNotThrow(() => furnitureModule(state).sizes(state));
  assert.equal(commands.resetCabinet(), true);
  assert.equal(state.piecePreset, 'no-such-piece');
  assert.deepEqual({ w: state.w, h: state.h, d: state.d }, { w: 96, h: 88, d: 44 });
  assert.equal(furnitureModule(state).key, 'wardrobe');
  assert.equal(state.product, undefined);
  assert.deepEqual(createEditorState(platformPort, 'no-such-piece' as PiecePresetId), createEditorState(platformPort), 'a new piece of it is a plain wardrobe');
  assert.equal(createPresetDesign('no-such-piece' as PiecePresetId), undefined);
});
