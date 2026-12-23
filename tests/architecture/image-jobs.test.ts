import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createImageJobs, type Part, type Step } from '../../src/pictures/application/images/image-jobs';
import type { ImageMaker, ImageOwner, Making } from '../../src/pictures/application/images/image-ports';
import { createMemoryImageFiles } from '../../src/pictures/infrastructure/images/memory-image-files';
import { createMemoryImageRecords } from '../../src/pictures/infrastructure/images/memory-image-records';

/**
 * An image someone asked for is made whoever is watching (ALi, 23 December 2026: "we should give the image to users
 * anyways even if they cancelled, and we save it somewhere so they can reach"), waits 7 days for its owner, and is
 * paid for once. The credits, the clock and the maker are stand-ins; what is noted and stored is real, in memory.
 */
const OWNER: ImageOwner = { userId: 'person', business: 'furnidraw' };
const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
const PICTURE: Making = { made: true, mimeType: 'image/jpeg', bytes: new Uint8Array([1, 2, 3]), usage: { total_output_tokens: 1700 } };

interface Set { make?: ImageMaker; start?: (id: string) => Promise<void> }
function desk(t: TestContext, { make = async () => PICTURE, start }: Set = {}) {
  const logs: Record<string, unknown>[] = [], journal: string[] = [], waiting: string[] = [];
  for (const kind of ['info', 'error'] as const) t.mock.method(console, kind, (line: string) => { logs.push(JSON.parse(line) as Record<string, unknown>); });
  let clock = Date.parse('2026-12-23T12:00:00.000Z');
  const now = () => new Date(clock), files = createMemoryImageFiles();
  const credits = {
    keep: async (spendId: string, usage: Readonly<Record<string, number>>) => { journal.push(`keep ${spendId} ${JSON.stringify(usage)}`); },
    giveBack: async (spendId: string, reason: string) => { journal.push(`give back ${spendId} ${reason}`); },
  };
  const records = createMemoryImageRecords(credits);
  const jobs = createImageJobs({ records, files, credits, make, now, start: start ?? (async id => { waiting.push(id); }) });
  const order = (spendId = 'hold-1', owner = OWNER) => jobs.order({ owner, spendId, style: 'realistic', order: '{"a":"design"}' });
  return { jobs, order, records, files, credits, journal, waiting, logs, pass: (ms: number) => { clock += ms; }, now };
}
const text = async (file: { body: ReadableStream<Uint8Array> } | null) => file && new Uint8Array(await new Response(file.body).arrayBuffer());

test('an order is noted and answered before the image exists; made in the background, it waits for its owner', async t => {
  const orders: string[] = [];
  const { jobs, order, files, journal, waiting } = desk(t, { make: async order => { orders.push(order); return PICTURE; } });
  const job = await order();
  assert.equal(job.status, 'making');
  assert.deepEqual([orders, journal, waiting], [[], [], [job.id]], 'nobody waits for the image, and nothing is settled yet');
  assert.equal(await jobs.open(OWNER, job.id), null, 'there is nothing to open yet');

  await jobs.run(job.id);
  assert.deepEqual(orders, ['{"a":"design"}']);
  assert.deepEqual(journal, ['keep hold-1 {"total_output_tokens":1700}']);
  const [listed] = await jobs.list(OWNER);
  assert.deepEqual([listed!.id, listed!.status, listed!.style], [job.id, 'ready', 'realistic']);
  const file = await jobs.open(OWNER, job.id);
  assert.equal(file!.mimeType, 'image/jpeg');
  assert.deepEqual(await text(file), new Uint8Array([1, 2, 3]));
  assert.equal(files.size(), 1, 'the design it was made from is not kept');
});

