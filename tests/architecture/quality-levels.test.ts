// Quality levels: what each one says is in its registry, a piece's level is read from the piece, one tap sets five choices in
// one undo step for one piece or many, what a piece cannot take is said, and a business states its own.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createMakeCommands } from '../../src/application/commands/make-commands';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { createPieceLevels } from '../../src/application/quality/piece-levels';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext, type StudioContext } from '../../src/domain/catalog/studio-context';
import { METHODS } from '../../src/domain/construction/methods';
import { pieceMethods } from '../../src/domain/construction/piece-methods';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { RUNNER_ENTRY } from '../../src/domain/hardware/drawer-hardware';
import { runnerProduct } from '../../src/domain/hardware/piece-runner';
import { constructionOf } from '../../src/domain/make/make-construction';
import { edgeTapeOf } from '../../src/domain/make/stock-sheet';
import { pieceMaking } from '../../src/domain/quality/piece-making';
import { QUALITY_LEVELS } from '../../src/domain/quality/quality-levels';
import { qualityWords } from '../../src/domain/quality/quality-words';
import { resolveHinge } from '../../src/domain/wardrobe/hinges';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';

const platform = PLATFORM_STUDIO, HEAVY = 'hidden-mount-60', HIDDEN = 'hidden-mount';

type Offer = { allow: string[]; declined: string[]; own?: Record<string, unknown>[]; defaults?: Record<string, unknown> };
/** furnidraw's own studio, its profile changed. */
function studio(change: (profile: { collections: Record<string, Offer>; methods: Record<string, Offer> }) => void): StudioContext {
  const profile = JSON.parse(readFileSync(new URL('../../businesses/furnidraw/profile.json', import.meta.url), 'utf8'));
  change(profile);
  const source = { business: 'furnidraw', profile: deserializeBusinessProfile(JSON.stringify(profile)), assets: '/' };
  return studioContext(catalogFromSource(source), source);
}
const decline = (offer: Offer, ...ids: string[]) => { offer.allow = offer.allow.filter(id => !ids.includes(id)); offer.declined = [...offer.declined, ...ids]; };

/** A room with pieces in it and its commands: what was said, what was announced, how many undo steps. */
function room(ctx: StudioContext = platform) {
  const scene = startingScene(), said: string[] = [], announced: string[] = [];
  let steps = 0;
  const commands = createSceneCommands(() => scene, { studioCtx: ctx, report: m => said.push(m), announce: m => announced.push(m), checkpoint: () => { steps++; } });
  const design = (state: EditorState) => createDesignCommands(ctx, () => state, { report: m => said.push(m) }, { fittings: undefined, items: ctx, limits: ctx.limits });
  const storage = (id: string) => commands.addCabinet(false, 'regular', undefined, presetChoice(ctx, id))!;
  const clear = () => { said.length = announced.length = steps = 0; };
  return { scene, commands, design, storage, clear, said, announced, steps: () => steps, levels: createPieceLevels({ studioCtx: ctx }) };
}

test('each of a level\'s five answers is in its registry, and Basic says what a new piece is', () => {
  for (const { runners, boxes, back } of QUALITY_LEVELS) {
    for (const runner of runners) assert.ok(RUNNER_ENTRY.variants!.some(v => v.key === runner), runner);
    assert.ok(METHODS.isMethod('drawer-box', boxes.method) && METHODS.isMethod('back', back));
  }
  const { runners: [runner], boxes, back } = QUALITY_LEVELS[0]!;
  assert.deepEqual([runner, boxes.method, back], [RUNNER_ENTRY.defaultVariant, METHODS.family('drawer-box').default, METHODS.family('back').default]);
});

