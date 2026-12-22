import assert from 'node:assert/strict';
import test from 'node:test';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createHeightFit, heightRefusal } from '../../src/application/commands/height-fit';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorCabinet, EditorScene } from '../../src/application/projects/editor-scene';
import { createHeightOffer } from '../../src/presentation/editor/height-offer';
import { buildFromSpec, createSpecOffer } from '../../src/application/spec/build-from-spec';
import { kitchenInside } from '../../src/domain/kitchen/kitchen-fill';
import { kitchenUnit } from '../../src/domain/kitchen/kitchen-units';
import { worktopThickness } from '../../src/domain/materials/configured-materials';
import { make } from './buildability-cases';
import { verifyPiece } from '../../src/domain/make/make-verify';

/** What stands in the project already, made as high as suits the person (application/commands/height-fit.ts). */
const { heightSteps, fitHeight } = createHeightFit({ studioCtx: PLATFORM_STUDIO });
const offer = createSpecOffer(PLATFORM_STUDIO), { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const editor = (scene: EditorScene = startingScene()) => ({ scene, commands: createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO }) });
const top = ({ y, state }: EditorCabinet) => Math.round((y + state.h + (kitchenUnit(state.unit).heightFor ? worktopThickness(PLATFORM_STUDIO, state) : 0)) * 10) / 10;
const kitchen = (set: string) => {
  const built = buildFromSpec({ specVersion: 1, sets: [{ set }] }, 'home', { offer });
  assert.ok(built.ok);
  return editor(projectToScene(built.project)!);
};
const under = (scene: EditorScene) => scene.wardrobes.filter(({ state }) => state.product === 'kitchen' && kitchenUnit(state.unit).heightFor);
const fitted = (scene: EditorScene) => heightSteps(scene).reduce((now, step) => {
  const fit = fitHeight(now, step);
  assert.ok(fit.ok, JSON.stringify(!fit.ok && fit));
  return fit.scene;
}, scene);

test('a kitchen already there takes the person\'s height as one: its cabinets filled, the sink, the hob and what hangs moved with it', () => {
  for (const [person, worktop] of [[160, 91], [180, 103]] as const) {
    const { scene, commands } = kitchen('kitchen-l');
    assert.deepEqual(heightSteps(scene), [], 'nothing is offered while nobody\'s height is known');
    commands.setPersonHeight(person);
    const [step, ...more] = heightSteps(scene);
    assert.deepEqual([step?.what, step?.from, step?.to, more.length], ['worktop', 90, worktop, 0]);
    const was = structuredClone(scene), now = fitted(scene);
    assert.deepEqual(scene, was, 'worked out on a copy');
    assert.deepEqual([...new Set(under(now).map(top))], [worktop]);
    now.wardrobes.forEach((piece, k) => {
      const before = was.wardrobes[k]!, { state } = piece;
      if (kitchenUnit(state.unit).heightFor) {
        assert.deepEqual(state.secs.map(items => items.map(it => it.k)), before.state.secs.map(items => items.map(it => it.k)), piece.name);
        if (state.secs[0]!.length) assert.ok(Math.abs(state.secs[0]!.reduce((sum, it) => sum + it.h, 0) - kitchenInside(state.h, state.unit as never)) < .06, piece.name + ' is filled');
      } else assert.deepEqual([state.h, Math.round((piece.y - before.y) * 10) / 10], [before.state.h, before.y ? worktop - 90 : 0], piece.name);
    });
    assert.deepEqual(heightSteps(now), [], 'nothing is left to do');
  }
});

test('a cabinet made higher for a bar stays', () => {
  const { scene, commands } = editor();
  commands.addKitchenUnit('base', { beside: false }); commands.addKitchenUnit('drawers');
  const bar = commands.addKitchenUnit('bar-counter', { beside: false })!;
  bar.x = 300;
  commands.setPersonHeight(160);
  const [step] = heightSteps(scene);
  assert.equal(step?.pieces.length, 2);
  assert.equal(fitted(scene).wardrobes.find(piece => piece.id === bar.id)!.state.h, 100);
});

test('beside an appliance the kitchen is brought as near to the person as that goes, never refused', () => {
  const { scene, commands } = editor();
  commands.addKitchenUnit('base', { beside: false });
  const washer = commands.addKitchenUnit('dishwasher')!;
  for (const [person, suits, to] of [[150, 85, 86], [200, 116, 104]] as const) {
    commands.setPersonHeight(person);
    const [step] = heightSteps(scene);
    assert.deepEqual([step?.from, step?.to, step?.suits], [90, to, suits]);
    const now = fitted(scene);
    assert.deepEqual([...new Set(under(now).map(top))], [to]);
    assert.deepEqual(heightSteps(now), [], 'as near as it goes: nothing is left to offer');
  }
  const asked = { ...heightSteps(scene)[0]!, to: 108 }, fit = fitHeight(scene, asked);
  assert.deepEqual(fit, { ok: false, piece: washer.name, range: [86, 104] }, 'a height asked for by name is still said to be too much');
  assert.match(heightRefusal(fit as never, 'worktop'), new RegExp(washer.name + ' needs the worktop at 86 cm to 104 cm'));
});

