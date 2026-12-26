import { checkSpec, specFromLink } from '../assistants/app/agent-api';
import { appFeatures } from './audience';
import type { PageCatalog } from './page-catalog';
import type { SessionPlatform } from './session-bootstrap';

/** The link holds a design an assistant described (`#spec=`). */
export const hasSpec = (hash: string): boolean => new URLSearchParams(hash.slice(1)).has('spec');
/** That design, checked and built with what the page offers; null: it cannot be read. `opening`: it is about to be shown. */
export function specOfLink(page: PageCatalog, session: SessionPlatform | null, hash: string, opening = false): ReturnType<typeof checkSpec> | null {
  try { return checkSpec(page.studioCtx, specFromLink(hash), { sketch: appFeatures(page, session).on('sketch'), opening, planned: true }); }
  catch { return null; }
}
