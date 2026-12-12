// How a piece stands (C5): on a plinth, on the floor, hung on a wall. The design says it; absent, as its kind does.
import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startingScene, projectToScene, sceneToProject } from '../../src/application/projects/editor-mapper';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { standOf } from '../../src/domain/furniture/piece-stand';
import { furnitureModule } from '../../src/domain/furniture/furniture';
import { pieceOf, roomOf } from '../../src/domain/pieces/pieces';
import { makePiece } from '../../src/domain/make/make-parts';
import { piecefronts } from '../../src/domain/drawings/fronts';
import { pieceHardware } from '../../src/domain/hardware/piece-hardware';
import { CABINET_HANGER_ENTRY, WALL_BRACKET_ENTRY } from '../../src/domain/hardware/legs-brackets-hardware';
import { interiorFloorOf, plinthOf } from '../../src/domain/wardrobe/carcass';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { createProject, type ProjectDocument } from '../../src/domain/project/project';

const platform = catalogPort(platformCatalog());
const room = () => {
  const scene = startingScene(), said: string[] = [];
  let steps = 0;
  const commands = createSceneCommands(() => scene, { catalog: platform, report: m => said.push(m), checkpoint: () => { steps++; } });
  return { scene, said, commands, steps: () => steps };
};
const inputOf = (scene: EditorScene) => ({ studio: scene.studio, pieces: scene.wardrobes.map(p => ({ id: p.id, name: p.name, x: p.x, y: p.y || 0, z: p.z, angle: p.angle, design: p.state })) });
const r = (n: number) => Math.round(n * 1000) / 1000;
/** What a piece is when built, as the fixture records it: Make's boards, its fittings and its fronts. */
function built(scene: EditorScene, id: number) {
  const w = scene.wardrobes.find(p => p.id === id)!, mp = makePiece(inputOf(scene), id)!;
  return { id, y: w.y || 0, boards: mp.boards.map(b => [b.name, b.stock, ...[b.x0, b.x1, b.y0, b.y1, b.z0, b.z1].map(r)].join(' ')),
    fittings: mp.fittings.map(f => f.kind).sort(), fronts: piecefronts(w.state).fronts.map(f => [f.name, f.type, ...[f.x0, f.x1, f.y0, f.y1].map(r)].join(' ')) };
}

for (const stand of ['wall', 'floor'] as const) for (const id of ['sideboard', 'tv-unit'] as const) test(`piece stand · a ${id} set ${stand === 'wall' ? 'on the wall' : 'on the floor'}: one undo step, no plinth board${stand === 'wall' ? ', off the floor, sliding along its wall, on hangers' : ''}`, () => {
  const { scene, commands, steps, said } = room();
  const piece = commands.addCabinet(false, 'regular', undefined, presetChoice(id))!, h = piece.state.h, top = piece.state.h + (piece.y || 0);
  const base = makePiece(inputOf(scene), piece.id)!.boards.find(b => b.name === 'Base')!;
  assert.ok(makePiece(inputOf(scene), piece.id)!.boards.some(b => b.stock === 'plinth'), 'it stands on a plinth');
  const before = steps();
  assert.ok(commands.setPieceStand(stand), said.join('; '));
  assert.equal(steps() - before, 1, 'one undo step');
  assert.equal(standOf(piece.state), stand);
  assert.equal(plinthOf(piece.state), 0);
  const mp = makePiece(inputOf(scene), piece.id)!;
  assert.ok(!mp.boards.some(b => b.stock === 'plinth'), 'no plinth board');
  // The carcass is the one it was, the plinth gone from under it, where its kind's heights allow (a 50 cm TV unit is its
  // lowest: it keeps its height and its inside takes the 8 cm at the top).
  const lowest = furnitureModule(piece.state).sizes(piece.state).h[0], kept = h - 8 >= lowest;
  assert.equal(piece.state.h, kept ? h - 8 : h);
  // Where the outer height stayed, the drawers reaching the top share the 8 cm: no gap opens over them.
  const inside = piece.state.h - interiorFloorOf(piece.state) - 1.8;
  for (const items of piece.state.secs.slice(0, piece.state.n)) if (items.length) assert.ok(Math.abs(Math.max(...items.map(it => (it.y ?? 0) + it.h)) - inside) < .06, `${id}: its fittings reach the top`);
  const cut = (b: { cut: { length: number; width: number; thickness: number } }) => [b.cut.length, b.cut.width, b.cut.thickness].map(r);
  assert.deepEqual(cut(mp.boards.find(b => b.name === 'Base')!), cut(base));
  if (stand === 'floor') {
    assert.equal(piece.y || 0, 0);
    assert.equal(mp.boards.find(b => b.name === 'Base')!.y0, 0, 'its base board at the floor');
    return;
  }
  assert.ok((piece.y || 0) > 0, 'off the floor');
  if (kept) assert.equal(piece.state.h + piece.y, top, 'its top where it was');
  const hung = pieceOf(piece);
  assert.equal(hung.mobility, 'on-wall', 'it moves along and up its wall as a wall unit does');
  const along = hung.move(roomOf(scene.studio, scene.wardrobes), { x: piece.x + 20, y: (piece.y || 0) + 10, z: piece.z + 20, angle: piece.angle });
  assert.ok(along.value, 'it moves');
  assert.ok(Math.abs((along.value.y ?? 0) - ((piece.y || 0) + 10)) < .01, 'up its wall');
  assert.equal(along.value.angle, piece.angle, 'square to its wall');
  // Make lists and sets out its hangers: a pair over each bay; no bracket holds a hung piece.
  assert.equal(mp.fittings.filter(f => f.kind === 'hanger').length, piece.state.n);
  assert.ok(pieceHardware(piece.state).includes(CABINET_HANGER_ENTRY));
  assert.ok(!pieceHardware(piece.state).includes(WALL_BRACKET_ENTRY));
  // And back on its plinth as it was.
  assert.ok(commands.setPieceStand('plinth'));
  assert.equal(piece.state.stands, undefined, 'its kind\'s own stand is saved as nothing');
  // Its carcass as it hung, on the plinth again: the height it had, or that and the plinth where it kept its height.
  assert.deepEqual({ y: piece.y, h: piece.state.h }, { y: 0, h: kept ? h : h + 8 });
});

