import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { cabinetDoors } from '../../src/domain/wardrobe/door-layout';
import { doorLayouts, doorOver, layDoors } from '../../src/domain/wardrobe/door-plans';
import { frontsProblems, leafKey, savedFronts } from '../../src/domain/wardrobe/front-styles';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { JOINT_SYSTEMS } from '../../src/domain/make/make-construction';
import { alone } from './rule-fixtures';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platform = catalogPort(platformCatalog());

/** Doors planned in one go (door-plans.ts): a layout for the whole piece, or one door dragged over spaces, on the piece
 * reported: two bays of four spaces, three fixed shelves in each. */

const widths = (s: EditorState) => createWardrobeGeometry(() => s, PLATFORM_KNOWN).widths();
function grid(doors: EditorState['doors'] = 'none', h = 140): EditorState {
  const s: EditorState = { ...createEditorState(platform), w: 100, h, d: 40, n: 2, doors };
  const ws = widths(s), step = (h - 44) / 3;
  s.dividers = [0, 1].flatMap(i => [1, 2, 3].map(k => ({ i, orientation: 'horizontal' as const, x0: 0, x1: ws[i]!, y: Math.round(-2 + k * step) })));
  return s;
}
const doors = (s: EditorState) => cabinetDoors(s, widths(s), PLATFORM_KNOWN).filter(d => d.of > 0)
  .map(d => d.openings.map(o => leafKey(o.bay, o.row)).join('+') + ': ' + d.of);
function apply(s: EditorState, r: ReturnType<typeof layDoors>): EditorState {
  assert.ok(!('reason' in r), 'reason' in r ? r.reason : '');
  return { ...s, fronts: r.fronts, doors: r.doors };
}

test('a piece offers each layout that gives it different doors, and marks the one it has', () => {
  const s = grid();
  const options = doorLayouts(s, widths(s), PLATFORM_KNOWN);
  assert.deepEqual(options.map(o => o.id), ['none', 'bay', 'split', 'lower', 'space']);
  assert.deepEqual(options.map(o => o.doors.length), [0, 2, 4, 2, 8]);
  assert.equal(options.find(o => o.current)?.id, 'none');
  const bay = apply(s, layDoors(s, widths(s), 'bay', PLATFORM_KNOWN));
  assert.equal(doorLayouts(bay, widths(bay), PLATFORM_KNOWN).find(o => o.current)?.id, 'bay');
});

test('each layout hangs the doors it shows, every other space open', () => {
  const s = grid(), w = widths(s);
  assert.deepEqual(doors(apply(s, layDoors(s, w, 'bay', PLATFORM_KNOWN))), ['0.0+0.1+0.2+0.3: 1', '1.0+1.1+1.2+1.3: 1']);
  assert.deepEqual(doors(apply(s, layDoors(s, w, 'split', PLATFORM_KNOWN))), ['0.0+0.1: 1', '0.2+0.3: 1', '1.0+1.1: 1', '1.2+1.3: 1']);
  assert.deepEqual(doors(apply(s, layDoors(s, w, 'lower', PLATFORM_KNOWN))), ['0.0+0.1: 1', '1.0+1.1: 1']);
  assert.equal(doors(apply(s, layDoors(s, w, 'space', PLATFORM_KNOWN))).length, 8);
  const none = apply(apply(s, layDoors(s, w, 'bay', PLATFORM_KNOWN)), layDoors(s, w, 'none', PLATFORM_KNOWN));
  assert.deepEqual(doors(none), []);
  assert.equal(none.doors, 'none');
});

test('one per bay on a tall piece splits where a door would sag', () => {
  const s = grid('none', 280), w = widths(s);
  const tall = apply(s, layDoors(s, w, 'bay', PLATFORM_KNOWN));
  for (const d of cabinetDoors(tall, w, PLATFORM_KNOWN).filter(d => d.of > 0)) {
    const top = Number.isFinite(d.y1) ? d.y1 : tall.h;
    assert.ok(top - d.y0 <= 240, `${d.bay}.${d.row} is ${top - d.y0} cm tall`);
  }
  assert.deepEqual(cabinetDoors(tall, w, PLATFORM_KNOWN).map(d => d.openings.length), [2, 2, 2, 2], 'balance both halves at the middle shelf');
});

test('a drag over spaces makes one door; doors it crosses give those spaces up', () => {
  const s = grid(), w = widths(s);
  const two = apply(s, doorOver(s, w, '0.0', '0.1', PLATFORM_KNOWN));
  assert.deepEqual(doors(two), ['0.0+0.1: 1'], 'two spaces, one door, the rest open');
  assert.equal(two.doors, 'hinged');
  const wide = apply(two, doorOver(two, w, '0.1', '1.2', PLATFORM_KNOWN));
  assert.deepEqual(doors(wide), ['0.0: 1', '0.1+0.2+1.1+1.2: 2'], 'across the partition: a pair; the door it crossed keeps its other space');
  assert.deepEqual(frontsProblems(savedFronts(wide.fronts, wide, PLATFORM_KNOWN)!, undefined, platformKnownItems()), []);
  const tooTall = grid('none', 280);
  const r = doorOver(tooTall, widths(tooTall), '0.0', '0.3', PLATFORM_KNOWN);
  assert.ok('reason' in r && /sag/.test(r.reason));
});

test('a drag keeps the doors it does not touch as they were', () => {
  const s = grid(), w = widths(s);
  const bay = apply(s, layDoors(s, w, 'space', PLATFORM_KNOWN));
  bay.fronts = { ...bay.fronts, leaves: { ...bay.fronts!.leaves, '1.3': { ...bay.fronts!.leaves!['1.3'], leaves: 2 }, '1.3.0': { hinge: 'right' } } };
  const next = apply(bay, doorOver(bay, w, '0.0', '0.3', PLATFORM_KNOWN));
  assert.deepEqual(doors(next), ['0.0+0.1+0.2+0.3: 1', '1.0: 1', '1.1: 1', '1.2: 1', '1.3: 2']);
  assert.deepEqual(next.fronts!.leaves!['1.3.0'], { hinge: 'right' });
});

test('every layout is buildable in every joint system', () => {
  const s = grid(), w = widths(s);
  for (const id of ['bay', 'split', 'lower', 'space'] as const) {
    const d = apply(s, layDoors(s, w, id, PLATFORM_KNOWN));
    for (const joints of JOINT_SYSTEMS) {
      const mp = makePiece(alone({ ...d, construction: { joints, back: joints === 'cam' ? 'grooved' : 'nailed' } }), 1, PLATFORM_KNOWN)!;
      assert.deepEqual(verifyPiece(mp, PLATFORM_KNOWN).map(f => f.kind + ': ' + f.what), [], `${id} in ${joints}`);
    }
  }
});

test('suggestions leave an undivided opening open when even a pair is too wide or the hinge edge too tall', () => {
  for (const [w, h] of [[150, 210], [60, 270]] as const) {
    const s = { ...grid(), w, h, n: 1, wt: [1], secs: [[]], dividers: [] };
    assert.deepEqual(doorLayouts(s, widths(s), PLATFORM_KNOWN).map(o => o.id), ['none']);
    assert.ok('reason' in layDoors(s, widths(s), 'bay', PLATFORM_KNOWN));
  }
});
