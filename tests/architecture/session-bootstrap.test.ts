import '../helpers/vite-imports';
import { pageCatalogOf } from '../helpers/platform-catalog';
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { siteEntry } from '../../scripts/lib/site-entry';
import { createProject, type ProjectDocument } from '../../src/design/domain/project/project';
import { BrowserCopyError, UNREADABLE_COPY as UNREADABLE } from '../../src/saving/application/browser-copy';
import { BLOCKED_STORAGE_MESSAGE } from '../../src/saving/infrastructure/persistence/blocked-storage';
import { createBrowserDrafts } from '../../src/saving/infrastructure/persistence/browser-drafts';
import { PUBLIC_SUPABASE_PROJECT } from '../../src/kit/infrastructure/supabase/project-config';
import { SHARED_ELSEWHERE_MESSAGE, SHARED_UNAVAILABLE_MESSAGE } from '../../src/saving/infrastructure/supabase/project-repository';

/**
 * How the editor starts (`prepareSession`): who the person is, which design opens and what it says when something is in
 * the way. The real Supabase client runs against a server that stands in here (`fetch`), with this browser's storage and
 * its lock; nothing else is reached.
 */
const ACCOUNT = 'a0000000-0000-4000-8000-000000000002', GUEST = 'a0000000-0000-4000-8000-000000000001';
const TOKENS = 'sb-' + new URL(PUBLIC_SUPABASE_PROJECT.url).hostname.split('.')[0] + '-auth-token';
/** The page is FurniDraw's own. */
const UNDER = pageCatalogOf((await siteEntry()).source);

interface Row { readonly id: string; readonly owner: string; readonly document: unknown; readonly revision: number; readonly updated_at: string; readonly shared?: boolean }
/** The server: the rows it holds, what it refuses (a path that contains the key answers with the status), what it was asked, and
 * what goes on here while it is asked about a design. */
const server = { rows: [] as Row[], refuses: {} as Record<string, number>, elsewhere: false, asked: [] as string[], meanwhile: async () => {} };
/** This browser: what it keeps, the locks that were taken, and whether the page may use either. With cookies blocked the very
 * name of its storage throws, and so does a lock; a browser inside another app may have no storage at all. */
const browser = { kept: new Map<string, string>(), storage: 'open' as 'open' | 'blocked' | 'none', locks: [] as string[] };

const segment = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const tokensOf = (id: string, anonymous: boolean, use = 1) => ({
  access_token: `${segment({ alg: 'HS256', typ: 'JWT' })}.${segment({ sub: id, use, exp: 4102444800 })}.c2ln`, token_type: 'bearer', expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: `refresh-${id}-${use}`, user: { id, aud: 'authenticated', is_anonymous: anonymous, ...(anonymous ? {} : { email: 'account@studio.test' }), app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' },
});
const signedInAs = (id: string, anonymous = false) => { browser.kept.set(TOKENS, JSON.stringify(tokensOf(id, anonymous))); };

function answer(url: URL, body: Record<string, unknown>): unknown {
  const path = url.pathname, column = (name: string) => url.searchParams.get(name)?.slice(3);
  if (path === '/auth/v1/signup') return tokensOf(GUEST, true);
  if (path === '/auth/v1/token') { const id = String(body.refresh_token).replace(/^refresh-|-\d+$/g, ''); return tokensOf(id, id === GUEST, 2); }
  if (path === '/auth/v1/logout') return {};
  if (path === '/rest/v1/rpc/open_shared_session') return server.rows.filter(row => row.shared && row.id === body.p_id).map(row => ({ ...row, owner_id: row.owner }));
  if (path === '/rest/v1/rpc/shared_session_elsewhere') return server.elsewhere;
  if (path === '/rest/v1/credit_accounts') return [];
  assert.equal(path, '/rest/v1/design_sessions');
  return server.rows.filter(row => row.owner === column('owner_id') && (!column('id') || row.id === column('id'))).sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map(row => ({ ...row, name: (row.document as ProjectDocument).name }));
}
/** Every request, in few words: the path, and the design it is about. */
async function serve(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : input), body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
  const about = url.searchParams.get('id')?.slice(3) ?? body.p_id;
  server.asked.push(url.pathname.replace(/^\/(rest|auth)\/v1\//, '') + (typeof about === 'string' ? ' ' + about : ''));
  if (url.searchParams.has('id')) await server.meanwhile();
  const refused = Object.entries(server.refuses).find(([part]) => (url.pathname + url.search).includes(part));
  return refused ? Response.json({ message: 'refused by the test' }, { status: refused[1] }) : Response.json(answer(url, body));
}
const refuseBlocked = () => { if (browser.storage === 'blocked') throw new DOMException('Access is denied for this document.', 'SecurityError'); };
const storage: Storage = {
  get length() { return browser.kept.size; }, key: index => [...browser.kept.keys()][index] ?? null, getItem: key => browser.kept.get(key) ?? null,
  setItem: (key, value) => { browser.kept.set(key, value); }, removeItem: key => { browser.kept.delete(key); }, clear: () => { browser.kept.clear(); },
};
const locks = { request: async (name: string, ...rest: unknown[]) => { refuseBlocked(); browser.locks.push(name); return await (rest.at(-1) as (lock: object) => unknown)({ name }); } };
const nothing = () => {};
// Each start is a page of its own, so the client's word on finding another in the same page is left out.
console.warn = nothing;
for (const [name, value] of Object.entries({
  window: { addEventListener: nothing, removeEventListener: nothing, location: { href: 'https://studio.test/editor/' } }, document: { addEventListener: nothing, removeEventListener: nothing, visibilityState: 'hidden' },
  navigator: { locks }, fetch: serve, BroadcastChannel: undefined,
})) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => { refuseBlocked(); return browser.storage === 'none' ? null : storage; } });

