import type { RequestBusiness } from '../application/business/business-directory';
import type { AnalyticsProperties } from '../domain/analytics/analytics-events';
import { agentVisitor } from '../domain/analytics/agent-visitors';
import { whileAnswering } from '../domain/catalog/installed-items';
import { knownItems } from '../domain/catalog/known-items';
import { parameterLimits } from '../domain/catalog/parameter-limits-port';
import { featureOn, featuresPort } from '../domain/features/feature-on';
import { requestCountry, serverAnalyticsFor, type AnalyticsEnvironment } from '../infrastructure/analytics/analytics-store';
import { handleMcp, type McpCall, type McpServer, type McpTool } from '../infrastructure/mcp/mcp-http';
import { agentDesignsFor } from '../infrastructure/supabase/agent-designs';
import { memoryDesignStore, type AgentDesignStore } from '../application/spec/agent-design-store';
import { agentGuide, type InspectCurrency } from './agent-design';
import { agentToolGuide } from './agent-mcp-guide';
import { agentCatalog, type CatalogQuery } from './agent-catalog';
import { CATALOG_TOPICS } from './agent-catalog-topics';
import { applyActions, checkKept, designActions, makeKept, shareKept, startDesign, viewDesign, type DesignContext } from './agent-designs';
import { API_AUDIENCE } from './api-features';

/**
 * The agents' MCP server (`/mcp` on every entry's host), for an assistant with no browser. It keeps the designs it works
 * on (agent-designs.ts: saved as the editor saves them, private until shared), says what the request's business offers
 * (catalog) and what can be done to each part (actions, read from the step registry), and changes a design only through
 * the editor's own commands (apply). A tool a feature owns (`agentTools` in the feature registry: check, make, share)
 * goes when that feature is off for the business.
 */
const CURRENCIES: readonly InspectCurrency[] = ['pln', 'eur', 'usd'];

/** Where designs are kept with no database (the dev server, tests, a server without its secret key): this isolate's memory. */
let memory: AgentDesignStore | null = null;
const inMemory = () => (memory ??= memoryDesignStore());

