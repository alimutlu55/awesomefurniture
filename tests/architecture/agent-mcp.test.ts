import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import ts from 'typescript';
import { designImageMiddleware } from '../../scripts/design-image-dev';
import worker, { type WorkerEnvironment } from '../../src/app/worker';
import { agentMcpServer, handleAgentMcp } from '../../src/app/agent-mcp';
import { EXAMPLE_SPEC, fromBase64Url, specLinkMade } from '../../src/app/agent-design';
import { activeCatalog } from '../../src/domain/catalog/active-catalog';
import { NO_CATALOG } from '../../src/domain/catalog/installed-items';
import { agentVisitor } from '../../src/domain/analytics/agent-visitors';
import { agentFetch, recordAgentFetch } from '../../src/infrastructure/analytics/agent-fetches';
import { createAnalyticsRuntime } from '../../src/infrastructure/analytics/analytics-store';
import { requestBusiness } from '../../src/infrastructure/business/entry-catalog';
import { AGENT_MCP_PATH, entryRoute } from '../../src/infrastructure/business/entry-serving';
import { MCP_STATELESS_VERSION, MCP_VERSIONS } from '../../src/infrastructure/mcp/mcp-http';
import { protectRequest } from '../../src/infrastructure/http/request-security';
import { businessCodeIssues } from '../../scripts/architecture/business-code.mjs';
import { FURNIDRAW_BUSINESS } from './furnidraw-business';
import { knownItems } from '../../src/domain/catalog/known-items';
import { deserializeProject } from '../../src/infrastructure/serialization/project-codec';
import { agentShareFor, type ShareAgentDesign } from '../../src/infrastructure/supabase/agent-share';
import { editorEntry } from '../../src/presentation/marketing/entry-route';
import { siteAssets } from './site-assets';

/**
 * The agents' MCP server (`/mcp`). No catalog is installed in this file: the server answers from the request's business
 * alone (B06, B90), so every design here is built with nothing installed, as the Worker builds it.
 */
const ORIGIN = 'https://furnidraw.com';
const env = { CREDITS_MODE: 'test' };
const memory = () => createAnalyticsRuntime(env, { allowTest: true })!.memory!;

type Rpc = { result?: Record<string, any>; error?: { code: number; message: string; data?: any } };
type Shared = { business: string; document: any };
async function post(body: unknown, { headers = {}, business = FURNIDRAW_BUSINESS, share }: { headers?: Record<string, string>; business?: typeof FURNIDRAW_BUSINESS; share?: ShareAgentDesign | null } = {}) {
  const response = await handleAgentMcp(new Request(ORIGIN + AGENT_MCP_PATH, { method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body) }), env, { business, allowTest: true, ...(share === undefined ? {} : { share }) });
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: (text ? JSON.parse(text) : null) as Rpc | null };
}
const call = (name: string, args: unknown, options?: Parameters<typeof post>[1]) =>
  post({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name, arguments: args } }, options);
const BEDROOM = { specVersion: 1, room: { template: 'bedroom' }, wardrobes: [{ against: 1, width: 240, for: { short: 30, shoes: 10 } }] };

test('nothing is installed: the server answers from the request business alone', () => {
  assert.throws(() => activeCatalog(), new RegExp(NO_CATALOG));
});