const { prepareSession, renewAccount } = await import('../../src/app/session-bootstrap');
type Session = Awaited<ReturnType<typeof prepareSession>>;
const open = (query = '', { starter = null, designLink = true, cloud = true }: { starter?: ProjectDocument | null; designLink?: boolean; cloud?: boolean } = {}) =>
  prepareSession(UNDER, new URL('https://studio.test/editor/' + query), starter, designLink, cloud);

beforeEach(() => {
  Object.assign(server, { rows: [], refuses: {}, elsewhere: false, asked: [], meanwhile: async () => {} });
  Object.assign(browser, { storage: 'open', locks: [] });
  browser.kept.clear();
});
const inCloud = (id: string, over: Partial<Row> = {}, name = 'Design ' + id) => {
  const row = { id, owner: ACCOUNT, document: createProject(id, name), revision: 3, updated_at: '2026-12-10T12:00:00Z', ...over };
  server.rows.push(row);
  return row;
};
const draftsOf = (scope: string) => createBrowserDrafts(UNDER.studioCtx, storage, scope);
/** This browser's own copy of a design: the one open last, unless `active` is false. */
const inBrowser = (scope: string, id: string, expectedRevision: number | null, name = 'Design ' + id, active = true) =>
  draftsOf(scope).write({ document: createProject(id, name), expectedRevision }, active);
/** What a person sees of a start: the design that opens, whether it stands in the cloud as it is, and what is said. */
const seen = ({ draft, saved, deferCreation, warning, sharedSession }: Session) =>
  ({ name: draft.document.name, revision: draft.expectedRevision, saved, deferCreation, warning, sharedSession });
const UNTITLED = { name: 'Untitled design', revision: null, saved: false, deferCreation: true, warning: null, sharedSession: null };
const isNew = (id: string) => assert.match(id, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);

test('a first visit makes a guest, one tab at a time, and opens an empty design that is not saved yet', async () => {
  const session = await open();
  assert.deepEqual(seen(session), UNTITLED);
  isNew(session.draft.document.id);
  assert.equal(session.user?.id, GUEST);
  assert.equal(session.user?.is_anonymous, true);
  assert.deepEqual(session.handover, { status: 'none' });
  assert.ok(browser.locks.includes('wardrobe-identity'));
  assert.deepEqual(server.asked, ['signup', 'design_sessions']);
  assert.equal(session.page, UNDER);
  assert.ok(session.client && session.repository);
  // The browser's copies are kept under this identity.
  await session.drafts.write(session.draft);
  assert.equal(draftsOf(GUEST).read()?.document.id, session.draft.document.id);
});

