import assert from 'node:assert/strict';
import test from 'node:test';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createHeightFit, heightRefusal } from '../../src/layout/application/commands/height-fit';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { type EditorCabinet, type EditorScene, startingScene } from '../../src/editing/application/projects/editor-scene';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createSpecOffer } from '../../src/spec/application/spec-offer';
import { kitchenInside } from '../../src/furniture/domain/kitchen/kitchen-fill';
import { kitchenUnit } from '../../src/design/domain/kitchen/kitchen-units';
import { worktopThickness } from '../../src/catalogue/domain/materials/configured-materials';
import { make } from './buildability-cases';
import { verifyPiece } from '../../src/build/domain/make-verify';

/** What stands in the project already, taken to another height (layout/application/commands/height-fit.ts). */
const { heightStep, fitHeight } = createHeightFit({ studioCtx: PLATFORM_STUDIO });
const offer = createSpecOffer(PLATFORM_STUDIO), { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const editor = (scene: EditorScene = startingScene()) => ({ scene, commands: createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO }) });
const top = ({ y, state }: EditorCabinet) => Math.round((y + state.h + (kitchenUnit(state.unit).heightFor ? worktopThickness(PLATFORM_STUDIO, state) : 0)) * 10) / 10;
const kitchen = (set: string) => {
  const built = buildFromSpec({ specVersion: 1, sets: [{ set }] }, 'home', { offer });
  assert.ok(built.ok);
  return editor(projectToScene(built.project)!);
};
const under = (scene: EditorScene) => scene.wardrobes.filter(({ state }) => state.product === 'kitchen' && kitchenUnit(state.unit).heightFor);
const fitted = (scene: EditorScene, piece: EditorCabinet, to: number) => {
  const step = heightStep(scene, piece.id, to), fit = step && fitHeight(scene, step);
  assert.ok(fit?.ok, JSON.stringify(fit));
  return { step: step!, scene: fit.scene };
};

test('a kitchen already there takes another worktop height as one: its cabinets filled, the sink, the hob and what hangs moved with it', () => {
  for (const worktop of [91, 103]) {
    const { scene } = kitchen('kitchen-l'), first = under(scene)[0]!;
    assert.equal(heightStep(scene, first.id, 90), null, 'nothing to do at the height it has');
    const was = structuredClone(scene), { step, scene: now } = fitted(scene, first, worktop);
    assert.deepEqual([step.what, step.from, step.to], ['worktop', 90, worktop]);
    assert.deepEqual(scene, was, 'worked out on a copy');
    assert.deepEqual([...new Set(under(now).map(top))], [worktop]);
    now.wardrobes.forEach((piece, k) => {
      const before = was.wardrobes[k]!, { state } = piece;
      if (kitchenUnit(state.unit).heightFor) {
        assert.deepEqual(state.secs.map(items => items.map(it => it.k)), before.state.secs.map(items => items.map(it => it.k)), piece.name);
        if (state.secs[0]!.length) assert.ok(Math.abs(state.secs[0]!.reduce((sum, it) => sum + it.h, 0) - kitchenInside(state.h, state.unit as never)) < .06, piece.name + ' is filled');
      } else assert.deepEqual([state.h, Math.round((piece.y - before.y) * 10) / 10], [before.state.h, before.y ? worktop - 90 : 0], piece.name);
    });
  }
});

test('a cabinet made higher for a bar stays', () => {
  const { scene, commands } = editor();
  const base = commands.addKitchenUnit('base', { beside: false })!;
  commands.addKitchenUnit('drawers');
  const bar = commands.addKitchenUnit('base', { beside: false })!;
  bar.x = 300;
  bar.state.h = 100;
  const { step, scene: now } = fitted(scene, base, 91);
  assert.equal(step.pieces.length, 2);
  assert.equal(now.wardrobes.find(piece => piece.id === bar.id)!.state.h, 100);
});

test('an appliance that cannot go that low or high is named with the heights it can, and nothing changes', () => {
  const { scene, commands } = editor();
  const base = commands.addKitchenUnit('base', { beside: false })!, washer = commands.addKitchenUnit('dishwasher')!;
  const fit = fitHeight(scene, { ...heightStep(scene, base.id, 91)!, to: 80 });
  assert.deepEqual(fit, { ok: false, piece: washer.name, range: [86, 104] });
  assert.match(heightRefusal(fit as never, 'worktop'), new RegExp(washer.name + ' needs the worktop at 86 cm to 104 cm'));
});

test('a desk and a bench already there take another height, each on its own', () => {
  const { scene, commands } = editor();
  const add = (preset: string) => commands.addCabinet(false, 'regular', undefined, { preset })!;
  const desk = add('desk'), bench = add('storage-bench'), seat = add('window-seat'), chest = add('chest');
  const lower = fitted(scene, desk, 71), { step, scene: now } = fitted(lower.scene, bench, 43);
  assert.deepEqual([lower.step, step].map(({ what, from, to, pieces }) => [what, from, to, pieces]), [['desk', 75, 71, [desk.id]], ['seat', 45, 43, [bench.id]]]);
  const height = (id: number) => now.wardrobes.find(piece => piece.id === id)!.state.h;
  assert.deepEqual([desk, bench, seat, chest].map(piece => height(piece.id)), [71, 43, seat.state.h, chest.state.h]);
  for (const { name, state } of now.wardrobes) assert.deepEqual(verifyPiece(PLATFORM_STUDIO, make(state as never)!), [], name);
});

test('a loose board stays where the person put it', () => {
  const { scene, commands } = editor();
  const base = commands.addKitchenUnit('base', { beside: false })!;
  base.state.dividers.push({ i: 0, orientation: 'horizontal', x: 0, y: 30, w: 56, h: 1.8 } as never);
  const now = fitted(scene, base, 103).scene.wardrobes[0]!;
  assert.equal(now.state.h, 99);
  assert.deepEqual(now.state.dividers, base.state.dividers);
});

test('under a low ceiling the wall cabinets rise together as far as it lets them', () => {
  const { scene, commands } = editor();
  const base = commands.addKitchenUnit('base', { beside: false })!;
  commands.addKitchenUnit('upper');
  scene.studio = { ...scene.studio!, walls: scene.studio!.walls.map(wall => ({ ...wall, height: 220 })) };
  const now = fitted(scene, base, 110).scene, upper = now.wardrobes.find(({ state }) => state.unit === 'upper')!;
  assert.deepEqual([top(now.wardrobes[0]!), upper.y + upper.state.h], [110, 220]);
});
