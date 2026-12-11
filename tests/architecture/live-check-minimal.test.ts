import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEditorState } from '../../src/application/projects/editor-state';
import { activeCatalog, installCatalog } from '../../src/domain/catalog/active-catalog';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { liveCheck, onePiece } from './live-check-fixtures';

/** B32 with minimal installed (own file: it installs a catalog for the whole process). minimal's wardrobe has a styled
 * (Shaker) front, which the cutting list names with its style: the list check counts Make's parts the same way. */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/minimal.json', import.meta.url), 'utf8'));
installCatalog({ business: 'minimal', profile });

const hingedWardrobe = (changes: Partial<EditorState> = {}) =>
  ({ ...createEditorState(catalogPort(activeCatalog())), w: 100, n: 1, doors: 'hinged', ...changes }) as EditorState;

test('minimal · a 100 cm wardrobe, one bay, hinged doors, passes the evaluation, the gate and the release', () => {
  const check = liveCheck(onePiece(hingedWardrobe()), 1);
  assert.deepEqual(check.blockers, []);
  assert.equal(check.gate, true);
  assert.deepEqual(check.release, []);
  assert.equal(check.ready, true);
});