test('a guest who returns is the same guest, and what this browser kept from before it had one opens as a new design of theirs', async () => {
  signedInAs(GUEST, true);
  await inBrowser('guest', 'offline', 4, 'Made offline');
  const session = await open();
  assert.equal(session.user?.id, GUEST);
  assert.deepEqual(seen(session), { ...UNTITLED, name: 'Made offline' });
  assert.notEqual(session.draft.document.id, 'offline');
  isNew(session.draft.document.id);
  assert.deepEqual(server.asked, ['design_sessions'], 'nobody signs in again');
});

test('a signed-in person opens the design of last time, or their newest one', async () => {
  signedInAs(ACCOUNT);
  inCloud('older', { updated_at: '2026-12-01T12:00:00Z', revision: 7 }); inCloud('newer');
  const newest = { name: 'Design newer', revision: 3, saved: true, deferCreation: false, warning: null, sharedSession: null };
  assert.deepEqual(seen(await open()), newest);
  await inBrowser(ACCOUNT, 'older', 7);
  const last = await open();
  assert.deepEqual(seen(last), { ...newest, name: 'Design older', revision: 7 });
  assert.equal(last.user?.id, ACCOUNT);
  // This browser's copy is ahead of the cloud's: it opens, and is to be saved.
  await inBrowser(ACCOUNT, 'older', 7, 'Changed since');
  assert.deepEqual(seen(await open()), { ...newest, name: 'Changed since', revision: 7, saved: false });
  // The cloud's is ahead: the copy still opens, and the saving finds out.
  await inBrowser(ACCOUNT, 'older', 6);
  assert.deepEqual(seen(await open()), { ...newest, name: 'Design older', revision: 6, saved: false });
});

test('a design that was removed elsewhere does not come back, and one that never reached the cloud does', async () => {
  signedInAs(ACCOUNT);
  await inBrowser(ACCOUNT, 'removed', 2);
  assert.deepEqual(seen(await open()), UNTITLED);
  inCloud('newer');
  assert.equal((await open()).draft.document.id, 'newer');
  await inBrowser(ACCOUNT, 'unsent', null);
  assert.deepEqual(seen(await open()), { ...UNTITLED, name: 'Design unsent', deferCreation: false }, 'it is in this browser: it is no new design');
});

test('when the cloud does not answer, this browser\'s copy opens and the person is told', async () => {
  signedInAs(ACCOUNT);
  inCloud('mine');
  await inBrowser(ACCOUNT, 'mine', 3);
  server.refuses = { design_sessions: 500 };
  const local = { name: 'Design mine', revision: 3, saved: false, deferCreation: false, warning: 'Cloud save unavailable. Local draft restored.', sharedSession: null };
  assert.deepEqual(seen(await open()), local);
  assert.deepEqual(seen(await open('?session=mine')), local);
  assert.deepEqual(seen(await open('?project=mine')), local);
  // A design this browser has no copy of cannot be opened: the page says so.
  await assert.rejects(open('?session=other'), /refused by the test/);
  // With no copy at all a new design opens, and nothing is said.
  browser.kept.clear(); signedInAs(ACCOUNT);
  assert.deepEqual(seen(await open()), UNTITLED);
});

test('a copy that cannot be read is told of and kept, and the newest design opens instead', async () => {
  signedInAs(ACCOUNT);
  const key = `wardrobe:draft:${ACCOUNT}:broken`;
  browser.kept.set(key, '{"document":{}}'); browser.kept.set(`wardrobe:active:${ACCOUNT}`, 'broken');
  assert.deepEqual(seen(await open()), { ...UNTITLED, warning: UNREADABLE });
  inCloud('newer');
  assert.deepEqual(seen(await open()), { name: 'Design newer', revision: 3, saved: true, deferCreation: false, warning: UNREADABLE, sharedSession: null });
  assert.equal(browser.kept.get(key), '{"document":{}}');
});

test('a design of one\'s own opens by its address: this browser\'s copy where it has one', async () => {
  signedInAs(ACCOUNT);
  inCloud('mine');
  await inBrowser(ACCOUNT, 'other', null);
  const stored = { name: 'Design mine', revision: 3, saved: true, deferCreation: false, warning: null, sharedSession: null };
  assert.deepEqual(seen(await open('?session=mine')), stored);
  await inBrowser(ACCOUNT, 'mine', 3, 'Changed since', false);
  assert.deepEqual(seen(await open('?session=mine')), { ...stored, name: 'Changed since', saved: false });
  // `session` is asked before the older name of the same, `project`.
  assert.equal((await open('?project=other&session=mine')).draft.document.id, 'mine');
});

