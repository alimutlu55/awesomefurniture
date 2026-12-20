import { readBoundedText, RequestBodyError } from '../http/request-body';
import { safeError } from '../http/safe-error';

/**
 * A Model Context Protocol server over Streamable HTTP, for tools only: one JSON-RPC message per POST, one JSON answer,
 * no session, no stream and no sign-in. It answers both kinds of client: the stateless revision (`server/discover`,
 * the version in every request) and the earlier ones that start with `initialize`. The tools are the caller's; this
 * module knows nothing of what they do.
 */
export const MCP_STATELESS_VERSION = '2026-07-28';
/** The revisions that open with `initialize`, newest first. */
export const MCP_HANDSHAKE_VERSIONS: readonly string[] = ['2025-11-25', '2025-06-18', '2025-03-26'];
export const MCP_VERSIONS: readonly string[] = [MCP_STATELESS_VERSION, ...MCP_HANDSHAKE_VERSIONS];

/** A message is a design spec at most: far below this. */
export const MCP_MAX_BODY = 64 * 1024;
/** How long a client may keep the tool list and the server's description. */
const LIST_TTL_MS = 300_000;

export interface McpAnswer { readonly value: unknown; readonly failed?: boolean }

export interface McpTool {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly inputSchema: object;
  /** It only reads (a guide, a list, a report): it changes nothing anywhere. A tool without it changes or saves something. */
  readonly reads?: boolean;
  /** What the tool answers: text as it is, anything else as JSON. `failed` marks an answer the assistant should read,
   * correct its input by, and call again (a spec that does not build). */
  run(args: Record<string, unknown>): McpAnswer | Promise<McpAnswer>;
}

export interface McpServer {
  readonly info: { readonly name: string; readonly title: string; readonly version: string; readonly websiteUrl?: string };
  readonly instructions: string;
  tools(): readonly McpTool[];
}

/** One answered request, for whoever counts them: `tool` on a tool call, `client` when the client named itself. */
export interface McpCall {
  readonly method: 'initialize' | 'server/discover' | 'tools/list' | 'tools/call';
  readonly tool: string | null;
  readonly ok: boolean;
  readonly client: string | null;
  readonly protocol: string | null;
}

// The server is public and holds nothing of a person's: any page may call it, so no origin is refused.
const CORS: Readonly<Record<string, string>> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, MCP-Protocol-Version, Mcp-Method, Mcp-Name, Mcp-Session-Id, Last-Event-ID',
  'Access-Control-Max-Age': '86400',
};

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
type Id = string | number | null;

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});
const failure = (id: Id, code: number, message: string, status = 200, data?: unknown) =>
  answer({ jsonrpc: '2.0', id, error: { code, message, ...(data === undefined ? {} : { data }) } }, status);

/** The name a client gives itself (`clientInfo.name`), reduced to plain characters; null when it gives none. */
function clientName(params: Record<string, unknown>, meta: Record<string, unknown>): string | null {
  const info = isRecord(params.clientInfo) ? params.clientInfo
    : Object.entries(meta).find(([key, value]) => key.endsWith('clientInfo') && isRecord(value))?.[1];
  const name = isRecord(info) && typeof info.name === 'string' ? info.name.replace(/[^A-Za-z0-9._ -]/g, '').trim().slice(0, 40) : '';
  return name || null;
}

const listed = (tool: McpTool) => ({
  name: tool.name, title: tool.title, description: tool.description, inputSchema: tool.inputSchema,
  // Every tool only reads and computes: nothing is stored, sent or changed anywhere.
  annotations: { title: tool.title, readOnlyHint: !!tool.reads, ...(tool.reads ? {} : { destructiveHint: false, idempotentHint: false }), openWorldHint: false },
});