test('a client that starts with initialize is answered, told how to work, and lists the tools', async () => {
  const started = await post({ jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude-ai', version: '1' } } });
  assert.equal(started.status, 200);
  assert.equal(started.body!.result!.protocolVersion, '2025-06-18');
  assert.deepEqual(started.body!.result!.capabilities, { tools: {} });
  assert.match(started.body!.result!.instructions, /design_guide first/);
  assert.equal(started.body!.result!.serverInfo.title, `${FURNIDRAW_BUSINESS.entry.studio.name}: furniture design`);
  // A version it does not know is answered with the newest handshake version, for the client to accept or leave.
  const unknown = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-01-01' } });
  assert.equal(unknown.body!.result!.protocolVersion, '2025-11-25');

  assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  assert.deepEqual((await post({ jsonrpc: '2.0', id: 2, method: 'ping' })).body!.result, {});

  const listed = await post({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, { headers: { 'MCP-Protocol-Version': '2025-06-18' } });
  const tools = listed.body!.result!.tools as { name: string; inputSchema: any; annotations: any }[];
  assert.deepEqual(tools.map(tool => tool.name), ['design_guide', 'check_design', 'inspect_design', 'make_design', 'share_design', 'design_link']);
  assert.ok(tools.every(tool => tool.inputSchema.type === 'object' && tool.annotations.readOnlyHint === true));
  // The spec's whole schema is given once, on check_design; the others point at it.
  assert.ok(tools[1]!.inputSchema.properties.spec.properties.wardrobes);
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

  const linked = await post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'design_link', arguments: { spec: BEDROOM }, _meta: meta } },
    { headers: { ...headers, 'Mcp-Method': 'tools/call', 'Mcp-Name': 'design_link' } });
  assert.equal(linked.body!.result!.resultType, 'complete');

  const wrongTool = await post({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'design_link', arguments: {}, _meta: meta } },
    { headers: { ...headers, 'Mcp-Name': 'check_design' } });
  assert.deepEqual([wrongTool.status, wrongTool.body!.error!.code], [400, -32020]);
  const wrongVersion = await post({ jsonrpc: '2.0', id: 5, method: 'tools/list', params: { _meta: meta } }, { headers: { 'MCP-Protocol-Version': '2025-11-25' } });
  assert.deepEqual([wrongVersion.status, wrongVersion.body!.error!.code], [400, -32020]);
  const unsupported = await post({ jsonrpc: '2.0', id: 6, method: 'tools/list' }, { headers: { 'MCP-Protocol-Version': '2031-01-01' } });
  assert.deepEqual([unsupported.status, unsupported.body!.error!.code], [400, -32022]);
  assert.deepEqual(unsupported.body!.error!.data, { supported: MCP_VERSIONS, requested: '2031-01-01' });
  const missing = await post({ jsonrpc: '2.0', id: 7, method: 'resources/list', params: { _meta: meta } }, { headers });
  assert.deepEqual([missing.status, missing.body!.error!.code], [404, -32601]);
});

test('design_guide is the guide the site gives; check_design builds a spec; design_link carries it whole', async () => {
  const guide = await call('design_guide', {});
  assert.match(guide.body!.result!.content[0].text, /^# FurniDraw: guide for AI agents/);
  assert.match(guide.body!.result!.content[0].text, /`\/mcp` is an MCP server/);
  assert.equal(guide.body!.result!.isError, false);

  const built = await call('check_design', { spec: BEDROOM });
  const result = built.body!.result!;
  assert.equal(result.isError, false);
  assert.equal(result.structuredContent.ok, true);
  assert.equal(result.structuredContent.report.wardrobes.length, 1);
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent, 'the text carries the same JSON');
  assert.equal(result.structuredContent.link, undefined, 'the link for the person is share_design\'s');
  const link = new URL((await call('design_link', { spec: BEDROOM })).body!.result!.structuredContent.link);
  assert.equal(link.origin + link.pathname, ORIGIN + '/');
  assert.deepEqual(JSON.parse(fromBase64Url(new URLSearchParams(link.hash.slice(1)).get('spec')!)), BEDROOM);
  assert.equal(specLinkMade(link.search, link.hash), 'tool');

  // An assistant that passes the spec as the arguments themselves (as the page's tools take it) is understood.
  assert.equal((await call('check_design', EXAMPLE_SPEC)).body!.result!.structuredContent.ok, true);
});

