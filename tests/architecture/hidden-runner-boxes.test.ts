// The hidden runner carries thin drawer walls alone, so a piece on it has boxes of its own: those a new piece gets where a
// business starts its pieces on it, a finish put on afterwards, and a piece saved on it in a studio that offers it no more.
// No person and no agent chooses a runner.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { putOnRunner } from '../helpers/drawer-runner';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteEntry } from '../../scripts/lib/site-entry';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { startingScene } from '../../src/editing/application/projects/editor-scene';
import { agentCatalog } from '../../src/assistants/app/agent-catalog';
import { partActions } from '../../src/assistants/app/agent-actions';
import { createSpecOffer } from '../../src/spec/application/spec-offer';
import { createPieceDescriber } from '../../src/spec/application/describe-piece';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext, type StudioContext } from '../../src/catalogue/domain/studio-context';
import { pieceMethods, withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { presetChoice } from '../../src/furniture/domain/piece-presets';
import { runnerProduct } from '../../src/catalogue/domain/hardware/piece-runner';
import { drawerBoards } from '../../src/furniture/domain/make/drawer-stock';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { designerPalettes } from '../../src/catalogue/domain/materials/designer-palettes';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { alone } from './rule-fixtures';
import { worked } from '../helpers/worked';

const HIDDEN = 'hidden-mount', HEAVY = 'hidden-mount-60', USUAL = 'bottom-mount', BIRCH = 'riga-wood-riga-lacquer', THIN = `${BIRCH}-board-12`;

interface Offer { allow: string[]; declined: string[]; defaults: Record<string, unknown> }
interface Profile { collections: Record<string, Offer>; methods: Record<string, Offer> }
/** furnidraw's own studio, its profile changed. */
function studio(change: (profile: Profile) => void = () => {}): StudioContext {
  const profile = JSON.parse(readFileSync(new URL('../../businesses/furnidraw/profile.json', import.meta.url), 'utf8')) as Profile;
  change(profile);
  const source = { business: 'furnidraw', profile: deserializeBusinessProfile(JSON.stringify(profile)), assets: '/' };
  return studioContext(catalogFromSource(source), source);
}
/** The same studio with its pieces started on the hidden runner, and `boards` offered for their boxes. */
const starting = (boards: readonly string[], more: (profile: Profile) => void = () => {}) => studio(p => {
  for (const [key, ids] of Object.entries({ 'drawer-runners': [HIDDEN], materials: boards })) {
    const offer = p.collections[key]!;
    offer.allow.push(...ids); offer.declined = offer.declined.filter(id => !ids.includes(id));
  }
  p.collections['drawer-runners']!.defaults['pieces'] = both(HIDDEN);
  more(p);
});
const both = (id: string) => ({ wardrobe: id, kitchen: id });

/** A piece in a room with its commands, as the editor has it; `runner`: one its drawers are on already. */
function piece(ctx: StudioContext, id = 'chest', runner?: string) {
  const scene = startingScene(), said: string[] = [];
  const scenes = createSceneCommands(() => scene, { studioCtx: ctx, report: m => said.push(m) });
  const state = (id === 'drawers' ? scenes.addKitchenUnit(id) : scenes.addCabinet(false, 'regular', undefined, presetChoice(ctx, id)))!.state as EditorDesign;
  if (runner) putOnRunner(ctx, state, runner);
  const design = createDesignCommands(ctx, worked(() => state), { report: m => said.push(m), checkpoint: () => {} }, { fittings: undefined, items: ctx, limits: ctx.limits });
  return { ctx, state, scene, design, said, made: () => makePiece(ctx, alone(state), 1)! };
}
const walls = (mp: ReturnType<ReturnType<typeof piece>['made']>) => [...new Set(mp.boards.filter(b => /^Box (side|back|front)$/.test(b.name)).map(b => `${b.decorId} ${Math.round(b.cut.thickness * 10)}`))];
/** The piece's room saved and opened again in studio `ctx`. */
function opened({ ctx: saved, scene }: ReturnType<typeof piece>, ctx: StudioContext): EditorDesign {
  const file = createProjectCodec({ studioCtx: saved }).serializeProject(createEditorMapper({ studioCtx: saved }).sceneToProject({ schemaVersion: 1, id: 'p', name: 'Piece', units: 'cm', wardrobes: [] }, scene));
  return createEditorMapper({ studioCtx: ctx }).projectToScene(createProjectCodec({ studioCtx: ctx }).deserializeProject(file))!.wardrobes[0]!.state;
}

for (const [id, runner, size] of [['chest', HIDDEN, undefined], ['drawers', HIDDEN, undefined], ['drawers', HEAVY, '550']] as const) test(`${id} on ${runner}: only its drawer boxes are cut differently, in plywood walls it carries`, () => {
  const { ctx, state, made } = piece(PLATFORM_STUDIO, id), was = made();
  putOnRunner(ctx, state, runner);
  const mp = made(), rest = (p: typeof mp) => JSON.stringify(p.boards.filter(b => b.note !== 'drawer box').map(({ banding: _b, ...b }) => b));
  assert.deepEqual(walls(mp), [`${BIRCH} 15`]);
  assert.equal(pieceMethods(state)['drawer-box'], 'dowelled');
  assert.ok(mp.drawers.length === was.drawers.length && mp.fittings.filter(f => f.runner).every(f => f.item === runner && (!size || f.size === size)));
  assert.deepEqual(verifyPiece(ctx, mp), []);
  assert.equal(rest(mp), rest(was));
});

test('boxes the runner carries stay as they are', () => {
  const { ctx, state, made } = piece(PLATFORM_STUDIO);
  state.construction = { ...state.construction, drawerThicknessMm: 16 } as NonNullable<EditorDesign['construction']>;
  const board = walls(made());
  putOnRunner(ctx, state, HIDDEN);
  assert.deepEqual([walls(made()), pieceMethods(state)['drawer-box']], [board, 'knock-down']);
});

test('a finish put on the whole piece leaves its drawer boxes the board its runner takes', () => {
  for (const [what, finish] of [
    ['Finish, all boards', p => p.finishCabinet('egger-w1100-st9')],
    ['Finish, inside', p => p.setOwnDecor('carcass', 'egger-w1100-st9')],
    ['a palette', p => p.applyDesignerPalette(designerPalettes[0]!.id)],
    ['a plain finish', p => p.setFinish('White')],
  ] as readonly (readonly [string, (p: ReturnType<typeof piece>['design']) => unknown])[]) {
    const { ctx, design, said, made } = piece(PLATFORM_STUDIO, 'chest', HIDDEN);
    assert.ok(finish(design), `${what}: ${said.join()}`);
    assert.deepEqual(walls(made()), [`${BIRCH} 15`], what);
    assert.deepEqual(verifyPiece(ctx, made()), [], what);
  }
});

test('thin boxes cannot be put back on cams, and are limited to what this runner carries', () => {
  const { ctx, state } = piece(PLATFORM_STUDIO);
  assert.equal(ctx.limits.refusal(ctx, 'drawerThickness', state, 15)?.reason, 'cannot-be-built');
  putOnRunner(ctx, state, HIDDEN);
  assert.equal(ctx.limits.refusal(ctx, 'drawerThickness', state, 15), undefined);
  assert.equal(ctx.limits.refusal(ctx, 'drawerThickness', state, 18)?.reason, 'cannot-be-built');
  assert.equal(ctx.limits.refusal(ctx, 'drawerThickness', withMethod(state, 'drawer-box', 'knock-down'), 15)?.reason, 'cannot-be-built');
});

test('a business whose pieces start on it makes them with the boxes it carries, said or not', () => {
  for (const said of [false, true]) {
    const ctx = starting([BIRCH, THIN], p => {
      if (!said) return;
      p.collections['materials']!.defaults['drawers'] = both(BIRCH);
      p.methods['drawer-box']!.defaults = both('dowelled');
    });
    for (const id of ['chest', 'drawers']) {
      const { state, made } = piece(ctx, id);
      assert.equal(runnerProduct(ctx, state).key, HIDDEN);
      assert.deepEqual([walls(made()), pieceMethods(state)['drawer-box']], [[`${BIRCH} 15`], 'dowelled'], `${id}, ${said ? 'said' : 'not said'}`);
      assert.deepEqual(verifyPiece(ctx, made()), []);
    }
  }
  // Where only the thinner stock is offered, that is what they are cut from.
  assert.deepEqual(walls(piece(starting([THIN])).made()), [`${THIN} 12`]);
});

test('on furnidraw.com drawers come on the bottom-mounted runner, and nothing offers another to a person or an agent', async () => {
  const { catalog, source } = await siteEntry(), ctx = studioContext(catalog, source), { state, scene } = piece(ctx);
  assert.equal(runnerProduct(ctx, state).key, USUAL);
  assert.deepEqual(ctx.offered('drawer-runners').map(entry => entry.id), [USUAL]);
  assert.deepEqual(drawerBoards(ctx, state, ctx.offered('materials').map(entry => entry.item)).filter(board => board.id.startsWith(BIRCH)), []);
  const listed = await agentCatalog(catalog, { topic: 'hardware', type: 'drawer-runners' }) as { items: readonly Record<string, unknown>[] };
  assert.deepEqual(listed.items.map(item => item['id']), [USUAL]);
  const { actions, notNow } = partActions(scene, { piece: 1 }, createSpecOffer(ctx));
  assert.ok(![...actions, ...notNow].some(action => /runner/.test(action.do)));
});

test('a piece saved on a hidden runner opens on it where it is offered no more, built as it was, and can be changed', async () => {
  const { catalog, source } = await siteEntry(), ctx = studioContext(catalog, source);
  for (const [id, runner] of [['chest', HIDDEN], ['drawers', HIDDEN], ['drawers', HEAVY]] as const) {
    const saved = piece(PLATFORM_STUDIO, id, runner), state = opened(saved, ctx), made = () => makePiece(ctx, alone(state), 1)!;
    assert.equal(runnerProduct(ctx, state).key, runner);
    assert.equal(JSON.stringify(made().boards), JSON.stringify(saved.made().boards));
    assert.equal(JSON.stringify(made().fittings), JSON.stringify(saved.made().fittings));
    const design = createDesignCommands(ctx, worked(() => state), { report: assert.fail, checkpoint: () => {} }, { fittings: undefined, items: ctx, limits: ctx.limits });
    assert.ok(design.finishCabinet('egger-w1100-st9'));
    assert.deepEqual([walls(made()), verifyPiece(ctx, made())], [[`${BIRCH} 15`], []]);
    assert.deepEqual(createPieceDescriber({ studioCtx: ctx }).describeDress(state, false).drawerBoxes, { wallsMm: [15], board: BIRCH, built: 'dowelled' });
  }
});
