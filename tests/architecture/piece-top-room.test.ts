/**
 * A top that stands out past its piece's sides, in the room (furniture/domain/wardrobe/top-solids.ts): nothing is stood into its
 * ends, what lines up with the piece or fills the gap beside it stops at them, and it is set only where they have room.
 * And the command that sets a top, with the rows it offers and the step an agent sets it with.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO as S } from '../helpers/platform-catalog';
import { createAlignTargets } from '../../src/layout/application/commands/align-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createTopChanges } from '../../src/furniture/application/commands/top-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { type EditorCabinet, type EditorScene, startingScene } from '../../src/editing/application/projects/editor-scene';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { presetChoice } from '../../src/furniture/domain/piece-presets';
import { overallSize } from '../../src/furniture/domain/drawings/overall-size';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { topEditOf } from '../../src/furniture/presentation/top-fields';
import { PLATFORM_OFFER } from './platform-offer';

/** Two sideboards on the wall of a wide room, `apart` between their sides; the first is chosen. */
function pair(apart: number, ctx = S) {
  const scene = startingScene() as EditorScene, said: string[] = [];
  let steps = 0;
  scene.wardrobes = []; scene.studio = rectangleStudio(900, 500);
  const commands = createSceneCommands(() => scene, { studioCtx: ctx, report: m => { said.push(m); }, checkpoint: () => { steps++; } });
  const one = commands.addCabinet(false, undefined, undefined, { ...presetChoice(ctx, 'sideboard'), placementWall: 'w1' })!;
  const two = structuredClone(one) as EditorCabinet;
  two.id = 90; two.name = 'Beside'; two.x = one.x + one.state.w + apart;
  scene.wardrobes = [one, two]; scene.activeWardrobe = one.id;
  steps = 0;
  return { scene, commands, one, two, said, steps: () => steps };
}
const near = (a: number, b: number, what: string, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, `${what}: ${a} is not ${b}`);

test('a top is set and taken back in one undo step each, and the piece is then as it was', () => {
  const { commands, one, steps, said } = pair(50), before = JSON.stringify(one.state);
  assert.equal(commands.setTop({ thicknessMm: 25, frontMm: 10, sideMm: 10, edge: 'rounded' }), true, said.join());
  assert.equal(steps(), 1);
  assert.equal(one.state.construction?.topThicknessMm, 25);
  assert.equal(commands.setTop({ thicknessMm: 25 }), false, 'set as it already is, nothing changes');
  assert.equal(steps(), 1);
  assert.equal(commands.setTop({ thicknessMm: null, frontMm: null, sideMm: 0, edge: 'square' }), true);
  assert.equal(JSON.stringify(one.state), before);
});

test('a top stands out past the sides only where its ends have room, and nothing is then stood in them', () => {
  const { commands, scene, one, two, said, steps } = pair(1.5);
  assert.equal(commands.setTop({ sideMm: 20 }), false);
  assert.match(said.at(-1)!, /run into/, 'refused, saying it would run into something');
  assert.equal(steps(), 0);
  assert.equal(one.state.construction?.topSideReachMm, undefined);
  assert.equal(commands.setTop({ sideMm: 10 }), true, 'one of 10 mm has room');
  scene.activeWardrobe = two.id;
  assert.equal(commands.setTop({ sideMm: 10 }), false, 'two ends do not meet in 15 mm');
  assert.equal(commands.setCabinetSize('w', two.state.w + 4, false), false, 'nor is the neighbour made wider into the end');
});

test('why a top was refused is said where it is read at every screen size, over an open Size panel too', () => {
  const scene = startingScene() as EditorScene, said: string[] = [], refused: string[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: S, report: m => { said.push(m); }, announce: m => { refused.push(m); } });
  commands.addCabinet(false, undefined, undefined, presetChoice(S, 'sideboard'));
  said.length = 0;
  assert.equal(commands.setTop({ thicknessMm: 38 }), true);
  assert.equal(commands.setTop({ edge: 'slanted' }), false);
  assert.match(refused.join(), /^Slanted edge: needs a top that stands out/);
  assert.deepEqual(said, [], 'not as a passing message');
});

test('two pieces side by side keep their ends flush, and against a wall too', () => {
  const { commands, scene, one, said } = pair(0);
  assert.equal(commands.setTop({ sideMm: 10 }), false);
  assert.match(said.at(-1)!, /run into/);
  scene.wardrobes = [one];
  one.x = -450 + one.state.w / 2;
  assert.equal(commands.setTop({ sideMm: 10 }), false, 'its side is against the side wall');
  assert.equal(commands.setTop({ thicknessMm: 25, frontMm: 10 }), true, 'thicker and past the fronts it still can be');
});

test('gaps, sizes that line up, filling and a copy beside all go by the top\'s ends', () => {
  const { commands, scene, one, two } = pair(50), { measureAround, sizeTargets } = createAlignTargets({ studioCtx: S });
  commands.setTop({ sideMm: 20 });
  const right = measureAround(scene, one, ['right']).gaps.find(g => g.side === 'right')!;
  near(right.distance, 48, 'from the end of the top to the neighbour');
  one.x = 0; two.x = 0 + one.state.w + 2 + 10; scene.wardrobes.push({ ...structuredClone(two), id: 91, name: 'Other side', x: -two.x });
  const full = sizeTargets(scene, one, 'w').at(-1)!;
  near(full.v, one.state.w + 20, 'as wide as leaves room for both ends');
  assert.equal(commands.fillSpace(), true);
  near(one.state.w, full.v, 'filled to its ends');
  scene.studio = undefined; scene.wardrobes = [one];
  const copy = commands.addCabinet(true)!;
  near(Math.abs(copy.x - one.x), one.state.w + 4 + 15, 'a copy stands clear of both ends');
});

