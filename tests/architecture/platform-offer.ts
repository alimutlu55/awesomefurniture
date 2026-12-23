import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { specOffer } from '../../src/spec/application/spec-offer';

/** The platform's offer and items, for tests that build a spec on the platform (buildFromSpec's `offer` is required,
 * B23; it carries the items the fronts checks read, B67). */
export const PLATFORM_OFFER = specOffer(platformCatalog());
