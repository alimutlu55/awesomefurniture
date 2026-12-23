import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { designImageMiddleware } from '../../scripts/design-image-dev';
import worker, { type WorkerEnvironment } from '../../src/app/worker';
import { agentMcpServer, handleAgentMcp } from '../../src/assistants/app/agent-mcp';
import { specLinkMade } from '../../src/assistants/app/agent-design';
import { agentVisitor } from '../../src/usage/domain/agent-visitors';
import { agentFetch, recordAgentFetch } from '../../src/usage/infrastructure/agent-fetches';
import { createAnalyticsRuntime } from '../../src/usage/infrastructure/analytics-store';
import { requestBusiness } from '../../src/setup/infrastructure/business/entry-catalog';
import { AGENT_MCP_PATH, entryRoute } from '../../src/setup/infrastructure/business/entry-serving';
import { MCP_STATELESS_VERSION, MCP_VERSIONS } from '../../src/assistants/infrastructure/mcp-http';
import { protectRequest } from '../../src/kit/infrastructure/http/request-security';
import { FURNIDRAW_BUSINESS } from './furnidraw-business';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { agentDesignsFor } from '../../src/assistants/infrastructure/supabase/agent-designs';
import { memoryDesignStores, type AgentDesignStores } from '../../src/spec/application/agent-design-store';
import { CATALOG_TOPICS } from '../../src/assistants/app/agent-catalog-topics';
import { COLLECTIONS } from '../../src/setup/domain/collections';
import { editorEntry } from '../../src/website/presentation/entry-route';
import { siteAssets } from './site-assets';
import type { BoardDecorSKU } from '../../src/catalogue/domain/materials/decor-types';

/**
 * The agents' MCP server (`/mcp`). No catalog is installed in this file: the server answers from the request's business
 * alone (B06, B90), so every design here is built with nothing installed, as the Worker builds it.
 */
const ORIGIN = 'https://furnidraw.com';
const env = { CREDITS_MODE: 'test' };
const memory = () => createAnalyticsRuntime(env, { allowTest: true })!.memory!;

type Rpc = { result?: Record<string, any>; error?: { code: number; message: string; data?: any } };
async function post(body: unknown, { headers = {}, business = FURNIDRAW_BUSINESS, designs = kept }: { headers?: Record<string, string>; business?: typeof FURNIDRAW_BUSINESS; designs?: AgentDesignStores | null } = {}) {
  const response = await handleAgentMcp(new Request(ORIGIN + AGENT_MCP_PATH, { method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body) }), env, { business, allowTest: true, designs });
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: (text ? JSON.parse(text) : null) as Rpc | null };
}
const call = (name: string, args: unknown, options?: Parameters<typeof post>[1]) =>
  post({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name, arguments: args } }, options);
const known = () => studioContext(FURNIDRAW_BUSINESS.catalog);
const BEDROOM = { specVersion: 1, room: { template: 'bedroom' }, wardrobes: [{ against: 1, width: 240, steps: [{ do: 'bays', count: 2 }, { do: 'place-fitting', bay: 1, kind: 'short', from: 0, height: 90 }, { do: 'place-fitting', bay: 2, kind: 'shoe', from: 0, height: 20 }] }] };
/** The designs this file's calls keep: in memory, as the dev server keeps them. */
const kept = memoryDesignStores();
const answer = async (name: string, args: unknown, options?: Parameters<typeof post>[1]) => {
  const body = (await call(name, args, options)).body!;
  assert.ok(body.result, `${name}: ${JSON.stringify(body.error)}`);
  const result = body.result!;
  return { failed: result.isError as boolean, value: result.structuredContent as any };
};
const started = async (args: unknown, options?: Parameters<typeof post>[1]) => {
  const { failed, value } = await answer('start_design', args, options);
  assert.equal(failed, false, JSON.stringify(value));
  return value as { design: string; revision: number; pieces: any[] };
};