test('a studio\'s limits decide what a top may be: its values are the choices, and any other is refused', () => {
  const ctx = studioContext(platformCatalog());
  const limits = { ...ctx.limits,
    limitFor: ((s, key, design) => key === 'topThickness' ? { kind: 'list', values: [30] } : ctx.limits.limitFor(s, key, design)) as typeof ctx.limits.limitFor,
    refusal: ((s, key, design, value) => key === 'topThickness' && value !== 30 ? { message: 'Only 30 mm here.' } : ctx.limits.refusal(s, key, design, value)) as typeof ctx.limits.refusal };
  const { commands, one, said } = pair(50, { ...ctx, limits } as typeof ctx);
  assert.deepEqual(createTopChanges({ studioCtx: { ...ctx, limits } as typeof ctx }).topOffer(one.state as EditorDesign).thickness.map(o => o.key), ['18', '30']);
  assert.equal(commands.setTop({ thicknessMm: 25 }), false);
  assert.equal(said.at(-1), 'Only 30 mm here.');
  assert.equal(commands.setTop({ thicknessMm: 30 }), true);
});

test('the rows offer what the piece can have: the edge once the top is its own, a blocked choice with its reason', () => {
  const { topOffer } = createTopChanges({ studioCtx: S }), { commands, one } = pair(50), design = one.state as EditorDesign, keys = (row: keyof ReturnType<typeof topOffer>) => topOffer(design)[row].map(o => o.key);
  assert.deepEqual(keys('thickness'), ['18', '25', '38']);
  assert.deepEqual(keys('front'), ['flush', '10', '20']);
  assert.deepEqual(keys('side'), ['0', '10', '20']);
  assert.deepEqual(keys('edge'), [], 'the top is the carcass\'s own board, its edge behind the fronts');
  commands.setTop({ thicknessMm: 25 });
  const edge = (key: string) => topOffer(design).edge.find(o => o.key === key)!;
  assert.ok(edge('rounded').blocked, 'covered by the fronts');
  commands.setTop({ frontMm: 0 });
  assert.equal(edge('rounded').blocked, undefined);
  assert.ok(edge('slanted').blocked, 'nothing stands out to cut away under');
  commands.setTop({ frontMm: 20 });
  assert.equal(edge('slanted').blocked, undefined);
  const sloped = { ...design, shape: { version: 1, template: 'slope', profile: { preset: 'level' }, top: [{ x: 0, y: design.h }, { x: design.w, y: design.h - 20 }], split: 'auto' } } as never;
  assert.deepEqual(Object.values(topOffer(sloped)).flat(), [], 'a sloped top is its shape\'s');
});

test('a press on a row asks for that row\'s change alone, "as the carcass has it" giving it back', () => {
  const press = (name: string, value: string) => topEditOf({ getAttribute: (k: string) => k === name ? value : null } as HTMLElement);
  assert.deepEqual(press('data-top-thickness', '38'), { thicknessMm: 38 });
  assert.deepEqual(press('data-top-thickness', 'none'), { thicknessMm: null });
  assert.deepEqual(press('data-top-front', '0'), { frontMm: 0 }, 'level with the fronts is a reach of its own');
  assert.deepEqual(press('data-top-front', 'none'), { frontMm: null });
  assert.deepEqual(press('data-top-side', '10'), { sideMm: 10 });
  assert.deepEqual(press('data-top-edge', 'slanted'), { edge: 'slanted' });
  assert.equal(press('data-stand', 'wall'), null);
});

test('an agent sets a top as a person does and reads it back', () => {
  const { parseDesignSpec } = createDesignSpecCodec({ studioCtx: S });
  const build = (top: object) => buildFromSpec(parseDesignSpec({ specVersion: 1, storage: [{ piece: 'sideboard', steps: [{ do: 'top', ...top }] }] }), 'p', { offer: PLATFORM_OFFER });
  const done = build({ thickness: 38, front: 20, sides: 20, edge: 'slanted' });
  assert.ok(done.ok, JSON.stringify(done));
  const piece = done.report.wardrobes[0]!, design = createEditorMapper({ studioCtx: S }).projectToScene(done.project)!.wardrobes[0]!.state as EditorDesign;
  assert.deepEqual(piece.topBoard, { thicknessMm: 38, pastFrontsMm: 20, pastSidesMm: 20, edge: 'slanted',
    overallWidth: Math.round(overallSize(S, design).w * 10) / 10, overallDepth: Math.round(overallSize(S, design).d * 10) / 10 });
  assert.equal(piece.width, design.w, 'its own width is its carcass\'s');
  near(overallSize(S, design).w, design.w + 4, 'overall');
  const plain = build({ front: 'flush' });
  assert.ok(plain.ok && !('topBoard' in plain.report.wardrobes[0]!), 'a piece whose top is its carcass\'s says nothing of it');
  const refused = build({ edge: 'slanted' });
  assert.ok(!refused.ok, 'nothing stands out to cut away under');
  assert.match(refused.problems[0]!.path, /steps\[0\]/);
  assert.match(refused.problems[0]!.message, /stands out/, 'with the editor\'s reason');
});
