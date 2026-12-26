import { API_AUDIENCE } from '../../setup/domain/features/session-audience';
import type { RequestBusiness } from '../../setup/application/business/business-directory';
import type { AnalyticsProperties } from '../../usage/domain/analytics-events';
import { agentVisitor } from '../../usage/domain/agent-visitors';
import { studioContext } from '../../catalogue/domain/studio-context';
import { featureOn, featuresPort } from '../../setup/domain/features/feature-on';
import { requestCountry, serverAnalyticsFor, type AnalyticsEnvironment } from '../../usage/infrastructure/analytics-store';
import { handleMcp, type McpCall, type McpServer, type McpTool } from '../infrastructure/mcp-http';
import { agentDesignsFor } from '../infrastructure/supabase/agent-designs';
import { memoryDesignStores, type AgentDesignStores } from '../../spec/application/agent-design-store';
import { agentGuide, type InspectCurrency } from './agent-design';
import { furnitureOffer } from '../../furniture/domain/furniture-offer';
import { FITTING_KINDS } from '../../design/domain/wardrobe/fittings';
import { agentDesignGuide } from './agent-design-guide';
import { agentActionsGuide, agentToolGuide, agentMeasurementsGuide } from './agent-mcp-guide';
import { STUDIO_TEMPLATES } from '../../design/domain/studio/studio-templates';
import { agentCatalog, type CatalogQuery } from './agent-catalog';
import { CATALOG_TOPICS, studioSizes } from './agent-catalog-topics';
import { applyActions, checkKept, designActions, makeKept, shareKept, startDesign, viewDesign, type DesignContext } from './agent-designs';

/**
 * The agents' MCP server (`/mcp` on every entry's host), for an assistant with no browser. It keeps the designs it works
 * on (agent-designs.ts: saved as the editor saves them, private until shared), says what the request's business offers
 * (catalog) and what can be done to each part (actions, read from the step registry), and changes a design only through
 * the editor's own commands (apply). A tool a feature owns (`agentTools` in the feature registry: check, make, share)
 * goes when that feature is off for the business.
 */
const CURRENCIES: readonly InspectCurrency[] = ['pln', 'eur', 'usd'];

/** Where designs are kept with no database (the dev server, tests, a server without its secret key): this isolate's memory. */
let memory: AgentDesignStores | null = null;
const inMemory = () => (memory ??= memoryDesignStores());