test('a client that starts with initialize is answered, told how to work, and lists the tools', async () => {
  const started = await post({ jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude-ai', version: '1' } } });
  assert.equal(started.status, 200);
  assert.equal(started.body!.result!.protocolVersion, '2025-06-18');
  assert.deepEqual(started.body!.result!.capabilities, { tools: {} });
  assert.match(started.body!.result!.instructions, /Read guide first/);
  assert.equal(started.body!.result!.serverInfo.title, `${FURNIDRAW_BUSINESS.entry.studio.name}: furniture design`);
  // A version it does not know is answered with the newest handshake version, for the client to accept or leave.
  const unknown = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-01-01' } });
  assert.equal(unknown.body!.result!.protocolVersion, '2025-11-25');

  assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  assert.deepEqual((await post({ jsonrpc: '2.0', id: 2, method: 'ping' })).body!.result, {});

  const listed = await post({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, { headers: { 'MCP-Protocol-Version': '2025-06-18' } });
  const tools = listed.body!.result!.tools as { name: string; inputSchema: any; annotations: any }[];
  assert.deepEqual(tools.map(tool => tool.name), ['guide', 'catalog', 'start_design', 'view_design', 'actions', 'apply', 'check', 'make', 'share']);
  assert.ok(tools.every(tool => tool.inputSchema.type === 'object'));
  // What only reads says so; what keeps or changes a design does not.
  assert.deepEqual(tools.filter(tool => !tool.annotations.readOnlyHint).map(tool => tool.name), ['start_design', 'apply', 'share']);
  assert.ok(JSON.stringify(listed.body!.result!).length < 12_000, 'the list stays small: the names come from catalog and actions');
  assert.equal(listed.body!.result!.resultType, undefined, 'the stateless fields stay out of an earlier revision\'s answers');
});

test('the stateless revision: discover, the version in every request, headers that must agree', async () => {
  const meta = { 'io.modelcontextprotocol/protocolVersion': MCP_STATELESS_VERSION, 'io.modelcontextprotocol/clientCapabilities': {} };
  const headers = { 'MCP-Protocol-Version': MCP_STATELESS_VERSION };
  const found = await post({ jsonrpc: '2.0', id: 1, method: 'server/discover', params: { _meta: meta } }, { headers: { ...headers, 'Mcp-Method': 'server/discover' } });
  assert.equal(found.body!.result!.resultType, 'complete');
  assert.deepEqual(found.body!.result!.supportedVersions, MCP_VERSIONS);
  assert.equal(found.body!.result!._meta['io.modelcontextprotocol/serverInfo'].name, 'design-studio');
  assert.equal(found.body!.result!.cacheScope, 'public');

  const listed = await post({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: { _meta: meta } }, { headers });
  assert.equal(listed.body!.result!.resultType, 'complete');
  assert.ok(listed.body!.result!.ttlMs > 0);

  const linked = await post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'guide', arguments: {}, _meta: meta } },
    { headers: { ...headers, 'Mcp-Method': 'tools/call', 'Mcp-Name': 'guide' } });
  assert.equal(linked.body!.result!.resultType, 'complete');

  const wrongTool = await post({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'guide', arguments: {}, _meta: meta } },
    { headers: { ...headers, 'Mcp-Name': 'catalog' } });
  assert.deepEqual([wrongTool.status, wrongTool.body!.error!.code], [400, -32020]);
  const wrongVersion = await post({ jsonrpc: '2.0', id: 5, method: 'tools/list', params: { _meta: meta } }, { headers: { 'MCP-Protocol-Version': '2025-11-25' } });
  assert.deepEqual([wrongVersion.status, wrongVersion.body!.error!.code], [400, -32020]);
  const unsupported = await post({ jsonrpc: '2.0', id: 6, method: 'tools/list' }, { headers: { 'MCP-Protocol-Version': '2031-01-01' } });
  assert.deepEqual([unsupported.status, unsupported.body!.error!.code], [400, -32022]);
  assert.deepEqual(unsupported.body!.error!.data, { supported: MCP_VERSIONS, requested: '2031-01-01' });
  const missing = await post({ jsonrpc: '2.0', id: 7, method: 'resources/list', params: { _meta: meta } }, { headers });
  assert.deepEqual([missing.status, missing.body!.error!.code], [404, -32601]);
});

