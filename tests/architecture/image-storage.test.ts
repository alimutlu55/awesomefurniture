import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import type { ImageJob } from '../../src/pictures/application/images/image-ports';
import { createR2ImageFiles } from '../../src/pictures/infrastructure/images/r2-image-files';
import { createSupabaseImageRecords } from '../../src/pictures/infrastructure/images/supabase-image-records';
import { imageBucket } from './image-bucket';

/** Where the ordered images are kept on the server: the files in a Cloudflare R2 bucket, the records in Supabase. */

const ID = 'a0000000-0000-4000-8000-00000000000';

test('a file is stored under the moment it must be gone, with its kind of picture, and comes back as it went in', async () => {
  const { fake, objects } = imageBucket(), files = createR2ImageFiles(fake);
  const name = { kind: 'image', id: ID + '1', until: '2026-12-30T12:00:00.000Z' } as const;
  await files.put(name, new Uint8Array([7, 8]), 'image/jpeg');
  assert.deepEqual([...objects.keys()], [`2026-12-30T12:00:00.000Z/image/${ID}1`]);
  const file = (await files.open(name))!;
  assert.deepEqual([file.mimeType, [...new Uint8Array(await new Response(file.body).arrayBuffer())]], ['image/jpeg', [7, 8]]);
  assert.equal(await files.open({ ...name, id: ID + '2' }), null);
  await files.remove(name);
  assert.equal(objects.size, 0);
});

test('the files whose time has come go by their own names, however many, and no other file is looked at', async () => {
  const { fake, objects, lists } = imageBucket(2), files = createR2ImageFiles(fake);
  for (const n of [1, 2, 3, 4, 5]) await files.put({ kind: 'image', id: ID + n, until: `2026-12-2${n}T12:00:00.000Z` }, 'x', 'image/jpeg');
  assert.equal(await files.removeExpired(new Date('2026-12-24T00:00:00.000Z')), 3);
  assert.deepEqual([...objects.keys()].sort(), [`2026-12-24T12:00:00.000Z/image/${ID}4`, `2026-12-25T12:00:00.000Z/image/${ID}5`]);
  assert.equal(lists(), 2, 'it stops at the first file that is still kept');
  assert.equal(await files.removeExpired(new Date('2026-12-24T00:00:00.000Z')), 0);
});

/** Supabase's own client with the network replaced: what each call asks of the database, and an answer. */
function database(answer: (request: Request) => unknown = () => []) {
  const asked: string[] = [], bodies: unknown[] = [];
  const client = createClient('https://supabase.test', 'sb_secret_test', { auth: { persistSession: false, autoRefreshToken: false }, global: {
    fetch: async (input, init) => {
      const request = new Request(input as RequestInfo, init), url = new URL(request.url);
      asked.push(`${request.method} ${url.pathname.replace('/rest/v1/', '')} ${[...url.searchParams].filter(([name]) => name !== 'select' && name !== 'columns').map(([name, value]) => `${name}=${value}`).join(' ')}`.trim());
      const body = await request.text();
      if (body) bodies.push(JSON.parse(body));
      const said = answer(request);
      return said instanceof Response ? said : Response.json(said);
    } } });
  return { records: createSupabaseImageRecords(client), asked, bodies };
}
const row = { id: ID + '1', user_id: 'person', business_id: 'furnidraw', spend_id: 'hold', style: 'studio', status: 'making', failure: null, mime_type: null,
  created_at: '2026-12-23T12:00:00+00:00', expires_at: '2026-12-30T12:00:00+00:00' };
const job: ImageJob = { id: ID + '1', owner: { userId: 'person', business: 'furnidraw' }, spendId: 'hold', style: 'studio', designId: null, status: 'making', failure: null,
  mimeType: null, createdAt: '2026-12-23T12:00:00.000Z', expiresAt: '2026-12-30T12:00:00.000Z' };

