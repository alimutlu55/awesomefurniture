// Choosing the hidden runner in one tap: it carries thin drawer walls alone, so a piece whose walls are thicker gets the
// boxes it needs with it, in the same step and said in one line; going back gives the usual boxes back. The command, a finish
// put on afterwards, a saved file, several pieces at once and an agent.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { partActions } from '../../src/app/agent-actions';
import { buildFromSpec, createSpecOffer } from '../../src/application/spec/build-from-spec';
import { createPieceDescriber } from '../../src/application/spec/describe-piece';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext, type StudioContext } from '../../src/domain/catalog/studio-context';
import { pieceMethods, withMethod } from '../../src/domain/construction/piece-methods';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { runnerProduct } from '../../src/domain/hardware/piece-runner';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { designerPalettes } from '../../src/domain/materials/designer-palettes';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createDesignSpecCodec } from '../../src/infrastructure/serialization/design-spec-codec';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { alone } from './rule-fixtures';

const HIDDEN = 'hidden-mount', USUAL = 'bottom-mount', BIRCH = 'riga-wood-riga-lacquer', THIN = `${BIRCH}-board-12`;
const NOW_THIN = 'Drawer boxes: Birch plywood, 15 mm, glued dowels. This runner takes walls of 12 to 16 mm.';

interface Profile { collections: Record<string, { allow: string[]; declined: string[] }>; methods: Record<string, { allow: string[]; declined: string[] }>; parameters: Record<string, { min?: number }> }
/** furnidraw's own studio, its profile changed. */
function studio(change: (profile: Profile) => void): StudioContext {
  const profile = JSON.parse(readFileSync(new URL('../../businesses/furnidraw/profile.json', import.meta.url), 'utf8')) as Profile;
  change(profile);
  const source = { business: 'furnidraw', profile: deserializeBusinessProfile(JSON.stringify(profile)), assets: '/' };
  return studioContext(catalogFromSource(source), source);
}
const decline = (offer: { allow: string[]; declined: string[] }, ...ids: string[]) => { offer.allow = offer.allow.filter(id => !ids.includes(id)); offer.declined = [...offer.declined, ...ids]; };

/** A piece in a room with its commands, as the editor has it: what was reported, what was announced, how many undo steps. */
function piece(ctx: StudioContext, id = 'chest') {
  const scene = startingScene(), said: string[] = [], announced: string[] = [];
  const scenes = createSceneCommands(() => scene, { studioCtx: ctx, report: m => said.push(m), announce: m => announced.push(m) });
  const state = (id === 'drawers' ? scenes.addKitchenUnit(id) : scenes.addCabinet(false, 'regular', undefined, presetChoice(ctx, id)))!.state as EditorState;
  let steps = 0;
  said.length = announced.length = 0;
  const design = createDesignCommands(ctx, () => state, { report: m => said.push(m), announce: m => announced.push(m), checkpoint: () => { steps++; } }, { fittings: undefined, items: ctx, limits: ctx.limits });
  return { ctx, state, scene, scenes, design, said, announced, steps: () => steps, made: () => makePiece(ctx, alone(state), 1)! };
}
const walls = (mp: ReturnType<ReturnType<typeof piece>['made']>) => [...new Set(mp.boards.filter(b => /^Box (side|back|front)$/.test(b.name)).map(b => `${b.decorId} ${Math.round(b.cut.thickness * 10)}`))];

for (const id of ['chest', 'drawers']) test(`one tap puts the drawers of a ${id === 'chest' ? 'chest' : 'kitchen unit'} on the hidden runner with the boxes it carries, and one more puts the piece back as it was`, () => {
  const { ctx, state, design, said, announced, steps, made } = piece(PLATFORM_STUDIO, id), was = made();
  assert.equal(design.setDrawerRunner(HIDDEN), true);
  assert.equal(steps(), 1);
  const mp = made();
  assert.deepEqual(walls(mp), [`${BIRCH} 15`]);
  assert.equal(pieceMethods(state)['drawer-box'], 'dowelled');
  assert.ok(mp.drawers.length === was.drawers.length && mp.fittings.filter(f => f.runner).every(f => f.item === HIDDEN));
  assert.deepEqual(verifyPiece(ctx, mp), []);
  assert.deepEqual([said, announced], [[], [NOW_THIN]]);
  // Nothing else of the piece is cut differently.
  const rest = (p: typeof mp) => JSON.stringify(p.boards.filter(b => b.note !== 'drawer box').map(({ banding: _b, ...b }) => b));
  assert.equal(rest(mp), rest(was));
  assert.equal(design.setDrawerRunner(USUAL), true);
  assert.equal(steps(), 2);
  assert.equal(JSON.stringify(made().boards), JSON.stringify(was.boards));
  assert.equal(JSON.stringify(made().fittings), JSON.stringify(was.fittings));
  assert.equal(announced.length, 2);
  assert.match(announced[1]!, /^Drawer boxes: .+, 1[89] mm, cam fittings\. This runner takes walls of 16 to \d+ mm\.$/);
});