export function agentMcpServer({ catalog, entry }: RequestBusiness, origin: string, saved: AgentDesignStore | null = null): McpServer {
  const known = knownItems(catalog), features = featuresPort(catalog, API_AUDIENCE);
  const prices = features.on('price-estimates'), sketch = features.on('sketch');
  // The request's own items answer every lookup while a tool runs: nothing is installed on the server (B06, B90).
  const answering = <T>(run: () => T): T => whileAnswering(known, run);
  // A shared design opens by `?session=`, which only an entry with saved designs (`account` agreed) reads; elsewhere the
  // design is kept in memory and shared as a link that carries it.
  const shares = saved && entry.agreement.includes('account') ? saved : null, store = shares ?? inMemory();

  const ctx: DesignContext = { catalog, known, business: entry.id, store, origin, sketch, shareable: !!shares, answering };
  const design = { type: 'string', description: 'The design id start_design gave.' };
  const partFields = {
    piece: { type: 'integer', minimum: 1, description: 'A piece by its number in view_design.' },
    bay: { type: 'integer', minimum: 1, description: 'A bay of that piece, from 1 on the left.' },
    fitting: { type: 'integer', minimum: 1, description: 'A fitting of that bay, from 1.' },
    board: { type: 'integer', minimum: 1, description: 'A loose board of that piece, from 1.' },
    door: { type: 'string', description: 'A door of that piece by its opening, "bay.row" from 0, or one leaf, "bay.row.leaf".' },
    wall: { type: 'integer', minimum: 1, description: 'A wall of the room.' },
  };
  // A design tool reads and writes the design store between the steps it builds with the request's own items (B06, B90).
  const run = (go: (args: Record<string, unknown>) => Promise<{ value: unknown; failed?: true }>) =>
    async (args: Record<string, unknown>) => { const answer = await go(args); return answer.failed ? { value: answer.value, failed: true as const } : { value: answer.value }; };

  const tools = (): readonly McpTool[] => answering(() => {
    const all: readonly McpTool[] = [
    {
      name: 'guide', title: 'How to design here', reads: true,
      description: 'How to work with these tools, in one page: read it first. With {"topic": "spec"}, the design spec in full, for writing a whole design at once.',
      inputSchema: { type: 'object', properties: { topic: { type: 'string', enum: ['spec'], description: 'The design spec in full.' } } },
      run: args => answering(() => ({ value: args.topic === 'spec'
        ? agentGuide({ priceEstimates: prices, readySets: features.on('furniture-sets'), readyRooms: features.on('room-templates'), known, limits: parameterLimits(catalog) })
        : agentToolGuide(entry.studio.name, { share: !features.agentTool('share') ? null : shares ? 'short' : 'long', check: features.agentTool('check') }) })),
    },
    {
      name: 'catalog', title: 'What this studio offers', reads: true,
      description: 'Everything this studio offers, by topic: finishes (with colour, picture and the parts each fits), door styles, handles and their colours, '
        + 'sliding doors, hardware, fittings, storage pieces and kitchen units (with their sizes), sets, rooms, wall paints, fixtures, furnishings, building methods. '
        + 'Without a topic it lists the topics. Filter by part, type, maker, words or the nearest colour; long lists come in pages.',
      inputSchema: { type: 'object', properties: {
        topic: { type: 'string', enum: CATALOG_TOPICS.map(t => t.key) },
        part: { type: 'string', description: 'Finishes: the part it is for: carcass, fronts, back, drawers, worktop, backsplash.' },
        type: { type: 'string', description: 'Its type, as the topic lists them in "types".' },
        maker: { type: 'string', description: 'Wall paints: the maker.' },
        search: { type: 'string', description: 'Words in its name, code, maker or id.' },
        colour: { type: 'string', description: 'A colour "#rrggbb": the nearest first.' },
        page: { type: 'integer', minimum: 1 },
      } },
      run: run(async args => {
        const answer = await agentCatalog(catalog, args as CatalogQuery, origin, answering);
        return 'error' in answer ? { value: { ok: false, problems: [{ path: 'topic', message: answer.error }] }, failed: true } : { value: answer };
      }),
    },
    {
      name: 'start_design', title: 'Start a design',
      description: 'Starts a design and keeps it, private, for the other tools: from a room\'s size, a ready-made room (catalog topic rooms), a whole design spec, '
        + 'or a link the person has. Answers with its id, revision and summary.',
      inputSchema: { type: 'object', properties: {
        room: { type: 'object', description: 'An empty room: {"width", "depth", "height"} in cm.', properties: { width: { type: 'number' }, depth: { type: 'number' }, height: { type: 'number' } } },
        template: { type: 'string', description: 'A ready-made room\'s id.' },
        spec: { type: 'object', description: 'A whole design spec (guide {"topic": "spec"}).' },
        from: { type: 'string', description: 'A link to a design the person has.' },
      } },
      run: run(args => startDesign(ctx, args)),
    },
    {
      name: 'view_design', title: 'View a design', reads: true,
      description: 'A design as it is now: a summary of the room and every piece, or one piece ("piece") or the room ("part": "room") in full, '
        + 'with every bay, fitting, board and door numbered, finishes, handles, doors, how it stands and its warnings.',
      inputSchema: { type: 'object', required: ['design'], properties: { design, piece: partFields.piece, part: { type: 'string', enum: ['room'] } } },
      run: run(args => viewDesign(ctx, args)),
    },
    {
      name: 'actions', title: 'What can be done to a part', reads: true,
      description: 'Every action possible now on the room, a piece, or a bay, fitting, board or door of a piece: its fields, what each number may be and every value '
        + 'each choice takes there (or the catalog query for a long list), with an example; and the actions not possible now with the reason.',
      inputSchema: { type: 'object', required: ['design'], properties: { design, ...partFields } },
      run: run(args => designActions(ctx, args)),
    },
    {
      name: 'apply', title: 'Change a design',
      description: 'Applies actions to a design, all or none, as the actions tool lists them: [{"do": ..., "piece": 1, ...its fields}]. '
        + 'A refusal names the action, the reason and what is allowed. [{"do": "undo"}] takes the last change back. Give the revision you last saw.',
      inputSchema: { type: 'object', required: ['design', 'revision', 'actions'], properties: {
        design, revision: { type: 'integer', minimum: 1, description: 'The revision the design was at when you last looked.' },
        actions: { type: 'array', minItems: 1, maxItems: 60, items: { type: 'object', required: ['do'], properties: { do: { type: 'string' } } } },
      } },
      run: run(args => applyActions(ctx, args)),
    },
    {
      name: 'check', title: 'Is it ready to build', reads: true,
      description: prices
        ? 'The design check: ready to build or not, every finding with its fix, parts, sheets, weight and assembly time, and indicative prices.'
        : 'The design check: ready to build or not, every finding with its fix, parts, sheets, weight and assembly time.',
      inputSchema: { type: 'object', required: ['design'], properties: { design,
        ...(prices ? { currency: { type: 'string', enum: CURRENCIES, description: 'The currency of the prices; eur when left out.' } } : {}) } },
      run: run(args => checkKept(ctx, args, CURRENCIES.find(code => code === args.currency) ?? 'eur', prices)),
    },
    {
      name: 'make', title: 'Parts and assembly', reads: true,
      description: 'Each piece taken down to its parts, as Make does: finished sizes in mm and materials, the hardware to buy, whether it can be built, '
        + 'and the order it goes together. One piece with "piece".',
      inputSchema: { type: 'object', required: ['design'], properties: { design, piece: partFields.piece } },
      run: run(args => makeKept(ctx, args)),
    },
    {
      name: 'share', title: 'Share a design',
      description: 'Shares the design as the editor\'s Share does and answers with the link to give the person: it opens the design in the editor as their own copy.',
      inputSchema: { type: 'object', required: ['design'], properties: { design } },
      run: run(args => shareKept(ctx, args)),
    },
    ];
    return all.filter(tool => features.agentTool(tool.name));
  });

  return {
    info: { name: 'design-studio', title: `${entry.studio.name}: furniture design`, version: '2', websiteUrl: origin },
    instructions: 'Design a room and its furniture (wardrobes, storage pieces, kitchen units) for a person. Read guide first. catalog says what this studio offers; '
      + 'start_design starts a design; actions says what can be done to each part, with every allowed value; apply changes it (all or none); '
      + 'view_design reads it; check and make say whether and how it is built; share gives the person the link.',
    tools,
  };
}

