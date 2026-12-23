import type { RequestBusiness } from '../../src/setup/application/business/business-directory';
import { requestBusiness } from '../../src/setup/infrastructure/business/entry-catalog';
import { siteEntry } from '../../scripts/lib/site-entry';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import type { StudioContext } from '../../src/catalogue/domain/studio-context';
import type { FeatureCharge } from '../../src/account/infrastructure/credits/image-charge';
import { createImageJobs } from '../../src/pictures/application/images/image-jobs';
import type { DesignImageOrdered, DesignImageView } from '../../src/pictures/application/projects/design-image';
import { handleDesignImages, type DesignImageDesk } from '../../src/pictures/infrastructure/images/design-image-http';
import { createDesignImageOrders } from '../../src/pictures/infrastructure/gemini/design-image-order';
import { createImageMaker, type ImageMakerEnvironment } from '../../src/pictures/infrastructure/gemini/image-maker';
import { createMemoryImageFiles } from '../../src/pictures/infrastructure/images/memory-image-files';
import { createMemoryImageRecords } from '../../src/pictures/infrastructure/images/memory-image-records';
import type { RequestLimiter } from '../../src/kit/infrastructure/http/request-security';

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

/** Charges nothing: for tests about the image itself. */
const FREE: FeatureCharge = { authorize: async () => 'person', begin: async () => ({ spendId: 'free', balance: 0, cost: 0, earlier: null }), keep: async () => {}, giveBack: async () => {} };

interface ImageDeskSet { env: ImageMakerEnvironment & { AI_RATE_LIMITER: RequestLimiter }; fetcher?: typeof fetch; charge?: FeatureCharge; mocked?: boolean; studioCtx?: StudioContext; start?: () => Promise<void> }
/** What `/api/design-images` is served with on furnidraw.com, kept in memory; `settled` waits for the images being made. */
export function imageDesk({ env, fetcher = fetch, charge = FREE, mocked = false, studioCtx = FURNIDRAW_KNOWN, start }: ImageDeskSet): DesignImageDesk & { settled(): Promise<unknown> } {
  const { orderFrom } = createDesignImageOrders({ studioCtx }), { make, ready } = createImageMaker(env, { mocked, fetcher }), running: Promise<void>[] = [];
  const jobs = createImageJobs({ records: createMemoryImageRecords(charge), files: createMemoryImageFiles(), make, start: start ?? (async id => { running.push(jobs.run(id)); }) });
  return { jobs, ordering: ready, charge, limiter: env.AI_RATE_LIMITER, business: 'furnidraw', orderFrom, settled: () => Promise.all(running) };
}

/** Orders an image on furnidraw.com, waits until it is made and answers what the person then gets: the picture (200), the
 * image as it failed (502), or why the order was refused. */
export async function handleFurnidrawImage(request: Request, env: ImageDeskSet['env'], fetcher: typeof fetch = fetch, charge?: FeatureCharge,
  options: { allowMock?: boolean; studioCtx?: StudioContext } = {}): Promise<Response> {
  const desk = imageDesk({ env, fetcher, mocked: options.allowMock ?? false, ...(charge ? { charge } : {}), ...(options.studioCtx ? { studioCtx: options.studioCtx } : {}) });
  const ordered = await handleDesignImages(request, desk);
  if (ordered.status !== 202) return ordered;
  await desk.settled();
  const { image: { id } } = await ordered.json() as DesignImageOrdered, ask = (path = '') => handleDesignImages(new Request(new URL('/api/design-images' + path, request.url)), desk);
  const image = (await (await ask()).json() as { images: DesignImageView[] }).images.find(one => one.id === id)!;
  return image.status === 'ready' ? ask(`/${id}/file`) : Response.json(image, { status: 502 });
}
