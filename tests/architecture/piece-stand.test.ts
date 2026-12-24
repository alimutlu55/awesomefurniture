// How a piece stands (C5): on a plinth, on the floor, hung on a wall. The design says it; absent, as its kind does.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { type EditorScene, startingScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { PIECE_PRESETS, presetChoice } from '../../src/furniture/domain/piece-presets';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { registryProfile } from '../../src/setup/domain/registry-profile';
import { PARAMETERS } from '../../src/furniture/domain/construction/parameters';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { standOf } from '../../src/design/domain/furniture/piece-stand';
import { SHELF_POSSESSIONS } from '../../src/design/domain/wardrobe/possessions';
import { furnitureModule } from '../../src/furniture/domain/furniture';
import { pieceOf, roomOf } from '../../src/layout/domain/pieces/pieces';
import { createCabinetGeometry } from '../../src/layout/domain/geometry/cabinet-geometry.js';
import { createCabinetDrag } from '../../src/editor/presentation/cabinet-drag.js';
import { makePiece } from '../../src/build/domain/make-parts';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { pieceHardware } from '../../src/furniture/domain/hardware/piece-hardware';
import { CABINET_HANGER_ENTRY, WALL_BRACKET_ENTRY } from '../../src/catalogue/domain/hardware/legs-brackets-hardware';
import { interiorFloorOf, plinthOf } from '../../src/furniture/domain/wardrobe/carcass';
import { topThickness } from '../../src/furniture/domain/wardrobe/top-values';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createProject, type ProjectDocument } from '../../src/design/domain/project/project';
import { editsOf } from '../helpers/edits';

const platform = studioContext(platformCatalog());
const room = () => {
  const scene = startingScene(), said: string[] = [];
  let steps = 0;
  const commands = createSceneCommands(() => scene, { studioCtx: platform, report: m => said.push(m), checkpoint: () => { steps++; } });
  return { scene, said, commands, steps: () => steps };
};
const inputOf = (scene: EditorScene) => ({ studio: scene.studio, pieces: scene.wardrobes.map(p => ({ id: p.id, name: p.name, x: p.x, y: p.y || 0, z: p.z, angle: p.angle, design: p.state })) });
const r = (n: number) => Math.round(n * 1000) / 1000;
/** What a piece is when built, as the fixture records it: Make's boards, its fittings and its fronts. */
function built(scene: EditorScene, id: number) {
  const w = scene.wardrobes.find(p => p.id === id)!, mp = makePiece(PLATFORM_STUDIO, inputOf(scene), id)!;
  return { id, y: w.y || 0, boards: mp.boards.map(b => [b.name, b.stock, ...[b.x0, b.x1, b.y0, b.y1, b.z0, b.z1].map(r)].join(' ')),
    fittings: mp.fittings.map(f => f.kind).sort(), fronts: piecefronts(PLATFORM_STUDIO, w.state).fronts.map(f => [f.name, f.type, ...[f.x0, f.x1, f.y0, f.y1].map(r)].join(' ')) };
}