test('guide is one page on how to work; with "spec" it is the design spec in full, the guide the site gives', async () => {
  const short = (await call('guide', {})).body!.result!.content[0].text as string;
  // One page still, now with what an agent had to find out by trying: the units, one apply at a time, what undo takes
  // back, how to read warnings and fix findings, and what the tools do not do (agent-mcp-clarity.test.ts).
  // Building from measurements (a plan's own x and z, a wall's two faces, the drawings) added a few lines; the rest of it
  // is its own topic, so the page stays one page. How to read an answer in numbers (what changed, what is free, what is
  // inside) added a few more: they save an agent a whole view of the design after every change.
  // What each part belongs to and what is round a piece (2026-12-22) are a few lines more, or they are read as noise.
  assert.ok(short.length < 8500, `${short.length} characters`);
  const measured = (await call('guide', { topic: 'measurements' })).body!.result!.content[0].text as string;
  assert.match(measured, /^# Building from measurements/);
  for (const action of ['add-wall', 'move-corner', 'place-shelf', 'place-fitting', 'door-across']) assert.ok(measured.includes('`' + action + '`'), `it names ${action}`);
  for (const tool of ['catalog', 'start_design', 'actions', 'apply', 'view_design', 'share']) assert.match(short, new RegExp(`\\*\\*${tool}\\*\\*`));
  const spec = (await call('guide', { topic: 'spec' })).body!.result!.content[0].text as string;
  assert.match(spec, /^# FurniDraw: guide for AI agents/);
  assert.match(spec, /`\/mcp` is an MCP server/);
});

test('catalog lists every item the studio offers, in every collection, with its id and name', async () => {
  const topics = (await answer('catalog', {})).value.topics as { topic: string; items: number }[];
  assert.deepEqual(topics.map(t => t.topic), CATALOG_TOPICS.map(t => t.key));
  const known = studioContext(FURNIDRAW_BUSINESS.catalog), listed = new Map<string, Set<string>>();
  for (const topic of CATALOG_TOPICS) {
    const ids = new Set<string>();
    for (let page = 1; ; page++) {
      const { value } = await answer('catalog', { topic: topic.key, page });
      for (const item of value.items) { assert.ok(item.id && item.name, JSON.stringify(item)); ids.add(item.id); }
      if (page >= value.pages) break;
    }
    for (const key of topic.collections) listed.set(key, ids);
  }
  // Every collection a profile states item by item is listed under a topic, and every item it offers is there.
  for (const { key } of COLLECTIONS) {
    assert.ok(listed.has(key), `no catalog topic lists ${key}`);
    for (const entry of known.offered(key as never)) {
      if (key === 'fittings' && entry.id === 'void') continue;
      // A board's other thickness is listed as the board: the part takes the thickness it is cut in (thicker-boards.test.ts).
      const board = key === 'materials' ? (entry.item as unknown as BoardDecorSKU).stockOf : undefined;
      assert.ok(listed.get(key)!.has(board ?? entry.id), `catalog does not list ${key} ${entry.id}`);
    }
  }
});

test('catalog narrows by part, words and the nearest colour, and points a picture at the site', async () => {
  const { value } = await answer('catalog', { topic: 'finishes', part: 'worktop', colour: '#f2f2f2' });
  assert.ok(value.total > 0 && value.items.every((f: { parts: string[] }) => f.parts.includes('worktop')));
  assert.ok(value.items.slice(0, 3).every((f: { hex: string }) => parseInt(f.hex.slice(1, 3), 16) > 200), 'light ones first');
  assert.ok(value.items.filter((f: { picture?: string }) => f.picture).every((f: { picture: string }) => f.picture.startsWith(ORIGIN + '/')));
  const styles = (await answer('catalog', { topic: 'door-styles' })).value.items;
  assert.ok(styles.filter((s: { type?: string }) => !s.type).every((s: { description: string }) => s.description.length > 10), 'each door style says what it looks like');
  assert.equal((await answer('catalog', { topic: 'storage-pieces', search: 'tv' })).value.items[0].id, 'tv-unit');
  assert.equal((await answer('catalog', { topic: 'nothing' })).failed, true);
});

test('a design is started, changed by actions all or none, refused with the action and what is allowed, undone and shared', async () => {
  const { design, revision } = await started({ room: { width: 420, depth: 360, height: 255 } });
  assert.match(design, /^agent-[0-9a-f]{32}$/);
  const room = (await answer('actions', { design })).value;
  assert.ok(room.actions.some((a: { do: string }) => a.do === 'add'));
  let changed = await answer('apply', { design, revision, actions: [{ do: 'add', wardrobe: { against: 1, from: 20, width: 200, height: 240, depth: 60 } }] });
  assert.equal(changed.failed, false, JSON.stringify(changed.value));
  assert.deepEqual([changed.value.revision, changed.value.changed.pieces[0].kind], [2, 'wardrobe']);

  // A piece's actions: every value a choice takes there, and what cannot be done now with the reason.
  const piece = (await answer('actions', { design, piece: 1 })).value;
  const handle = piece.actions.find((a: { do: string }) => a.do === 'handle');
  assert.deepEqual(handle.fields.kind.values, known().offered('handles').map(h => h.id));
  assert.ok(handle.fields.size.by.kind.bar.length > 1, 'a handle\'s sizes follow the handle');
  assert.equal(piece.actions.some((a: { do: string }) => a.do === 'plinth-height'), false, 'a kitchen setting is not offered on a wardrobe');

  const wrong = await answer('apply', { design, revision: 2, actions: [{ do: 'bays', piece: 1, count: 2 }, { do: 'finish', piece: 1, part: 'fronts', decor: 'walnut-xyz' }] });
  assert.equal(wrong.failed, true);
  assert.equal(wrong.value.problems[0].path, 'actions[1].decor');
  assert.match(wrong.value.problems[0].message, /"topic":"finishes","part":"fronts"/);
  const hinged = await answer('apply', { design, revision: 2, actions: [{ do: 'door-kind', piece: 1, kind: 'hinged' }] });
  assert.match(hinged.value.problems[0].message, /200 cm wide.*partition/, 'one opening too wide for a pair takes no hinged doors, and says so');
  const twice = await started({ spec: { specVersion: 1, wardrobes: [{ width: 100, height: 230, depth: 60 }] } });
  const both = await answer('apply', { design: twice.design, revision: 1, actions: [{ do: 'door-kind', piece: 1, kind: 'hinged' }, { do: 'doors', piece: 1, layout: 'bay' }] });
  assert.equal(both.failed, false, 'a layout the doors already make is no failure: ' + JSON.stringify(both.value));
  assert.equal((await answer('view_design', { design })).value.revision, 2, 'nothing of a refused change is kept');

  changed = await answer('apply', { design, revision: 2, actions: [{ do: 'bays', piece: 1, count: 3 }, { do: 'doors', piece: 1, layout: 'bay' }, { do: 'door-style', piece: 1, style: 'shaker' },
    { do: 'finish', piece: 1, part: 'fronts', decor: 'egger-u560-st9' }, { do: 'handle', piece: 1, kind: 'knob', finish: 'matte_black' }] });
  assert.equal(changed.failed, false, JSON.stringify(changed.value));
  const viewed = (await answer('view_design', { design, piece: 1 })).value;
  assert.deepEqual([viewed.dress.fronts.kind, viewed.dress.fronts.style, viewed.dress.finishes.fronts, viewed.dress.handle.kind, viewed.dress.handle.finish], ['hinged', 'shaker', 'egger-u560-st9', 'knob', 'matte_black']);

  // A change made from an older look is refused, not written over the newer one.
  assert.match((await answer('apply', { design, revision: 2, actions: [{ do: 'remove', piece: 1 }] })).value.problems[0].message, /revision 3/);
  const undone = await answer('apply', { design, revision: 3, actions: [{ do: 'undo' }] });
  assert.deepEqual([undone.value.revision, undone.value.changed.pieces[0].dress.fronts.kind], [4, 'none']);

  const shared = (await answer('share', { design })).value;
  assert.equal(shared.link, `${ORIGIN}/editor/?session=${design}`);
  assert.equal(editorEntry(shared.link), shared.link);
  // The person's link starts a design of its own.
  const copy = await started({ from: shared.link });
  assert.notEqual(copy.design, design);
  assert.equal(copy.pieces.length, 1);
});

test('steps run on the server as in the editor: a fitting, a board and a door by the editor\'s commands, refused with its reason', async () => {
  const wardrobe = { width: 200, height: 240, depth: 60 };
  const steps = [{ do: 'bays', count: 2 }, { do: 'add-fitting', bay: 1, kind: 'drawer' }, { do: 'add-shelf', bay: 2 }, { do: 'doors', layout: 'bay' }, { do: 'door-off', door: '1.0' }];
  const { design } = await started({ spec: { specVersion: 1, wardrobes: [{ ...wardrobe, steps }] } });
  const made = (await answer('view_design', { design, piece: 1 })).value;
  assert.deepEqual([made.bays.length, made.inside.map((f: { bay: number; what: string }) => [f.bay, f.what])], [2, [[1, 'drawer']]]);
  assert.deepEqual(made.boards.filter((b: { board?: number }) => b.board).map((board: { kind: string; bay: number }) => [board.kind, board.bay]), [['shelf', 2]]);
  assert.deepEqual([...new Set(made.fronts.filter((f: { opens: string }) => f.opens === 'side').map((f: { door: string }) => f.door.slice(0, 3)))], ['0.0']);
  const fitting = (await answer('actions', { design, piece: 1, bay: 1, fitting: 1 })).value;
  assert.ok(fitting.actions.some((a: { do: string }) => a.do === 'remove-fitting'));

  const refused = await answer('start_design', { spec: { specVersion: 1, wardrobes: [{ ...wardrobe, steps: [{ do: 'add-fitting', bay: 1, kind: 'oven' }] }] } });
  assert.equal(refused.failed, true);
  assert.deepEqual(refused.value.problems.map((problem: { path: string }) => problem.path), ['wardrobes[0].steps[0].kind']);
});

test('where designs are not saved, share still answers with a link, the long one that carries the design', async () => {
  const entry = FURNIDRAW_BUSINESS.entry;
  const noAccount = requestBusiness({ ...entry, id: 'no-account', agreement: entry.agreement.filter(key => key !== 'account') });
  for (const options of [{ designs: null }, { designs: kept, business: noAccount }]) {
    const { design } = await started({ spec: BEDROOM }, options);
    const { link, note, ok } = (await answer('share', { design }, options)).value;
    assert.equal(ok, true);
    assert.match(link, /^https:\/\/furnidraw\.com\/editor\/#design=/);
    assert.match(note, /carries the whole design/);
    // The long link starts a design of its own, as the person's editor opens it.
    assert.equal((await started({ from: link }, options)).pieces.length, 1);
  }
});

test('the server keeps designs as the editor saves them: one agent identity per business, private, then made public', async () => {
  // Supabase as the server sees it: what it is asked, in order, and by whom.
  const asked: { method: string; path: string; bearer: string; body: any }[] = [];
  let made = false, sent: unknown = null;
  const user = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-20T00:00:00Z' };
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init), url = new URL(request.url), body = request.method === 'GET' ? null : await request.json().catch(() => null);
    asked.push({ method: request.method, path: url.pathname, bearer: (request.headers.get('authorization') ?? '').replace('Bearer ', ''), body });
    if (url.pathname === '/auth/v1/token') return made ? Response.json({ access_token: 'agent-token', token_type: 'bearer', expires_in: 3600, refresh_token: 'r', user })
      : Response.json({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, { status: 400 });
    if (url.pathname === '/auth/v1/admin/users') { made = true; return Response.json(user); }
    if (url.pathname === '/rest/v1/design_sessions' && request.method === 'GET') return Response.json({ visibility: 'private' });
    if (request.method === 'POST') sent = body.document;
    return Response.json({ document: sent, revision: 1, updated_at: '2026-12-20T00:00:00Z', id: 'x' }, { status: request.method === 'POST' ? 201 : 200 });
  }) as typeof fetch;
  const known = studioContext(FURNIDRAW_BUSINESS.catalog);
  const { deserializeProject } = createProjectCodec({ studioCtx: known });
  const store = agentDesignsFor({ SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEY: 'sb_secret_test' }, fetcher)!;
  assert.equal(agentDesignsFor({}), null, 'without the secret key nothing is kept in the database');
  // A kitchen unit's fronts look items up as the design is written and read: with the request's items, as on furnidraw.com.
  const { design } = await started({ spec: { ...BEDROOM, kitchen: [{ unit: 'base', against: 3, from: 0 }] } }, { designs: store });

  assert.deepEqual(asked.map(a => `${a.method} ${a.path}`), ['POST /auth/v1/token', 'POST /auth/v1/admin/users', 'POST /auth/v1/token',
    'PATCH /rest/v1/design_sessions', 'POST /rest/v1/design_sessions']);
  const [, create, signIn, prune, save] = asked;
  assert.equal(create!.bearer, 'sb_secret_test', 'the agent identity is made once, with the server\'s key');
  assert.equal(create!.body.email, `agent+${FURNIDRAW_BUSINESS.entry.id}@furnidraw.com`);
  assert.notEqual(create!.body.password, 'sb_secret_test', 'its password is derived from the key, not the key');
  assert.equal(signIn!.body.password, create!.body.password);
  assert.deepEqual(prune!.body, { deleted_at: prune!.body.deleted_at }, 'what was left unshared too long goes as a new design starts');
  assert.equal(save!.bearer, 'agent-token', 'the design is saved as the agent, under the rules every person\'s is');
  assert.deepEqual([save!.body.owner_id, save!.body.business_id, save!.body.id], [user.id, FURNIDRAW_BUSINESS.entry.id, design]);
  assert.equal(deserializeProject(JSON.stringify(save!.body.document)).wardrobes.length, 2);
});

test('check gives the design check, the passport and the price; make takes a design down to its parts', async () => {
  const { design } = await started({ spec: { specVersion: 1, room: { template: 'bedroom' }, wardrobes: [{ against: 1, width: 100, height: 200, depth: 60,
    steps: [{ do: 'add-fitting', bay: 1, kind: 'drawer' }, { do: 'add-shelf', bay: 1 }, { do: 'doors', layout: 'bay' }] }] } });
  const inspected = (await answer('check', { design, currency: 'pln' })).value;
  assert.equal(typeof inspected.ready, 'boolean');
  assert.ok(inspected.passport);
  assert.match(JSON.stringify(inspected.prices), /pln/i);

  const report = (await answer('make', { design, piece: 1 })).value;
  const piece = report.pieces[0];
  assert.deepEqual([piece.width, piece.height, piece.depth], [100, 200, 60]);
  const sides = piece.parts.filter((part: { name: string }) => /^(left|right)? ?side/i.test(part.name));
  assert.equal(sides.reduce((sum: number, part: { qty: number }) => sum + part.qty, 0), 2, JSON.stringify(piece.parts.map((part: { name: string }) => part.name)));
  assert.ok(piece.parts.some((part: { name: string }) => /door/i.test(part.name)), 'the doors a step hung are parts');
  assert.equal(piece.buildable, piece.defects.length === 0);
  assert.ok(report.hardware.some((line: Record<string, string>) => Object.values(line).some(value => /hinge/i.test(value))), 'hinges are on the list to buy');
  assert.equal(JSON.stringify(report).includes('Cut length'), false, 'the workshop\'s cut list stays with the drawings');

  const empty = await started({ room: { width: 300, depth: 300, height: 250 } });
  assert.deepEqual([(await answer('make', { design: empty.design })).failed, (await answer('make', { design: 'agent-none' })).failed], [true, true]);
});

test('a kitchen, a storage piece and what stands in the room are kept and changed on the server as in the editor', async () => {
  const spec = { specVersion: 1, room: { width: 400, depth: 350, paint: [{ color: '#637380' }], fixtures: [{ kind: 'basin', wall: 3, at: 200 }], furnishings: [{ kind: 'rug' }] },
    kitchen: [{ unit: 'base', against: 1, from: 0, steps: [{ do: 'doors', layout: 'bay' }] }, { unit: 'drawers' }, { unit: 'sink-top' }, { unit: 'tall', against: 2, from: 0 }],
    storage: [{ piece: 'sideboard', against: 4, from: 20 }] };
  const { design, pieces } = await started({ spec });
  assert.deepEqual(pieces.map(p => p.kind), ['sideboard', 'kitchen:base', 'kitchen:drawers', 'kitchen:sink-top', 'kitchen:tall']);
  const unit = (await answer('actions', { design, piece: 2 })).value;
  assert.ok(unit.actions.some((a: { do: string }) => a.do === 'plinth-height'), 'a kitchen unit\'s own settings are actions');
  const changed = await answer('apply', { design, revision: 1, actions: [{ do: 'plinth-height', piece: 2, value: 12 }, { do: 'handle', piece: 2, kind: 'knob' }] });
  assert.equal(changed.failed, false, JSON.stringify(changed.value));
  assert.equal((await answer('view_design', { design, piece: 2 })).value.dress.settings['plinth-height'], 12);
  const room = (await answer('view_design', { design, part: 'room' })).value.room;
  assert.deepEqual([room.fixtures.length, room.furnishings.length, room.walls[0].color], [1, 1, '#637380']);
  const refused = await answer('apply', { design, revision: 2, actions: [{ do: 'plinth-height', piece: 2, value: 40 }] });
  assert.deepEqual([refused.failed, refused.value.problems[0].path], [true, 'actions[0].value']);
});

test('a feature that is off takes its tool away, as in the page', async () => {
  const entry = FURNIDRAW_BUSINESS.entry;
  const without = requestBusiness({ ...entry, id: 'no-design-check',
    agreement: entry.agreement.filter(key => key !== 'design-check' && key !== 'price-estimates') });
  const names = agentMcpServer(without, ORIGIN).tools().map(tool => tool.name);
  assert.deepEqual(names, ['guide', 'catalog', 'start_design', 'view_design', 'actions', 'apply', 'make', 'share']);
  const noMake = requestBusiness({ ...entry, id: 'no-make', agreement: entry.agreement.filter(key => key !== 'make' && key !== 'assembly') });
  assert.equal(agentMcpServer(noMake, ORIGIN).tools().some(tool => tool.name === 'make'), false);
  assert.equal((await call('check', { design: 'agent-x' }, { business: without })).body!.error!.code, -32602);
});

test('what is not a request is refused plainly: a GET, a batch, broken JSON, an unknown tool or method', async () => {
  const at = (init: RequestInit) => handleAgentMcp(new Request(ORIGIN + AGENT_MCP_PATH, init), env, { business: FURNIDRAW_BUSINESS, allowTest: true });
  const get = await at({ method: 'GET' });
  assert.deepEqual([get.status, get.headers.get('Allow')], [405, 'POST, OPTIONS']);
  const preflight = await at({ method: 'OPTIONS' });
  assert.deepEqual([preflight.status, preflight.headers.get('Access-Control-Allow-Origin')], [204, '*']);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers')!, /MCP-Protocol-Version/);

  const broken = await post('{not json');
  assert.deepEqual([broken.status, broken.body!.error!.code], [400, -32700]);
  const batch = await post([{ jsonrpc: '2.0', id: 1, method: 'ping' }]);
  assert.deepEqual([batch.status, batch.body!.error!.code], [400, -32600]);
  const large = await post(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad: 'x'.repeat(70_000) } }));
  assert.equal(large.status, 413);
  assert.equal((await call('order_design', {})).body!.error!.code, -32602);
  const method = await post({ jsonrpc: '2.0', id: 1, method: 'resources/list' });
  assert.deepEqual([method.status, method.body!.error!.code], [200, -32601]);
  assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'ping' })).headers.get('Access-Control-Allow-Origin'), '*');
});