test('a tap sets the five of them in one undo step, and nothing of the piece\'s size, contents or finish', () => {
  const r = room(), piece = r.storage('desk'), was = structuredClone(piece.state);
  r.clear();
  assert.equal(r.commands.setQuality([piece.id], 'best'), 1);
  assert.equal(r.steps(), 1);
  assert.deepEqual([r.said, r.announced], [[], []]);
  const { state } = piece, { drawers, edgesMm, back } = pieceMaking(platform, state);
  assert.deepEqual([runnerProduct(platform, state).key, pieceMethods(state)['drawer-box'], drawers!.wallsMm, edgesMm, back!.grooved], [HEAVY, 'dowelled', [15], 2, true]);
  const { construction: _c, materials: { drawerDecorId: _d, ...materials } = {}, ...rest } = state, { construction: _wc, materials: wasMaterials, ...wasRest } = was;
  assert.deepEqual([rest, materials], [wasRest, wasMaterials]);
  assert.equal(r.commands.setQuality([piece.id], 'best'), 0, 'a second tap changes nothing');
  assert.equal(r.steps(), 1);
  r.commands.setQuality([piece.id], 'basic');
  assert.deepEqual(state, was);
});

test('a single choice made elsewhere makes it a mix of its own, nearest the level it differs least from', () => {
  const r = room(), { state, id } = r.storage('desk'), level = () => { const { at, near } = r.levels.read([state]); return at ? at.id : `near ${near!.id}`; };
  assert.equal(level(), 'basic');
  r.commands.setQuality([id], 'good');
  assert.equal(level(), 'good');
  const make = createMakeCommands(platform, () => r.scene, { checkpoint: () => {}, report: () => {}, limits: platform.limits, materials: [], methods: platform });
  assert.ok(make.setMethod(id, 'back', 'nailed'));
  assert.equal(level(), 'near good');
  assert.ok(make.setMethod(id, 'back', 'grooved'));
  assert.ok(r.design(state).setDrawerRunner(HEAVY));
  assert.equal(level(), 'near good');
  // The other way round: the level's own choices made one by one are the level.
  r.commands.setQuality([id], 'basic');
  assert.ok(r.design(state).setDrawerRunner(HIDDEN) && make.setMethod(id, 'back', 'grooved'));
  assert.equal(level(), 'good');
});

test('a piece keeps what it is made of, not a level: saved and opened again it reads the same', () => {
  const r = room(), piece = r.storage('desk');
  r.commands.setQuality([piece.id], 'best');
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: platform }), codec = createProjectCodec({ studioCtx: platform });
  const text = codec.serializeProject(sceneToProject({ schemaVersion: 1, id: 'p', name: 'Piece', units: 'cm', wardrobes: [] }, r.scene));
  assert.doesNotMatch(text, /"best"|quality/i);
  const opened = projectToScene(codec.deserializeProject(text))!;
  assert.equal(r.levels.read(opened.wardrobes.map(c => c.state)).at?.id, 'best');
  assert.equal(edgeTapeOf(opened.wardrobes[0]!.state), 2);
});

test('several pieces take a level in one undo step, each what it can, and what one cannot is said in one line', () => {
  const r = room(), chest = r.storage('chest'), desk = r.storage('desk'), shelves = r.storage('bookcase'), ids = [chest.id, desk.id, shelves.id];
  r.clear();
  assert.equal(r.commands.setQuality(ids, 'best'), 3);
  assert.equal(r.steps(), 1);
  // The chest is too shallow for the heavy runner, so it has the lighter hidden one.
  assert.deepEqual([chest, desk].map(p => runnerProduct(platform, p.state).key), [HIDDEN, HEAVY]);
  assert.deepEqual(r.announced, ['1 of 3 pieces could not take all of it. This piece is not deep enough for Drawer runners, hidden, soft close, 60 kg: its shortest is 450 mm.']);
  assert.equal(r.levels.read(r.scene.wardrobes.filter(c => ids.includes(c.id)).map(c => c.state)).at?.id, 'best');
});

test('a piece that cannot take one of the five keeps that one, with the reason, and gets the rest', () => {
  const r = room(), piece = r.storage('desk');
  // Sides too thick for the hidden runner: its drawers stay on the one they have, in the boxes that one carries.
  piece.state.construction = constructionOf({ construction: { panelThicknessMm: 28 } });
  r.clear();
  assert.equal(r.commands.setQuality([piece.id], 'good'), 1);
  assert.equal(runnerProduct(platform, piece.state).key, RUNNER_ENTRY.defaultVariant);
  assert.equal(pieceMethods(piece.state)['back'], 'grooved');
  assert.equal(r.announced.length, 1);
  assert.match(r.announced[0]!, /^The cabinet sides are 28 mm thick\./);
});

