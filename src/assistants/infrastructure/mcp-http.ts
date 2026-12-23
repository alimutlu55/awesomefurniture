import { readBoundedText, RequestBodyError } from '../../kit/infrastructure/http/request-body';
import { safeError } from '../../kit/infrastructure/http/safe-error';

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
  // A tool that only reads says so (`reads`). Any other changes or saves something: it takes nothing away for good, and
  // a second call is not the first one over again. No tool reaches anything outside this server.
  annotations: { title: tool.title, readOnlyHint: !!tool.reads, ...(tool.reads ? {} : { destructiveHint: false, idempotentHint: false }), openWorldHint: false },
});

/** One request as it is answered: what it asks, and under which revision of the protocol. */
interface Asked {
  readonly id: string | number;
  readonly method: string;
  readonly params: Record<string, unknown>;
  readonly meta: Record<string, unknown>;
  /** The version it states, in its header or among its own fields; null when it states none. */
  readonly version: string | null;
  /** Under the stateless revision, whose answers say that they are complete and whose lists say how long they hold. */
  readonly stateless: boolean;
}
const VERSION_HEADER = 'MCP-Protocol-Version', VERSION_FIELD = 'io.modelcontextprotocol/protocolVersion';

type Message = Record<string, unknown> & { readonly method: string };
const isMessage = (value: unknown): value is Message => isRecord(value) && value.jsonrpc === '2.0' && typeof value.method === 'string';

/** The one JSON-RPC message a POST carries, or the refusal of a body that is none. */
async function messageOf(request: Request): Promise<Message | Response> {
  let message: unknown;
  try { message = JSON.parse(await readBoundedText(request, MCP_MAX_BODY)); } catch (error) {
    return error instanceof RequestBodyError ? failure(null, -32600, error.message, error.status) : failure(null, -32700, 'Parse error: the body is not JSON.', 400);
  }
  return isMessage(message) ? message : failure(null, -32600, 'Invalid request: send one JSON-RPC 2.0 request or notification per POST.', 400);
}

/** The request a message makes: its fields, and the version its header states, or else the message itself. */
function askedIn(message: Message, id: Asked['id'], headers: Headers): Asked {
  const params = isRecord(message.params) ? message.params : {}, meta = isRecord(params._meta) ? params._meta : {};
  const stated = meta[VERSION_FIELD], version = headers.get(VERSION_HEADER) ?? (typeof stated === 'string' ? stated : null);
  return { id, method: message.method, params, meta, version, stateless: version === MCP_STATELESS_VERSION };
}

/** The stateless revision repeats the method (and the tool) in headers; one that is sent must say the same. */
function headersDiffer(headers: Headers, { method, params }: Asked): boolean {
  const named = headers.get('Mcp-Method'), tool = headers.get('Mcp-Name');
  return (!!named && named !== method) || (method === 'tools/call' && !!tool && tool !== params.name);
}

/** Why a request cannot be answered as the revision it states: its two versions differ, it is not one known here, or its
 * headers say something else than it does. Null when it can. */
function revisionRefusal(headers: Headers, asked: Asked): Response | null {
  const { id, method, meta, version } = asked, header = headers.get(VERSION_HEADER), stated = meta[VERSION_FIELD];
  if (header && typeof stated === 'string' && header !== stated) {
    return failure(id, -32020, 'The MCP-Protocol-Version header and the request\'s protocol version differ.', 400);
  }
  if (version && method !== 'initialize' && !MCP_VERSIONS.includes(version)) {
    return failure(id, -32022, `Unsupported protocol version ${version}.`, 400, { supported: MCP_VERSIONS, requested: version });
  }
  return asked.stateless && headersDiffer(headers, asked) ? failure(id, -32020, 'The Mcp-Method or Mcp-Name header and the request differ.', 400) : null;
}

const result = (id: Id, value: Record<string, unknown>) => answer({ jsonrpc: '2.0', id, result: value });
const complete = ({ stateless }: Asked) => stateless ? { resultType: 'complete' } : {};

/** What a client that opens with `initialize` is told: the version it asked for where it is known, else the newest one. */
function opened({ id, params }: Asked, server: McpServer) {
  const wanted = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
  return result(id, {
    protocolVersion: MCP_HANDSHAKE_VERSIONS.includes(wanted) ? wanted : MCP_HANDSHAKE_VERSIONS[0],
    capabilities: { tools: {} }, serverInfo: server.info, instructions: server.instructions,
  });
}

/** What the server is and how to work with it, for a client that opens nothing. */
function discovered({ id }: Asked, server: McpServer) {
  return result(id, {
    resultType: 'complete', supportedVersions: MCP_VERSIONS, capabilities: { tools: {} }, instructions: server.instructions,
    _meta: { 'io.modelcontextprotocol/serverInfo': server.info }, ttlMs: LIST_TTL_MS, cacheScope: 'public',
  });
}

function toolList(asked: Asked, server: McpServer) {
  return result(asked.id, { ...complete(asked), tools: server.tools().map(listed), ...(asked.stateless ? { ttlMs: LIST_TTL_MS, cacheScope: 'public' } : {}) });
}

/** Runs the tool that is asked for and counts how it went. Of one that breaks the client gets a reference and no more;
 * the log has the same reference, and the kind of fault. */
async function toolCall(asked: Asked, server: McpServer, count: (tool: string, ok: boolean) => void): Promise<Response> {
  const { id, params } = asked, tool = server.tools().find(candidate => candidate.name === params.name);
  if (!tool) return failure(id, -32602, `Unknown tool: ${String(params.name).slice(0, 80)}`);
  try {
    const { value, failed = false } = await tool.run(isRecord(params.arguments) ? params.arguments : {});
    count(tool.name, !failed);
    return result(id, {
      ...complete(asked), content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }],
      ...(isRecord(value) ? { structuredContent: value } : {}), isError: failed,
    });
  } catch (error) {
    const requestId = crypto.randomUUID();
    console.error(JSON.stringify({ event: 'mcp_tool_failed', tool: tool.name, requestId, error: safeError(error) }));
    count(tool.name, false);
    return failure(id, -32603, 'The tool failed. Please try again later.', 200, { reason: requestId });
  }
}

export async function handleMcp(request: Request, server: McpServer, onCall: (call: McpCall) => void = () => {}): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...CORS, Allow: 'POST, OPTIONS' } });

  const message = await messageOf(request);
  if (message instanceof Response) return message;
  // A notification (no id) is accepted and has no answer.
  if (!('id' in message)) return new Response(null, { status: 202, headers: CORS });
  const { id, method } = message;
  if (typeof id !== 'string' && typeof id !== 'number') return failure(null, -32600, 'Invalid request: the id must be a string or a number.', 400);

  const asked = askedIn(message, id, request.headers), refusal = revisionRefusal(request.headers, asked);
  if (refusal) return refusal;
  const count = (call: McpCall['method'], ok = true, tool: string | null = null) =>
    onCall({ method: call, tool, ok, client: clientName(asked.params, asked.meta), protocol: asked.version });

  switch (method) {
    case 'initialize': count(method); return opened(asked, server);
    case 'server/discover': count(method); return discovered(asked, server);
    case 'ping': return result(id, {});
    case 'tools/list': count(method); return toolList(asked, server);
    case 'tools/call': return toolCall(asked, server, (tool, ok) => count(method, ok, tool));
    default: return failure(id, -32601, `Method not found: ${method.slice(0, 80)}`, asked.stateless ? 404 : 200);
  }
}