test('each answered call is counted with the client that made it; a business without analytics counts none', async () => {
  const before = memory().length;
  await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', clientInfo: { name: 'Claude <AI>', version: '1' } } });
  await call('start_design', { spec: BEDROOM }, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Claude-User/1.0; +Claude-User@anthropic.com)', 'MCP-Protocol-Version': '2025-11-25' } });
  await call('start_design', { spec: { specVersion: 1, room: { template: 'ballroom' } } }, { headers: { 'user-agent': 'node-fetch/3' } });
  const counted = memory().slice(before).filter(event => event.event === 'agent_mcp_called');
  assert.deepEqual(counted.map(event => event.properties), [
    { method: 'connect', ok: true, client: 'Claude AI', protocol: 'unstated' },
    { method: 'start', ok: true, client: 'claude-user', protocol: '2025-11-25' },
    { method: 'start', ok: false, client: 'node-fetch', protocol: 'unstated' },
  ]);
  assert.ok(counted.every(event => event.source === 'server' && event.businessId === FURNIDRAW_BUSINESS.entry.id));

  const entry = FURNIDRAW_BUSINESS.entry, quiet = requestBusiness({ ...entry, id: 'no-analytics', agreement: entry.agreement.filter(key => key !== 'analytics') });
  const length = memory().length;
  assert.equal((await call('guide', {}, { business: quiet })).body!.result!.isError, false);
  assert.equal(memory().length, length);
});

