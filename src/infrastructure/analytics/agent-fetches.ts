import type { ServerAnalytics } from '../../application/analytics/analytics-port';
import type { AnalyticsProperties } from '../../domain/analytics/analytics-events';
import { agentVisitor } from '../../domain/analytics/agent-visitors';
import { cleanPath } from '../../domain/analytics/analytics-validation';
import type { RequestLimiter } from '../http/request-security';
import { requestCountry } from './analytics-store';

/** The files an agent reads to find its way: counted by name, whatever a page is. */
const AGENT_FILES: Readonly<Record<string, AnalyticsProperties<'agent_page_fetched'>['page']>> = {
  '/llms.txt': 'guide', '/robots.txt': 'robots', '/sitemap.xml': 'sitemap',
};

/**
 * What an AI assistant or crawler fetched, when this answered request is one: a page (HTML) or one of the files an agent
 * reads first, answered 200 to a GET. Null for a person's browser, an unknown visitor, and every script, image or font.
 */
export function agentFetch(request: Request, response: Response): AnalyticsProperties<'agent_page_fetched'> | null {
  if (request.method !== 'GET' || response.status !== 200) return null;
  const visitor = agentVisitor(request.headers);
  if (!visitor) return null;
  const path = new URL(request.url).pathname;
  const page = AGENT_FILES[path] ?? ((response.headers.get('Content-Type') ?? '').toLowerCase().includes('text/html') ? 'page' : null);
  return page ? { agent: visitor.agent, kind: visitor.kind, page, path: cleanPath(path) ?? '' } : null;
}

/**
 * Counts an agent's fetch (`agent_page_fetched`) after the answer is on its way. A visitor names itself, so anyone can
 * claim to be one: each agent's count is held to the limiter's allowance, and what is over it is not written.
 */
export async function recordAgentFetch({ request, response, limiter, analytics, business }: {
  readonly request: Request; readonly response: Response; readonly limiter: RequestLimiter;
  readonly analytics: ServerAnalytics & { drain(): Promise<void> }; readonly business: string;
}): Promise<void> {
  const fetched = agentFetch(request, response);
  if (!fetched || !(await limiter.limit({ key: 'agent-fetch:' + fetched.agent })).success) return;
  analytics.record('agent_page_fetched', fetched, { userId: null, country: requestCountry(request), business });
  await analytics.drain();
}
