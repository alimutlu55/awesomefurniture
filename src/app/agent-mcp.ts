import type { RequestBusiness } from '../application/business/business-directory';
import type { AnalyticsProperties } from '../domain/analytics/analytics-events';
import { agentVisitor } from '../domain/analytics/agent-visitors';
import { whileAnswering } from '../domain/catalog/installed-items';
import { knownItems } from '../domain/catalog/known-items';
import { parameterLimits } from '../domain/catalog/parameter-limits-port';
import { featureOn, featuresPort } from '../domain/features/feature-on';
import { requestCountry, serverAnalyticsFor, type AnalyticsEnvironment } from '../infrastructure/analytics/analytics-store';
import { handleMcp, type McpCall, type McpServer, type McpTool } from '../infrastructure/mcp/mcp-http';
import { designSpecJsonSchema } from '../infrastructure/serialization/design-spec-codec';
import { agentShareFor, type ShareAgentDesign } from '../infrastructure/supabase/agent-share';
import { agentGuide, checkSpecFor, inspectSpecFor, makeSpecFor, specLink, type InspectCurrency } from './agent-design';
import { API_AUDIENCE } from './api-features';

/**
 * The agents' MCP server (`/mcp` on every entry's host): what `window.furnidraw` gives an agent in the page, for an
 * assistant with no browser. Each call builds the spec it is given under the request business's catalog and features
 * and answers with the report, the design check or the link the person opens. share_design is the editor's Share
 * design (`agent-share.ts`): the design is saved as a guest's and shared, so its link is the Share menu's short one. The tools are the
 * page's by name (`agentTools` in the feature registry), so a feature that is off takes its tool away here too.
 */
const CURRENCIES: readonly InspectCurrency[] = ['pln', 'eur', 'usd'];

/** A tool's spec: under `spec`, or the arguments themselves when an assistant passes the spec as the page's tools take it. */
const specOf = (args: Record<string, unknown>): unknown => 'spec' in args ? args.spec : 'specVersion' in args ? args : undefined;

