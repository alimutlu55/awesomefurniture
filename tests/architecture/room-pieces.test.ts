import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { KITCHEN_PRESETS, createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { KITCHEN_UNITS, pieceForm } from '../../src/design/domain/kitchen/kitchen-units';
import { FIXTURES } from '../../src/design/domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS } from '../../src/design/domain/studio/furnishings/furnishing-kinds';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { removeWall, splitWall } from '../../src/room/domain/studio-edit';
import { PIECE_KINDS, newFixturePiece, newFurnishingPiece, pieceOf, roomOf, roomPiece } from '../../src/layout/domain/pieces/pieces';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

test('existing furniture catalogues produce one entry per room-piece kind, with a working factory', () => {
  for (const entries of Object.values(PIECE_KINDS)) assert.equal(new Set(entries.map(entry => entry.id)).size, entries.length);
  assert.deepEqual(PIECE_KINDS.fixture.map(entry => entry.source), FIXTURES);
  assert.deepEqual(PIECE_KINDS.furnishing.map(entry => entry.source), FURNISHINGS);
  for (const def of [...FURNITURE, ...KITCHEN_UNITS, ...KITCHEN_PRESETS]) assert.ok(PIECE_KINDS.cabinet.some(entry => entry.id === def.key));
  for (const def of PIECE_PRESETS) assert.ok(PIECE_KINDS.cabinet.some(entry => entry.id === def.id));
  for (const unit of KITCHEN_UNITS) {
    const design = createKitchenDesign(PLATFORM_STUDIO, unit.key);
    const piece = pieceOf(PLATFORM_STUDIO, { id: 1, x: 0, y: unit.elevation, z: 0, angle: 0, state: design });
    const entry = PIECE_KINDS.cabinet.find(kind => kind.id === unit.key)!;
    assert.equal(piece.mobility, entry.mobility);
    assert.equal(piece.body(undefined).y, unit.elevation);
    // A sink or hob is bought, not cut: it has no board to finish. Every other piece takes a finish in each zone it has.
    assert.equal(piece.finishGroups().length > 0, pieceForm(design) !== 'appliance', unit.key);
    for (const group of piece.finishGroups()) assert.ok(piece.withFinish(group.id, group.choices[0]!.id), `${unit.key} ${group.id}`);
  }
  for (const def of FIXTURES) {
    const piece = newFixturePiece(PLATFORM_STUDIO, def.key)!;
    assert.equal(pieceOf(PLATFORM_STUDIO, piece.data).mobility, 'along-wall');
    for (const type of def.types) assert.equal(piece.withType(type.id)?.type, type.id);
    for (const group of piece.finishGroups()) assert.ok(piece.withFinish(group.id, group.choices[0]!.id));
  }
  for (const def of FURNISHINGS) {
    const piece = newFurnishingPiece(PLATFORM_STUDIO, def.key)!;
    assert.equal(piece.blocks, PIECE_KINDS.furnishing.find(entry => entry.id === def.key)!.blocks);
    for (const type of def.types) assert.equal(piece.withType(type.id)?.type, type.id);
    for (const group of piece.finishGroups()) assert.ok(piece.withFinish(group.id, group.choices[0]!.id));
  }
});

test('piece commands edit, preview, copy and remove by ID across all three piece families', () => {
  const model = createEditorModel(platform, { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1, studio: rectangleStudio(800, 620) });
  const checkpoints: string[] = [], events: { event: string; props: unknown }[] = [];
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort, 
    checkpoint: () => checkpoints.push(model.snapshot()),
    track: (event, props) => events.push({ event, props }),
  });
  const closet = commands.addPiece({ family: 'cabinet', id: 'wardrobe' }, { wallId: 'w1' })!;
  const basin = commands.addPiece({ family: 'fixture', id: 'basin' }, { wallId: 'w3', near: 150 })!;
  const bed = commands.addPiece({ family: 'furnishing', id: 'bed' }, { wallId: 'w3', near: 470 })!;
  assert.ok(closet && basin && bed);
  assert.equal(checkpoints.length, 3);
  const beforePreview = model.snapshot();
  assert.ok(commands.previewPiece(closet, { action: 'size', axis: 'width', value: 140 }));
  assert.equal(model.scene.wardrobes[0]?.state.w, 140);
  assert.equal(checkpoints.length, 3);
  model.restore(beforePreview);
  assert.ok(commands.commitPiece(closet, { action: 'size', axis: 'width', value: 150 }));
  assert.ok(commands.commitPiece(basin, { action: 'type', id: 'vanity' }));
  assert.ok(commands.commitPiece(bed, { action: 'finish', group: 'fabric', id: 'sage' }));
  assert.equal(checkpoints.length, 6);
  const read = () => roomOf(PLATFORM_STUDIO, model.scene.studio, model.scene.wardrobes);
  assert.equal(roomPiece(PLATFORM_STUDIO, read(), closet)?.body(model.scene.studio).width, 150);
  assert.equal(roomPiece(PLATFORM_STUDIO, read(), bed)?.body(model.scene.studio).key.id, bed.id);
  for (const key of [closet, basin, bed]) {
    const copy = commands.duplicatePiece(key);
    assert.ok(copy && copy.id !== key.id);
    assert.equal(commands.pieceProblem(copy), null);
    assert.ok(commands.removePiece(copy));
  }
  assert.equal(commands.addPiece({ family: 'cabinet', id: 'not-in-catalogue' }), null);
  assert.deepEqual(events.map(item => item.event), [
    'furniture_piece_added', 'studio_room_edited', 'studio_room_edited', 'furniture_piece_added', 'studio_room_edited', 'studio_room_edited',
  ]);
  assert.deepEqual(events[3]?.props, { product: 'wardrobe', preset_id: null, placement: 'duplicate', total_pieces_in_scene: 2 });
});

