import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { regularShape } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { wallLine } from '../../src/design/domain/studio/studio';
import type { Studio } from '../../src/design/domain/studio/studio';
import { addOpening, moveWall, translateStudio } from '../../src/room/domain/studio-edit';
import { furnishingPiece, roomOf } from '../../src/layout/domain/pieces/pieces';
import { snapTurn } from '../../src/kit/domain/pieces/piece-motion';
import { studioProblems } from '../../src/layout/domain/studio/studio-validation';
import { studioObstacles } from '../../src/layout/domain/pieces/room-things';
import { createCabinetGeometry } from '../../src/layout/domain/geometry/cabinet-geometry';
import { FURNISHINGS, FURNISHING_FINISHES } from '../../src/design/domain/studio/furnishings/furnishing-kinds';
import { addFurnishing, moveFurnishing, removeFurnishing, setFurnishingLook, setFurnishingSize, setFurnishingType } from '../../src/layout/domain/studio/furnishings/furnishing-edit';
import { furnishingPoint, steadyGap } from '../../src/room/domain/furnishings/furnishing-place';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

/** A 400 × 350 cm room; its back wall w1 runs along x with the room in front of it. */
const room = () => rectangleStudio(400, 350);
function editor(studio: Studio = room()) {
  const model = createEditorModel(platform, { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1, studio });
  const history: string[] = [], messages: string[] = [];
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort, checkpoint: () => history.push(model.snapshot()), report: m => messages.push(m) });
  return { model, commands, history, messages, studio: () => model.scene.studio!, item: (id: string) => model.scene.studio!.furnishings!.find(f => f.id === id)! };
}
/** How far its back stands from wall w1's room face. */
function backFromWall(studio: Studio, f: { x: number; z: number; angle: number; depth: number }) {
  const w = studio.walls.find(x => x.id === 'w1')!, line = wallLine(studio, w)!, back = furnishingPoint(f, 0, -f.depth / 2);
  return (back.x - line.a.x) * line.nx + (back.z - line.a.z) * line.nz - w.thickness / 2;
}

test('a bed is added with its headboard flush against the chosen wall, square to it, as one undo step', () => {
  const e = editor(), before = e.model.snapshot();
  const id = e.commands.addStudioFurnishing('bed', 'w1')!;
  assert.ok(id);
  const bed = e.item(id), line = wallLine(e.studio(), e.studio().walls[0]!)!;
  assert.equal(bed.type, 'king');
  assert.equal(bed.angle, Math.round(line.angle * 10) / 10 % 360);
  assert.ok(Math.abs(backFromWall(e.studio(), bed)) < .2, 'headboard against the wall');
  assert.deepEqual(e.history, [before]);
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, e.studio()), []);
});

test('a bedside table goes beside the bed against the same wall; a rug goes under the bed and is in nobody\'s way', () => {
  const e = editor(), bed = e.item(e.commands.addStudioFurnishing('bed', 'w1')!);
  const side = e.item(e.commands.addStudioFurnishing('bedside')!);
  assert.equal(side.angle, bed.angle);
  assert.ok(Math.abs(backFromWall(e.studio(), side)) < .2);
  const across = Math.abs((side.x - bed.x) * Math.cos(bed.angle * Math.PI / 180) - (side.z - bed.z) * Math.sin(bed.angle * Math.PI / 180));
  assert.ok(across < bed.width / 2 + side.width / 2 + 10, 'right beside it');
  const rug = e.item(e.commands.addStudioFurnishing('rug')!);
  assert.ok(Math.hypot(rug.x - bed.x, rug.z - bed.z) < bed.depth / 2, 'under the bed');
  assert.ok(!studioObstacles(PLATFORM_STUDIO, e.studio()).some(o => o.id === 'furnishing:' + rug.id), 'a rug is never an obstacle');
  assert.ok(studioObstacles(PLATFORM_STUDIO, e.studio()).some(o => o.id === 'furnishing:' + bed.id), 'a bed is');
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, e.studio()), []);
});

test('every loose furnishing stops at the wall swept by a move that ends on the far side', () => {
  for (const kind of FURNISHINGS) {
    const e = editor(addFurnishing(room(), kind.key, { x: 0, z: 175, angle: 0 })!);
    const initial = e.studio().furnishings![0]!, key = { family: 'furnishing', id: initial.id } as const;
    const destination = { x: 0, z: -175, angle: 0 };
    assert.deepEqual(studioProblems(PLATFORM_STUDIO, moveFurnishing(e.studio(), initial.id, destination)!), [], 'the far end alone is clear');
    assert.ok(e.commands.commitPiece(key, { action: 'move', to: destination }));
    assert.ok(Math.abs(backFromWall(e.studio(), e.item(initial.id))) < .2, `${kind.name} stops at the inner wall face`);
    assert.equal(e.history.length, 1);
    assert.deepEqual(studioProblems(PLATFORM_STUDIO, e.studio()), []);
  }
});