test('the hidden runner that carries 60 kg needs 450 mm of depth: a chest 45 cm deep is told so, a deeper one takes it', () => {
  const HEAVY = 'hidden-mount-60', shallow = piece(PLATFORM_STUDIO), before = JSON.stringify(shallow.state);
  assert.equal(shallow.design.setDrawerRunner(HEAVY), false);
  assert.deepEqual([shallow.said, JSON.stringify(shallow.state), shallow.steps()], [['This piece is not deep enough for Drawer runners, hidden, soft close, 60 kg: its shortest is 450 mm.'], before, 0]);
  const { ctx, design, made } = piece(PLATFORM_STUDIO, 'drawers');
  assert.equal(design.setDrawerRunner(HEAVY), true);
  assert.deepEqual([walls(made()), [...new Set(made().fittings.filter(f => f.runner).map(f => `${f.item} ${f.size}`))]], [[`${BIRCH} 15`], [`${HEAVY} 550`]]);
  assert.deepEqual(verifyPiece(ctx, made()), []);
});

test('boxes the runner carries stay as they are, and nothing is said', () => {
  const { state, design, announced, made } = piece(PLATFORM_STUDIO);
  state.construction = { ...state.construction, drawerThicknessMm: 16 } as NonNullable<EditorState['construction']>;
  const board = walls(made());
  assert.equal(design.setDrawerRunner(HIDDEN), true);
  assert.deepEqual([walls(made()), pieceMethods(state)['drawer-box'], announced], [board, 'knock-down', []]);
  assert.equal(design.setDrawerRunner(USUAL), true);
  assert.deepEqual([walls(made()), announced], [board, []]);
});

test('without a board, or a way to join it, that the runner takes, it is refused with the reason, and nothing changes', () => {
  const reason = /^The drawer sides are 1[89] mm thick\. For Drawer runners, hidden, soft close they must be 12 to 16 mm\.$/;
  for (const [what, ctx] of [
    ['no plywood offered', studio(p => decline(p.collections['materials']!, BIRCH, THIN))],
    ['no glued dowels offered', studio(p => decline(p.methods['drawer-box']!, 'dowelled'))],
    ['the business keeps its drawer walls at 18 mm and more', studio(p => { p.parameters['drawerThickness']!.min = 18; })],
  ] as const) {
    const { state, design, said, announced, steps } = piece(ctx), before = JSON.stringify(state);
    assert.equal(design.setDrawerRunner(HIDDEN), false, what);
    assert.deepEqual([said.length, announced.length, steps(), JSON.stringify(state)], [1, 0, 0, before], what);
    assert.match(said[0]!, reason, what);
  }
  // Where only the thinner stock is offered, that is what they are cut from.
  const thin = piece(studio(p => decline(p.collections['materials']!, BIRCH)));
  assert.equal(thin.design.setDrawerRunner(HIDDEN), true);
  assert.deepEqual(walls(thin.made()), [`${THIN} 12`]);
});

test('a finish put on the whole piece afterwards leaves its drawer boxes the board its runner takes', () => {
  for (const [what, finish] of [
    ['Finish, all boards', p => p.finishCabinet('egger-w1100-st9')],
    ['Finish, inside', p => p.setOwnDecor('carcass', 'egger-w1100-st9')],
    ['a palette', p => p.applyDesignerPalette(designerPalettes[0]!.id)],
    ['a plain finish', p => p.setFinish('White')],
  ] as readonly (readonly [string, (p: ReturnType<typeof piece>['design']) => unknown])[]) {
    const { ctx, state, design, said, made } = piece(PLATFORM_STUDIO);
    design.setDrawerRunner(HIDDEN);
    const carcass = made().boards.find(b => b.stock === 'carcass')!.decorId;
    assert.ok(finish(design), `${what}: ${said.join()}`);
    assert.deepEqual(walls(made()), [`${BIRCH} 15`], what);
    if (what !== 'a palette') assert.notEqual(made().boards.find(b => b.stock === 'carcass')!.decorId ?? state.materials?.carcassDecorId, carcass ?? '', what);
    assert.deepEqual(verifyPiece(ctx, made()), [], what);
  }
});