test('a design that never reached the cloud opens by its address too, and one that was removed there does not', async () => {
  signedInAs(ACCOUNT);
  inCloud('newest');
  await inBrowser(ACCOUNT, 'paid-from', null);
  await inBrowser(ACCOUNT, 'removed', 2, 'Removed', false);
  assert.deepEqual(seen(await open('?session=paid-from&checkout=success&order=1')), { ...UNTITLED, name: 'Design paid-from', deferCreation: false });
  assert.equal((await open('?session=removed')).sharedSession, 'invalid');
});

test('a shared design opens as the reader\'s own copy, with a new identity and a name that says so', async () => {
  signedInAs(ACCOUNT);
  await inBrowser(ACCOUNT, 'mine', null);
  inCloud('theirs', { owner: 'someone-else', shared: true });
  const session = await open('?session=theirs');
  assert.deepEqual(seen(session), { ...UNTITLED, name: 'Design theirs · Copy', sharedSession: 'opened' });
  isNew(session.draft.document.id);
  assert.deepEqual(server.asked, ['design_sessions theirs', 'rpc/open_shared_session theirs']);
  inCloud('long', { owner: 'someone-else', shared: true }, 'n'.repeat(120));
  assert.equal((await open('?session=long')).draft.document.name, 'n'.repeat(113) + ' · Copy');
});

test('a shared link that does not open says why, over the person\'s own work', async () => {
  signedInAs(ACCOUNT);
  inCloud('mine');
  const own = { name: 'Design mine', revision: 3, saved: true, deferCreation: false, warning: SHARED_UNAVAILABLE_MESSAGE, sharedSession: 'invalid' };
  assert.deepEqual(seen(await open('?session=gone')), own);
  assert.deepEqual(server.asked, ['design_sessions gone', 'rpc/open_shared_session gone', 'rpc/shared_session_elsewhere gone', 'design_sessions', 'design_sessions mine']);
  server.elsewhere = true;
  assert.deepEqual(seen(await open('?session=gone')), { ...own, warning: SHARED_ELSEWHERE_MESSAGE });
  // What opening their own work has to say comes first.
  await inBrowser(ACCOUNT, 'mine', 3);
  server.refuses = { 'id=eq.mine': 500 };
  assert.deepEqual(seen(await open('?session=gone')), { ...own, saved: false, warning: 'Cloud save unavailable. Local draft restored.' });
});

test('after signing in, the guest\'s work is offered, and a link to one of its designs opens the account\'s own meanwhile', async () => {
  signedInAs(ACCOUNT);
  inCloud('mine');
  const remembered = { id: GUEST, accessToken: 'guest-token', refreshToken: 'guest-refresh', expiresAt: Date.now() + 3_600_000 };
  browser.kept.set('wardrobe:account:guest', JSON.stringify(remembered));
  inCloud('guests', { owner: GUEST, document: { ...createProject('guests', 'Hallway'), maxReach: 210 } });
  const session = await open('?session=guests');
  assert.deepEqual(session.handover, { status: 'offer', designs: [{ id: 'guests', name: 'Hallway' }], credits: 0 });
  assert.deepEqual(seen(session), { name: 'Design mine', revision: 3, saved: true, deferCreation: false, warning: null, sharedSession: null });
  assert.ok(!server.asked.some(asked => asked.startsWith('rpc/')), 'nobody asks whether it is shared');
  // Not checked yet: the same, and it is asked again next time.
  server.refuses = { credit_accounts: 500 };
  const unchecked = await open('?session=guests');
  assert.deepEqual([unchecked.handover, unchecked.draft.document.id, unchecked.sharedSession], [{ status: 'pending' }, 'mine', null]);
});

test('a guest\'s design that never reached the cloud is offered after signing in too, not dropped with the guest', async () => {
  signedInAs(ACCOUNT);
  browser.kept.set('wardrobe:account:guest', JSON.stringify({ id: GUEST, accessToken: 'guest-token', refreshToken: 'guest-refresh', expiresAt: Date.now() + 3_600_000 }));
  await draftsOf(GUEST).write({ document: { ...createProject('unsent', 'Hallway'), maxReach: 210 }, expectedRevision: null });
  await inBrowser(GUEST, 'nothing-done', null, 'Untitled design', false);
  assert.deepEqual((await open()).handover, { status: 'offer', designs: [{ id: 'unsent', name: 'Hallway' }], credits: 0 });
  assert.ok(draftsOf(GUEST).read('unsent'));
});

