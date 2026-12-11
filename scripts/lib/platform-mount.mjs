// The platform's ports for a Playwright script that mounts the editor in the page with no business installed (B79).
// mountEditor takes its features, spec offer (whose port is the catalog) and studio with no default: a script names the
// platform's here, as a test does, and furnidraw's studio from its own profile file (B66). Served by Vite: import it in
// the page as '/scripts/lib/platform-mount.mjs'. Nothing in src/ hands these to a caller that left them out.
import { specOffer } from '../../src/application/spec/build-from-spec.ts';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog.ts';
import { featuresPort } from '../../src/domain/features/feature-on.ts';
import { furnidrawCatalog } from '../../src/app/furnidraw.ts';

/** The platform's features for clients, its spec offer and furnidraw's studio, for `mountEditor({ ...platformMount(), root })`. */
export function platformMount() {
  return { features: featuresPort(platformCatalog(), 'clients'), specOffer: specOffer(platformCatalog()), studio: furnidrawCatalog().studio };
}