test('the Worker serves /mcp on every entry, within its own allowance', async () => {
  assert.deepEqual(entryRoute(AGENT_MCP_PATH, FURNIDRAW_BUSINESS.entry), { kind: 'agent-mcp' });
  assert.deepEqual(entryRoute(AGENT_MCP_PATH, { ...FURNIDRAW_BUSINESS.entry, agreement: [] }), { kind: 'agent-mcp' }, 'no account or site is needed');

  const keys: string[] = [];
  const limiter = (success: boolean) => ({ async limit({ key }: { key: string }) { keys.push(key); return { success }; } });
  // The people's allowance is used up throughout: it never answers for the assistants'.
  const workerEnv = (success: boolean) => ({ ...env, AI_RATE_LIMITER: limiter(true), API_RATE_LIMITER: limiter(false), MCP_RATE_LIMITER: limiter(success),
    ASSETS: siteAssets(async () => new Response('page')) }) as unknown as WorkerEnvironment;
  const request = () => new Request(ORIGIN + AGENT_MCP_PATH, { method: 'POST', headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'catalog', arguments: {} } }) });
  const answered = await worker.fetch(request(), workerEnv(true));
  assert.equal(answered.status, 200);
  assert.ok((await answered.json() as Rpc).result!.structuredContent.topics.length > 10);
  assert.deepEqual(keys, ['mcp:ip:203.0.113.9']);
  assert.equal((await worker.fetch(request(), workerEnv(false))).status, 429);
  assert.equal((await protectRequest(new Request(ORIGIN + '/mcp/other'), limiter(false))), null, 'only /mcp itself');
});