test('an image is kept for 7 days from the moment it is ready, then its file and its record go', async t => {
  const { jobs, order, files, pass, now } = desk(t);
  const job = await order();
  pass(MINUTE);
  await jobs.run(job.id);
  const ready = now().getTime();
  assert.equal((await jobs.list(OWNER))[0]!.expiresAt, new Date(ready + 7 * DAY).toISOString());
  pass(7 * DAY - 1);
  assert.equal(await jobs.removeExpired(), 0);
  assert.ok(await jobs.open(OWNER, job.id));
  pass(2);
  assert.equal(await jobs.removeExpired(), 1);
  assert.deepEqual([await jobs.list(OWNER), await jobs.open(OWNER, job.id), files.size()], [[], null, 0]);
});

test('an image that cannot be made gives the credits back once, with why, and keeps nothing of the design', async t => {
  const { jobs, order, files, journal } = desk(t, { make: async () => ({ made: false, reason: 'PROVIDER_ERROR' }) });
  const job = await order();
  await jobs.run(job.id);
  assert.deepEqual([(await jobs.list(OWNER))[0]!.status, (await jobs.list(OWNER))[0]!.failure], ['failed', 'PROVIDER_ERROR']);
  assert.deepEqual([journal, files.size()], [['give back hold-1 PROVIDER_ERROR'], 0]);
});

test('whatever else goes wrong while the image is made ends the same way: a maker that breaks, a part cut short, a design that is gone', async t => {
  const breaks = desk(t, { make: async () => { throw new Error('connect ECONNREFUSED 10.0.0.1'); } });
  await breaks.jobs.run((await breaks.order()).id);
  assert.deepEqual(breaks.journal, ['give back hold-1 GENERATION_FAILED']);
  assert.doesNotMatch(JSON.stringify([await breaks.jobs.list(OWNER)]), /10\.0\.0\.1/);

  const cut = desk(t);
  await cut.jobs.run((await cut.order()).id, async (part: Part, work) => { if (part.name === 'make') throw new Error('the server stopped'); return work(); });
  assert.deepEqual(cut.journal, ['give back hold-1 GENERATION_FAILED']);

  const gone = desk(t), lost = await gone.order();
  gone.pass(2 * DAY); await gone.files.removeExpired(gone.now());
  await gone.jobs.run(lost.id);
  assert.deepEqual(gone.journal, ['give back hold-1 GENERATION_FAILED']);
});

test('an image is made and paid for once, however often its job is started or a part of it repeated', async t => {
  let made = 0;
  const { jobs, order, journal, credits } = desk(t, { make: async () => { made++; return PICTURE; } });
  const job = await order();
  await jobs.run(job.id); await jobs.run(job.id);
  assert.deepEqual([made, journal.length], [1, 1]);

  // The ledger fails for a moment: the server repeats the last part, not the image.
  const second = await order('hold-2'), keep = credits.keep;
  let down = true;
  credits.keep = async (...said) => { if (down) { down = false; throw new Error('ledger down'); } await keep(...said); };
  const again: Step = async (part, work) => { for (let left = part.tries; ; left--) { try { return await work(); } catch (error) { if (left <= 1) throw error; } } };
  await jobs.run(second.id, again);
  assert.equal(made, 2);
  assert.deepEqual(journal.slice(1), ['keep hold-2 {"total_output_tokens":1700}']);
  assert.ok(await jobs.open(OWNER, second.id), 'and the image is still there');
});

test('the credits go back even while the file storage is down', async t => {
  const { jobs, order, files, journal } = desk(t, { make: async () => ({ made: false, reason: 'NO_IMAGE' }) });
  const job = await order();
  files.remove = async () => { throw new Error('storage down'); };
  await assert.rejects(jobs.run(job.id), /storage down/);
  assert.deepEqual(journal, ['give back hold-1 NO_IMAGE']);
});

test('nobody has an image whose credits could not be kept: it is ready and paid for, or neither', async t => {
  const { jobs, order, credits, pass, journal } = desk(t);
  const job = await order();
  credits.keep = async () => { throw new Error('ledger down'); };
  await assert.rejects(jobs.run(job.id), /ledger down/);
  assert.deepEqual([(await jobs.find(OWNER, job.id))!.status, await jobs.open(OWNER, job.id)], ['making', null]);
  pass(13 * MINUTE);
  await jobs.endOverdue();
  assert.deepEqual([(await jobs.find(OWNER, job.id))!.failure, journal], ['TIMEOUT', ['give back hold-1 TIMEOUT']]);
});

