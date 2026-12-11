import type { RequestBusiness } from '../../src/application/business/business-directory';
import { requestBusiness } from '../../src/infrastructure/business/entry-catalog';
import { siteEntry } from '../../scripts/lib/site-entry';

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