test('many people behind one assistant have room: its allowance is larger than a person\'s, and apart from it, on both sites', () => {
  interface Limiter { readonly name: string; readonly namespace_id: string; readonly simple: { readonly limit: number; readonly period: number } }
  interface Site { readonly ratelimits: readonly Limiter[] }
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, '')) as Site & { readonly env: { readonly dev: Site } };
  const spaces = [config, config.env.dev].map(site => {
    const named = (name: string) => site.ratelimits.find(limiter => limiter.name === name)!;
    const agents = named('MCP_RATE_LIMITER'), people = named('API_RATE_LIMITER');
    assert.deepEqual(agents.simple, { limit: 600, period: 60 });
    assert.ok(agents.simple.limit > people.simple.limit);
    // Limiters with one namespace share their counts, across Workers too.
    assert.equal(new Set(site.ratelimits.map(limiter => limiter.namespace_id)).size, site.ratelimits.length);
    return agents.namespace_id;
  });
  assert.notEqual(spaces[0], spaces[1], 'trying the development site never uses up what the live one has');
});

test('the dev server answers /mcp for each host with that business\'s own catalog, account or not', async () => {
  const middleware = designImageMiddleware({ root: () => resolve('.'),
    environment: () => ({ CREDITS_MODE: 'test', AI_RATE_LIMITER: { async limit() { return { success: true }; } } }) });
  const server = createServer((req, res) => { void middleware(req, res, () => { res.statusCode = 418; res.end('next'); }); });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  const send = (host: string, path: string, body: unknown) => new Promise<{ status: number; json: Rpc }>((done, fail) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, method: 'POST', headers: { Host: `${host}:${port}`, 'content-type': 'application/json' } }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => done({ status: res.statusCode ?? 0, json: text.startsWith('{') ? JSON.parse(text) as Rpc : {} }));
    });
    req.on('error', fail);
    req.end(JSON.stringify(body));
  });
  const start = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } };
  const tool = (name: string, args: unknown) => ({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } });
  try {
    const titles: string[] = [];
    // furnidraw's development host, a pilot with an account (joinery) and one without (minimal): each its own studio.
    for (const host of ['localhost', 'joinery.localhost', 'minimal.localhost']) {
      const started = await send(host, AGENT_MCP_PATH, start);
      assert.equal(started.status, 200, host);
      titles.push(started.json.result!.serverInfo.title);
      const built = (await send(host, AGENT_MCP_PATH, tool('start_design', { spec: BEDROOM }))).json.result!.structuredContent;
      assert.equal(built.ok, true, `${host}: ${JSON.stringify(built.problems)}`);
      // The development server keeps designs in memory and saves none: share answers with the link that carries the
      // design, and says so. A studio without sharing (minimal) has no such tool.
      const shared = await send(host, AGENT_MCP_PATH, tool('share', { design: built.design }));
      if (host === 'minimal.localhost') { assert.match(shared.json.error!.message, /Unknown tool/); continue; }
      assert.match(shared.json.result!.structuredContent.note, /carries the whole design/);
      assert.match(shared.json.result!.structuredContent.link, new RegExp(`^http://${host.replace('.', '\\.')}:${port}/editor/#design=`));
    }
    assert.equal(new Set(titles).size, 3, titles.join(' | '));
    assert.equal((await send('unknown.localhost', AGENT_MCP_PATH, start)).status, 404);
    assert.equal((await send('localhost', '/mcp/x', start)).status, 418, 'any other path is not the agents\' server');
  } finally { await new Promise<void>(done => server.close(() => done())); }
});