test('steps run on the server as in the editor: a fitting, a board and a door by the editor\'s commands, refused with its reason', async () => {
  const wardrobe = { width: 200, height: 240, depth: 60 };
  const steps = [{ do: 'bays', count: 2 }, { do: 'add-fitting', bay: 1, kind: 'drawer' }, { do: 'add-shelf', bay: 2 }, { do: 'doors', layout: 'bay' }, { do: 'door-off', door: '1.0' }];
  const built = await call('check_design', { spec: { specVersion: 1, wardrobes: [{ ...wardrobe, steps }] } });
  const made = built.body!.result!.structuredContent.report.wardrobes[0];
  assert.equal(built.body!.result!.isError, false);
  assert.deepEqual(made.sections.map((section: { fittings: { kind: string }[] }) => section.fittings.map(f => f.kind)), [['drawer'], []]);
  assert.deepEqual(made.boards.map((board: { kind: string; bay: number }) => [board.kind, board.bay]), [['shelf', 2]]);
  assert.deepEqual(made.doors.filter((door: { leaves: number }) => door.leaves > 0).map((door: { door: string }) => door.door), ['0.0']);

  const refused = await call('check_design', { spec: { specVersion: 1, wardrobes: [{ ...wardrobe, steps: [{ do: 'add-fitting', bay: 1, kind: 'oven' }] }] } });
  assert.equal(refused.body!.result!.isError, true);
  assert.deepEqual(refused.body!.result!.structuredContent.problems.map((problem: { path: string }) => problem.path), ['wardrobes[0].steps[0].kind']);
  // The tool's schema names the steps, so a client that reads only the schema finds them.
  const listed = await post({ jsonrpc: '2.0', id: 9, method: 'tools/list' });
  assert.match(listed.body!.result!.tools[1].inputSchema.properties.spec.properties.wardrobes.items.properties.steps.description, /"add-fitting" \(bay, kind\)/);
});

test('share_design is Share design: the design is saved and shared as a session, and the answer is its short link', async () => {
  const shared: Shared[] = [];
  const share: ShareAgentDesign = async (business, document) => { shared.push({ business, document }); };
  const spec = { specVersion: 1, name: 'Hall wardrobe', room: { template: 'bedroom' }, wardrobes: [{ against: 1, width: 200, steps: [{ do: 'bays', count: 2 }, { do: 'doors', layout: 'bay' }] }] };
  const answer = await call('share_design', { spec }, { share });
  assert.equal(answer.body!.result!.isError, false);
  const { link, note } = answer.body!.result!.structuredContent;
  assert.equal(note, undefined);
  assert.match(link, /^https:\/\/furnidraw\.com\/editor\/\?session=[0-9a-f-]{36}$/);
  // What is shared is the project document the editor saves, under the id the link names.
  const [row] = shared;
  assert.equal(shared.length, 1);
  assert.equal(row!.business, FURNIDRAW_BUSINESS.entry.id);
  assert.equal(row!.document.id, new URL(link).searchParams.get('session'));
  assert.equal(row!.document.name, 'Hall wardrobe');
  assert.equal(row!.document.wardrobes.length, 1);
  assert.ok(row!.document.studio, 'the room comes with it');
  // The link opens through the page that forwards a shared session to the editor.
  assert.equal(editorEntry(link), link);
  // A spec that does not build shares nothing and answers with its problems.
  const refused = await call('share_design', { spec: { specVersion: 1, wardrobes: [{ against: 9 }] } }, { share });
  assert.equal(refused.body!.result!.isError, true);
  assert.equal(shared.length, 1);
});