test('without an identity the design stays in this browser: said, and only a design kept here opens by its address', async () => {
  server.refuses = { signup: 500 };
  const warning = 'Cloud save unavailable. Edit in this browser.';
  const session = await open();
  assert.deepEqual(seen(session), { ...UNTITLED, warning });
  assert.deepEqual([session.user, session.repository, session.handover.status, !!session.client], [null, null, 'none', true]);
  await inBrowser('guest', 'local', null);
  assert.deepEqual(seen(await open()), { ...UNTITLED, name: 'Design local', deferCreation: false, warning });
  await inBrowser('guest', 'second', null, 'Second', false);
  assert.deepEqual(seen(await open('?session=second')), { ...UNTITLED, name: 'Second', deferCreation: false, warning });
  // A copy that cannot be read is what the person has to know first.
  browser.kept.set('wardrobe:draft:guest:local', '{"document":{}}');
  assert.deepEqual(seen(await open()), { ...UNTITLED, warning: UNREADABLE });
  await assert.rejects(open('?session=elsewhere'), /^Error: This design is not available in this browser while cloud saving is unavailable\.$/);
});

test('a page that saves nothing in the cloud asks no server, and keeps its designs in this browser', async () => {
  signedInAs(ACCOUNT);
  const session = await open('', { cloud: false });
  assert.deepEqual(seen(session), UNTITLED);
  assert.deepEqual([session.client, session.user, session.repository], [null, null, null]);
  await session.drafts.write(session.draft);
  assert.deepEqual(seen(await open('', { cloud: false })), { ...UNTITLED, deferCreation: false });
  await assert.rejects(open('?session=mine', { cloud: false }), /not available in this browser/);
  assert.deepEqual(server.asked, []);
  assert.equal(session.switched(), false);
});

test('a browser that keeps nothing for the page still opens a design, whatever the address asks for, and says what to do', async () => {
  for (const [storage, cloud] of [['blocked', true], ['blocked', false], ['none', false]] as const) for (const query of ['', '?session=mine']) {
    browser.storage = storage;
    const session = await open(query, { cloud });
    assert.deepEqual(seen(session), { ...UNTITLED, warning: BLOCKED_STORAGE_MESSAGE }, `${storage} ${cloud} ${query}`);
    assert.throws(() => session.drafts.write(session.draft), BrowserCopyError);
  }
});

test('what was kept from before there was an identity does not stop the start when it cannot be read', async () => {
  signedInAs(GUEST, true);
  browser.kept.set('wardrobe:draft:guest:broken', 'cut sho'); browser.kept.set('wardrobe:active:guest', 'broken');
  assert.deepEqual(seen(await open()), { ...UNTITLED, warning: UNREADABLE });
  assert.equal(browser.kept.get('wardrobe:draft:guest:broken'), 'cut sho');
});

test('a design whose copy here cannot be read opens as the cloud has it, and the copy stays out of the way of its next save', async () => {
  signedInAs(ACCOUNT);
  inCloud('mine');
  const key = `wardrobe:draft:${ACCOUNT}:mine`, stored = { name: 'Design mine', revision: 3, saved: true, deferCreation: false, warning: null, sharedSession: null };
  for (const query of ['?session=mine', '']) {
    browser.kept.set(key, 'cut sho'); browser.kept.set(`wardrobe:active:${ACCOUNT}`, 'mine');
    const session = await open(query);
    assert.deepEqual(seen(session), { ...stored, warning: UNREADABLE }, query);
    await session.drafts.write(session.draft);
    assert.ok([...browser.kept.values()].includes('cut sho'), 'it is still stored');
    assert.deepEqual(seen(await open(query)), stored, 'told once');
  }
  // With no cloud to ask there is only the copy: a new design opens, where trying again would find the same.
  signedInAs(GUEST, true); browser.kept.set('wardrobe:draft:guest:mine', 'cut sho');
  assert.deepEqual(seen(await open('?session=mine', { cloud: false })), { ...UNTITLED, warning: UNREADABLE });
  assert.equal(browser.kept.get('wardrobe:draft:guest:mine'), 'cut sho');
});

