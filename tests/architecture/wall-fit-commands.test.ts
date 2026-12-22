// Fit between walls and Up to the ceiling in the editor (application/commands/fill-commands.ts): the carcass, its filler
// strips and its doors in one tap and one undo step, by the rule of domain/wardrobe/wall-fit.ts.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { EditorCabinet, EditorState } from '../../src/application/projects/editor-scene';
import { assemblyPlan } from '../../src/domain/make/assembly-plan';
import { makePiece } from '../../src/domain/make/make-parts';
import { drawPlan } from '../../src/domain/studio/studio-draw';
import { doorsEqual } from '../../src/domain/wardrobe/equal-doors';
import { alone } from './rule-fixtures';
import { createNextSteps } from '../../src/presentation/editor/next-steps';
import { editor, room, settled, wardrobe } from '../helpers/piece-in-room';

const S = PLATFORM_STUDIO;
/** A piece as it is saved. */
const saved = (e: ReturnType<typeof editor>) => JSON.parse(JSON.stringify(e.piece())) as unknown;
const beside = (e: ReturnType<typeof editor>, x: number, w: number, over: Partial<EditorCabinet> = {}, state: Partial<EditorState> = {}) => {
  e.model.scene.wardrobes.push({ id: 2, name: 'Wardrobe 2', x, y: 0, z: 30, angle: 0, state: wardrobe({ w, n: 1, ...state }), ...over });
  e.model.scene.nextWardrobeId = 3;
};

test('fit between walls · one tap: the carcass slides in, a strip at each wall, the doors equal; one undo step takes it all back', async () => {
  for (const [w, x] of [[180, 0], [214, 2], [220, 0]] as const) {
    const e = editor(wardrobe({ w, wt: [1, 2, 1, 1, 1, 1] }), room(220), x), was = saved(e);
    assert.deepEqual(e.commands.fillOffer(), { between: 'walls', space: 220 });
    assert.ok(e.commands.fillSpace(), e.said.join());
    await settled();
    assert.deepEqual([e.strips(), e.edges(), doorsEqual(S, e.piece().state)], [{ left: 5, right: 5 }, [-105, 105], true]);
    assert.deepEqual([e.commands.fillOffer(), e.refused, e.gone], [null, [], []]);
    e.sceneHistory.undo();
    assert.deepEqual(saved(e), was);
    assert.equal(e.model.scene.wardrobes.length, 1);
  }
});

test('fit between walls · a strip only where there is a wall: beside a neighbour the carcass goes up to it', async () => {
  const e = editor(wardrobe({ w: 90, n: 1 }), room(320), -100);
  beside(e, 100, 120);
  assert.deepEqual(e.commands.fillOffer(), { between: 'wall', space: 200 });
  assert.ok(e.commands.fillSpace(), e.said.join());
  await settled();
  assert.deepEqual([e.strips(), e.edges()], [{ left: 5 }, [-155, 40]]);
});

test('fit between walls · a strip the person gave a width stays as it is', async () => {
  const e = editor(wardrobe({ w: 200, wallStrips: { left: 8 } }), room(220), -2);
  assert.ok(e.commands.fillSpace(), e.said.join());
  await settled();
  assert.deepEqual([e.strips(), e.edges()], [{ left: 8, right: 5 }, [-102, 105]]);
});

test('fit between walls · the widest piece in a longer space stands in the middle without strips, and a second is spoken of', async () => {
  const e = editor(wardrobe({ w: 300 }), room(700), -40);
  assert.deepEqual(e.commands.fillOffer(), { between: 'pieces', space: 300 });
  assert.ok(e.commands.fillSpace(), e.said.join());
  await settled();
  assert.deepEqual([e.strips(), e.edges(), e.commands.fillOffer()], [undefined, [-300, 300], null]);
  assert.match(e.said.at(-1)!, /second one/);
});

test('fit between walls · refused whole where the inside does not fit, or the space is too narrow', async () => {
  // A drawer unit at the narrowest its drawer allows, in a space just as wide.
  const least = editor(wardrobe({ w: 60, n: 1, secs: [[{ k: 'drawer', h: 22 }], [], [], [], [], []] }), room(300));
  while (least.commands.setCabinetSize('w', least.piece().state.w - 1)) { /* to its narrowest */ }
  const e = editor(least.piece().state, room(least.piece().state.w + 2)), was = saved(e);
  assert.equal(e.commands.fillSpace(), false);
  await settled();
  assert.deepEqual(saved(e), was);
  assert.match(e.said.at(-1)!, /what is inside/);
  const slot = editor(wardrobe({ w: 28, n: 1 }), room(28));
  assert.equal(slot.commands.fillOffer(), null);
  assert.equal(slot.commands.fillSpace(), false);
  assert.match(slot.said.at(-1)!, /too narrow/);
});