for (const stand of ['wall', 'floor'] as const) for (const id of ['sideboard', 'tv-unit'] as const) test(`piece stand · a ${id} set ${stand === 'wall' ? 'on the wall' : 'on the floor'}: one undo step, its size kept, no plinth board${stand === 'wall' ? ', hung at its hanging height, sliding along its wall, on hangers' : ''}`, () => {
  const { scene, commands, steps, said } = room();
  const piece = commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, id))!, size = { w: piece.state.w, h: piece.state.h, d: piece.state.d };
  assert.ok(makePiece(PLATFORM_STUDIO, inputOf(scene), piece.id)!.boards.some(b => b.stock === 'plinth'), 'it stands on a plinth');
  const before = steps();
  assert.ok(commands.setPieceStand(stand), said.join('; '));
  assert.equal(steps() - before, 1, 'one undo step');
  assert.equal(standOf(piece.state), stand);
  assert.equal(plinthOf(piece.state), 0);
  assert.deepEqual({ w: piece.state.w, h: piece.state.h, d: piece.state.d }, size, 'it keeps its size');
  const mp = makePiece(PLATFORM_STUDIO, inputOf(scene), piece.id)!;
  assert.ok(!mp.boards.some(b => b.stock === 'plinth'), 'no plinth board');
  // Its inside took the plinth at the top: the fittings reaching the top share it, no gap opens over them.
  const inside = piece.state.h - interiorFloorOf(PLATFORM_STUDIO, piece.state) - topThickness(PLATFORM_STUDIO, piece.state);
  for (const items of piece.state.secs.slice(0, piece.state.n)) if (items.length) assert.ok(Math.abs(Math.max(...items.map(it => (it.y ?? 0) + it.h)) - inside) < .06, `${id}: its fittings reach the top`);
  if (stand === 'floor') {
    assert.equal(piece.y || 0, 0);
    assert.equal(mp.boards.find(b => b.name === 'Base')!.y0, 0, 'its base board at the floor');
    return;
  }
  // Hung with its underside at the kind's hanging height (the platform's 300 mm).
  assert.equal(piece.y, 30, 'its underside 30 cm off the floor');
  const hung = pieceOf(PLATFORM_STUDIO, piece);
  assert.equal(hung.mobility, 'on-wall', 'it moves along and up its wall as a wall unit does');
  const along = hung.move(roomOf(PLATFORM_STUDIO, scene.studio, scene.wardrobes), { x: piece.x + 20, y: (piece.y || 0) + 10, z: piece.z + 20, angle: piece.angle });
  assert.ok(along.value, 'it moves');
  assert.ok(Math.abs((along.value.y ?? 0) - ((piece.y || 0) + 10)) < .01, 'up its wall');
  assert.equal(along.value.angle, piece.angle, 'square to its wall');
  // Make lists and sets out its hangers: a pair over each bay; no bracket holds a hung piece.
  assert.equal(mp.fittings.filter(f => f.kind === 'hanger').length, piece.state.n);
  assert.ok(pieceHardware(PLATFORM_STUDIO, piece.state).includes(CABINET_HANGER_ENTRY));
  assert.ok(!pieceHardware(PLATFORM_STUDIO, piece.state).includes(WALL_BRACKET_ENTRY));
});

/** What a piece is when built, its place aside: the round trip's measure. */
const shapeOf = (scene: EditorScene, id: number) => { const { y: _y, ...rest } = built(scene, id); return rest; };
/** A design as saved, its keys in one order (a stand set back where it was may come back later in the object). */
const sorted = (value: unknown): unknown => Array.isArray(value) ? value.map(sorted)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, sorted((value as Record<string, unknown>)[k])])) : value;
for (const preset of PIECE_PRESETS) test(`piece stand · a ${preset.name} stood another way and back is the same piece, at its starting, lowest and highest heights`, () => {
  const probe = room(), first = probe.commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, preset.id))!;
  const stands = furnitureModule(first.state).stands(first.state, PLATFORM_STUDIO), [low, high] = furnitureModule(first.state).sizes(PLATFORM_STUDIO, first.state).h;
  // How a new one stands (on its plinth, or as its preset says first: wall shelves on the wall, a desk on the floor).
  const home = standOf(first.state);
  for (const height of [first.state.h, low, high]) for (const stand of stands.filter(s => s !== home)) {
    // In no room, so the kind's highest height is not held under a ceiling.
    const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 }, said: string[] = [];
    const commands = createSceneCommands(() => scene, { studioCtx: platform, report: m => said.push(m) });
    const piece = commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, preset.id))!;
    // A height its fittings and boards do not let it take (a dressing unit's fixed shelf under 180 cm) is not one it stands at.
    if (height !== piece.state.h && !commands.setCabinetSize('h', height)) { assert.notEqual(height, first.state.h); continue; }
    const before = { shape: shapeOf(scene, piece.id), y: piece.y || 0, state: JSON.stringify(sorted(piece.state)) };
    const at = `${preset.id} at ${piece.state.h} cm, ${home} → ${stand} → ${home}`;
    if (!commands.setPieceStand(stand)) { assert.match(said.at(-1) ?? '', /\S/, `${at}: refused with the reason`); continue; }
    assert.ok(commands.setPieceStand(home), `${at}: ${said.join('; ')}`);
    assert.deepEqual(shapeOf(scene, piece.id), before.shape, `${at}: the same boards, fittings and fronts`);
    assert.equal(piece.y || 0, before.y, `${at}: where it stood`);
    assert.equal(JSON.stringify(sorted(piece.state)), before.state, `${at}: the same design`);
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
  const chest = commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'chest'))!;
  assert.ok(commands.setPieceStand('floor'));
  const base = makePiece(PLATFORM_STUDIO, inputOf(scene), chest.id)!.boards.find(b => b.name === 'Base')!;
  assert.equal(base.y0, 0);
  assert.equal(interiorFloorOf(PLATFORM_STUDIO, chest.state), base.y1);
});