test('the furnishing sweep stops at other furniture and keeps rugs able to move underneath', () => {
  const base = addFurnishing(room(), 'bedside', { x: -116, z: 175, angle: 0 })!;
  const studio = addFurnishing(base, 'rug', { x: -116, z: 175, angle: 0 })!;
  const cabinet = { id: 1, name: 'Wardrobe', x: 0, y: 0, z: 175, angle: 0, state: { ...createEditorState(platform), w: 70 }, chosen: nothingChosen() };
  const scene = roomOf(PLATFORM_STUDIO, studio, [cabinet]), [table, rug] = studio.furnishings!;
  const destination = { x: 116, z: 175, angle: 0 }, tableMove = furnishingPiece(PLATFORM_STUDIO, table!).move(scene, destination, { free: true });
  assert.ok(Math.abs(tableMove.value!.x + cabinet.state.w / 2 + table!.width / 2) < .3);
  assert.match(tableMove.reason ?? '', /runs into the wardrobe/);
  assert.equal(furnishingPiece(PLATFORM_STUDIO, rug!).move(scene, destination, { free: true }).value?.x, destination.x);
});

test('wardrobes stop at a bed, and a bed is refused where a wardrobe stands', () => {
  const e = editor(), bed = e.item(e.commands.addStudioFurnishing('bed', 'w1')!);
  const solids = createCabinetGeometry(PLATFORM_STUDIO, () => [], () => studioObstacles(PLATFORM_STUDIO, e.studio()));
  assert.ok(solids.cabinetCollides({ x: bed.x, z: bed.z, y: 0, angle: 0, state: { w: 100, d: 60, h: 220 }, chosen: nothingChosen() }));
  const cabinet = { id: 1, name: 'Wardrobe', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(platform), w: 100, d: 60, h: 220 }, chosen: nothingChosen() };
  e.model.scene.wardrobes.push(cabinet);
  e.model.scene.activeWardrobe = cabinet.id;
  assert.match(e.commands.shapeEditProblem(regularShape(100, 220), { w: 100, x: bed.x, z: bed.z }) ?? '', /run into the bed/);
  const moved = moveFurnishing(e.studio(), bed.id, { x: bed.x, z: bed.z + 200, angle: bed.angle })!;
  assert.ok(studioProblems(PLATFORM_STUDIO, moved).some(p => /runs into a wall/.test(p)), 'out through the front wall');
});

test('a wall pushed into a bed is refused with the reason', () => {
  const e = editor();
  e.commands.addStudioFurnishing('bed', 'w1');
  const pushed = moveWall(e.studio(), 'w3', 200);
  assert.ok(!pushed || studioProblems(PLATFORM_STUDIO, pushed).length > 0);
});

test('a type or length change keeps the headboard against the wall; width grows from the middle', () => {
  const e = editor(), id = e.commands.addStudioFurnishing('bed', 'w1')!, before = e.item(id);
  const single = setFurnishingType(PLATFORM_STUDIO, e.studio(), id, 'single')!, s = single.furnishings![0]!;
  assert.equal(s.width, 98);
  assert.ok(Math.abs(backFromWall(single, s)) < .2);
  const longer = setFurnishingSize(PLATFORM_STUDIO, e.studio(), id, { depth: 230 })!, l = longer.furnishings![0]!;
  assert.ok(Math.abs(backFromWall(longer, l)) < .2);
  const wider = setFurnishingSize(PLATFORM_STUDIO, e.studio(), id, { width: 200 })!, w = wider.furnishings![0]!;
  assert.deepEqual([w.x, w.z], [before.x, before.z]);
});

test('turning a bed against a wall slides it out of the wall rather than through it', () => {
  const e = editor(), id = e.commands.addStudioFurnishing('bed', 'w1')!, before = e.item(id);
  assert.ok(e.commands.turnStudioFurnishing(id));
  const after = e.item(id);
  assert.equal((after.angle - before.angle + 360) % 360, 90);
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, e.studio()), []);
});

test('duplicate puts a copy beside it; remove takes the list away when it is the last', () => {
  const e = editor(), id = e.commands.addStudioFurnishing('bedside', 'w1')!;
  const copy = e.commands.duplicateStudioFurnishing(id)!;
  assert.ok(copy && copy !== id);
  assert.deepEqual(studioProblems(PLATFORM_STUDIO, e.studio()), []);
  assert.ok(e.commands.removeStudioFurnishing(copy));
  const empty = removeFurnishing(e.studio(), id)!;
  assert.equal('furnishings' in empty, false);
});

