// The platform's ports for a Playwright script that mounts the editor in the page (B79). mountEditor takes its features,
// spec offer, background work and studio with no default: a script names the platform's here, as a test does, and the studio from the
// page's entry (B86: every page Vite serves carries it). Its spec offer carries the platform's studio context
// (`specOffer.studioCtx`), which the script passes where it builds anything itself (B87). Served by Vite: import it
// in the page as '/scripts/lib/platform-mount.mjs'. Nothing in src/ hands these to a caller that left them out.
import { specOffer } from '../../src/spec/application/spec-offer.ts';
import { platformCatalog } from '../../src/setup/domain/platform-catalog.ts';
import { featuresPort } from '../../src/setup/domain/features/feature-on.ts';
import { BACKGROUND_WORK } from '../../src/app/background-work.ts';
import { readBusinessCatalogSource } from '../../src/app/business-entry.ts';

/** The platform's features for clients, its spec offer, the page's threads and the page entry's studio, for `mountEditor({ ...platformMount(), root })`. */
export function platformMount() {
  return { features: featuresPort(platformCatalog(), 'clients'), specOffer: specOffer(platformCatalog()), backgroundWork: BACKGROUND_WORK, studio: readBusinessCatalogSource(document).profile.studio };
}
