import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { devHostAnswers, type resolveDevBusinessHost } from '../../scripts/business-directory';

/** The dev server resolves a host once, not once per module a page loads, and again when a business file changes. */
test('dev host answers · one read per host until a file under a source directory changes', async () => {
  const dirs = ['/repo/businesses', '/repo/tests/fixtures/businesses'];
  let reads = 0, fail = false;
  const resolveHost = (async () => {
    reads++;
    if (fail) throw new Error('broken profile');
    return { answer: { kind: 'unknown' } };
  }) as unknown as typeof resolveDevBusinessHost;
  const hosts = devHostAnswers(dirs, resolveHost);

  await Promise.all(Array.from({ length: 50 }, () => hosts.answer('localhost:5173')));
  assert.equal(reads, 1, 'fifty module requests read the directory once');
  await hosts.answer('joinery.localhost:5173');
  assert.equal(reads, 2, 'each host is read on its own');

  hosts.changed('/repo/src/app/main.ts');
  hosts.changed('/repo/businesses-old/directory.json');
  await hosts.answer('localhost:5173');
  assert.equal(reads, 2, 'a change outside the source directories keeps the answers');

  hosts.changed(join('/repo/tests/fixtures/businesses', 'joinery.json'));
  await hosts.answer('localhost:5173');
  assert.equal(reads, 3, 'a changed profile is read again');

  hosts.changed('/repo/businesses');
  fail = true;
  await assert.rejects(hosts.answer('localhost:5173'), /broken profile/);
  fail = false;
  await hosts.answer('localhost:5173');
  assert.equal(reads, 5, 'a failed read is not kept: the next request reads again');
});
