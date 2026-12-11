// The platform's ports for a Playwright script that mounts the editor in the page (B79). mountEditor takes its features,
// spec offer (whose port is the catalog) and studio with no default: a script names the platform's here, as a test does,
// and the studio from the page's entry (B86: every page Vite serves carries it). The page's entry is installed first, as
// the editor installs it (B87: nothing falls back to the platform when nothing is installed). Served by Vite: import it
// in the page as '/scripts/lib/platform-mount.mjs'. Nothing in src/ hands these to a caller that left them out.
import { specOffer } from '../../src/application/spec/build-from-spec.ts';
import { installCatalog } from '../../src/domain/catalog/active-catalog.ts';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog.ts';
import { featuresPort } from '../../src/domain/features/feature-on.ts';
import { readBusinessCatalogSource } from '../../src/app/business-entry.ts';

/** The platform's features for clients, its spec offer and the page entry's studio, for `mountEditor({ ...platformMount(), root })`. */
// Installed when the page imports this module, before its own code builds any design; the same entry again is a no-op.
installCatalog(readBusinessCatalogSource(document));

export function platformMount() {
  return { features: featuresPort(platformCatalog(), 'clients'), specOffer: specOffer(platformCatalog()), studio: readBusinessCatalogSource(document).profile.studio };
}
