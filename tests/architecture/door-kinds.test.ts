// Which kinds of doors a choice for several pieces can offer (presentation/editor/doors-scope.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { wardrobe } from '../helpers/design-setting-samples';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createDoorKinds } from '../../src/presentation/editor/doors-scope';

test('the kinds of doors that are offered follow the widths of the sections', () => {
  const { kindsTaken } = createDoorKinds({ studioCtx: PLATFORM_STUDIO });
  const even = { ...wardrobe(), doors: 'hinged' as const, w: 60, h: 80, n: 2, wt: [1, 1, 1, 1, 1, 1], secs: [[], [], [], [], [], []] };
  assert.equal(kindsTaken([even]).hinged, true);
  assert.equal(kindsTaken([{ ...even, wt: [8, 1, 1, 1, 1, 1] }]).hinged, false, 'a section is too narrow for a door');
  assert.equal(kindsTaken([even]).hinged, true);
  assert.deepEqual(kindsTaken([]), { hinged: false, glass: false });
});