test('where a design cannot be shared, share_design still answers with a link, and says it is the long one', async () => {
  // No sharing (no secret key here), sharing that fails, and an entry whose editor opens no saved designs.
  const failing: ShareAgentDesign = async () => { throw new Error('captcha verification process failed'); };
  const entry = FURNIDRAW_BUSINESS.entry;
  const noAccount = requestBusiness({ ...entry, id: 'no-account', agreement: entry.agreement.filter(key => key !== 'account') });
  let asked = 0;
  const counting: ShareAgentDesign = async () => { asked++; };
  const error = console.error;
  console.error = () => {};
  try {
    for (const options of [{ share: null }, { share: failing }, { share: counting, business: noAccount }]) {
      const { link, note, ok } = (await call('share_design', { spec: BEDROOM }, options)).body!.result!.structuredContent;
      assert.equal(ok, true);
      assert.match(link, /^https:\/\/furnidraw\.com\/#spec=/);
      assert.match(note, /carries the whole design/);
    }
  } finally { console.error = error; }
  assert.equal(asked, 0, 'nothing is shared for an entry that could not open it');
});

test('the server shares as the editor does: a guest identity, the design saved as its design, then made public', async () => {
  // Supabase as the server sees it: what it is asked, in order, and by whom.
  const asked: { method: string; path: string; bearer: string; body: any }[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init), url = new URL(request.url), body = request.method === 'GET' ? null : await request.json().catch(() => null);
    asked.push({ method: request.method, path: url.pathname, bearer: (request.headers.get('authorization') ?? '').replace('Bearer ', ''), body });
    if (url.pathname === '/auth/v1/signup') return Response.json({ access_token: 'guest-token', token_type: 'bearer', expires_in: 3600, refresh_token: 'r',
      user: { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: '2026-12-14T00:00:00Z' } });
    const row = { document: request.method === 'POST' ? body.document : sent, revision: 1, updated_at: '2026-12-14T00:00:00Z' };
    if (request.method === 'POST') sent = body.document;
    return Response.json(row, { status: request.method === 'POST' ? 201 : 200 });
  }) as typeof fetch;
  let sent: unknown = null;
  const secretEnv = { SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEY: 'sb_secret_test' };
  const share = agentShareFor(secretEnv, fetcher)!;
  assert.equal(agentShareFor({}), null, 'without the secret key nothing is shared');
  const known = knownItems(FURNIDRAW_BUSINESS.catalog);
  const answer = await call('share_design', { spec: BEDROOM }, { share });
  const id = new URL(answer.body!.result!.structuredContent.link).searchParams.get('session')!;

  assert.deepEqual(asked.map(a => `${a.method} ${a.path}`), ['POST /auth/v1/signup', 'POST /rest/v1/design_sessions', 'PATCH /rest/v1/design_sessions']);
  const [signIn, save, publish] = asked;
  assert.equal(signIn!.bearer, 'sb_secret_test', 'the guest is taken with the server\'s key, so no visitor check is asked');
  assert.deepEqual(signIn!.body.data, { name: 'agent', agent: true });
  assert.equal(save!.bearer, 'guest-token', 'the design is saved as the guest, under the rules every visitor\'s is');
  assert.equal(save!.body.owner_id, '11111111-1111-4111-8111-111111111111');
  assert.equal(save!.body.business_id, FURNIDRAW_BUSINESS.entry.id);
  assert.equal(save!.body.id, id);
  assert.equal(deserializeProject(JSON.stringify(save!.body.document), known).wardrobes.length, 1);
  assert.equal(publish!.bearer, 'guest-token');
  assert.deepEqual(publish!.body, { visibility: 'public' });
  // The next design is shared by the same guest: one sign-in for as long as it lasts.
  await call('share_design', { spec: BEDROOM }, { share });
  assert.equal(asked.filter(a => a.path === '/auth/v1/signup').length, 1);
});

test('a spec that does not build is an answer to correct by: every problem with its path', async () => {
  const refused = await call('check_design', { spec: { specVersion: 1, room: { template: 'ballroom' }, wardrobes: [{ against: 9 }] } });
  const result = refused.body!.result!;
  assert.equal(refused.status, 200);
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.ok, false);
  assert.ok(result.structuredContent.problems.some((problem: { path: string }) => problem.path.startsWith('room')));
  assert.equal(result.structuredContent.link, undefined);
  assert.equal((await call('check_design', {})).body!.result!.isError, true);
  assert.equal((await call('design_link', {})).body!.result!.isError, true);
});