export async function handleMcp(request: Request, server: McpServer, onCall: (call: McpCall) => void = () => {}): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...CORS, Allow: 'POST, OPTIONS' } });

  let message: unknown;
  try { message = JSON.parse(await readBoundedText(request, MCP_MAX_BODY)); } catch (error) {
    return error instanceof RequestBodyError ? failure(null, -32600, error.message, error.status) : failure(null, -32700, 'Parse error: the body is not JSON.', 400);
  }
  if (!isRecord(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return failure(null, -32600, 'Invalid request: send one JSON-RPC 2.0 request or notification per POST.', 400);
  }
  // A notification (no id) is accepted and has no answer.
  if (!('id' in message)) return new Response(null, { status: 202, headers: CORS });
  const id = message.id, method = message.method;
  if (typeof id !== 'string' && typeof id !== 'number') return failure(null, -32600, 'Invalid request: the id must be a string or a number.', 400);

  const params = isRecord(message.params) ? message.params : {}, meta = isRecord(params._meta) ? params._meta : {};
  const header = request.headers.get('MCP-Protocol-Version');
  const stated = meta['io.modelcontextprotocol/protocolVersion'];
  if (header && typeof stated === 'string' && header !== stated) {
    return failure(id, -32020, 'The MCP-Protocol-Version header and the request\'s protocol version differ.', 400);
  }
  const version = header ?? (typeof stated === 'string' ? stated : null);
  if (version && method !== 'initialize' && !MCP_VERSIONS.includes(version)) {
    return failure(id, -32022, `Unsupported protocol version ${version}.`, 400, { supported: MCP_VERSIONS, requested: version });
  }
  const stateless = version === MCP_STATELESS_VERSION;
  if (stateless) {
    // The stateless revision repeats the method (and the tool) in headers; one that is sent must say the same.
    const named = request.headers.get('Mcp-Method'), tool = request.headers.get('Mcp-Name');
    if ((named && named !== method) || (method === 'tools/call' && tool && tool !== params.name)) {
      return failure(id, -32020, 'The Mcp-Method or Mcp-Name header and the request differ.', 400);
    }
  }
  const complete = stateless ? { resultType: 'complete' } : {};
  const result = (value: Record<string, unknown>) => answer({ jsonrpc: '2.0', id, result: value });
  const counted = (call: Pick<McpCall, 'method' | 'ok'> & { tool?: string }) =>
    onCall({ method: call.method, tool: call.tool ?? null, ok: call.ok, client: clientName(params, meta), protocol: version });

  switch (method) {
    case 'initialize': {
      const asked = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
      counted({ method, ok: true });
      return result({
        protocolVersion: MCP_HANDSHAKE_VERSIONS.includes(asked) ? asked : MCP_HANDSHAKE_VERSIONS[0],
        capabilities: { tools: {} }, serverInfo: server.info, instructions: server.instructions,
      });
    }
    case 'server/discover':
      counted({ method, ok: true });
      return result({
        resultType: 'complete', supportedVersions: MCP_VERSIONS, capabilities: { tools: {} }, instructions: server.instructions,
        _meta: { 'io.modelcontextprotocol/serverInfo': server.info }, ttlMs: LIST_TTL_MS, cacheScope: 'public',
      });
    case 'ping':
      return result({});
    case 'tools/list':
      counted({ method, ok: true });
      return result({ ...complete, tools: server.tools().map(listed), ...(stateless ? { ttlMs: LIST_TTL_MS, cacheScope: 'public' } : {}) });
    case 'tools/call': {
      const tool = server.tools().find(candidate => candidate.name === params.name);
      if (!tool) return failure(id, -32602, `Unknown tool: ${String(params.name).slice(0, 80)}`);
      try {
        const { value, failed = false } = await tool.run(isRecord(params.arguments) ? params.arguments : {});
        counted({ method, ok: !failed, tool: tool.name });
        return result({
          ...complete, content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }],
          ...(isRecord(value) ? { structuredContent: value } : {}), isError: failed,
        });
      } catch (error) {
        const requestId = crypto.randomUUID();
        console.error(JSON.stringify({ event: 'mcp_tool_failed', tool: tool.name, requestId, error: safeError(error) }));
        counted({ method, ok: false, tool: tool.name });
        return failure(id, -32603, 'The tool failed. Please try again later.', 200, { reason: requestId });
      }
    }
    default:
      return failure(id, -32601, `Method not found: ${method.slice(0, 80)}`, stateless ? 404 : 200);
  }
}