test('what another tab writes of a design while the cloud is asked for it is what opens', async () => {
  signedInAs(ACCOUNT);
  inCloud('mine');
  await inBrowser(ACCOUNT, 'mine', 3, 'As it was');
  server.meanwhile = () => inBrowser(ACCOUNT, 'mine', 3, 'As it was left');
  assert.equal((await open('?session=mine')).draft.document.name, 'As it was left');
  await inBrowser(ACCOUNT, 'mine', 3, 'As it was');
  server.refuses = { design_sessions: 400 };
  assert.equal((await open('?session=mine')).draft.document.name, 'As it was left');
});

test('the newest design, opened as the last one cannot be, has what was changed in it here and not saved yet', async () => {
  signedInAs(ACCOUNT);
  inCloud('newest');
  await inBrowser(ACCOUNT, 'newest', 3, 'Changed here');
  browser.kept.set(`wardrobe:draft:${ACCOUNT}:last`, 'cut sho'); browser.kept.set(`wardrobe:active:${ACCOUNT}`, 'last');
  const opened = { name: 'Changed here', revision: 3, saved: false, deferCreation: false, warning: UNREADABLE, sharedSession: null };
  assert.deepEqual(seen(await open()), opened);
  // Left behind by the cloud, the copy here is not the newest: the cloud's opens.
  server.rows[0] = { ...server.rows[0]!, revision: 4 };
  assert.deepEqual(seen(await open()), { ...opened, name: 'Design newest', revision: 4, saved: true });
});

test('a starter opens as it is given, unless the address names a design; a design in the link opens over an empty one', async () => {
  signedInAs(ACCOUNT);
  inCloud('mine');
  const starter = createProject('starter', 'A wardrobe to start with');
  assert.deepEqual(seen(await open('', { starter })), { ...UNTITLED, name: 'A wardrobe to start with' });
  assert.deepEqual(server.asked, [], 'their own work is not looked up');
  assert.equal((await open('?session=mine', { starter })).draft.document.id, 'mine');
  server.asked = [];
  for (const link of ['#design=abc', '#spec=abc', '#x=1&design=abc', '?session=mine#spec=abc']) assert.deepEqual(seen(await open(link)), UNTITLED, link);
  assert.deepEqual(server.asked, []);
  // Where the business has no design links, one is not read: the person's own work opens. A spec link stays.
  assert.equal((await open('#design=abc', { designLink: false })).draft.document.id, 'mine');
  assert.deepEqual(seen(await open('#spec=abc', { designLink: false })), UNTITLED);
});

test('another tab that signs in or out is noticed, and a guest\'s newer tokens are kept for the handover', async () => {
  signedInAs(GUEST, true);
  browser.kept.set('wardrobe:account:guest', JSON.stringify({ id: GUEST, accessToken: 'old', refreshToken: 'old', expiresAt: 0 }));
  const session = await open();
  await session.client!.auth.refreshSession();
  assert.equal(session.switched(), false, 'the same guest');
  assert.equal((JSON.parse(browser.kept.get('wardrobe:account:guest')!) as { refreshToken: string }).refreshToken, `refresh-${GUEST}-2`);
  await session.client!.auth.signOut();
  assert.equal(session.switched(), true);
});

test('an account the server does not take is renewed; only a session that is over counts as nobody signed in', async () => {
  const renew = async (id: string | null) => {
    browser.kept.clear(); server.asked = [];
    if (id) signedInAs(id, id === GUEST);
    const { client } = await open();
    server.asked = [];
    return renewAccount(client);
  };
  assert.equal(await renewAccount(null), false);
  assert.equal(await renew(GUEST), false);
  assert.deepEqual(server.asked, [], 'a guest has no account to renew');
  assert.equal(await renew(ACCOUNT), true);
  assert.deepEqual(server.asked, ['token']);
  server.refuses = { 'auth/v1/token': 400 };
  assert.equal(await renew(ACCOUNT), false, 'the session is over');
  for (const passing of [429, 500]) {
    server.refuses = { 'auth/v1/token': passing };
    await assert.rejects(renew(ACCOUNT), 'it may work in a moment');
  }
});
