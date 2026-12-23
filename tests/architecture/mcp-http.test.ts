import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { handleMcp, MCP_STATELESS_VERSION, type McpCall, type McpServer, type McpTool } from '../../src/assistants/infrastructure/mcp-http';

/**
 * The MCP transport by itself, with tools that stand in: what a client is told when a message or a tool is wrong, what
 * is written down of it, and which calls are counted. What the design tools answer is agent-mcp.test.ts.
 */
const tool = (name: string, run: McpTool['run'], reads = false): McpTool => ({ name, title: name, description: `The ${name}`, inputSchema: { type: 'object' }, ...(reads ? { reads } : {}), run });
const SERVER: McpServer = {
  info: { name: 'stand-in', title: 'Stand-in', version: '1' }, instructions: 'Read guide first.',
  tools: () => [
    tool('echo', args => ({ value: args }), true),
    tool('text', () => ({ value: 'plain words' })),
    tool('refuse', () => ({ value: { problem: 'too wide' }, failed: true })),
    tool('break', () => { throw Object.assign(new TypeError('password=hunter2 at db.internal'), { code: 'ECONNRESET' }); }),
  ],
};
interface Answer { id: unknown; result?: Record<string, any>; error?: { code: number; message: string; data?: { reason: string } } }
async function send(t: TestContext, message: unknown, headers: Record<string, string> = {}) {
  const counted: McpCall[] = [], logs: string[] = [];
  t.mock.method(console, 'error', (line: string) => { logs.push(line); });
  const response = await handleMcp(new Request('https://studio.test/mcp', { method: 'POST', headers, body: JSON.stringify(message) }), SERVER, call => counted.push(call));
  t.mock.reset();
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as Answer | null, counted, logs };
}
const request = (method: string, params?: object, id: unknown = 1) => ({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) });
const call = (name: string, args?: unknown) => request('tools/call', { name, arguments: args });

test('a tool answers in text, and in fields too where it has them; one that refuses says so in its answer', async t => {
  const echoed = await send(t, call('echo', { width: 60 }));
  assert.deepEqual(echoed.body!.result, { content: [{ type: 'text', text: '{"width":60}' }], structuredContent: { width: 60 }, isError: false });
  assert.deepEqual((await send(t, call('echo', ['not', 'fields']))).body!.result!.structuredContent, {}, 'arguments that are no fields are none');
  assert.deepEqual((await send(t, call('text'))).body!.result, { content: [{ type: 'text', text: 'plain words' }], isError: false });
  const refused = await send(t, call('refuse'));
  assert.equal(refused.body!.result!.isError, true);
  assert.deepEqual(refused.counted, [{ method: 'tools/call', tool: 'refuse', ok: false, client: null, protocol: null }]);
});

test('a tool that breaks tells the client nothing but a reference, which the log has beside the kind of fault', async t => {
  const { status, body, counted, logs } = await send(t, call('break'));
  assert.equal(status, 200);
  const { reason } = body!.error!.data!;
  assert.deepEqual(body, { jsonrpc: '2.0', id: 1, error: { code: -32603, message: 'The tool failed. Please try again later.', data: { reason } } });
  assert.deepEqual(logs.map(line => JSON.parse(line) as unknown), [{ event: 'mcp_tool_failed', tool: 'break', requestId: reason, error: { type: 'TypeError', code: 'ECONNRESET' } }]);
  assert.deepEqual(counted.map(({ tool: name, ok }) => [name, ok]), [['break', false]]);
});

test('a message is held to the protocol in one order, and only an answered call is counted', async t => {
  const refusal = async (message: unknown, headers?: Record<string, string>) => {
    const { status, body, counted } = await send(t, message, headers);
    assert.deepEqual(counted, []);
    return [status, body!.error!.code, body!.id];
  };
  assert.deepEqual(await refusal({ id: 1, method: 'ping' }), [400, -32600, null]);
  for (const id of [null, { a: 1 }, true]) assert.deepEqual(await refusal(request('ping', {}, id)), [400, -32600, null]);
  assert.deepEqual((await send(t, { jsonrpc: '2.0', method: 'tools/call', params: { name: 'break' } })).status, 202, 'a notification runs nothing');
  // The two places the version is said must agree before it is asked whether it is known.
  const meta = { _meta: { 'io.modelcontextprotocol/protocolVersion': '1999-01-01' } };
  assert.deepEqual(await refusal(request('ping', meta), { 'MCP-Protocol-Version': '1998-01-01' }), [400, -32020, 1]);
  assert.deepEqual(await refusal(request('ping', meta)), [400, -32022, 1]);
  const stateless = { 'MCP-Protocol-Version': MCP_STATELESS_VERSION };
  assert.deepEqual(await refusal(request('ping'), { ...stateless, 'Mcp-Method': 'tools/list' }), [400, -32020, 1]);
  assert.deepEqual(await refusal(request('unknown'), stateless), [404, -32601, 1]);
  assert.deepEqual(await refusal(call('nothing')), [200, -32602, 1]);
  // Opening with a version the server does not know is answered, not refused.
  assert.equal((await send(t, request('initialize', {}, 'first'), { 'MCP-Protocol-Version': '1999-01-01' })).status, 200);
  assert.deepEqual((await send(t, request('ping'))).counted, []);
  assert.deepEqual((await send(t, request('tools/list'))).counted.map(({ method, ok }) => [method, ok]), [['tools/list', true]]);
});