test('inspect_design gives the design check, the passport and the price of a spec', async () => {
  const inspected = (await call('inspect_design', { spec: BEDROOM, currency: 'pln' })).body!.result!;
  assert.equal(inspected.isError, false);
  assert.equal(typeof inspected.structuredContent.ready, 'boolean');
  assert.ok(inspected.structuredContent.passport);
  assert.ok(inspected.structuredContent.prices);
  assert.match(JSON.stringify(inspected.structuredContent.prices), /pln/i);
  const refused = (await call('inspect_design', { spec: { specVersion: 1, room: { template: 'ballroom' } } })).body!.result!;
  assert.equal(refused.isError, true);
  assert.ok(refused.structuredContent.problems.length);
});

test('make_design takes a spec down to its parts: sizes, materials, hardware, whether it builds, the order it goes together', async () => {
  const made = await call('make_design', { spec: { specVersion: 1, wardrobes: [{ width: 100, height: 200, depth: 60,
    steps: [{ do: 'add-fitting', bay: 1, kind: 'drawer' }, { do: 'add-shelf', bay: 1 }, { do: 'doors', layout: 'bay' }] }] } });
  const report = made.body!.result!.structuredContent;
  assert.equal(made.body!.result!.isError, false);
  assert.equal(report.reportVersion, 1);
  const piece = report.pieces[0];
  assert.deepEqual([piece.width, piece.height, piece.depth], [100, 200, 60]);
  // Finished sizes in millimetres, each part with what it is cut from: two sides the piece's height.
  const sides = piece.parts.filter((part: { name: string }) => /^(left|right)? ?side/i.test(part.name));
  assert.equal(sides.reduce((sum: number, part: { qty: number }) => sum + part.qty, 0), 2, JSON.stringify(piece.parts.map((part: { name: string }) => part.name)));
  assert.ok(sides.every((part: { length: number }) => part.length > 1800 && part.length <= 2000), JSON.stringify(sides));
  assert.ok(piece.parts.every((part: { length: number; width: number; thickness: number; material: string; qty: number }) =>
    part.length > 0 && part.width > 0 && part.thickness > 0 && part.material.length > 0 && part.qty > 0), 'every part has its size and material');
  assert.ok(piece.parts.some((part: { name: string }) => /door/i.test(part.name)), 'the doors a step hung are parts');
  assert.equal(piece.buildable, piece.defects.length === 0);
  assert.ok(piece.assembly.steps.length > 3 && piece.assembly.minutes > 0 && piece.assembly.tools.length > 0);
  assert.deepEqual(piece.assembly.steps.map((step: { step: number }) => step.step), piece.assembly.steps.map((_: unknown, at: number) => at + 1));
  assert.ok(report.hardware.some((line: Record<string, string>) => Object.values(line).some(value => /hinge/i.test(value))), 'hinges are on the list to buy');
  // The workshop's cut list (sizes after banding, drilling) is not here: it stays with the drawings.
  assert.equal(JSON.stringify(report).includes('Cut length'), false);

  const none = await call('make_design', { spec: { specVersion: 1 } });
  assert.deepEqual([none.body!.result!.isError, none.body!.result!.structuredContent.problems[0].path], [true, 'wardrobes']);
  const wrong = await call('make_design', { spec: { specVersion: 1, wardrobes: [{ width: 9 }] } });
  assert.equal(wrong.body!.result!.isError, true);
});