export function agentMcpServer({ catalog, entry }: RequestBusiness, origin: string, saved: AgentDesignStores | null = null): McpServer {
  const studioCtx = studioContext(catalog), features = featuresPort(catalog, API_AUDIENCE);
  const prices = features.on('price-estimates'), sketch = features.on('sketch');
  // Every tool builds, reads and writes with the request's own catalog and items, passed down (B06, B90).
  // A shared design opens by `?session=`, which only an entry with saved designs (`account` agreed) reads; elsewhere the
  // design is kept in memory and shared as a link that carries it.
  const shares = saved && entry.agreement.includes('account') ? saved : null, store = (shares ?? inMemory())({ studioCtx, business: entry.id });

  const readyRooms = features.on('furniture-sets') && features.on('room-templates');
  const ctx: DesignContext = { studioCtx, business: entry.id, store, origin, sketch, shareable: !!shares, readyRooms };
  const design = { type: 'string', description: 'The design id start_design gave.' };
  const designGuide = () => {
    const offer = furnitureOffer(studioCtx);
    return agentDesignGuide({ units: offer.kitchenPresets.map(p => p.id), fittings: FITTING_KINDS.filter(offer.offersFitting), sizes: studioSizes(studioCtx) });
  };
  const partFields = {
    piece: { type: 'integer', minimum: 1, description: 'A piece by its number in view_design.' },
    bay: { type: 'integer', minimum: 1, description: 'A bay of that piece, from 1 on the left.' },
    fitting: { type: 'integer', minimum: 1, description: 'A fitting of that bay, from 1.' },
    board: { type: 'integer', minimum: 1, description: 'A loose board of that piece, from 1.' },
    door: { type: 'string', description: 'A door of that piece by its opening, "bay.row" from 0, or one leaf, "bay.row.leaf".' },
    wall: { type: 'integer', minimum: 1, description: 'A wall of the room, by its number in view_design.' },
    corner: { type: 'integer', minimum: 1, description: 'A corner of the plan, where walls meet.' },
    opening: { type: 'integer', minimum: 1, description: 'A door, window or archway in a wall.' },
    ceiling: { type: 'integer', minimum: 1, description: 'A ceiling shape (stairs, a slope, a box coming down).' },
  };
  // A design tool reads and writes the design store between the steps it builds with the request's own items (B06, B90).
  const run = (go: (args: Record<string, unknown>) => Promise<{ value: unknown; failed?: true }>) =>
    async (args: Record<string, unknown>) => { const answer = await go(args); return answer.failed ? { value: answer.value, failed: true as const } : { value: answer.value }; };

  const tools = (): readonly McpTool[] => {
    const all: readonly McpTool[] = [
    {
      name: 'guide', title: 'How to design here', reads: true,
      description: 'How to work with these tools, in one page: read it first. It says the units, how changes are made and taken back, how to read warnings and '
        + 'fix findings, and what these tools do not do. With {"topic": "design"}, one way of working for anything built in, what there is to build with and why designs fail: read it before '
        + 'you design. With {"topic": "actions"}, every action there is, by the part it is done to. '
        + 'With {"topic": "measurements"}, building from measurements: a plan drawn wall by wall, a piece built board by board, where anything stands. '
        + 'With {"topic": "spec"}, the design spec in full, for writing a whole design at once.',
      inputSchema: { type: 'object', properties: { topic: { type: 'string', enum: ['design', 'actions', 'measurements', 'spec'],
        description: '"design": how anything built in is designed well. "actions": every action there is. "measurements": building a plan and a piece from measurements. "spec": the design spec in full.' } } },
      run: args => ({ value: args.topic === 'spec'
        ? agentGuide({ priceEstimates: prices, readySets: features.on('furniture-sets'), readyRooms: features.on('room-templates'), readyLists: false, autoDesign: features.on('auto-design'), studioCtx })
        : args.topic === 'design' ? designGuide()
        : args.topic === 'actions' ? agentActionsGuide() : args.topic === 'measurements' ? agentMeasurementsGuide()
        : agentToolGuide(entry.studio.name, { share: !features.agentTool('share') ? null : shares ? 'short' : 'long', check: features.agentTool('check'), readyRooms }) }),
    },
    {
      name: 'catalog', title: 'What this studio offers', reads: true,
      description: 'Everything this studio offers, by topic: finishes (with colour, picture and the parts each fits), door styles, handles and their colours, '
        + 'sliding doors, hardware, fittings, storage pieces and kitchen units (with their sizes), sets, rooms, wall paints, fixtures, furnishings, building methods. '
        + 'Without a topic it lists the topics. Filter by part, type, maker, words (`search`) or the nearest colour; long lists come in pages.',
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
        const answer = await agentCatalog(catalog, args as CatalogQuery, origin);
        return 'error' in answer ? { value: { ok: false, problems: [{ path: 'topic', message: answer.error }] }, failed: true } : { value: answer };
      }),
    },
    {
      name: 'start_design', title: 'Start a design',
      description: 'Starts a design and keeps it, private, for the other tools: from a room\'s size, a plan drawn wall by wall (any shape, one room or several), '
        + 'a template, a whole design spec, or a link the person has. Give one of them; with none, an empty 400 × 350 cm room. Answers with its id, revision and summary.',
      inputSchema: { type: 'object', properties: {
        room: { type: 'object', description: 'An empty room: {"width", "depth", "height"} in cm; or a plan by its measurements: {"outline": [[x, z], ...]} the corners of its outer walls in order, '
          + '{"walls": [{"from": [x, z], "to": [x, z], "thickness"}]} walls from point to point at any angle (the walls between rooms), "height", "thickness".',
          properties: { width: { type: 'number' }, depth: { type: 'number' }, height: { type: 'number' }, thickness: { type: 'number' },
            outline: { type: 'array', items: { type: 'array', items: { type: 'number' } } }, walls: { type: 'array', items: { type: 'object' } } } },
        template: { type: 'string', description: `${readyRooms ? 'A ready-made room with its furniture in it, by its id in catalog topic rooms; or an' : 'An'} empty room by its shape: ${STUDIO_TEMPLATES.map(t => t.id).join(', ')}.` },
        spec: { type: 'object', description: 'A whole design spec (guide {"topic": "spec"}).' },
        from: { type: 'string', description: 'A link to a design the person has.' },
      } },
      run: run(args => startDesign(ctx, args)),
    },
    {
      name: 'view_design', title: 'View a design', reads: true,
      description: 'A design as text, exact: what is inside a piece to a tenth of a millimetre, its place along a wall to a millimetre. '
        + 'With nothing more, the short one: along every wall what stands, what hangs, its doors and windows and the '
        + 'stretches that are free, then each piece with where it is, what it has inside, whether it is empty and its warnings. "part": "all" is everything in one answer: every board, '
        + 'fitting, open space and front of every piece, finishes and handles. "piece" is one piece in full. "part": "room" is the plan: corners, walls, openings, rooms, '
        + 'fixtures and furnishings. Sizes in cm. With "drawing": the plan from above ("plan") or one piece from the front ("front", with "piece"), as SVG.',
      inputSchema: { type: 'object', required: ['design'], properties: { design, piece: partFields.piece,
        part: { type: 'string', enum: ['room', 'all'], description: '"room": the plan in full; "all": the whole design in full, every piece with its inside, in one answer.' },
        drawing: { type: 'string', enum: ['plan', 'front'], description: 'Drawn instead of listed: "plan" the room from above, "front" a piece from the front (give "piece").' } } },
      run: run(args => viewDesign(ctx, args)),
    },
    {
      name: 'actions', title: 'What can be done to a part', reads: true,
      description: 'Every action possible now on the room, a wall, corner, opening or ceiling shape of it, a piece, or a bay, fitting, board or door of a piece: its fields, what each number may be and every value '
        + 'each choice takes there (or the catalog query for a long list), with an example; a choice\'s notes where a value would not come out as named; '
        + 'and the actions not possible now with the reason. With "piece": what is inside it to name next (bays, fittings per bay, boards, door spaces).',
      inputSchema: { type: 'object', required: ['design'], properties: { design, ...partFields, add: { type: 'string', description: 'One thing the room\'s "add" takes ("wardrobe", "kitchen", "furnishing"…): each of its fields.' } } },
      run: run(args => designActions(ctx, args)),
    },
    {
      name: 'apply', title: 'Change a design',
      description: 'Applies actions to a design, all or none, as the actions tool lists them: [{"do": ..., "piece": 1, ...its fields}]. '
        + 'One apply at a time: give the revision the last answer gave. A refusal names the action, the reason and what is allowed, and changes nothing. '
        + 'The answer is the design\'s summary: read each piece\'s warnings. [{"do": "undo"}] alone takes the whole last apply back.',
      inputSchema: { type: 'object', required: ['design', 'revision', 'actions'], properties: {
        design, revision: { type: 'integer', minimum: 1, description: 'The revision the design was at when you last looked.' },
        actions: { type: 'array', minItems: 1, maxItems: 60, items: { type: 'object', required: ['do'], properties: { do: { type: 'string' } } } },
      } },
      run: run(args => applyActions(ctx, args)),
    },
    {
      name: 'check', title: 'Is it ready to build', reads: true,
      description: prices
        ? 'The design check: ready to build or not; every finding with its piece, what was measured against which limit (mm) and the actions that fix it where there are any; '
          + 'each piece\'s warnings; parts, sheets, weight and assembly time; and indicative prices.'
        : 'The design check: ready to build or not; every finding with its piece, what was measured against which limit (mm) and the actions that fix it where there are any; '
          + 'each piece\'s warnings; parts, sheets, weight and assembly time.',
      inputSchema: { type: 'object', required: ['design'], properties: { design,
        ...(prices ? { currency: { type: 'string', enum: CURRENCIES, description: 'The currency of the prices; eur when left out.' } } : {}) } },
      run: run(args => checkKept(ctx, args, CURRENCIES.find(code => code === args.currency) ?? 'eur', prices)),
    },
    {
      name: 'make', title: 'Parts and assembly', reads: true,
      description: 'Each piece taken down to its parts, as Make does: finished sizes in mm and materials, each door with its hinges and handle, the hardware to buy, '
        + 'whether it can be built, and the order it goes together. One piece with "piece".',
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
  };

  return {
    info: { name: 'design-studio', title: `${entry.studio.name}: furniture design`, version: '2', websiteUrl: origin },
    instructions: 'Design a room and its furniture (wardrobes, storage pieces, kitchen units) for a person. Read guide first. catalog says what this studio offers; '
      + 'start_design starts a design; actions says what can be done to each part, with every allowed value; apply changes it (all or none, one apply at a time); '
      + 'view_design reads it; check and make say whether and how it is built; share gives the person the link. '
      + 'Sizes are in cm (check and make: mm). After each apply read the pieces\' warnings: they say where what was built is not what was asked.',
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
  readonly designs?: AgentDesignStores | null;
}

/** Every request to `/mcp`, in the Worker and in the Vite dev server alike. */
export async function handleAgentMcp(request: Request, env: AnalyticsEnvironment, { business, allowTest = false, waitUntil, designs }: AgentMcpOptions): Promise<Response> {
  // Counted only where the business has product analytics, as the page's events are.
  const analytics = featureOn(business.catalog, 'analytics', API_AUDIENCE) ? serverAnalyticsFor(env, { allowTest }) : null;
  // A development or test run keeps no design in the database, as it writes no analytics there.
  const shared = designs !== undefined ? designs : allowTest && env.CREDITS_MODE === 'test' ? null
    : agentDesignsFor(env);
  try {
    return await handleMcp(request, agentMcpServer(business, new URL(request.url).origin, shared), call => {
      const counted = analytics && countedCall(call, request);
      if (counted) analytics.record('agent_mcp_called', counted, { userId: null, country: requestCountry(request), business: business.entry.id });
    });
  } finally { if (analytics) waitUntil?.(analytics.drain()); }
}