test('fit between walls · a piece on the wall takes no strip: it keeps a hand’s play off both, so it goes in', async () => {
  const e = editor(wardrobe({ w: 120, h: 40, n: 2, stands: 'wall' } as Partial<EditorState>), room(120));
  e.piece().y = 150;
  assert.ok(e.commands.fillSpace(), e.said.join());
  await settled();
  assert.deepEqual([e.strips(), e.edges(), e.commands.fillOffer()], [undefined, [-59.5, 59.5], null]);
});

test('fit between walls · a wall that is not square: the strip closes the gap at the front, the carcass clears the wall behind', async () => {
  // The left wall leans in towards the back by about 4 cm over the piece's depth.
  const plan = drawPlan(S, [{ x: -115, z: -5 }, { x: 115, z: -5 }, { x: 115, z: 395 }, { x: -141, z: 395 }], [], { thickness: 10, height: 240 }, () => null);
  const e = editor(wardrobe({ w: 180 }), plan.studio);
  assert.ok(e.commands.fillSpace(), e.said.join());
  await settled();
  const [left, right] = e.edges();
  assert.deepEqual(e.strips(), { left: 5, right: 5 });
  assert.ok(left! > -110 && left! < -105 && Math.abs(right! - 105) < .1, String([left, right]));
});

test('up to the ceiling · as high as it can still be stood up, and a strip for the rest', async () => {
  const e = editor(wardrobe({ h: 220 }), room(300, 250)), was = saved(e);
  assert.deepEqual(e.commands.ceilingOffer(), { height: 241.6, strip: 8.4, stands: false });
  assert.ok(e.commands.fillHeight(), e.said.join());
  await settled();
  assert.deepEqual([e.piece().state.h, e.strips(), e.commands.ceilingOffer(), e.refused], [241.6, { top: 8.4 }, null, []]);
  // Make's plan builds it lying down and stands it up under that ceiling.
  assert.equal(assemblyPlan(makePiece(S, alone(e.piece().state), 1)!, { ceiling: 250 }).method.posture, 'lying');
  e.sceneHistory.undo();
  assert.deepEqual(saved(e), was);
});

test('up to the ceiling · a piece as high as the room gives way to its strip, and a strip the person set stays', async () => {
  const full = editor(wardrobe({ h: 249.5 }), room(300, 250));
  assert.ok(full.commands.fillHeight(), full.said.join());
  await settled();
  assert.deepEqual([full.piece().state.h, full.strips()], [241.6, { top: 8.4 }]);
  const own = editor(wardrobe({ h: 238, wallStrips: { top: 12 } }), room(300, 250));
  assert.equal(own.commands.ceilingOffer(), null);
});

test('up to the ceiling · nothing offered on the wall, under another piece or to a low one; under a sloped or a very high ceiling it is said why not', () => {
  const hung = editor(wardrobe({ w: 120, h: 40, n: 2, stands: 'wall' } as Partial<EditorState>), room(300, 250));
  hung.piece().y = 150;
  assert.equal(hung.commands.ceilingOffer(), null);
  assert.equal(editor(wardrobe({ h: 90 }), room(300)).commands.ceilingOffer(), null, 'a low piece is not meant to go up there');
  const high = editor(wardrobe(), room(300, 330)).commands.ceilingOffer();
  assert.match((high as { refused: string }).refused, /too high/);
  const e = editor(wardrobe({ h: 90 }), room(300, 250));
  beside(e, 0, 200, { y: 150 }, { h: 40, stands: 'wall' } as Partial<EditorState>);
  assert.equal(e.commands.ceilingOffer(), null);
});

test('the next step · a piece that all but fills the space between two walls is offered the fit, before Auto design and Make, and no longer once it stands', async () => {
  const steps = (e: ReturnType<typeof editor>) => createNextSteps({ model: e.model, studioCtx: S })('wardrobe').map(s => s.step);
  for (const [w, x] of [[180, 10], [214, 0], [220, 0]] as const) {
    const e = editor(wardrobe({ w }), room(220), x);
    assert.deepEqual(steps(e), ['fit-between-walls', 'auto-design']);
    assert.ok(e.commands.fillSpace());
    await settled();
    assert.deepEqual(steps(e), ['auto-design']);
  }
  // Room to pass beside it, a neighbour, or an inside that does not take it: not offered.
  assert.deepEqual(steps(editor(wardrobe({ w: 180 }), room(400))), ['auto-design']);
  const e = editor(wardrobe({ w: 90, n: 1 }), room(220), -65);
  beside(e, 65, 90);
  assert.deepEqual(steps(e), ['auto-design']);
  const least = editor(wardrobe({ w: 60, n: 1, secs: [[{ k: 'drawer', h: 22 }], [], [], [], [], []] }), room(300));
  while (least.commands.setCabinetSize('w', least.piece().state.w - 1)) { /* to its narrowest */ }
  assert.deepEqual(steps(editor(least.piece().state, room(least.piece().state.w + 2))), ['make']);
});