export function agentMcpServer({ catalog, entry }: RequestBusiness, origin: string, share: ShareAgentDesign | null = null): McpServer {
  const known = knownItems(catalog), features = featuresPort(catalog, API_AUDIENCE);
  const prices = features.on('price-estimates'), sketch = features.on('sketch');
  // The request's own items answer every lookup while a tool runs: nothing is installed on the server (B06, B90).
  const answering = <T>(run: () => T): T => whileAnswering(known, run);
  const link = (spec: unknown) => specLink(origin + '/', spec);
  const sameSpec = { type: 'object', description: 'A design spec, as check_design takes it.' };
  // A shared design opens by `?session=`, which only an entry with saved designs (`account` agreed) reads.
  const shares = share && entry.agreement.includes('account') ? share : null;

  const tools = (): readonly McpTool[] => answering(() => {
    const all: readonly McpTool[] = [
    {
      name: 'design_guide', title: 'Design guide',
      description: 'How to design a room and its furniture here (wardrobes, storage pieces, kitchen units, fixtures and furnishings): the design spec, its conventions, every allowed name and an example. Read it first.',
      inputSchema: { type: 'object', additionalProperties: false },
      run: () => answering(() => ({ value: agentGuide({ priceEstimates: prices, readySets: features.on('furniture-sets'), readyRooms: features.on('room-templates'), known, limits: parameterLimits(catalog) }) })),
    },
    {
      name: 'check_design', title: 'Check a design',
      description: 'Builds a design spec with the editor\'s own rules. Answers with the report (walls, every piece, gaps, what each holds, warnings), '
        + 'or with every problem and its path to fix. It gives no link: share_design does, once the design is as the person wants it.',
      inputSchema: { type: 'object', required: ['spec'], properties: { spec: designSpecJsonSchema(known) } },
      run: args => answering(() => {
        const spec = specOf(args), { result } = checkSpecFor(catalog, spec, { sketch });
        return result.ok ? { value: result } : { value: result, failed: true };
      }),
    },
    {
      name: 'inspect_design', title: 'Design check',
      description: prices
        ? 'The design check of a spec: ready to build or not, every finding with its fix, parts, sheets, weight and assembly time, '
          + 'and the price three ways (built yourself, cut and drilled, built and fitted).'
        : 'The design check of a spec: ready to build or not, every finding with its fix, parts, sheets, weight and assembly time.',
      inputSchema: { type: 'object', required: ['spec'], properties: {
        spec: sameSpec,
        ...(prices ? { currency: { type: 'string', enum: CURRENCIES, description: 'The currency of the prices; eur when left out.' } } : {}),
      } },
      run: args => answering(() => {
        const currency = CURRENCIES.find(code => code === args.currency) ?? 'eur';
        const report = inspectSpecFor(catalog, specOf(args), currency, { sketch, includePrices: prices });
        if (!report) return { value: { ok: false, problems: [{ path: 'wardrobes', message: 'The design has no piece of furniture to check.' }] }, failed: true };
        return 'problems' in report ? { value: report, failed: true } : { value: report };
      }),
    },
    {
      name: 'make_design', title: 'Make: parts and assembly',
      description: 'A spec\'s pieces taken down to their parts, as Make does: each part with its finished size in millimetres and material, '
        + 'the hardware to buy, whether each piece can be built as set out, and the order it goes together with people, time and tools.',
      inputSchema: { type: 'object', required: ['spec'], properties: { spec: sameSpec } },
      run: args => answering(() => {
        const report = makeSpecFor(catalog, specOf(args), { sketch });
        if (!report) return { value: { ok: false, problems: [{ path: 'wardrobes', message: 'The design has no piece of furniture to make.' }] }, failed: true };
        return 'problems' in report ? { value: report, failed: true } : { value: report };
      }),
    },
    {
      name: 'share_design', title: 'Share a design',
      description: 'Share design, as the editor\'s menu does it: the design is saved and shared, and the answer is the short link to give the person. '
        + 'It opens the design in the editor as their own copy to see, change and order from. Call it once the spec builds and is as the person wants it, not on every try.',
      inputSchema: { type: 'object', required: ['spec'], properties: { spec: sameSpec } },
      run: async args => {
        const spec = specOf(args), id = crypto.randomUUID();
        const { result, project } = answering(() => checkSpecFor(catalog, spec, { sketch, id }));
        if (!result.ok) return { value: result, failed: true };
        if (shares && project) {
          try {
            await shares(entry.id, project, known);
            return { value: { ok: true, link: `${origin}/editor/?session=${id}` } };
          } catch (error) { console.error(JSON.stringify({ event: 'agent_design_not_shared', error: error instanceof Error ? error.message : String(error) })); }
        }
        return { value: { ok: true, link: link(spec), note: 'The design could not be saved now, so this link carries the whole design. Give it whole: a link cut short does not open.' } };
      },
    },
    {
      name: 'design_link', title: 'Design link',
      description: 'A link that carries the whole design spec and opens it in the editor: long, and nothing is saved for it. Give the person the link from share_design; use this one only where that cannot be called.',
      inputSchema: { type: 'object', required: ['spec'], properties: { spec: sameSpec } },
      run: args => {
        const spec = specOf(args);
        return spec && typeof spec === 'object' ? { value: { link: link(spec) } }
          : { value: { ok: false, problems: [{ path: 'spec', message: 'Give the design spec to link to.' }] }, failed: true };
      },
    },
    ];
    return all.filter(tool => features.agentTool(tool.name));
  });

  return {
    info: { name: 'design-studio', title: `${entry.studio.name}: furniture design`, version: '1', websiteUrl: origin },
    instructions: 'Design a room and its furniture (wardrobes, storage pieces, kitchen units) for a person. Call design_guide first: it gives the design spec, its conventions and '
      + 'every allowed name. Write the design as a spec, check_design it and fix every problem it names, then call share_design and give the person '
      + 'its link: it is short and opens the design in the editor, where they can change it. inspect_design tells whether it is ready to build, make_design gives its parts, hardware and assembly order.',
    tools,
  };
}

const TOOL_METHODS: Readonly<Record<string, AnalyticsProperties<'agent_mcp_called'>['method']>> = {
  design_guide: 'guide', check_design: 'check', inspect_design: 'inspect', make_design: 'make', share_design: 'share', design_link: 'link',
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
  /** What share_design saves and shares through; left out, the environment's (none without Supabase's secret key). */
  readonly share?: ShareAgentDesign | null;
}

/** Every request to `/mcp`, in the Worker and in the Vite dev server alike. */
export async function handleAgentMcp(request: Request, env: AnalyticsEnvironment, { business, allowTest = false, waitUntil, share }: AgentMcpOptions): Promise<Response> {
  // Counted only where the business has product analytics, as the page's events are.
  const analytics = featureOn(business.catalog, 'analytics', API_AUDIENCE) ? serverAnalyticsFor(env, { allowTest }) : null;
  // A development or test run shares no design in the database, as it writes no analytics there.
  const shared = share !== undefined ? share : allowTest && env.CREDITS_MODE === 'test' ? null : agentShareFor(env);
  try {
    return await handleMcp(request, agentMcpServer(business, new URL(request.url).origin, shared), call => {
      const counted = analytics && countedCall(call, request);
      if (counted) analytics.record('agent_mcp_called', counted, { userId: null, country: requestCountry(request), business: business.entry.id });
    });
  } finally { if (analytics) waitUntil?.(analytics.drain()); }
}
