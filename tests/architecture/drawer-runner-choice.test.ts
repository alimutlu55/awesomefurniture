// Choosing the runner a piece's drawers run on, where a business offers more than one (its own beside the app's): the
// command and why it refuses, the row in Fronts, and the same for an agent. The numbers are drawer-runners.test.ts's.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { agentCatalog } from '../../src/app/agent-catalog';
import { partActions } from '../../src/app/agent-actions';
import { buildFromSpec, createSpecOffer } from '../../src/application/spec/build-from-spec';
import { createPieceDescriber } from '../../src/application/spec/describe-piece';
import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext, type StudioContext } from '../../src/domain/catalog/studio-context';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { runnerProduct } from '../../src/domain/hardware/piece-runner';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createDesignSpecCodec } from '../../src/infrastructure/serialization/design-spec-codec';
import { createDrawerRunnerRow } from '../../src/presentation/editor/drawer-runner-row';
import { alone } from './rule-fixtures';

const FILE = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
type Runners = { allow: string[]; declined: string[]; own: Record<string, unknown>[] };
/** The joinery test studio's profile, its drawer runners changed. */
function profileOf(change: (runners: Runners) => void = () => {}) {
  const profile = JSON.parse(FILE) as { collections: { 'drawer-runners': Runners } };
  change(profile.collections['drawer-runners']);
  return { business: 'joinery', profile: deserializeBusinessProfile(JSON.stringify(profile)), assets: '/businesses/joinery/' };
}
function studio(change?: (runners: Runners) => void): StudioContext {
  const source = profileOf(change);
  return studioContext(catalogFromSource(source), source);
}
/** The same studio with no runner of its own: the app's bottom-mounted one alone. */
const single = () => studio(r => { r.own = []; });
const own = (id: string) => `b:joinery:${id}`, OWN = own('test-runner');
/** A storage piece in a room with its commands, as the editor has it: what is said, and how many steps are undone by one each. */
function piece(ctx: StudioContext, id: string, size: Partial<Pick<EditorState, 'w' | 'h' | 'd'>> = {}) {
  const scene = startingScene(), said: string[] = [];
  const scenes = createSceneCommands(() => scene, { studioCtx: ctx, report: (m: string) => said.push(m) });
  const state = scenes.addCabinet(false, 'regular', undefined, { ...presetChoice(ctx, id), ...size })!.state as EditorState;
  let steps = 0;
  const design = createDesignCommands(ctx, () => state, { report: (m: string) => said.push(m), checkpoint: () => { steps++; } }, { fittings: undefined, items: ctx, limits: ctx.limits });
  return { state, said, scene, scenes, design, steps: () => steps };
}

test('choosing a runner puts every drawer on it in one step, and choosing the app\'s again leaves the piece as it was', () => {
  const ctx = studio(), { state, design, steps, said } = piece(ctx, 'chest'), before = JSON.stringify(makePiece(ctx, alone(state), 1)!.boards);
  assert.equal(design.setDrawerRunner(OWN), true);
  assert.equal(steps(), 1);
  const mp = makePiece(ctx, alone(state), 1)!, runners = mp.fittings.filter(f => f.runner);
  assert.ok(runners.length === mp.drawers.length && runners.every(f => f.item === OWN && f.size === '410'));
  assert.deepEqual(verifyPiece(ctx, mp), []);
  assert.equal(design.setDrawerRunner(OWN), false, 'on it already');
  assert.equal(steps(), 1);
  assert.equal(design.setDrawerRunner('bottom-mount'), true);
  assert.equal(JSON.stringify(makePiece(ctx, alone(state), 1)!.boards), before);
  assert.deepEqual(said, []);
});

test('a runner the piece cannot take is refused with the reason, and nothing changes', () => {
  for (const [change, says] of [
    [{ boardMinMm: 21, boardMaxMm: 25 }, /^The cabinet sides are 19 mm thick\. For Test runner they must be 21 to 25 mm\.$/],
    [{ wallMinMm: 12, wallMaxMm: 16 }, /^The drawer sides are 1[89] mm thick\. For Test runner they must be 12 to 16 mm\.$/],
    [{ lengths: [{ lengthMm: 510, boxMm: 498, firstScrewMm: 35, secondScrewMm: 83, pegMm: 467 }] }, /^This piece is not deep enough for Test runner: its shortest is 510 mm\.$/],
    [{ underMm: 40, overMm: 40, holesUpMm: 11 }, /^A drawer here is too low for Test runner\.$/],
  ] as const) {
    const { state, design, said, steps } = piece(studio(r => Object.assign(r.own[0]!, change)), 'chest', { d: 45 }), before = JSON.stringify(state);
    if ('underMm' in change) state.secs = [[...state.secs[0]!.map(it => ({ ...it, h: 12 }))], ...state.secs.slice(1)] as typeof state.secs;
    const was = 'underMm' in change ? JSON.stringify(state) : before;
    assert.equal(design.setDrawerRunner(OWN), false, JSON.stringify(change));
    assert.equal(said.length, 1);
    assert.match(said[0]!, says);
    assert.deepEqual([JSON.stringify(state), steps()], [was, 0]);
  }
  const ctx = studio(), shelves = piece(ctx, 'bookcase'), chest = piece(ctx, 'chest');
  assert.equal(shelves.design.setDrawerRunner(OWN), false);
  assert.deepEqual(shelves.said, ['This piece has no drawers.']);
  assert.equal(chest.design.setDrawerRunner('no-such'), false);
  assert.deepEqual(chest.said, ['That drawer runner is not offered.']);
});

