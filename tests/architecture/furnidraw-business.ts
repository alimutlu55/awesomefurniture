import type { RequestBusiness } from '../../src/setup/application/business/business-directory';
import { requestBusiness } from '../../src/setup/infrastructure/business/entry-catalog';
import { siteEntry } from '../../scripts/lib/site-entry';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { handleDesignImage, type ImageServiceEnvironment } from '../../src/pictures/infrastructure/gemini/design-image-handler';
import type { FeatureCharge } from '../../src/account/infrastructure/credits/image-charge';

const site = await siteEntry();

/** furnidraw's own request business (B90): its built entry and catalog, through `requestBusiness` as the Worker resolves
 * them. Tests that call `handleApi` or the image chain directly pass this, so they run as furnidraw.com does. */
export const FURNIDRAW_BUSINESS: RequestBusiness = requestBusiness({
  id: site.record.id,
  agreement: site.record.agreement,
  assets: site.source.assets ?? '/business-assets/',
  studio: site.record.studio ?? { name: site.record.name },
  profile: site.rawProfile,
});

/** furnidraw's known items: what the image chain checks and describes a design with on furnidraw.com. */
export const FURNIDRAW_KNOWN = studioContext(FURNIDRAW_BUSINESS.catalog);

/** `handleDesignImage` as the router calls it on furnidraw.com: with furnidraw's known items (B90). */
export const handleFurnidrawImage = (request: Request, env: ImageServiceEnvironment, fetcher: typeof fetch = fetch,
  charge?: FeatureCharge, options: { allowMock?: boolean } = {}) =>
  handleDesignImage(request, env, fetcher, charge, { ...options, studioCtx: FURNIDRAW_KNOWN });