test('a cabinet added to a kitchen is made at the kitchen\'s level, and as ever where the kitchen is a mix', () => {
  const r = room(), first = r.commands.addKitchenUnit('drawers')!, at = (...units: { state: EditorState }[]) => r.levels.read(units.map(u => u.state)).at?.id;
  r.commands.setQuality([first.id], 'best');
  const second = r.commands.addKitchenUnit('drawers')!;
  assert.equal(at(first, second), 'best');
  r.commands.setQuality([second.id], 'basic');
  assert.equal(at(r.commands.addKitchenUnit('drawers')!), 'basic');
});

test('a level the business cannot build is not offered, and one of its own is taken as it states it', () => {
  const ids = (ctx: StudioContext) => createPieceLevels({ studioCtx: ctx }).offered().map(level => `${level.id}: ${level.label}`);
  assert.deepEqual(ids(platform), ['basic: Basic', 'good: Good', 'best: Best']);
  assert.deepEqual(ids(studio(p => decline(p.collections['drawer-runners']!, HEAVY))), ['basic: Basic', 'good: Good']);
  assert.deepEqual(ids(studio(p => decline(p.collections['quality-levels']!, 'good'))), ['basic: Basic', 'best: Best']);
  const own = studio(p => {
    p.collections['quality-levels']!.own = [{ id: 'oak', name: 'Atelier', runner: HIDDEN, boxes: 'dowelled', boxBoard: 'boxes', hinges: 'soft', edgeTapeMm: 1.5, back: 'nailed' }];
  });
  const id = createPieceLevels({ studioCtx: own }).offered().at(-1)!.id, r = room(own), piece = r.storage('desk');
  assert.equal(r.commands.setQuality([piece.id], id), 1);
  const { drawers, edgesMm, back } = pieceMaking(own, piece.state);
  assert.deepEqual([drawers!.soft, drawers!.wallsMm, edgesMm, back!.grooved, r.levels.read([piece.state]).at?.label], [true, [15], 1.5, false, 'Atelier']);
});

test('where a business\'s usual hinge does not close softly, Good hangs its doors on one that does and Basic gives the usual one back', () => {
  const HARD = { id: 'plain', name: 'Plain', code: 'P1', supplier: 'A', role: 'standard', angleDeg: 110, softClose: 'no', loadKg: 4, cupDiameterMm: 35, cupDepthMm: 11.5, cupRimMm: 5, boardMinMm: 16, boardMaxMm: 24 };
  const own = studio(p => { p.collections['hinges']!.own = [HARD]; p.collections['hinges']!.defaults = { ...p.collections['hinges']!.defaults, doors: { wardrobe: 'b:furnidraw:plain', kitchen: 'b:furnidraw:plain' } }; });
  const r = room(own), piece = r.storage('tall-cupboard'), was = structuredClone(piece.state), soft = () => pieceMaking(own, piece.state).doors!;
  assert.ok(soft().count > 0 && soft().soft === 0);
  assert.deepEqual(qualityWords([pieceMaking(own, piece.state)]).lines[0], 'You push the doors shut');
  r.commands.setQuality([piece.id], 'good');
  assert.equal(soft().soft, soft().count);
  assert.equal(resolveHinge(own, { x0: 0, x1: 40 }, piece.state, false).softClose, true);
  r.commands.setQuality([piece.id], 'basic');
  assert.deepEqual(piece.state, was);
});

test('a card says only what a piece has, in four lines at most', () => {
  const r = room(), words = (id: string, level: string) => { const piece = r.storage(id); r.commands.setQuality([piece.id], level); return qualityWords([pieceMaking(platform, piece.state)]); };
  for (const level of ['basic', 'good', 'best']) {
    const chest = words('chest', level), shelves = words('bookcase', level);
    assert.ok(chest.lines.length <= 4 && !chest.lines.some(line => /door/i.test(line)));
    assert.ok(!shelves.lines.concat(shelves.trade).some(line => /door|drawer/i.test(line)));
  }
  assert.notDeepEqual(words('chest', 'good').lines, words('chest', 'best').lines);
});
