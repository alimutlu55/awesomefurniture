import { PLATFORM_CATALOG } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../../src/saving/infrastructure/supabase/database.types';
import { createProjectRecords, SHARED_ELSEWHERE_MESSAGE, SHARED_UNAVAILABLE_MESSAGE, unopenedShareMessage } from '../../src/saving/infrastructure/supabase/project-repository';
import { PUBLIC_BUSINESS } from '../../src/setup/domain/platform-catalog';
import { createProject } from '../../src/design/domain/project/project';
import { platformStudio } from '../../src/catalogue/domain/studio-context';

interface Call { readonly method: string; readonly path: string; readonly body: unknown }

/** The real client against a transport that records each request and answers with `rows`. */
function recordingClient(rows: unknown, status = 200) {
  const calls: Call[] = [];
  const client = createClient<Database>('https://example.supabase.co', 'public-test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
      calls.push({ method: init?.method ?? 'GET', path: url.pathname, body: init?.body ? JSON.parse(String(init.body)) : null });
      return new Response(JSON.stringify(rows), { status, headers: { 'Content-Type': 'application/json' } });
    } },
  });
  return { client, calls };
}

test('a shared design is read through open_shared_session, asking as the given business', async () => {
  const document = createProject('shared-design', 'Shared wardrobe');
  const { client, calls } = recordingClient([{ document, revision: 4, updated_at: '2026-12-10T12:00:00Z', owner_id: 'owner-1' }]);
  const shared = await createProjectRecords({ studioCtx: platformStudio() }).loadPublicSession(client, 'shared-design', 'b-one');
  assert.deepEqual(calls, [{ method: 'POST', path: '/rest/v1/rpc/open_shared_session', body: { p_id: 'shared-design', p_business: 'b-one' } }]);
  assert.equal(shared.ownerId, 'owner-1');
  assert.equal(shared.revision, 4);
  assert.equal(shared.updatedAt, '2026-12-10T12:00:00.000Z');
  assert.equal(shared.document.id, 'shared-design');
  assert.equal(shared.document.name, 'Shared wardrobe');
});

test('another business\'s, a private, a removed or an unknown design reads as unavailable', async () => {
  const { client } = recordingClient([]);
  await assert.rejects(createProjectRecords({ studioCtx: platformStudio() }).loadPublicSession(client, 'elsewhere', 'b-one'), /This shared session is private, removed, or unavailable\./);
});

test('a failed read keeps the server\'s message', async () => {
  const { client } = recordingClient({ message: 'permission denied for function open_shared_session', code: '42501' }, 403);
  await assert.rejects(createProjectRecords({ studioCtx: platformStudio() }).loadPublicSession(client, 'shared-design', 'b-one'), /permission denied for function open_shared_session/);
});

test('the public app asks as its own business, so its shared links open as before', () => {
  assert.equal(PLATFORM_CATALOG.business, PUBLIC_BUSINESS);
});

test('a link that does not open says whether it is another studio\'s design or private, removed or unavailable', async () => {
  const elsewhere = recordingClient(true);
  assert.equal(await unopenedShareMessage(elsewhere.client, 'studio-design', 'furnidraw'), SHARED_ELSEWHERE_MESSAGE);
  assert.deepEqual(elsewhere.calls, [{
    method: 'POST', path: '/rest/v1/rpc/shared_session_elsewhere', body: { p_id: 'studio-design', p_business: 'furnidraw' },
  }]);
  assert.equal(SHARED_ELSEWHERE_MESSAGE, 'This design belongs to another studio. Open it from the link that studio gave you.');
  assert.equal(await unopenedShareMessage(recordingClient(false).client, 'gone', 'furnidraw'), SHARED_UNAVAILABLE_MESSAGE);
  assert.equal(SHARED_UNAVAILABLE_MESSAGE, 'This shared design is private, removed, or unavailable.');
  // When the question itself fails, nothing is claimed about another studio.
  const failed = recordingClient({ message: 'permission denied', code: '42501' }, 403);
  assert.equal(await unopenedShareMessage(failed.client, 'studio-design', 'furnidraw'), SHARED_UNAVAILABLE_MESSAGE);
});

test('the bootstrap warns with that message and still opens the person\'s own work as an invalid share', async () => {
  const source = readFileSync(new URL('../../src/app/session-bootstrap.ts', import.meta.url), 'utf8');
  const fallback = source.slice(source.indexOf('await loadPublicSession('), source.indexOf("} else if (requestedId)"));
  assert.match(fallback, /sharedSession = 'invalid';/);
  assert.match(fallback, /unopenedShareMessage\(client, requestedId, business\)/);
  assert.match(fallback, /await restore\(\);\s+warning \?\?= unopened;/);
});
