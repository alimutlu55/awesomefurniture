import { defaultCatalogPort } from '../../src/domain/catalog/catalog-port';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';

/** The platform's offer, for tests that build a spec on the platform (buildFromSpec's `offer` is required, B23). */
export const PLATFORM_OFFER = furnitureOffer(defaultCatalogPort());
