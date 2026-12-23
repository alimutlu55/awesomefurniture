import { JOINT_SYSTEMS } from '../../src/catalogue/domain/construction/joint-methods';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { doorLayouts, doorOver, layDoors } from '../../src/doors/domain/door-plans';
import { frontsProblems, leafKey, savedFronts } from '../../src/furniture/domain/wardrobe/front-styles';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { alone } from './rule-fixtures';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platform = studioContext(platformCatalog());

/** Doors planned in one go (door-plans.ts): a layout for the whole piece, or one door dragged over spaces, on the piece
 * reported: two bays of four spaces, three fixed shelves in each. */

const widths = (s: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => s).widths();
function grid(doors: EditorDesign['doors'] = 'none', h = 140): EditorDesign {
  const s: EditorDesign = { ...createEditorState(platform), w: 100, h, d: 40, n: 2, doors };
  const ws = widths(s), step = (h - 44) / 3;
  s.dividers = [0, 1].flatMap(i => [1, 2, 3].map(k => ({ i, orientation: 'horizontal' as const, x0: 0, x1: ws[i]!, y: Math.round(-2 + k * step) })));
  return s;
}
const doors = (s: EditorDesign) => cabinetDoors(PLATFORM_STUDIO, s, widths(s)).filter(d => d.of > 0)
  .map(d => d.openings.map(o => leafKey(o.bay, o.row)).join('+') + ': ' + d.of);
function apply(s: EditorDesign, r: ReturnType<typeof layDoors>): EditorDesign {
  assert.ok(!('reason' in r), 'reason' in r ? r.reason : '');
  return { ...s, fronts: r.fronts, doors: r.doors };
}

test('a piece offers each layout that gives it different doors, and marks the one it has', () => {
  const s = grid();
  const options = doorLayouts(PLATFORM_STUDIO, s, widths(s));
  assert.deepEqual(options.map(o => o.id), ['none', 'bay', 'split', 'lower', 'space']);
  assert.deepEqual(options.map(o => o.doors.length), [0, 2, 4, 2, 8]);
  assert.equal(options.find(o => o.current)?.id, 'none');
  const bay = apply(s, layDoors(PLATFORM_STUDIO, s, widths(s), 'bay'));
  assert.equal(doorLayouts(PLATFORM_STUDIO, bay, widths(bay)).find(o => o.current)?.id, 'bay');
});

test('each layout hangs the doors it shows, every other space open', () => {
  const s = grid(), w = widths(s);
  assert.deepEqual(doors(apply(s, layDoors(PLATFORM_STUDIO, s, w, 'bay'))), ['0.0+0.1+0.2+0.3: 1', '1.0+1.1+1.2+1.3: 1']);
  assert.deepEqual(doors(apply(s, layDoors(PLATFORM_STUDIO, s, w, 'split'))), ['0.0+0.1: 1', '0.2+0.3: 1', '1.0+1.1: 1', '1.2+1.3: 1']);
  assert.deepEqual(doors(apply(s, layDoors(PLATFORM_STUDIO, s, w, 'lower'))), ['0.0+0.1: 1', '1.0+1.1: 1']);
  assert.equal(doors(apply(s, layDoors(PLATFORM_STUDIO, s, w, 'space'))).length, 8);
  const none = apply(apply(s, layDoors(PLATFORM_STUDIO, s, w, 'bay')), layDoors(PLATFORM_STUDIO, s, w, 'none'));
  assert.deepEqual(doors(none), []);
  assert.equal(none.doors, 'none');
});

test('one per bay on a tall piece splits where a door would sag', () => {
  const s = grid('none', 280), w = widths(s);
  const tall = apply(s, layDoors(PLATFORM_STUDIO, s, w, 'bay'));
  for (const d of cabinetDoors(PLATFORM_STUDIO, tall, w).filter(d => d.of > 0)) {
    const top = Number.isFinite(d.y1) ? d.y1 : tall.h;
    assert.ok(top - d.y0 <= 240, `${d.bay}.${d.row} is ${top - d.y0} cm tall`);
  }
  assert.deepEqual(cabinetDoors(PLATFORM_STUDIO, tall, w).map(d => d.openings.length), [2, 2, 2, 2], 'balance both halves at the middle shelf');
});

test('a drag over spaces makes one door; doors it crosses give those spaces up', () => {
  const s = grid(), w = widths(s);
  const two = apply(s, doorOver(PLATFORM_STUDIO, s, w, '0.0', '0.1'));
  assert.deepEqual(doors(two), ['0.0+0.1: 1'], 'two spaces, one door, the rest open');
  assert.equal(two.doors, 'hinged');
  const wide = apply(two, doorOver(PLATFORM_STUDIO, two, w, '0.1', '1.2'));
  assert.deepEqual(doors(wide), ['0.0: 1', '0.1+0.2+1.1+1.2: 2'], 'across the partition: a pair; the door it crossed keeps its other space');
  assert.deepEqual(frontsProblems(platformStudio(), savedFronts(PLATFORM_STUDIO, wide.fronts, wide)!, undefined), []);
  const tooTall = grid('none', 280);
  const r = doorOver(PLATFORM_STUDIO, tooTall, widths(tooTall), '0.0', '0.3');
  assert.ok('reason' in r && /sag/.test(r.reason));
});

test('a drag keeps the doors it does not touch as they were', () => {
  const s = grid(), w = widths(s);
  const bay = apply(s, layDoors(PLATFORM_STUDIO, s, w, 'space'));
  bay.fronts = { ...bay.fronts, leaves: { ...bay.fronts!.leaves, '1.3': { ...bay.fronts!.leaves!['1.3'], leaves: 2 }, '1.3.0': { hinge: 'right' } } };
  const next = apply(bay, doorOver(PLATFORM_STUDIO, bay, w, '0.0', '0.3'));
  assert.deepEqual(doors(next), ['0.0+0.1+0.2+0.3: 1', '1.0: 1', '1.1: 1', '1.2: 1', '1.3: 2']);
  assert.deepEqual(next.fronts!.leaves!['1.3.0'], { hinge: 'right' });
});

test('every layout is buildable in every joint system', () => {
  const s = grid(), w = widths(s);
  for (const id of ['bay', 'split', 'lower', 'space'] as const) {
    const d = apply(s, layDoors(PLATFORM_STUDIO, s, w, id));
    for (const joints of JOINT_SYSTEMS) {
      const mp = makePiece(PLATFORM_STUDIO, alone({ ...d, construction: { joints, back: joints === 'cam' ? 'grooved' : 'nailed' } }), 1)!;
      assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(f => f.kind + ': ' + f.what), [], `${id} in ${joints}`);
    }
  }
});

test('suggestions leave an undivided opening open when even a pair is too wide or the hinge edge too tall', () => {
  for (const [w, h] of [[150, 210], [60, 270]] as const) {
    const s = { ...grid(), w, h, n: 1, wt: [1], secs: [[]], dividers: [] };
    assert.deepEqual(doorLayouts(PLATFORM_STUDIO, s, widths(s)).map(o => o.id), ['none']);
    assert.ok('reason' in layDoors(PLATFORM_STUDIO, s, widths(s), 'bay'));
  }
});