test('piece stand · a chest set on the floor with no plinth has its base board at the floor', () => {
  const { scene, commands } = room();
  const chest = commands.addCabinet(false, 'regular', undefined, presetChoice('chest'))!;
  assert.ok(commands.setPieceStand('floor'));
  const base = makePiece(inputOf(scene), chest.id)!.boards.find(b => b.name === 'Base')!;
  assert.equal(base.y0, 0);
  assert.equal(interiorFloorOf(chest.state), base.y1);
});

test('piece stand · what a kind does not allow is refused with the reason: a chest on the wall, a kitchen wall unit on the floor', () => {
  const { commands, said } = room();
  commands.addCabinet(false, 'regular', undefined, presetChoice('chest'));
  assert.equal(commands.setPieceStand('wall'), false);
  assert.match(said.pop()!, /cannot stand on the wall/);
  commands.addKitchenUnit('upper');
  assert.equal(commands.setPieceStand('floor'), false);
  assert.match(said.pop()!, /cannot stand on the floor/);
});

test('piece stand · designs saved before C5 (an empty chest, a kitchen wall unit, a wardrobe) open, look and cut the same, and save unchanged', () => {
  const fixture = JSON.parse(readFileSync(new URL('../fixtures/saved-before-c5.json', import.meta.url), 'utf8')) as { project: ProjectDocument; built: unknown[] };
  const known = platformKnownItems(), project = deserializeProject(JSON.stringify(fixture.project), known);
  const scene = projectToScene(project)!;
  assert.deepEqual(scene.wardrobes.map(w => built(scene, w.id)), fixture.built);
  for (const w of scene.wardrobes) assert.equal(w.state.stands, undefined), assert.equal(w.state.drawerFronts, undefined);
  const again = deserializeProject(serializeProject(sceneToProject(project, scene), known), known);
  assert.deepEqual(again.wardrobes, project.wardrobes, 'saved again unchanged');
});

test('piece stand · how it stands and its drawer fronts are saved and opened again', () => {
  const { scene, commands } = room();
  commands.addCabinet(false, 'regular', undefined, presetChoice('sideboard'));
  assert.ok(commands.setPieceStand('wall'));
  const known = platformKnownItems(), saved = serializeProject(sceneToProject(createProject('p', 'P'), scene), known);
  const opened = projectToScene(deserializeProject(saved, known))!.wardrobes[0]!;
  assert.equal(opened.state.stands, 'wall');
  assert.equal(opened.state.drawerFronts, 'overlay');
  assert.ok((opened.y || 0) > 0);
});