test('a kitchen, a storage piece and what stands in the room are built on the server as in the editor', async () => {
  const spec = { specVersion: 1, room: { width: 400, depth: 350, paint: [{ color: '#637380' }], fixtures: [{ kind: 'basin', wall: 3, at: 200 }], furnishings: [{ kind: 'rug' }] },
    kitchen: [{ unit: 'base', against: 1, from: 0, steps: [{ do: 'doors', layout: 'bay' }] }, { unit: 'drawers' }, { unit: 'sink-top' }, { unit: 'tall', against: 2, from: 0 }],
    storage: [{ piece: 'sideboard', against: 4, from: 20 }] };
  const checked = await call('check_design', { spec });
  assert.equal(checked.body!.result!.isError, false, JSON.stringify(checked.body!.result!.structuredContent));
  const report = checked.body!.result!.structuredContent.report;
  assert.deepEqual(report.wardrobes.map((w: { kind: string }) => w.kind), ['sideboard', 'kitchen:base', 'kitchen:base', 'kitchen:sink-top', 'kitchen:tall']);
  assert.deepEqual([report.room.fixtures.length, report.room.furnishings.length, report.room.walls[0].color], [1, 1, '#637380']);
  // Make gives the hung doors' details with the parts.
  const made = await call('make_design', { spec });
  const base = made.body!.result!.structuredContent.pieces.find((p: { name: string }) => /Base cabinet/.test(p.name));
  assert.ok(base.doors.length > 0 && base.doors.every((door: { hinges: { count: number } }) => door.hinges.count >= 2), JSON.stringify(base.doors));

  const refused = await call('check_design', { spec: { specVersion: 1, room: { width: 400, depth: 350 }, kitchen: [{ unit: 'base', against: 1, from: 390 }] } });
  assert.equal(refused.body!.result!.isError, true);
  assert.deepEqual(refused.body!.result!.structuredContent.problems.map((p: { path: string }) => p.path), ['kitchen[0].from']);
});

test('a feature that is off takes its tool away, as in the page', async () => {
  const entry = FURNIDRAW_BUSINESS.entry;
  const without = requestBusiness({ ...entry, id: 'no-design-check',
    agreement: entry.agreement.filter(key => key !== 'design-check' && key !== 'price-estimates') });
  const names = agentMcpServer(without, ORIGIN).tools().map(tool => tool.name);
  assert.deepEqual(names, ['design_guide', 'check_design', 'make_design', 'share_design', 'design_link']);
  // And Make's tool goes with Make.
  const noMake = requestBusiness({ ...entry, id: 'no-make', agreement: entry.agreement.filter(key => key !== 'make' && key !== 'assembly') });
  assert.equal(agentMcpServer(noMake, ORIGIN).tools().some(tool => tool.name === 'make_design'), false);
  const refused = await call('inspect_design', { spec: BEDROOM }, { business: without });
  assert.equal(refused.body!.error!.code, -32602);
  assert.match((await call('design_guide', {}, { business: without })).body!.result!.content[0].text, /inspect\(spec\?\)/, 'and no price in its guide');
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
  await call('check_design', { spec: BEDROOM }, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Claude-User/1.0; +Claude-User@anthropic.com)', 'MCP-Protocol-Version': '2025-11-25' } });
  await call('check_design', { spec: { specVersion: 1, room: { template: 'ballroom' } } }, { headers: { 'user-agent': 'node-fetch/3' } });
  const counted = memory().slice(before).filter(event => event.event === 'agent_mcp_called');
  assert.deepEqual(counted.map(event => event.properties), [
    { method: 'connect', ok: true, client: 'Claude AI', protocol: 'unstated' },
    { method: 'check', ok: true, client: 'claude-user', protocol: '2025-11-25' },
    { method: 'check', ok: false, client: 'node-fetch', protocol: 'unstated' },
  ]);
  assert.ok(counted.every(event => event.source === 'server' && event.businessId === FURNIDRAW_BUSINESS.entry.id));

  const entry = FURNIDRAW_BUSINESS.entry, quiet = requestBusiness({ ...entry, id: 'no-analytics', agreement: entry.agreement.filter(key => key !== 'analytics') });
  const length = memory().length;
  assert.equal((await call('design_link', { spec: BEDROOM }, { business: quiet })).body!.result!.isError, false);
  assert.equal(memory().length, length);
});