test('a record goes in and comes back whole, its times written the one way the file names are', async () => {
  const { records, asked, bodies } = database(request => request.method === 'POST' ? [] : [row]);
  await records.add(job);
  assert.deepEqual(await records.read(job.id), job);
  assert.deepEqual(await records.of(job.owner), [job]);
  assert.deepEqual(asked, ['POST design_images', `GET design_images id=eq.${job.id}`,
    'GET design_images user_id=eq.person business_id=eq.furnidraw order=created_at.desc limit=100']);
  assert.deepEqual(bodies, [{ ...row, created_at: job.createdAt, expires_at: job.expiresAt }]);
});

test('an image is noted with the design it is made of, and is taken all the same by a database without a place for that', async () => {
  const of = { ...job, designId: ID + '7' }, there = database(request => request.method === 'POST' ? [] : [{ ...row, design_id: of.designId }]);
  await there.records.add(of);
  assert.equal((there.bodies[0] as { design_id?: string }).design_id, of.designId);
  assert.deepEqual(await there.records.read(job.id), of);
  for (const code of ['PGRST204', '42703']) {
    let tries = 0;
    const without = database(() => tries++ ? [] : Response.json({ code, message: 'There is no column design_id.' }, { status: 400 }));
    await without.records.add(of);
    assert.deepEqual(without.bodies.map(body => 'design_id' in (body as object)), [true, false]);
  }
  const refused = database(() => Response.json({ code: '23505', message: 'Paid for already.' }, { status: 409 }));
  await assert.rejects(refused.records.add(of));
  assert.equal(refused.bodies.length, 1, 'any other refusal stands');
});

test('a job is ended and its credits are settled in one call of the database, which says how the job then is', async () => {
  const ready = { ...row, status: 'ready', mime_type: 'image/jpeg' };
  const { records, asked, bodies } = database(() => [ready]);
  assert.equal((await records.end(job.id, { status: 'ready', mimeType: 'image/jpeg', expiresAt: job.expiresAt, usage: { total_input_tokens: 7 } }))!.status, 'ready');
  assert.equal((await records.end(job.id, { status: 'failed', failure: 'TIMEOUT' }))!.status, 'ready', 'it had already ended');
  assert.deepEqual(asked, ['POST rpc/design_image_end', 'POST rpc/design_image_end']);
  assert.deepEqual(bodies, [
    { p_image: job.id, p_failure: null, p_mime_type: 'image/jpeg', p_expires_at: job.expiresAt, p_usage: { total_input_tokens: 7 } },
    { p_image: job.id, p_failure: 'TIMEOUT', p_mime_type: null, p_expires_at: null, p_usage: {} }]);
  assert.equal(await database().records.end(job.id, { status: 'failed', failure: 'TIMEOUT' }), null, 'there is no such job any more');
});

test('the schedule finds the jobs that never ended and removes the records whose time has come', async () => {
  const { records, asked } = database(request => request.method === 'DELETE' ? [{ id: ID + '1' }, { id: ID + '2' }] : [row]);
  const now = new Date('2026-12-30T12:00:00.000Z');
  assert.deepEqual(await records.unfinished(now), [job]);
  assert.equal(await records.removeExpired(now), 2);
  await records.remove(job.id);
  assert.deepEqual(asked, ['GET design_images status=eq.making created_at=lt.2026-12-30T12:00:00.000Z order=created_at.asc',
    'DELETE design_images expires_at=lt.2026-12-30T12:00:00.000Z', `DELETE design_images id=eq.${job.id}`]);
});

test('a database that refuses is an error, never an empty list', async () => {
  const { records } = database(() => Response.json({ message: 'permission denied', code: '42501' }, { status: 403 }));
  for (const ask of [() => records.of(job.owner), () => records.read(job.id), () => records.add(job), () => records.removeExpired(new Date())]) await assert.rejects(ask, { code: '42501' });
});
