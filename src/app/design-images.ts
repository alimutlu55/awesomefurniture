import { serverAnalyticsFor, type AnalyticsEnvironment } from '../usage/infrastructure/analytics-store';
import { createCreditRuntime, type CreditEnvironment, type CreditRuntime } from '../account/infrastructure/credits/credit-environment';
import { featureCharge, type FeatureCharge } from '../account/infrastructure/credits/image-charge';
import { studioContext } from '../catalogue/domain/studio-context';
import type { RequestLimiter } from '../kit/infrastructure/http/request-security';
import { safeError } from '../kit/infrastructure/http/safe-error';
import { serverSupabase } from '../kit/infrastructure/supabase/server-client';
import { createImageJobs, inOneGo, type ImageJobs, type Step } from '../pictures/application/images/image-jobs';
import type { ImageCredits, ImageJob } from '../pictures/application/images/image-ports';
import { createDesignImageOrders } from '../pictures/infrastructure/gemini/design-image-order';
import { asksForMock, createImageMaker, type ImageMakerEnvironment } from '../pictures/infrastructure/gemini/image-maker';
import { handleDesignImages, imagesUnavailable } from '../pictures/infrastructure/images/design-image-http';
import { createMemoryImageFiles } from '../pictures/infrastructure/images/memory-image-files';
import { createMemoryImageRecords } from '../pictures/infrastructure/images/memory-image-records';
import { createR2ImageFiles, type ImageBucket } from '../pictures/infrastructure/images/r2-image-files';
import { createSupabaseImageRecords } from '../pictures/infrastructure/images/supabase-image-records';
import type { RequestBusiness } from '../setup/application/business/business-directory';

/** What the AI images need of the server (wrangler.jsonc names the bucket and the Workflow). */
export interface DesignImagesEnvironment extends ImageMakerEnvironment, CreditEnvironment, AnalyticsEnvironment {
  AI_RATE_LIMITER: RequestLimiter;
  /** The Cloudflare R2 bucket the files are kept in. */
  DESIGN_IMAGES?: ImageBucket | undefined;
  /** The Cloudflare Workflow that makes them (design-image-workflow.ts). */
  DESIGN_IMAGE_WORKFLOW?: { create(options: { id: string; params: { id: string } }): Promise<unknown> } | undefined;
}

/** Local development keeps the images in memory, for as long as its server runs. */
const LOCAL = { jobs: new Map<string, ImageJob>(), files: createMemoryImageFiles() };

interface Making { readonly mocked?: boolean; readonly local?: boolean }
/** The images of this environment, and whether it can make new ones; null where there is nowhere to keep them. */
export function designImageJobs(env: DesignImagesEnvironment, credits: ImageCredits, { mocked = false, local = false }: Making = {}): { jobs: ImageJobs; ready: boolean } | null {
  const { make, ready } = createImageMaker(env, { mocked });
  if (local) {
    const jobs = createImageJobs({ records: createMemoryImageRecords(credits, LOCAL.jobs), files: LOCAL.files, credits, make, start: async id => {
      void jobs.run(id).catch((error: unknown) => console.error(JSON.stringify({ event: 'design_image_unsettled', imageId: id, error: safeError(error) })));
    } });
    return { jobs, ready };
  }
  const client = serverSupabase(env), bucket = env.DESIGN_IMAGES, workflow = env.DESIGN_IMAGE_WORKFLOW;
  if (!client || !bucket || !workflow) return null;
  return { ready, jobs: createImageJobs({ records: createSupabaseImageRecords(client), files: createR2ImageFiles(bucket), credits, make,
    start: async id => { await workflow.create({ id, params: { id } }); } }) };
}

export const imageCharge = (credits: CreditRuntime | null) => featureCharge(credits, 'ai-image');
/** A mock is not an image anyone paid for: a real ledger gives the credits back; test mode keeps them to show the flow. */
const mockCharge = (charge: FeatureCharge, credits: CreditRuntime | null): FeatureCharge =>
  credits?.mode === 'live' ? { ...charge, keep: spendId => charge.giveBack(spendId, 'mock') } : charge;

/** `/api/design-images` and the paths under it. An image is always paid for: without a credit runtime the charge refuses.
 * `waitUntil` has the Worker finish the answer when the person leaves in the middle of an order: its credits may be held. */
export function answerDesignImages(request: Request, env: DesignImagesEnvironment, { credits, business, allowTest, waitUntil }:
  { credits: CreditRuntime | null; business: RequestBusiness; allowTest: boolean; waitUntil?: ((promise: Promise<unknown>) => void) | undefined }): Promise<Response> | Response {
  const mocked = allowTest && asksForMock(request, env), charge = mocked ? mockCharge(imageCharge(credits), credits) : imageCharge(credits);
  const images = designImageJobs(env, charge, { mocked, local: allowTest });
  if (!images) return imagesUnavailable();
  const answer = handleDesignImages(request, { jobs: images.jobs, ordering: images.ready, charge, limiter: env.AI_RATE_LIMITER, business: business.entry.id,
    // The design is read with the request business's items (B90), never the platform's.
    orderFrom: sent => createDesignImageOrders({ studioCtx: studioContext(business.catalog) }).orderFrom(sent) });
  waitUntil?.(answer);
  return answer;
}

/** What is used of a Cloudflare Workflow's step: it runs the work, again when it fails, and remembers what it answered. */
export interface WorkflowStep {
  do<T>(name: string, config: { retries: { limit: number; delay: number; backoff: 'exponential' }; timeout: number }, work: () => Promise<T>): Promise<T>;
}
const FIRST_WAIT = 5_000, USUAL_LIMIT = 60_000;
/** The parts of a job as the steps of a Workflow. */
export const workflowSteps = (step: WorkflowStep): Step => ({ name, tries, limit = USUAL_LIMIT }, work) =>
  step.do(name, { retries: { limit: tries - 1, delay: FIRST_WAIT, backoff: 'exponential' }, timeout: limit }, work);

/** Makes one ordered image: what the Workflow does. */
export async function makeDesignImage(env: DesignImagesEnvironment, id: string, step: Step = inOneGo): Promise<void> {
  const credits = createCreditRuntime(env, 'https://localhost', { analytics: serverAnalyticsFor(env) });
  const images = designImageJobs(env, imageCharge(credits));
  if (!images) throw new Error('AI images are not set up here.');
  await images.jobs.run(id, step);
}
