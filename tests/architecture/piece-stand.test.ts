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
import { PIECE_PRESETS, presetChoice } from '../../src/domain/furniture/piece-presets';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { registryProfile } from '../../src/domain/catalog/registry-profile';
import { PARAMETERS } from '../../src/domain/construction/parameters';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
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

for (const stand of ['wall', 'floor'] as const) for (const id of ['sideboard', 'tv-unit'] as const) test(`piece stand · a ${id} set ${stand === 'wall' ? 'on the wall' : 'on the floor'}: one undo step, its size kept, no plinth board${stand === 'wall' ? ', hung at its hanging height, sliding along its wall, on hangers' : ''}`, () => {
  const { scene, commands, steps, said } = room();
  const piece = commands.addCabinet(false, 'regular', undefined, presetChoice(id))!, size = { w: piece.state.w, h: piece.state.h, d: piece.state.d };
  assert.ok(makePiece(inputOf(scene), piece.id)!.boards.some(b => b.stock === 'plinth'), 'it stands on a plinth');
  const before = steps();
  assert.ok(commands.setPieceStand(stand), said.join('; '));
  assert.equal(steps() - before, 1, 'one undo step');
  assert.equal(standOf(piece.state), stand);
  assert.equal(plinthOf(piece.state), 0);
  assert.deepEqual({ w: piece.state.w, h: piece.state.h, d: piece.state.d }, size, 'it keeps its size');
  const mp = makePiece(inputOf(scene), piece.id)!;
  assert.ok(!mp.boards.some(b => b.stock === 'plinth'), 'no plinth board');
  // Its inside took the plinth at the top: the fittings reaching the top share it, no gap opens over them.
  const inside = piece.state.h - interiorFloorOf(piece.state) - 1.8;
  for (const items of piece.state.secs.slice(0, piece.state.n)) if (items.length) assert.ok(Math.abs(Math.max(...items.map(it => (it.y ?? 0) + it.h)) - inside) < .06, `${id}: its fittings reach the top`);
  if (stand === 'floor') {
    assert.equal(piece.y || 0, 0);
    assert.equal(mp.boards.find(b => b.name === 'Base')!.y0, 0, 'its base board at the floor');
    return;
  }
  // Hung with its underside at the kind's hanging height (the platform's 300 mm).
  assert.equal(piece.y, 30, 'its underside 30 cm off the floor');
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
});

/** What a piece is when built, its place aside: the round trip's measure. */
const shapeOf = (scene: EditorScene, id: number) => { const { y: _y, ...rest } = built(scene, id); return rest; };
for (const preset of PIECE_PRESETS) test(`piece stand · a ${preset.name} stood another way and back is the same piece, at its starting, lowest and highest heights`, () => {
  const probe = room(), first = probe.commands.addCabinet(false, 'regular', undefined, presetChoice(preset.id))!;
  const stands = furnitureModule(first.state).stands(first.state), [low, high] = furnitureModule(first.state).sizes(first.state).h;
  for (const height of [first.state.h, low, high]) for (const stand of stands.filter(s => s !== 'plinth')) {
    // In no room, so the kind's highest height is not held under a ceiling.
    const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 }, said: string[] = [];
    const commands = createSceneCommands(() => scene, { catalog: platform, report: m => said.push(m) });
    const piece = commands.addCabinet(false, 'regular', undefined, presetChoice(preset.id))!;
    // A height its fittings and boards do not let it take (a dressing unit's fixed shelf under 180 cm) is not one it stands at.
    if (height !== piece.state.h && !commands.setCabinetSize('h', height)) { assert.notEqual(height, first.state.h); continue; }
    const before = { shape: shapeOf(scene, piece.id), y: piece.y || 0, state: JSON.stringify({ ...piece.state, sel: 0, item: -1, space: null }) };
    const at = `${preset.id} at ${piece.state.h} cm, plinth → ${stand} → plinth`;
    if (!commands.setPieceStand(stand)) { assert.match(said.at(-1) ?? '', /\S/, `${at}: refused with the reason`); continue; }
    assert.ok(commands.setPieceStand('plinth'), `${at}: ${said.join('; ')}`);
    assert.deepEqual(shapeOf(scene, piece.id), before.shape, `${at}: the same boards, fittings and fronts`);
    assert.equal(piece.y || 0, before.y, `${at}: where it stood`);
    assert.equal(JSON.stringify({ ...piece.state, sel: 0, item: -1, space: null }), before.state, `${at}: the same design`);
  }
});

test('piece stand · a business profile saved before the hanging height states the registries\' 300 mm, read as now', () => {
  // The file also holds the Shelves (`cupboard`), taken out of the code since: it reads as a profile without them.
  const raw = readFileSync(new URL('../fixtures/profile-before-c5.json', import.meta.url), 'utf8');
  const resolved = resolveCatalog(deserializeBusinessProfile(raw), { business: 'furnidraw' } as never);
  assert.ok(resolved.ok);
  for (const key of ['sideboardPieceHangHeight', 'tvUnitPieceHangHeight'] as const) assert.equal(resolved.catalog.parameters.get(key as never).defaultFor('wardrobe'), 300, key);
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

test('piece stand · what a profile written before a later parameter reads is the registries\' own choice for it', () => {
  const registry = registryProfile();
  for (const p of PARAMETERS.filter(p => p.addedLater)) assert.deepEqual({ min: p.platform.min, max: p.platform.max, defaults: p.addedLater!.defaults },
    (registry.parameters as Record<string, unknown>)[p.key], p.key);
});