test('a desk between a shelf over it and the floor goes as high as there is room for', () => {
  const { scene, commands } = editor(), desk = commands.addCabinet(false, 'regular', undefined, { preset: 'desk' })!;
  scene.wardrobes.push({ ...structuredClone(desk), id: desk.id + 1, y: 80 });
  scene.wardrobes[1]!.state.h = 40;
  commands.setPersonHeight(200);
  const [step] = heightSteps(scene).filter(({ pieces }) => pieces.includes(desk.id));
  assert.deepEqual([step?.suits, step?.to], [88, 80]);
  assert.ok(fitHeight(scene, step!).ok);
});

test('a desk, a bench and a window seat already there take the person\'s heights, each kind in one step', () => {
  const { scene, commands } = editor();
  const add = (preset: string) => commands.addCabinet(false, 'regular', undefined, { preset })!;
  const desk = add('desk'), bench = add('storage-bench'), seat = add('window-seat'), chest = add('chest');
  commands.setPersonHeight(160);
  assert.deepEqual(heightSteps(scene).map(({ what, from, to, pieces }) => [what, from, to, pieces]), [['desk', 75, 71, [desk.id]], ['seat', 45, 43, [bench.id, seat.id]]]);
  const now = fitted(scene), height = (id: number) => now.wardrobes.find(piece => piece.id === id)!.state.h;
  assert.deepEqual([desk, bench, seat, chest].map(piece => height(piece.id)), [71, 43, 43, chest.state.h]);
  for (const { name, state } of now.wardrobes) assert.deepEqual(verifyPiece(PLATFORM_STUDIO, make(state as never)!), [], name);
});

test('a loose board stays where the person put it', () => {
  const { scene, commands } = editor();
  const base = commands.addKitchenUnit('base', { beside: false })!;
  base.state.dividers.push({ i: 0, orientation: 'horizontal', x: 0, y: 30, w: 56, h: 1.8 } as never);
  commands.setPersonHeight(180);
  const now = fitted(scene).wardrobes[0]!;
  assert.equal(now.state.h, 99);
  assert.deepEqual(now.state.dividers, base.state.dividers);
});

test('under a low ceiling the wall cabinets rise together as far as it lets them', () => {
  const { scene, commands } = editor();
  commands.addKitchenUnit('base', { beside: false }); commands.addKitchenUnit('upper');
  scene.studio = { ...scene.studio!, walls: scene.studio!.walls.map(wall => ({ ...wall, height: 220 })) };
  commands.setPersonHeight(190);
  const now = fitted(scene), upper = now.wardrobes.find(({ state }) => state.unit === 'upper')!;
  assert.deepEqual([top(now.wardrobes[0]!), upper.y + upper.state.h], [110, 220]);
});

/** The offer over the toolbar, with the editor's model and history stood in for. */
function offering() {
  const { scene, commands } = kitchen('kitchen-l'), undo: string[] = [], said: string[] = [];
  const model = { scene, snapshot: () => JSON.stringify(model.scene), restore: (raw: string) => { model.scene = JSON.parse(raw) as EditorScene; } };
  const offer = createHeightOffer({ model, studioCtx: PLATFORM_STUDIO, history: { checkpoint: raw => undo.push(raw) },
    inspector: { update() { /* nothing is drawn here */ }, histUI() { /* nor here */ } }, shell: { toast: message => said.push(message) } });
  return { model, commands, offer, undo, said };
}

test('setting the height offers the kitchen there at the worktop that suits, taken in one tap and one undo step', () => {
  const { model, commands, offer, undo, said } = offering();
  assert.deepEqual(offer.offers(), []);
  commands.setPersonHeight(160);
  assert.deepEqual(offer.offers(), [], 'a design opened with a height in it is offered nothing');
  offer.heightSet();
  const [first, ...more] = offer.offers();
  assert.deepEqual([first!.action, more.length], ['Set the worktop to 91 cm', 0]);
  const before = model.snapshot();
  first!.run!();
  assert.deepEqual([...new Set(under(model.scene).map(top))], [91]);
  assert.deepEqual(undo, [before]);
  assert.deepEqual(offer.offers(), []);
  model.restore(undo[0]!);
  delete model.scene.personHeight;
  assert.deepEqual(offer.offers(), [], 'the height undone, nothing is offered for it');
  assert.equal(said.length, 1);
});

test('where the kitchen cannot go all the way, the offer says so and still does it in one tap', () => {
  const { model, commands, offer, undo, said } = offering();
  commands.setPersonHeight(150);
  offer.heightSet();
  const [first] = offer.offers(), before = model.snapshot();
  assert.deepEqual([first!.text, first!.action], ['Now at 90 cm. Nearest to your height:', 'Set the worktop to 88 cm']);
  first!.run!();
  assert.deepEqual([...new Set(under(model.scene).map(top))], [88]);
  assert.deepEqual([said, undo, offer.offers()], [['Set to 88 cm.'], [before], []]);
});
