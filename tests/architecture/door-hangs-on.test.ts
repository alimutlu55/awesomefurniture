import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { alone } from './rule-fixtures';
import { createEditorState } from '../../src/application/projects/editor-state';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { doorBuildProblem } from '../../src/domain/wardrobe/door-build';
import { putDoors } from '../../src/domain/wardrobe/door-offers';
import { hangDoorsProblem } from '../../src/domain/wardrobe/door-plans';

/**
 * What a door hangs on: the uprights in line at its hinge edge, each hinge on the board at its own height, up to near the
 * door's top. A door is never held by its lower part alone.
 */
type Board = EditorState['dividers'][number];
const upright = (x: number, y0: number, y1 = 300): Board => ({ i: 0, orientation: 'vertical', x, y0, y1, want: y1 });
const shelfAt = (w: number, y: number): Board => ({ i: 0, orientation: 'horizontal', x0: 0, x1: w - 3.6, y });
const rules = (s: EditorState) => createWardrobeGeometry(PLATFORM_STUDIO, () => s);
function wardrobe(w: number, boards: Board[]): EditorState {
  const s: EditorState = { ...createEditorState(PLATFORM_STUDIO), w, h: 230, d: 60, n: 1, doors: 'none', secs: [[], [], [], [], [], []], dividers: [] };
  s.dividers = boards.map(b => b.orientation === 'vertical' ? rules(s).clampDivider(b) as Board : b);
  return s;
}
function closed(w: number, boards: Board[]): EditorState {
  const s = wardrobe(w, boards);
  const made = putDoors(PLATFORM_STUDIO, s, rules(s).widths());
  assert.ok(!('reason' in made), 'reason' in made ? made.reason : '');
  return { ...s, fronts: made.fronts, doors: made.doors };
}
/** Each door's hinge heights, from the left, and that every hinge is on the board that stands at its height. */
function hinges(s: EditorState): number[][] {
  const made = makePiece(PLATFORM_STUDIO, alone(s), 1)!, by = new Map<number, number[]>();
  for (const f of made.fittings) {
    if (f.kind !== 'hinge') continue;
    const post = made.boards[f.boards[1]!]!;
    assert.ok(post && f.at[1] > post.y0 && f.at[1] < post.y1, `a hinge at ${f.at[1]} cm on the board there`);
    by.set(f.boards[0]!, [...by.get(f.boards[0]!) ?? [], f.at[1]]);
  }
  return [...by].sort(([a], [b]) => made.boards[a]!.x0 - made.boards[b]!.x0).map(([, at]) => at.sort((a, b) => a - b));
}
const defects = (s: EditorState) => verifyPiece(PLATFORM_STUDIO, makePiece(PLATFORM_STUDIO, alone(s), 1)!).map(d => d.what);

test('a door over a shelf hangs on the divider under it and the divider over it', () => {
  const s = closed(150, [shelfAt(150, 100), upright(75, 0, 99.1), upright(75, 100.9)]), doors = hinges(s);
  assert.equal(doors.length, 4);
  for (const at of doors) assert.ok(at[0]! < 30 && at.at(-1)! > 200, `hinges from the foot to the top: ${at}`);
  assert.deepEqual(defects(s), []);
  assert.equal(doorBuildProblem(PLATFORM_STUDIO, s), undefined);
});

test('a door beside two dividers standing one on the other hangs on both', () => {
  const s = closed(150, [upright(75, 0, 118), upright(75, 118)]);
  for (const at of hinges(s)) assert.ok(at[0]! < 30 && at.at(-1)! > 200, String(at));
  assert.deepEqual(defects(s), []);
});

test('a door that stands far over the divider it would hang on is refused, with the reason', () => {
  for (const to of [40, 120, 160]) {
    const s = wardrobe(150, [upright(75, 0, to)]), made = putDoors(PLATFORM_STUDIO, s, rules(s).widths());
    assert.match('reason' in made ? made.reason : '', /over the board it hangs on/, `a divider to ${to}`);
    assert.match(hangDoorsProblem(PLATFORM_STUDIO, s, rules(s).widths(), 'hinged') ?? '', /over the board it hangs on/);
  }
  assert.equal(doorBuildProblem(PLATFORM_STUDIO, closed(150, [upright(75, 0, 205)])), undefined, 'near the top it is held');
  assert.equal(doorBuildProblem(PLATFORM_STUDIO, closed(110, [upright(55, 0, 120)])), undefined, 'two doors hung on the sides need no divider');
});
