import assert from 'node:assert/strict';
import test from 'node:test';
import { PLATFORM_STUDIO as studioCtx } from '../helpers/platform-catalog';
import { asAgent, comfortOf, editing, tap } from '../helpers/comfort';
import { make } from './buildability-cases';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { KITCHEN_USER } from '../../src/application/commands/piece-user-commands';
import { buildFromSpec, createSpecOffer } from '../../src/application/spec/build-from-spec';
import { createSceneDescriber } from '../../src/application/spec/describe-scene';
import { COMFORT, drawerLimitOf, reachOf } from '../../src/domain/ergonomics/comfort';
import { PIECE_USERS, type PieceUserDef, pieceUser, settledUser, userPerson, userText } from '../../src/domain/ergonomics/piece-users';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { railHeight } from '../../src/domain/geometry/wardrobe-rules/lowered-fitting';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { hasTrait } from '../../src/domain/wardrobe/fittings';
import { createProject } from '../../src/domain/project/project';
import { createDesignSpecCodec } from '../../src/infrastructure/serialization/design-spec-codec';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createHeightOffer } from '../../src/presentation/editor/height-offer';

/** Who uses one piece, where that is not the person the home is for (domain/ergonomics/piece-users.ts). */
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx }), codec = createProjectCodec({ studioCtx }), { parseDesignSpec } = createDesignSpecCodec({ studioCtx });
const offer = createSpecOffer(studioCtx), { describeScene } = createSceneDescriber({ studioCtx });
const saved = (scene: EditorScene) => codec.serializeProject(sceneToProject(createProject('home', 'Home'), scene));
const opened = (raw: string) => projectToScene(codec.deserializeProject(raw))!;
const build = (spec: Record<string, unknown>) => buildFromSpec(parseDesignSpec({ specVersion: 1, ...spec }), 'home', { offer });

/** A wardrobe of one bay with garments hanging from a rail 180 cm over the floor. */
function hanging() {
  const room = editing(), piece = room.scenes.addCabinet(false, 'regular', undefined, { w: 90, h: 200 })!;
  piece.state.n = 1;
  piece.state.secs[0] = [{ k: 'short', h: 100, y: 0, purpose: 'short' }] as never;
  const rail = () => railHeight(studioCtx, piece.state, 0, 0);
  const [garments] = piece.state.secs[0] as { y: number }[];
  garments!.y += 180 - rail();
  assert.ok(Math.abs(rail() - 180) < .05);
  return { ...room, piece, scene: room.held.scene };
}
const desk = (size: Record<string, unknown> = {}) => { const room = editing(), piece = room.scenes.addCabinet(false, 'regular', undefined, { preset: 'desk', ...size })!; return { ...room, piece, scene: room.held.scene }; };

test('every user can be said, saved, and has a reach, a drawer and a desk of their own', () => {
  for (const def of PIECE_USERS as readonly PieceUserDef[]) {
    const user = settledUser({ key: def.key as never }), person = userPerson(user);
    assert.equal(user.height, def.height?.start);
    for (const height of [reachOf(person), drawerLimitOf(person)]) assert.ok(height > 60 && height < 185, `${def.key}: ${height}`);
    assert.ok(person.who && userText(user) === person.who, def.key);
    const { scene, scenes, piece } = desk();
    assert.equal(scenes.setPieceUser(user), true);
    assert.deepEqual(opened(saved(scene)).wardrobes[0]!.state.usedBy, user);
    assert.equal(piece.state.profile.reach, reachOf(person), 'Auto design plans by their reach');
  }
});

test('a child from 90 cm, held within what a child may be', () => {
  assert.deepEqual([undefined, 40, 90, 112.4, 300].map(height => settledUser({ key: 'child', height }).height), [120, 90, 90, 112.4, 170]);
});

test('a rail at 180 is in reach of an adult; for a child it is said for whom, and one tap brings it down', () => {
  const { scene, scenes, undo } = hanging(), before = undo.length;
  assert.deepEqual(comfortOf(scene), []);
  assert.equal(scenes.setPieceUser({ key: 'child' }), true);
  assert.equal(undo.length, before + 1, 'one undo step');
  const [finding, ...more] = comfortOf(scene);
  assert.deepEqual([more.length, finding!.title], [0, 'W1: the rail at 180 cm is out of reach.']);
  assert.match(finding!.why, /up to 131 cm for a child 120 cm tall/);
  const lower = finding!.fixes.find(fix => fix.action.kind === 'lower-fitting')!;
  assert.deepEqual(comfortOf(tap(scene, lower.action).scene), []);
  assert.equal(scenes.setPieceUser({ key: 'child' }), false, 'the same child again changes nothing');
  assert.equal(scenes.setPieceUser(null), true);
  assert.deepEqual([comfortOf(scene), 'usedBy' in scene.wardrobes[0]!.state], [[], false]);
});