test('piece stand · what a kind does not allow is refused with the reason: a chest on the wall, a kitchen wall unit on the floor', () => {
  const { commands, said } = room();
  commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'chest'));
  assert.equal(commands.setPieceStand('wall'), false);
  assert.match(said.pop()!, /cannot stand on the wall/);
  commands.addKitchenUnit('upper');
  assert.equal(commands.setPieceStand('floor'), false);
  assert.match(said.pop()!, /cannot stand on the floor/);
});

test('piece stand · designs saved before C5 (an empty chest, a kitchen wall unit, a wardrobe) open, look and cut the same, and save unchanged', () => {
  const fixture = JSON.parse(readFileSync(new URL('../fixtures/saved-before-c5.json', import.meta.url), 'utf8')) as { project: ProjectDocument; built: unknown[] };
  const known = platformStudio();
  const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: known });
  const { deserializeProject, serializeProject } = createProjectCodec({ studioCtx: known });
  const project = deserializeProject(JSON.stringify(fixture.project));
  const scene = projectToScene(project)!;
  assert.deepEqual(scene.wardrobes.map(w => built(scene, w.id)), fixture.built);
  for (const w of scene.wardrobes) assert.equal(w.state.stands, undefined), assert.equal(w.state.drawerFronts, undefined);
  const again = deserializeProject(serializeProject(sceneToProject(project, scene)));
  // Something that stands on a shelf added since (books) is read as none of it, and saved as none.
  const none = Object.fromEntries(SHELF_POSSESSIONS.map(p => [p.key, 0]));
  const asSaved = project.wardrobes.map(w => ({ ...w, preferences: { ...w.preferences, needs: { ...none, ...w.preferences.needs } } }));
  assert.deepEqual(again.wardrobes, asSaved, 'saved again unchanged');
});

test('piece stand · how it stands and its drawer fronts are saved and opened again', () => {
  const { scene, commands } = room();
  commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'sideboard'));
  assert.ok(commands.setPieceStand('wall'));
  const known = platformStudio();
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });
  const saved = serializeProject(sceneToProject(createProject('p', 'P'), scene));
  const opened = projectToScene(deserializeProject(saved))!.wardrobes[0]!;
  assert.equal(opened.state.stands, 'wall');
  assert.equal(opened.state.drawerFronts, 'overlay');
  assert.ok((opened.y || 0) > 0);
});

test('piece stand · what a profile written before a later parameter reads is the registries\' own choice for it', () => {
  const registry = registryProfile();
  for (const p of PARAMETERS.filter(p => p.addedLater)) assert.deepEqual({ min: p.platform.min, max: p.platform.max, defaults: p.addedLater!.defaults },
    (registry.parameters as Record<string, unknown>)[p.key], p.key);
});

