// The Design check on a piece as wide as the space between its walls (engine/rules/wall-to-wall.ts): it cannot be put in,
// said as a warning, with the fit that cures it as a tap and as an agent's action.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { designInput } from '../../src/application/engine/engine-service';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { inspect } from '../../src/domain/engine/inspect';
import { doorsEqual } from '../../src/domain/wardrobe/equal-doors';
import { asAgent, tap } from '../helpers/comfort';
import { editor, r, room, wardrobe } from '../helpers/piece-in-room';

const S = PLATFORM_STUDIO;
const scene = (over: Partial<EditorState>, wide = 220, x = 0): EditorScene => editor(wardrobe(over), room(wide), x).model.scene;
const found = (s: EditorScene) => inspect(S, designInput(s), { profiles: [] }).evaluation.findings.filter(f => f.id.startsWith('buildability:wall-to-wall'));

test('wall to wall · a piece that touches both walls is warned about, never blocked; less than 3 mm in all is touching', () => {
  const [told, ...more] = found(scene({ w: 220 }));
  assert.deepEqual([told!.severity, told!.piece, told!.measured!.value, more], ['warning', 1, 0, []]);
  assert.equal(found(scene({ w: 219.8 })).length, 1);
  assert.equal(found(scene({ w: 219.7 })).length, 0);
  assert.equal(found(scene({ w: 219 }, 220, .5)).length, 0);
});

test('wall to wall · nothing to say with a strip, one wall, no room, or of a kitchen; a piece hung between the walls is told too', () => {
  assert.equal(found(scene({ w: 210, wallStrips: { left: 5, right: 5 } })).length, 0);
  assert.equal(found(scene({ w: 215, wallStrips: { left: 5 } }, 220, 2.5)).length, 0);
  assert.equal(found(scene({ w: 200 }, 300, -50)).length, 0);
  assert.equal(found({ ...scene({ w: 220 }), studio: undefined }).length, 0);
  const kitchen = scene({ w: 220 }, 80);
  Object.assign(kitchen.wardrobes[0]!, { state: { ...createKitchenDesign(S, 'base'), w: 80 } });
  assert.equal(found(kitchen).length, 0);
  const hung = scene({ w: 120, h: 40, n: 2, stands: 'wall' } as Partial<EditorState>, 120);
  hung.wardrobes[0]!.y = 150;
  assert.equal(found(hung).length, 1);
  assert.equal(found(tap(hung, found(hung)[0]!.fixes[0]!.action).scene).length, 0);
});

test('wall to wall · its fix is Fit between walls: the same by a tap and by an agent’s action, one undo step', () => {
  const s = scene({ w: 220, wt: [1, 2, 1, 1, 1, 1] }), { action } = found(s)[0]!.fixes[0]!, tapped = tap(s, action), agent = asAgent(s, action);
  assert.deepEqual([tapped.done, tapped.undo, agent.problems], [true, 1, []]);
  for (const after of [tapped.scene, agent.scene!]) {
    const { x, state } = after.wardrobes[0]!;
    assert.deepEqual([r(x), state.w, state.wallStrips, doorsEqual(S, state)], [0, 210, { left: 5, right: 5 }, true]);
    assert.equal(found(after).length, 0);
  }
});

test('wall to wall · where the wall behind was measured at three heights, the gap at its widest is said: at a side without a strip, and past what a strip closes', () => {
  const at = (over: Partial<EditorState>, x: number, widths = { top: 220, middle: 220.4, bottom: 220.9 }, wide = 220) => {
    const s = scene(over, wide, x);
    return { ...s, studio: { ...s.studio!, walls: s.studio!.walls.map((w, i) => i === 0 ? { ...w, widths } : w) } };
  };
  const told = (s: EditorScene) => found(s).map(f => [f.severity, f.measured!.value, f.fixes.map(x => x.action.kind)]);
  assert.deepEqual(told(at({ w: 210, wallStrips: { left: 5, right: 5 } }, 0)), [], 'a strip at each wall follows it');
  // A strip at the left and touching the wall at the right; without any, its gaps small.
  const one = at({ w: 215, wallStrips: { left: 5 } }, 2.5);
  assert.deepEqual(told(one), [['warning', 9, ['fit-between-walls', 'select-piece']]]);
  assert.deepEqual(told(at({ w: 218 }, 0)), [['warning', 19, ['fit-between-walls', 'select-piece']]]);
  assert.deepEqual(told(tap(one, found(one)[0]!.fixes[0]!.action).scene), []);
  // As wide as the space: that it will not go in is what is said, with what stays open.
  assert.match(found(at({ w: 220 }, 0))[0]!.why, /9 mm stays open/);
  // Past a strip's widest, at one side wall too; out in the room, and by 3 mm, nothing.
  assert.deepEqual(told(at({ w: 191, wallStrips: { left: 14.5, right: 14.5 } }, 0)), [['warning', 154, ['select-piece']]]);
  assert.deepEqual(told(at({ w: 100 }, 0)), []);
  assert.deepEqual(told(at({ w: 218 }, 0, { top: 220, middle: 220.3, bottom: 220 })), []);
  // A piece on the wall takes no strip: it is told, without a fix that is none.
  assert.deepEqual(told(at({ w: 219, h: 40, n: 2, stands: 'wall' } as Partial<EditorState>, 0)), [['warning', 14, ['select-piece']]]);
});