test('the Worker serves /mcp on every entry, within its own allowance', async () => {
  assert.deepEqual(entryRoute(AGENT_MCP_PATH, FURNIDRAW_BUSINESS.entry), { kind: 'agent-mcp' });
  assert.deepEqual(entryRoute(AGENT_MCP_PATH, { ...FURNIDRAW_BUSINESS.entry, agreement: [] }), { kind: 'agent-mcp' }, 'no account or site is needed');

  const keys: string[] = [];
  const limiter = (success: boolean) => ({ async limit({ key }: { key: string }) { keys.push(key); return { success }; } });
  const workerEnv = (success: boolean) => ({ ...env, AI_RATE_LIMITER: limiter(true), API_RATE_LIMITER: limiter(success),
    ASSETS: siteAssets(async () => new Response('page')) }) as unknown as WorkerEnvironment;
  const request = () => new Request(ORIGIN + AGENT_MCP_PATH, { method: 'POST', headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'design_link', arguments: { spec: BEDROOM } } }) });
  const answered = await worker.fetch(request(), workerEnv(true));
  assert.equal(answered.status, 200);
  assert.match((await answered.json() as Rpc).result!.structuredContent.link, /^https:\/\/furnidraw\.com\/#spec=/);
  assert.deepEqual(keys, ['mcp:ip:203.0.113.9']);
  assert.equal((await worker.fetch(request(), workerEnv(false))).status, 429);
  assert.equal((await protectRequest(new Request(ORIGIN + '/mcp/other'), limiter(false))), null, 'only /mcp itself');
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
  const check = { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'check_design', arguments: { spec: BEDROOM } } };
  try {
    const titles: string[] = [];
    // furnidraw's development host, a pilot with an account (joinery) and one without (minimal): each its own studio.
    for (const host of ['localhost', 'joinery.localhost', 'minimal.localhost']) {
      const started = await send(host, AGENT_MCP_PATH, start);
      assert.equal(started.status, 200, host);
      titles.push(started.json.result!.serverInfo.title);
      const built = await send(host, AGENT_MCP_PATH, check);
      assert.equal(built.json.result!.structuredContent.ok, true, `${host}: ${JSON.stringify(built.json.result!.structuredContent.problems)}`);
      // The development server keeps no design: share_design answers with the link that carries it, and says so. A
      // studio without sharing (minimal) has no such tool, and its design_link gives the same link.
      const linkOf = async (name: string) => (await send(host, AGENT_MCP_PATH, { ...check, params: { name, arguments: { spec: BEDROOM } } })).json;
      const shared = host === 'minimal.localhost' ? null : (await linkOf('share_design')).result!.structuredContent;
      if (shared) assert.match(shared.note, /carries the whole design/);
      else assert.match((await linkOf('share_design')).error!.message, /Unknown tool/);
      assert.match((shared ?? (await linkOf('design_link')).result!.structuredContent).link, new RegExp(`^http://${host.replace('.', '\\.')}:${port}/#spec=`));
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

test('request-scoped items are refused outside the agents\' server by the business-code guard', () => {
  const issues = (file: string) => businessCodeIssues(ts.createSourceFile(file,
    "import { whileAnswering } from '../domain/catalog/installed-items'; whileAnswering(known, () => 1);", ts.ScriptTarget.Latest, true), 'furnidraw');
  assert.equal(issues('src/app/agent-mcp.ts').length, 0);
  assert.match(issues('src/app/api-router.ts').join('\n'), /Request-scoped items outside the agents' server/);
});

test('after every call nothing is installed still', () => {
  assert.throws(() => activeCatalog(), new RegExp(NO_CATALOG));
});
