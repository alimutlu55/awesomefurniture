import { readPageCatalog, type PageCatalog } from './page-catalog';

/** The names agents find the editor's API under: `furnidraw`, and the app's earlier name, kept so agents and links
 * written for it still work. */
export const AGENT_GLOBALS = ['furnidraw', 'wardrobeForge'] as const;

/**
 * The editor's first step (B87): resolves the page's entry (B86: the only source), then makes the agent API with it and
 * puts it on the window. An entry that does not resolve throws and leaves the window without it (the start-up error page
 * shows the message), so an agent never works on a catalog the page does not hold. Called before the editor mounts:
 * agents keep working when the 3D editor cannot start (their browsers often have no WebGL). The page's catalog is
 * returned for the page to pass on.
 */
export function startPage<Agents>(doc: Pick<Document, 'getElementById'>, win: object, createAgents: (page: PageCatalog) => Agents): { page: PageCatalog; agents: Agents } {
  const page = readPageCatalog(doc);
  const agents = createAgents(page);
  for (const name of AGENT_GLOBALS) Object.defineProperty(win, name, { value: agents, configurable: true });
  return { page, agents };
}