test('moving the whole room takes its furnishings with it', () => {
  const e = editor(), id = e.commands.addStudioFurnishing('bed', 'w1')!, bed = e.item(id);
  const moved = translateStudio(e.studio(), 50, -20).furnishings![0]!;
  assert.deepEqual([moved.x, moved.z], [bed.x + 50, bed.z - 20]);
});

test('every kind, type and finish can be added to a room, saved and read back unchanged', () => {
  for (const k of FURNISHINGS) for (const t of k.types) {
    const studio = addFurnishing(room(), k.key, { x: 0, z: 175, angle: 0 }, t.id)!;
    let next = studio;
    for (const group of k.finishes) for (const finish of FURNISHING_FINISHES[group]) next = setFurnishingLook(next, next.furnishings![0]!.id, { [group]: finish.id })!;
    assert.deepEqual(studioProblems(PLATFORM_STUDIO, next), [], `${k.key} ${t.id}`);
    const project = { ...createProject('furnished', 'Furnished'), studio: next };
    const read = createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(project));
    assert.deepEqual(read.studio?.furnishings, next.furnishings, `${k.key} ${t.id} saved`);
  }
});

test('a project without furnishings saves no furnishings field', () => {
  const project = { ...createProject('plain', 'Plain'), studio: room() };
  assert.equal(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(project).includes('furnishings'), false);
});

test('a furnishing\'s gap lines start from the middle of each side, so they slide with it rather than jump', () => {
  const bed = { x: 50, z: 120, angle: 0, width: 168, depth: 212 };
  const a = steadyGap(bed, { side: 'left', distance: 40 })!, b = steadyGap({ ...bed, x: 51 }, { side: 'left', distance: 39 })!;
  assert.deepEqual([a.from.x, a.from.z], [50 - 84, 120]);
  assert.deepEqual([a.to.x, a.to.z], [50 - 84 - 40, 120]);
  assert.ok(Math.hypot(b.from.x - a.from.x, b.from.z - a.from.z) <= 1, 'a 1 cm move moves the line 1 cm');
  assert.equal(steadyGap(bed, { side: 'top', distance: 10 }), null);
});

test('furnishings follow the rules every piece shares: no doorways, turned out of walls, gaps read to cabinets', () => {
  const e = editor(addOpening(room(), 'w3', 'door')!), door = e.studio().openings[0]!;
  const id = e.commands.addStudioFurnishing('armchair')!;
  const line = wallLine(e.studio(), e.studio().walls.find(w => w.id === 'w3')!)!;
  const inDoorway = moveFurnishing(e.studio(), id, { x: line.a.x + line.ux * door.offset + line.nx * 50, z: line.a.z + line.uz * door.offset + line.nz * 50, angle: line.angle })!;
  assert.ok(studioProblems(PLATFORM_STUDIO, inDoorway).some(p => /doorway/.test(p)), 'an armchair may not stand in a doorway');
  const piece = furnishingPiece(PLATFORM_STUDIO, e.item(id));
  assert.deepEqual(piece.capabilities, { mobility: 'floor', turnable: true, typed: false, resizable: true, finishable: true, duplicable: true });
  const rug = furnishingPiece(PLATFORM_STUDIO, { ...e.item(id), kind: 'rug', type: 'medium' });
  assert.equal(rug.blocks, false, 'a rug is in nobody\'s way');
  assert.equal(snapTurn(44), 45);
  assert.equal(snapTurn(87), 90, 'a quarter turn is caught within 5°');
  assert.equal(snapTurn(87, true), 87, 'Shift turns exactly');
});

test('successful room piece adds and copies each count once, including when a placement search rejects candidates', () => {
  const model = createEditorModel(platform, { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1, studio: rectangleStudio(600, 450) });
  const events: unknown[] = [];
  let checkpoints = 0;
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort, checkpoint: () => { checkpoints++; }, track: (event, props) => events.push({ event, ...props }) });
  const basin = commands.addStudioFixture('basin', 'w1', 100)!;
  const bed = commands.addStudioFurnishing('bedside', 'w3')!;
  assert.ok(basin && bed);
  assert.ok(commands.duplicateStudioFixture(basin));
  assert.ok(commands.duplicateStudioFurnishing(bed));
  assert.equal(commands.addStudioFixture('basin', 'missing'), null);
  assert.equal(commands.duplicateStudioFurnishing('missing'), null);
  assert.equal(checkpoints, 4);
  assert.deepEqual(events, ['fixture', 'furnishing', 'fixture', 'furnishing'].map(family => ({
    event: 'studio_room_edited', action: family + '_added', detail_kind: family === 'fixture' ? 'basin' : 'bedside',
  })));
});