test('thin boxes cannot be put back on cams, and Finish offers their boards on this runner alone', () => {
  const { ctx, state, design } = piece(PLATFORM_STUDIO);
  assert.equal(ctx.limits.refusal(ctx, 'drawerThickness', state, 15)?.reason, 'cannot-be-built');
  design.setDrawerRunner(HIDDEN);
  assert.equal(ctx.limits.refusal(ctx, 'drawerThickness', state, 15), undefined);
  assert.equal(ctx.limits.refusal(ctx, 'drawerThickness', state, 18)?.reason, 'cannot-be-built');
  assert.equal(ctx.limits.refusal(ctx, 'drawerThickness', withMethod(state, 'drawer-box', 'knock-down'), 15)?.reason, 'cannot-be-built');
});

test('a saved piece opens again on its hidden runner, in its plywood boxes', () => {
  const { ctx, scene, scenes, made } = piece(PLATFORM_STUDIO);
  assert.equal(scenes.paintWith([1], p => p.setDrawerRunner(HIDDEN)), 1);
  const mapper = createEditorMapper({ studioCtx: ctx }), codec = createProjectCodec({ studioCtx: ctx });
  const file = codec.serializeProject(mapper.sceneToProject({ schemaVersion: 1, id: 'p', name: 'Piece', units: 'cm', wardrobes: [] }, scene)), again = mapper.projectToScene(codec.deserializeProject(file))!;
  assert.equal(JSON.stringify(makePiece(ctx, alone(again.wardrobes[0]!.state), 1)!.boards), JSON.stringify(made().boards));
});

test('a business whose pieces start on it makes them with the boxes it carries, said or not, and one tap gives the usual ones', () => {
  type Starting = { defaults: Record<string, unknown> };
  const both = (id: string) => ({ wardrobe: id, kitchen: id });
  for (const said of [false, true]) {
    const ctx = studio(p => {
      (p.collections['drawer-runners'] as unknown as Starting).defaults['pieces'] = both(HIDDEN);
      if (!said) return;
      (p.collections['materials'] as unknown as Starting).defaults['drawers'] = both(BIRCH);
      (p.methods['drawer-box'] as unknown as Starting).defaults = both('dowelled');
    });
    for (const id of ['chest', 'drawers']) {
      const { state, design, made } = piece(ctx, id);
      assert.equal(runnerProduct(ctx, state).key, HIDDEN);
      assert.deepEqual([walls(made()), pieceMethods(state)['drawer-box']], [[`${BIRCH} 15`], 'dowelled'], `${id}, ${said ? 'said' : 'not said'}`);
      assert.deepEqual(verifyPiece(ctx, made()), []);
      assert.equal(design.setDrawerRunner(USUAL), true);
      assert.match(walls(made()).join(), / 1[89]$/);
    }
  }
});

test('several pieces take it in one step, and what came with it is said once', () => {
  const { ctx, scene, scenes, announced } = piece(PLATFORM_STUDIO);
  scenes.addCabinet(false, 'regular', undefined, presetChoice(ctx, 'chest'));
  assert.equal(scenes.paintWith(scene.wardrobes.map(w => w.id), p => p.setDrawerRunner(HIDDEN)), 2);
  assert.ok(scene.wardrobes.every(w => runnerProduct(ctx, w.state).key === HIDDEN));
  assert.deepEqual(announced, [NOW_THIN]);
});

test('an agent is told what comes with it before it chooses, and reads back the runner, the walls and how the boxes are built', () => {
  const ctx = PLATFORM_STUDIO, offer = createSpecOffer(ctx);
  const field = (partActions(piece(ctx).scene, { piece: 1 }, offer).actions.find(a => a.do === 'drawer-runner')!.fields as Readonly<Record<string, Readonly<Record<string, unknown>>>>)['runner']!;
  assert.deepEqual(field['values'], [USUAL, HIDDEN]);
  assert.deepEqual(field['notes'], { [HIDDEN]: NOW_THIN });
  const built = buildFromSpec(createDesignSpecCodec({ studioCtx: ctx }).parseDesignSpec({ specVersion: 1, storage: [{ piece: 'chest', steps: [{ do: 'drawer-runner', runner: HIDDEN }] }] }), 'p', { offer });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  assert.deepEqual(createPieceDescriber({ studioCtx: ctx }).describeDress(createEditorMapper({ studioCtx: ctx }).projectToScene(built.project)!.wardrobes[0]!.state, true).drawerRunner,
    { id: HIDDEN, softClose: true, loadKg: 40, wallsMm: [15], board: BIRCH, built: 'dowelled' });
});