const TOOL_METHODS: Readonly<Record<string, AnalyticsProperties<'agent_mcp_called'>['method']>> = {
  guide: 'guide', catalog: 'catalog', start_design: 'start', view_design: 'view', actions: 'actions', apply: 'apply', check: 'inspect', make: 'make', share: 'share',
};

/** What a call is counted as (`agent_mcp_called`); null for one that is not counted. */
function countedCall(call: McpCall, request: Request): AnalyticsProperties<'agent_mcp_called'> | null {
  const method = call.method === 'tools/call' ? TOOL_METHODS[call.tool ?? ''] : call.method === 'tools/list' ? 'tools' : 'connect';
  if (!method) return null;
  // A client that does not name itself is known by its visitor token, else by the first word of its User-Agent.
  const client = call.client ?? agentVisitor(request.headers)?.agent
    ?? ((request.headers.get('User-Agent') ?? '').split(/[/\s(]/)[0]!.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40) || 'unknown');
  return { method, ok: call.ok, client, protocol: call.protocol ?? 'unstated' };
}

export interface AgentMcpOptions {
  /** The request's business (B90): its host's entry and that entry's catalog. */
  readonly business: RequestBusiness;
  readonly allowTest?: boolean;
  /** The Worker's `context.waitUntil`: analytics written after the response is sent. */
  readonly waitUntil?: ((promise: Promise<unknown>) => void) | undefined;
  /** Where designs are kept and shared; left out, the environment's database (none without Supabase's secret key: memory). */
  readonly designs?: AgentDesignStore | null;
}

/** Every request to `/mcp`, in the Worker and in the Vite dev server alike. */
export async function handleAgentMcp(request: Request, env: AnalyticsEnvironment, { business, allowTest = false, waitUntil, designs }: AgentMcpOptions): Promise<Response> {
  // Counted only where the business has product analytics, as the page's events are.
  const analytics = featureOn(business.catalog, 'analytics', API_AUDIENCE) ? serverAnalyticsFor(env, { allowTest }) : null;
  // A development or test run keeps no design in the database, as it writes no analytics there.
  const shared = designs !== undefined ? designs : allowTest && env.CREDITS_MODE === 'test' ? null
    : agentDesignsFor(env, undefined, known => run => whileAnswering(known, run));
  try {
    return await handleMcp(request, agentMcpServer(business, new URL(request.url).origin, shared), call => {
      const counted = analytics && countedCall(call, request);
      if (counted) analytics.record('agent_mcp_called', counted, { userId: null, country: requestCountry(request), business: business.entry.id });
    });
  } finally { if (analytics) waitUntil?.(analytics.drain()); }
}