test('one failed try at storing does not lose an image the provider is paid for', async t => {
  const { jobs, order, files, journal } = desk(t), job = await order(), { put } = files;
  let tries = 0;
  files.put = async (...file) => { if (++tries === 1) throw new Error('storage hiccup'); await put(...file); };
  await jobs.run(job.id);
  assert.deepEqual([tries, journal], [2, ['keep hold-1 {"total_output_tokens":1700}']]);
  assert.ok(await jobs.open(OWNER, job.id));
});

test('one job the schedule cannot give up on does not keep the others waiting', async t => {
  const { jobs, order, records, journal, pass } = desk(t), { end } = records;
  const stuck = await order('hold-1'); await order('hold-2');
  records.end = async (id, ending) => { if (id === stuck.id) throw new Error('database down'); return end(id, ending); };
  pass(13 * MINUTE);
  await assert.rejects(jobs.endOverdue(), /database down/);
  assert.deepEqual(journal, ['give back hold-2 TIMEOUT']);
});

test('a job that never ends is given up on: its credits go back, and an image that arrives after all is thrown away, not charged', async t => {
  let arrive = (_: Making) => {};
  const { jobs, order, files, journal, pass } = desk(t, { make: () => new Promise<Making>(resolve => { arrive = resolve; }) });
  const job = await order(), running = jobs.run(job.id);
  pass(11 * MINUTE);
  assert.equal(await jobs.endOverdue(), 0, 'an image may take its time');
  pass(2 * MINUTE);
  assert.equal(await jobs.endOverdue(), 1);
  assert.equal(await jobs.endOverdue(), 0);
  assert.deepEqual([(await jobs.list(OWNER))[0]!.failure, journal], ['TIMEOUT', ['give back hold-1 TIMEOUT']]);
  await new Promise(setImmediate);
  arrive(PICTURE);
  await running;
  assert.deepEqual([(await jobs.list(OWNER))[0]!.status, journal.length, files.size()], ['failed', 1, 0]);
});

test('an order that cannot be started leaves nothing behind: no job, no file, the credits back', async t => {
  const { jobs, order, files, journal } = desk(t, { start: async () => { throw new Error('no runner'); } });
  await assert.rejects(order(), /no runner/);
  assert.deepEqual([await jobs.list(OWNER), files.size(), journal], [[], 0, ['give back hold-1 NOT_STARTED']]);
});

test('only its owner, on the business\'s own pages, sees, opens or deletes an image', async t => {
  const { jobs, order, files } = desk(t);
  const job = await order();
  await jobs.run(job.id);
  for (const other of [{ ...OWNER, userId: 'someone else' }, { ...OWNER, business: 'joinery' }]) {
    assert.deepEqual([await jobs.list(other), await jobs.find(other, job.id), await jobs.open(other, job.id), await jobs.remove(other, job.id)], [[], null, null, false]);
  }
  assert.equal((await jobs.find(OWNER, job.id))!.id, job.id);
  assert.equal(await jobs.remove(OWNER, job.id), true);
  assert.deepEqual([await jobs.list(OWNER), files.size()], [[], 0], 'deleted early, the file goes with it');
  assert.equal(await jobs.remove(OWNER, job.id), false);
});

test('an image still being made is not deleted: it was started, so it is paid for and will be there', async t => {
  const { jobs, order } = desk(t);
  const job = await order();
  assert.equal(await jobs.remove(OWNER, job.id), false);
  await jobs.run(job.id);
  assert.ok(await jobs.open(OWNER, job.id));
});

test('the newest image comes first', async t => {
  const { jobs, order, pass } = desk(t);
  const first = await order('hold-1'); pass(MINUTE);
  const second = await order('hold-2');
  assert.deepEqual((await jobs.list(OWNER)).map(job => job.id), [second.id, first.id]);
});
