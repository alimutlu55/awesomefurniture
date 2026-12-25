// Which kinds of doors a choice for several pieces can offer (doors/presentation/doors-scope.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { wardrobe } from '../helpers/design-setting-samples';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createDoorKinds } from '../../src/doors/presentation/doors-scope';

test('the kinds of doors that are offered follow the widths of the sections', () => {
  const { kindsTaken } = createDoorKinds({ studioCtx: PLATFORM_STUDIO });
  const even = { ...wardrobe(), doors: 'hinged' as const, w: 60, h: 80, n: 2, wt: [1, 1, 1, 1, 1, 1], secs: [[], [], [], [], [], []] };
  assert.equal(kindsTaken([even]).hinged, true);
  assert.equal(kindsTaken([{ ...even, wt: [8, 1, 1, 1, 1, 1] }]).hinged, false, 'a section is too narrow for a door');
  assert.equal(kindsTaken([even]).hinged, true);
  assert.deepEqual(kindsTaken([]), { hinged: false, glass: false });
});

test('a piece without doors is offered doors again; one with sliding doors keeps them', () => {
  const { takesDoorKind, withDoorKinds } = createDoorKinds({ studioCtx: PLATFORM_STUDIO });
  const hinged = { ...wardrobe(), doors: 'hinged' as const, w: 60, h: 80, n: 2, wt: [1, 1, 1, 1, 1, 1], secs: [[], [], [], [], [], []] };
  const open = { ...hinged, doors: 'none' as const }, sliding = { ...hinged, w: 200, fronts: { sliding: { panels: 2 } } } as never;
  assert.equal(takesDoorKind(open, 'hinged'), true);
  assert.equal(takesDoorKind(open, 'glass'), true);
  assert.equal(takesDoorKind(open, 'none'), false, 'it has none already');
  assert.deepEqual(withDoorKinds([open]), [open], 'its doors are still to choose');
  assert.deepEqual(withDoorKinds([sliding]), []);
});