/** Drags the active piece 60 px straight up the screen with the editor's own drag, the view looking down by `tilt` and from
 * `side` of square to the piece (radians). */
function dragUp(scene: EditorScene, commands: ReturnType<typeof createSceneCommands>, tilt: number, side = 0) {
  const piece = scene.wardrobes.find(p => p.id === scene.activeWardrobe)!, turn = piece.angle * Math.PI / 180 + side;
  const middle = new THREE.Vector3(piece.x, (piece.y || 0) + piece.state.h / 2, piece.z), camera = new THREE.PerspectiveCamera(35, 1, 1, 5000);
  camera.position.copy(middle).add(new THREE.Vector3(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt)).multiplyScalar(500));
  camera.lookAt(middle); camera.updateMatrixWorld();
  const screenPoint = (p: THREE.Vector3) => { const q = p.clone().project(camera); return { x: (q.x + 1) * 400, y: (1 - q.y) * 400 }; };
  const groundPoint = (e: { clientX: number; clientY: number }, height = 0) => {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(e.clientX / 400 - 1, 1 - e.clientY / 400), camera);
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
  };
  const Gr = new THREE.Group();
  Gr.position.set(piece.x, piece.y || 0, piece.z); Gr.rotation.y = piece.angle * Math.PI / 180; Gr.updateMatrixWorld(true);
  const model = { scene, snapshot: () => JSON.stringify(scene), restore() {}, activeCabinet: () => piece };
  const drag = createCabinetDrag({ studioCtx: PLATFORM_STUDIO, model, history: editsOf(model).history, interactionState: {},
    renderState: { Gr, hits: [] }, dom: {}, inspector: { inside: () => false, hidePop() {} }, camera: { camRelease() {} }, cameraState: { el: tilt },
    resources: { cv: { style: {} } }, picking: { screenPoint, groundPoint, cast: () => ({ point: middle }) }, sceneCommands: commands,
    cabinetGeometry: createCabinetGeometry(PLATFORM_STUDIO, () => scene.wardrobes), callbacks: { cancelMovement() {}, wallGuide() {}, assist() {} } } as never);
  const from = { x: piece.x, y: piece.y || 0, z: piece.z }, pointer = (y: number) => ({ clientX: 400, clientY: y, pointerType: 'mouse', shiftKey: true });
  drag.beginWardrobeDrag(pointer(400), 'floor'); drag.moveWardrobeFromPointer(pointer(340)); drag.finishWardrobeDrag();
  return { up: (piece.y || 0) - from.y, across: Math.hypot(piece.x - from.x, piece.z - from.z) };
}
const roomIn = (scene: EditorScene) => roomOf(PLATFORM_STUDIO, scene.studio, scene.wardrobes);
const hungPieces: Record<string, (r: ReturnType<typeof room>) => void> = {
  'kitchen wall cabinet': ({ scene, commands }) => {
    const against = scene.studio!, piece = commands.addKitchenUnit('upper')!, set = pieceOf(PLATFORM_STUDIO, piece).place(roomOf(PLATFORM_STUDIO, against, scene.wardrobes.filter(p => p !== piece)));
    if (set) Object.assign(piece, { x: set.x, z: set.z, angle: set.angle });
  },
  'sideboard hung on the wall': ({ commands }) => { commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'sideboard')); assert.ok(commands.setPieceStand('wall')); },
};
for (const [name, add] of Object.entries(hungPieces)) test(`piece stand · a ${name} drags up its wall seen from the front or the side, and off it seen from above`, () => {
  for (const [tilt, side] of [[.08, 0], [.08, .4], [.5, 0], [.08, Math.PI / 2]] as const) {
    const r = room(); add(r);
    assert.equal(pieceOf(PLATFORM_STUDIO, r.scene.wardrobes.at(-1)!).dragsOn(roomIn(r.scene)), 'wall', 'it is on its wall');
    const moved = dragUp(r.scene, r.commands, tilt, side);
    assert.ok(moved.up > 10, `tilt ${tilt}, side ${side}: it goes up, by ${moved.up}`);
    assert.ok(moved.across < 12, `tilt ${tilt}, side ${side}: it stays where it is along the wall, ${moved.across}`);
  }
  const r = room(); add(r);
  const piece = r.scene.wardrobes.at(-1)!;
  assert.equal(pieceOf(PLATFORM_STUDIO, piece).dragsOn(roomIn(r.scene), 1), 'floor');
  // Pulled towards the viewer from above, it comes off its wall at its height.
  const turn = piece.angle * Math.PI / 180, y = piece.y;
  assert.ok(r.commands.previewTranslation(piece.id, { x: piece.x + Math.sin(turn) * 40, y: piece.y, z: piece.z + Math.cos(turn) * 40 }));
  assert.equal(piece.y, y);
  assert.equal(pieceOf(PLATFORM_STUDIO, piece).dragsOn(roomIn(r.scene)), 'floor', 'on no wall it crosses the room');
});