test('the home\'s own height and reach are for the pieces nobody else uses', () => {
  const { scenes, piece } = hanging();
  scenes.setPieceUser({ key: 'child', height: 100 });
  const reach = piece.state.profile.reach, adults = scenes.addCabinet(false, 'regular', undefined, { w: 90 })!;
  scenes.setPersonHeight(190); scenes.setMaxReach(210);
  assert.deepEqual([piece.state.profile.reach, adults.state.profile.reach], [reach, 210]);
});

test('a desk said to be a child\'s keeps its size, and its new height is offered: one tap, one undo step', () => {
  const { scene, scenes, piece } = desk(), undo: string[] = [];
  const model = { scene, snapshot: () => JSON.stringify(model.scene), restore: (raw: string) => { model.scene = JSON.parse(raw) as EditorScene; } };
  const heights = createHeightOffer({ model, studioCtx, history: { checkpoint: raw => undo.push(raw) }, inspector: { update() { /* nothing is drawn */ }, histUI() { /* nor here */ } }, shell: { toast() { /* nor said */ } } });
  scenes.setPieceUser({ key: 'child', height: 120 });
  assert.equal(piece.state.h, 75);
  assert.deepEqual(heights.offers(), [], 'a project opened with a child\'s desk in it is offered nothing');
  heights.userSet([piece.id]);
  const [first, ...more] = heights.offers(), before = model.snapshot();
  assert.deepEqual([more.length, first!.text, first!.action], [0, 'Now at 75 cm. For a child 120 cm tall:', 'Set the desk to 53 cm']);
  first!.run!();
  const low = model.scene.wardrobes[0]!.state;
  assert.deepEqual([low.h, undo, heights.offers()], [53, [before], []]);
  assert.deepEqual([verifyPiece(studioCtx, make(low as never)!), comfortOf(model.scene)], [[], []]);
  model.restore(undo[0]!);
  assert.equal(model.scene.wardrobes[0]!.state.h, 75);
  scenes.setPieceUser(null);
  model.scene = scene;
  assert.deepEqual(heights.offers(), [], 'an adult\'s again, nothing is offered for the child');
});

test('someone seated: a desk of the usual height with a wider knee space, a drawer and a rail lower than for someone standing', () => {
  const { scene, scenes } = desk();
  scenes.setPieceUser({ key: 'seated' });
  const [finding, ...more] = comfortOf(scene);
  assert.deepEqual([more.length, finding!.title], [0, 'W1: its knee space is 60 cm wide, too narrow to sit at.']);
  assert.match(finding!.why, /76 cm wide, with about 70 cm clear for the knees for someone seated/);
  assert.equal(finding!.fixes[0]!.label, 'Make it 76 cm wide');
  // Both drawer sides give half of it: one alone would be too narrow for a drawer.
  for (const now of [tap(scene, finding!.fixes[0]!.action).scene, asAgent(scene, finding!.fixes[0]!.action).scene!]) {
    assert.deepEqual([comfortOf(now), verifyPiece(studioCtx, make(now.wardrobes[0]!.state as never)!)], [[], []]);
  }
  const wardrobe = hanging();
  wardrobe.scenes.setPieceUser({ key: 'seated' });
  assert.match(comfortOf(wardrobe.scene)[0]!.why, /up to 122 cm for someone seated/);
});