test('wall placements follow splits and disappear when their supporting wall is removed', () => {
  const studio = rectangleStudio(500, 500), fixture = newFixturePiece(PLATFORM_STUDIO, 'basin')!;
  const f = { ...fixture.data, id: 'f1', wall: 'w1', offset: 370 };
  const before = { ...studio, fixtures: [f] }, next = splitWall(before, 'w1', 250)!;
  assert.ok(next);
  const moved = next.fixtures![0]!;
  assert.notEqual(moved.wall, f.wall);
  assert.equal(moved.offset, 120);
  assert.equal(removeWall(next, moved.wall)?.fixtures?.length, 0);
});

test('a cabinet can be committed by key with another cabinet selected', () => {
  const make = (id: number, x: number) => ({ id, name: `Cabinet ${id}`, x, y: 0, z: 0, angle: 0, state: createEditorState(platform), chosen: nothingChosen() });
  const model = createEditorModel(platform, { wardrobes: [make(1, -300), make(2, 300)], activeWardrobe: 2, nextWardrobeId: 3 });
  let checkpoints = 0;
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort, checkpoint: () => { checkpoints++; } });
  assert.ok(commands.commitPiece({ family: 'cabinet', id: '1' }, { action: 'size', axis: 'width', value: 160 }));
  assert.deepEqual(model.scene.wardrobes.map(c => c.state.w), [160, 200]);
  assert.equal(model.scene.activeWardrobe, 2);
  assert.equal(checkpoints, 1);
});

test('a worktop appliance keeps its elevation for a floor move and cabinet depth can keep the back anchored', () => {
  const design = createKitchenDesign(PLATFORM_STUDIO, 'hob-top');
  const hob = pieceOf(PLATFORM_STUDIO, { id: 1, x: 0, y: 90, z: 0, angle: 0, state: design });
  const room = roomOf(PLATFORM_STUDIO, undefined, [hob.data]);
  assert.equal(hob.mobility, 'on-worktop');
  assert.equal(hob.move(room, { x: 20, z: 10, angle: 0 }).value?.y, 90);
  const wardrobe = pieceOf(PLATFORM_STUDIO, { id: 2, x: 200, y: 0, z: 0, angle: 0, state: createEditorState(platform) });
  const resized = wardrobe.resize(roomOf(PLATFORM_STUDIO, undefined, [wardrobe.data]), { depth: 70 }, 'back').value;
  assert.equal(resized?.depth, 70);
  assert.equal(resized?.z, 5);
});

test('every piece words what stops it with its own name and the other piece’s, cabinets included', () => {
  const studio = rectangleStudio(400, 300), base = createKitchenDesign(PLATFORM_STUDIO, 'base'), wall = createKitchenDesign(PLATFORM_STUDIO, 'upper');
  const a = { id: 1, x: 0, y: 0, z: 150, angle: 0, state: base }, b = { id: 2, x: 20, y: 0, z: 150, angle: 0, state: base };
  const bed = { id: 'b1', kind: 'bed', type: 'double', x: 0, z: 150, angle: 0, width: 140, depth: 200, height: 50 };
  const room = roomOf(PLATFORM_STUDIO, { ...studio, furnishings: [bed] }, [a, b]);
  const noun = pieceOf(PLATFORM_STUDIO, a).noun;
  assert.match(pieceOf(PLATFORM_STUDIO, a).clashes(room)[0] ?? '', new RegExp(`^The ${noun} runs into the (${noun}|bed)\\.`));
  assert.match(pieceOf(PLATFORM_STUDIO, a).sayRefused('That size', { what: 'piece', other: pieceOf(PLATFORM_STUDIO, bed).body(studio) }), /^That size would run into the bed\. Move it first\.$/);
  // A wall unit and a base unit are one kind of piece to the rules: the same hooks, the same wording.
  const hung = pieceOf(PLATFORM_STUDIO, { id: 3, x: 0, y: 150, z: 150, angle: 0, state: wall }), other = pieceOf(PLATFORM_STUDIO, { id: 4, x: 10, y: 150, z: 150, angle: 0, state: wall });
  assert.equal(hung.mobility, 'on-wall');
  assert.match(hung.clashes(roomOf(PLATFORM_STUDIO, studio, [hung.data, other.data]))[0] ?? '', new RegExp(`^The ${hung.noun} runs into the ${other.noun}\\.`));
  assert.match(pieceOf(PLATFORM_STUDIO, { ...a, x: -190 }).clashes(roomOf(PLATFORM_STUDIO, studio, [{ ...a, x: -190 }]))[0] ?? '', /runs into a wall/);
});

test('a bed turned into another stops where it touches it rather than passing through', () => {
  const studio = rectangleStudio(600, 500);
  const bed = { id: 'b1', kind: 'bed', type: 'double', x: 0, z: 250, angle: 0, width: 140, depth: 200, height: 50 };
  const desk = { id: 'd1', kind: 'desk', type: 'desk', x: 130, z: 250, angle: 0, width: 120, depth: 60, height: 75 };
  const room = roomOf(PLATFORM_STUDIO, { ...studio, furnishings: [bed, desk] });
  const turned = pieceOf(PLATFORM_STUDIO, bed).turn(room, 90, true);
  assert.ok(turned.angle > 0 && turned.angle < 90, `turned part way, to ${turned.angle}°`);
  assert.deepEqual(pieceOf(PLATFORM_STUDIO, { ...bed, ...turned }).clashes(room), []);
});