// A piece is hung by how it stands, never by how high it is saved: a wardrobe saved a few centimetres off the floor
// still stands on its plinth, so it has no wall hangers and no hanger-load finding (it is raised, not hung).
import { placePieces } from '../../src/layout/domain/room-pieces';
import { inspect } from '../../src/checks/domain/inspect';
import { alone, wardrobe } from './rule-fixtures';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
test('a wardrobe saved a few centimetres up stands on its plinth: no hangers, no hanger load; only the wall hangs', () => {
  for (const y of [0, 3.5, 17]) {
    const base = alone(wardrobe({ w: 240, h: 240, n: 1 })), input = { ...base, pieces: base.pieces.map(p => ({ ...p, y })) };
    const [placed] = placePieces(PLATFORM_STUDIO, input);
    assert.equal(placed!.hung, false, `y ${y}: not hung`);
    assert.equal(placed!.raised, y > 0.5, `y ${y}: raised only as the drawings read it`);
    assert.equal(makePiece(PLATFORM_STUDIO, input, 1)!.fittings.some(f => f.kind === 'hanger'), false, `y ${y}: no hangers`);
    assert.deepEqual(inspect(PLATFORM_STUDIO, input, { profiles: [] }).evaluation.findings.filter(f => f.id.includes('hanger-load')), [], `y ${y}: no hanger load`);
  }
});
test('a wall cabinet is hung wherever it is saved, and a panel beside it is raised without hangers', () => {
  const upper = { ...createEditorState(platform), ...createKitchenDesign(PLATFORM_STUDIO, 'upper', 'upper') }, panel = { ...createEditorState(platform), ...createKitchenDesign(PLATFORM_STUDIO, 'end-panel', 'end-panel') };
  for (const y of [0, 142]) {
    const input = { pieces: [{ id: 1, name: 'Wall', x: 0, y, z: 0, angle: 0, design: upper }, { id: 2, name: 'End', x: 80, y: 150, z: 0, angle: 0, design: panel }] };
    const [wall, end] = placePieces(PLATFORM_STUDIO, input);
    assert.equal(wall!.hung, true, `wall cabinet at ${y}: hung`);
    assert.equal(end!.hung, false, 'an end panel is not hung on hangers');
    assert.equal(end!.raised, true, 'but it is raised: the drawings still draw it off the floor');
    assert.ok(makePiece(PLATFORM_STUDIO, input, 1)!.fittings.some(f => f.kind === 'hanger'), `wall cabinet at ${y}: hangers`);
    assert.equal(makePiece(PLATFORM_STUDIO, input, 2)!.fittings.some(f => f.kind === 'hanger'), false, 'no hangers on the panel');
  }
});
