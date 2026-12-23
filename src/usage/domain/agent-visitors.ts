/**
 * Which automated visitor a request is from, read from what it says of itself. An `assistant` fetches a page for a
 * person who is asking it something now; a `crawler` reads pages ahead of time, for an AI search index or for training.
 * Self-declared and so not proof: it counts visits, it never decides what a request may do.
 */
export type AgentVisitorKind = 'assistant' | 'crawler';

export interface AgentVisitor {
  /** The visitor's own token, lower case (`chatgpt-user`), or the site a signed agent names (`chatgpt.com`). */
  readonly agent: string;
  readonly kind: AgentVisitorKind;
}

/** User-Agent tokens the AI companies publish for their fetchers. First match wins: the specific before the general. */
const VISITOR_TOKENS: readonly (readonly [token: string, kind: AgentVisitorKind])[] = [
  ['ChatGPT-User', 'assistant'], ['Claude-User', 'assistant'], ['Perplexity-User', 'assistant'], ['MistralAI-User', 'assistant'],
  ['DuckAssistBot', 'assistant'], ['meta-externalfetcher', 'assistant'],
  ['OAI-SearchBot', 'crawler'], ['GPTBot', 'crawler'], ['Claude-SearchBot', 'crawler'], ['ClaudeBot', 'crawler'],
  ['PerplexityBot', 'crawler'], ['meta-externalagent', 'crawler'], ['Amazonbot', 'crawler'], ['Bytespider', 'crawler'],
  ['CCBot', 'crawler'], ['GoogleOther', 'crawler'], ['Google-CloudVertexBot', 'crawler'], ['cohere-ai', 'crawler'],
  ['YouBot', 'crawler'], ['Diffbot', 'crawler'],
];

/** The site a signed agent says it acts for (the `Signature-Agent` header of Web Bot Auth), as a bare host. */
function signedAgent(value: string | null): string | null {
  const host = value?.trim().replace(/^"|"$/g, '').replace(/^https:\/\//, '').replace(/\/$/, '').toLowerCase() ?? '';
  return /^[a-z0-9](?:[a-z0-9.-]{0,60}[a-z0-9])?\.[a-z]{2,24}$/.test(host) ? host : null;
}

/** The AI visitor behind a request's headers, or null for a person's browser and for anything unknown. */
export function agentVisitor(headers: { get(name: string): string | null }): AgentVisitor | null {
  const signed = signedAgent(headers.get('Signature-Agent'));
  if (signed) return { agent: signed, kind: 'assistant' };
  const userAgent = (headers.get('User-Agent') ?? '').toLowerCase();
  const known = userAgent && VISITOR_TOKENS.find(([token]) => userAgent.includes(token.toLowerCase()));
  return known ? { agent: known[0].toLowerCase(), kind: known[1] } : null;
}