test('several pieces take the runner in one step; one that cannot stays as it was', () => {
  const ctx = studio(r => { r.own[0]!['lengths'] = (r.own[0]!['lengths'] as { lengthMm: number }[]).filter(l => l.lengthMm >= 410); });
  const { scene, scenes } = piece(ctx, 'chest'), shallow = scenes.addCabinet(false, 'regular', undefined, { ...presetChoice(ctx, 'chest'), d: 40 })!, shelves = scenes.addCabinet(false, 'regular', undefined, presetChoice(ctx, 'bookcase'))!;
  const before = JSON.stringify([shallow.state, shelves.state]);
  assert.equal(scenes.paintWith(scene.wardrobes.map(w => w.id), p => p.setDrawerRunner(OWN)), 1);
  assert.equal(runnerProduct(ctx, scene.wardrobes[0]!.state).key, OWN);
  assert.equal(JSON.stringify([shallow.state, shelves.state]), before);
});

test('Fronts shows a row of runners only for a piece with drawers and more than one to choose from', () => {
  const shown = (ctx: StudioContext, state: EditorState) => {
    const row = createDrawerRunnerRow({ studioCtx: ctx }).runnersShown(state);
    return row && [row.runners.map(r => r.key), row.chosen];
  };
  assert.deepEqual(shown(studio(), piece(studio(), 'chest').state), [['bottom-mount', OWN], 'bottom-mount']);
  assert.equal(shown(studio(), piece(studio(), 'bookcase').state), undefined, 'no drawers');
  assert.equal(shown(single(), piece(single(), 'chest').state), undefined, 'one runner offered');
  assert.deepEqual(shown(PLATFORM_STUDIO, piece(PLATFORM_STUDIO, 'chest').state), [['bottom-mount', 'hidden-mount', 'hidden-mount-60'], 'bottom-mount']);
  // A piece on the app's runner in a studio that offers only its own keeps it, shown first and chosen.
  const only = studio(r => { r.allow = []; r.declined = ['bottom-mount', 'hidden-mount', 'hidden-mount-60']; (r as unknown as { defaults: unknown }).defaults = { pieces: { wardrobe: OWN, kitchen: OWN } }; });
  assert.deepEqual(shown(only, piece(studio(), 'chest').state), [['bottom-mount', OWN], 'bottom-mount']);
  assert.equal(shown(only, piece(only, 'chest').state), undefined);
});

test('an agent puts a piece on a runner, reads it back, and is told which cannot carry it and where there is no choice', async () => {
  const ctx = studio(), build = (on: StudioContext, piece: string, steps: object[] = []) =>
    buildFromSpec(createDesignSpecCodec({ studioCtx: on }).parseDesignSpec({ specVersion: 1, storage: [{ piece, steps }] }), 'p', { offer: createSpecOffer(on) });
  const runnerOf = (on: StudioContext, piece: string, steps?: object[]) => {
    const made = build(on, piece, steps);
    assert.ok(made.ok, JSON.stringify(!made.ok && made.problems));
    return createPieceDescriber({ studioCtx: on }).describeDress(createEditorMapper({ studioCtx: on }).projectToScene(made.project)!.wardrobes[0]!.state, true).drawerRunner;
  };
  const boxes = { wallsMm: [19], board: own('oak-19'), built: 'knock-down' };
  assert.deepEqual(runnerOf(ctx, 'chest'), { id: 'bottom-mount', softClose: false, loadKg: 25, ...boxes });
  assert.deepEqual(runnerOf(ctx, 'chest', [{ do: 'drawer-runner', runner: OWN }]), { id: OWN, softClose: true, loadKg: 30, ...boxes });
  assert.deepEqual(runnerOf(ctx, 'chest', [{ do: 'drawer-runner', runner: 'bottom-mount' }])?.id, 'bottom-mount', 'the one it has is no refusal');
  assert.equal(runnerOf(ctx, 'bookcase'), null);

  const thick = studio(r => Object.assign(r.own[0]!, { boardMinMm: 21, boardMaxMm: 25 })), refused = build(thick, 'chest', [{ do: 'drawer-runner', runner: OWN }]);
  assert.ok(!refused.ok && /cabinet sides are 19 mm thick/.test(refused.problems[0]!.message), JSON.stringify(refused));

  const offered = (on: StudioContext, id: string) => partActions(piece(on, id).scene, { piece: 1 }, createSpecOffer(on));
  const field = (on: StudioContext) => (offered(on, 'chest').actions.find(a => a.do === 'drawer-runner')!.fields as Readonly<Record<string, Readonly<Record<string, unknown>>>>)['runner']!;
  assert.deepEqual(field(ctx)['values'], ['bottom-mount', OWN]);
  assert.deepEqual(field(thick)['values'], ['bottom-mount']);
  assert.match((field(thick)['notNow'] as Record<string, string>)[OWN]!, /cabinet sides are 19 mm thick/);
  for (const [on, id] of [[ctx, 'bookcase'], [single(), 'chest']] as const) assert.ok(offered(on, id).notNow.some(n => n.do === 'drawer-runner'), id);

  const listed = await agentCatalog(catalogFromSource(profileOf()), { topic: 'hardware', type: 'drawer-runners' }) as { items: readonly Record<string, unknown>[] };
  assert.deepEqual(listed.items.map(i => [i['id'], i['softClose'] ?? false, i['loadKg']]), [['bottom-mount', false, 25], [OWN, true, 30]]);
});
