import assert from 'node:assert/strict';
import test from 'node:test';
import { keptFirst } from '../../src/presentation/editor/kept-choice';

/** The one rule for a saved choice the business no longer offers: it comes first, from the known items. */
const offered = [{ id: 'a' }, { id: 'b' }] as const, idOf = (x: { id: string }) => x.id, known = (id: string) => id === 'gone' ? undefined : { id };

test('keptFirst puts the current item first only when it is not offered and is known', () => {
  assert.deepEqual(keptFirst(offered, 'b', idOf, known), { items: offered, kept: undefined }, 'offered: as it is');
  assert.deepEqual(keptFirst(offered, undefined, idOf, known), { items: offered, kept: undefined }, 'no current choice');
  assert.deepEqual(keptFirst(offered, 'old', idOf, known), { items: [{ id: 'old' }, ...offered], kept: 'old' }, 'kept, first');
  assert.deepEqual(keptFirst(offered, 'gone', idOf, known), { items: offered, kept: undefined }, 'unknown: not shown');
});