test('Auto design plans within the reach of who uses the piece, and puts no drawer over what they see into', () => {
  for (const user of [{ key: 'child', height: 120 }, { key: 'seated' }] as const) {
    const { scenes, piece } = hanging(), person = userPerson(user);
    scenes.setPieceUser(user);
    const cfg = createWardrobeGeometry(studioCtx, () => piece.state, () => 900).plannerConfig() as Record<string, unknown>;
    assert.deepEqual([cfg.reach, cfg.drawerTop, cfg.accessible], [reachOf(person), drawerLimitOf(person), user.key === 'seated'], user.key);
  }
  const built = build({ wardrobes: [{ width: 200, height: 230, usedBy: { key: 'child', height: 120 }, for: { short: 20, folded: 20, small: 20 } }] });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const scene = projectToScene(built.project)!, { state } = scene.wardrobes[0]!, limit = drawerLimitOf(userPerson({ key: 'child', height: 120 }));
  const { computeLayout } = createWardrobeGeometry(studioCtx, () => state);
  const drawers = state.secs.slice(0, state.n).flatMap((items, bay) => { const places = computeLayout(bay) as { y1: number }[]; return items.flatMap((item, j) => hasTrait(item.k as never, 'drawerBox') ? [places[j]!.y1] : []); });
  assert.ok(drawers.length > 0, 'it has drawers');
  assert.ok(Math.max(...drawers) <= limit + COMFORT.stretch + .05, `${drawers} against ${limit}`);
  assert.deepEqual(comfortOf(scene), []);
});

test('a kitchen is the whole home\'s; of several pieces, those that can have a user get one in one undo step', () => {
  const { held: { scene }, scenes, said, undo } = editing(), kitchen = scenes.addKitchenUnit('base')!;
  assert.equal(scenes.setPieceUser({ key: 'child' }, [kitchen.id]), false);
  assert.equal(said.at(-1), KITCHEN_USER);
  const two = [scenes.addCabinet(false, 'regular', undefined, { preset: 'chest' })!, scenes.addCabinet(false, 'regular', undefined, { preset: 'desk' })!], before = undo.length;
  assert.equal(scenes.setPieceUser({ key: 'child' }, [kitchen.id, ...two.map(piece => piece.id)]), true);
  assert.equal(undo.length, before + 1);
  assert.deepEqual(scene.wardrobes.map(({ state }) => pieceUser(state)?.key), [undefined, 'child', 'child']);
});

test('a piece put back to empty is still for who it was said to be for', () => {
  const { scenes, piece } = hanging();
  scenes.setPieceUser({ key: 'seated' });
  assert.equal(scenes.resetCabinet(), true);
  assert.deepEqual([pieceUser(piece.state)?.key, piece.state.profile.reach, piece.state.profile.accessible], ['seated', 122, true]);
});

test('an older project opens unchanged; one planned for a seated reach is for someone seated', () => {
  const { scene, scenes, piece } = hanging();
  assert.equal('usedBy' in (JSON.parse(saved(scene)).project?.wardrobes ?? JSON.parse(saved(scene)).wardrobes ?? [{}])[0], false);
  piece.state.profile = { ...piece.state.profile, accessible: true, reach: 122 };
  const back = opened(saved(scene)), { state } = back.wardrobes[0]!;
  assert.deepEqual([state.usedBy, pieceUser(state), state.profile.reach, state.secs[0]!.map(item => item.h)], [undefined, { key: 'seated' }, 122, piece.state.secs[0]!.map(item => item.h)]);
  scenes.setPersonHeight(180);
  assert.deepEqual([piece.state.profile.reach, piece.state.profile.accessible], [122, true], 'the home\'s height does not change theirs');
  assert.equal(scenes.setPieceUser(null), true);
  assert.deepEqual([pieceUser(piece.state), piece.state.profile.reach], [undefined, 196]);
});

test('an agent makes a child\'s desk at the child\'s height, says who uses a piece already there, and reads it back', () => {
  const built = build({ storage: [{ piece: 'desk', usedBy: { key: 'child', height: 120 } }, { piece: 'desk', steps: [{ do: 'used-by', who: 'seated' }] }, { piece: 'chest', steps: [{ do: 'used-by', who: 'child', height: 95 }, { do: 'used-by', who: 'home' }] }] });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const scene = projectToScene(built.project)!, report = describeScene(scene).wardrobes;
  assert.deepEqual(scene.wardrobes.map(({ state }) => state.h), [53, 75, 90]);
  assert.deepEqual(report.map(piece => piece.usedBy), [{ key: 'child', height: 120 }, { key: 'seated' }, undefined]);
  assert.throws(() => parseDesignSpec({ specVersion: 1, storage: [{ piece: 'desk', usedBy: { key: 'child', height: 60 } }] }));
  const kitchen = build({ kitchen: [{ unit: 'base', steps: [{ do: 'used-by', who: 'child' }] }] });
  assert.ok(!kitchen.ok && kitchen.problems.some(({ message }) => /whole home/.test(message)));
});
