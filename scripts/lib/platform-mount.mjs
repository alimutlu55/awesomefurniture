// The platform's ports for a Playwright script that mounts the editor in the page (B79). mountEditor takes its features,
// spec offer (whose port is the catalog) and studio with no default: a script names the platform's here, as a test does,
// and the studio from the page's entry (B86: every page Vite serves carries it). Its spec offer carries the platform's
// items (`specOffer.known`), which the script passes where it builds anything itself (B87). Served by Vite: import it
// in the page as '/scripts/lib/platform-mount.mjs'. Nothing in src/ hands these to a caller that left them out.
import { specOffer } from '../../src/application/spec/build-from-spec.ts';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog.ts';
import { featuresPort } from '../../src/domain/features/feature-on.ts';
import { readBusinessCatalogSource } from '../../src/app/business-entry.ts';

/** The platform's features for clients, its spec offer and the page entry's studio, for `mountEditor({ ...platformMount(), root })`. */
export function platformMount() {
  return { features: featuresPort(platformCatalog(), 'clients'), specOffer: specOffer(platformCatalog()), studio: readBusinessCatalogSource(document).profile.studio };
}