test('AI assistants and crawlers are told apart from people by what they say they are', () => {
  const visitor = (userAgent: string, extra: Record<string, string> = {}) => agentVisitor(new Headers({ 'User-Agent': userAgent, ...extra }));
  assert.deepEqual(visitor('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot'), { agent: 'chatgpt-user', kind: 'assistant' });
  assert.deepEqual(visitor('Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)'), { agent: 'claudebot', kind: 'crawler' });
  assert.deepEqual(visitor('Mozilla/5.0 (compatible; Claude-SearchBot/1.0)'), { agent: 'claude-searchbot', kind: 'crawler' });
  assert.deepEqual(visitor('Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)'), { agent: 'gptbot', kind: 'crawler' });
  assert.deepEqual(visitor('Mozilla/5.0 Chrome/131 Safari/537.36', { 'Signature-Agent': '"https://chatgpt.com"' }), { agent: 'chatgpt.com', kind: 'assistant' });
  assert.equal(visitor('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'), null);
  assert.equal(visitor('Mozilla/5.0 Chrome/131', { 'Signature-Agent': 'javascript:alert(1)' }), null);
  assert.equal(agentVisitor(new Headers()), null);
});

test('an agent\'s fetch of a page or of the files it reads first is counted, never a person\'s or an asset\'s', async () => {
  const bot = { 'User-Agent': 'Mozilla/5.0 (compatible; PerplexityBot/1.0)' };
  const fetched = (path: string, headers: Record<string, string>, response: Response, method = 'GET') =>
    agentFetch(new Request(ORIGIN + path, { method, headers }), response);
  const html = () => new Response('<html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  const text = () => new Response('text', { headers: { 'Content-Type': 'text/plain' } });
  assert.deepEqual(fetched('/llms.txt', bot, text()), { agent: 'perplexitybot', kind: 'crawler', page: 'guide', path: '/llms.txt' });
  assert.deepEqual(fetched('/guides/wardrobe/?utm=x', bot, html()), { agent: 'perplexitybot', kind: 'crawler', page: 'page', path: '/guides/wardrobe/' });
  assert.equal(fetched('/robots.txt', bot, text())!.page, 'robots');
  assert.equal(fetched('/sitemap.xml', bot, new Response('<urlset/>', { headers: { 'Content-Type': 'application/xml' } }))!.page, 'sitemap');
  assert.equal(fetched('/textures/oak.webp', bot, new Response('', { headers: { 'Content-Type': 'image/webp' } })), null);
  assert.equal(fetched('/', { 'User-Agent': 'Mozilla/5.0 Chrome/131' }, html()), null);
  assert.equal(fetched('/missing', bot, new Response('', { status: 404, headers: { 'Content-Type': 'text/html' } })), null);
  assert.equal(fetched('/', bot, html(), 'HEAD'), null);

  // Written with the request's business, and held to the limiter: a flood under one agent's name is not stored.
  const recorded: unknown[] = [];
  const analytics = { record: (...args: unknown[]) => { recorded.push(args); }, drain: async () => {} };
  const record = (success: boolean) => recordAgentFetch({ request: new Request(ORIGIN + '/llms.txt', { headers: bot }), response: text(),
    limiter: { async limit({ key }) { assert.equal(key, 'agent-fetch:perplexitybot'); return { success }; } }, analytics, business: 'studio' });
  await record(false);
  assert.deepEqual(recorded, []);
  await record(true);
  assert.deepEqual(recorded, [['agent_page_fetched', { agent: 'perplexitybot', kind: 'crawler', page: 'guide', path: '/llms.txt' },
    { userId: null, country: null, business: 'studio' }]]);
});

test('a design link says who made it: the site, a tool, or written by hand', () => {
  assert.equal(specLinkMade('?lang=en&edit=wardrobe', '#spec=%7B%22specVersion%22%3A1%7D'), 'site');
  assert.equal(specLinkMade('', '#spec=%7B%22specVersion%22%3A1%7D'), 'written');
  assert.equal(specLinkMade('', '#spec={"specVersion":1}'), 'written');
  assert.equal(specLinkMade('', '#spec=eyJzcGVjVmVyc2lvbiI6MX0'), 'tool');
});

