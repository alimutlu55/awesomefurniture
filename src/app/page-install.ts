import { installCatalog } from '../domain/catalog/active-catalog';
import { readBusinessCatalogSource } from './business-entry';

/** The names agents find the editor's API under: `furnidraw`, and the app's earlier name, kept so agents and links
 * written for it still work. */
export const AGENT_GLOBALS = ['furnidraw', 'wardrobeForge'] as const;

/**
 * The editor's first step (B87): installs the page's entry (B86: the only source), then makes the agent API and puts it
 * on the window. An install that throws leaves the window without it (the start-up error page shows the message), so an
 * agent never works on a catalog the page does not hold. Called before the editor mounts: agents keep working when the
 * 3D editor cannot start (their browsers often have no WebGL).
 */
export function installPage<Agents>(doc: Pick<Document, 'getElementById'>, win: object, createAgents: () => Agents): Agents {
  installCatalog(readBusinessCatalogSource(doc));
  const agents = createAgents();
  for (const name of AGENT_GLOBALS) Object.defineProperty(win, name, { value: agents, configurable: true });
  return agents;
}
