import { MAX_REQUEST_BYTES } from '../gemini/design-image-contract';
import type { WrittenOrder } from '../gemini/design-image-order';
import { CreditError } from '../../../account/application/credits/credit-service';
import { creditFailure } from '../../../account/infrastructure/credits/credit-http';
import type { FeatureCharge } from '../../../account/infrastructure/credits/image-charge';
import { readBoundedText, RequestBodyError } from '../../../kit/infrastructure/http/request-body';
import type { RequestLimiter } from '../../../kit/infrastructure/http/request-security';
import { safeError } from '../../../kit/infrastructure/http/safe-error';
import type { ImageJobs } from '../../application/images/image-jobs';
import type { ImageJob, ImageOwner } from '../../application/images/image-ports';
import { DESIGN_IMAGES, type DesignImageOrdered, type DesignImageView } from '../../application/projects/design-image';

/** What the image requests are answered with. */
export interface DesignImageDesk {
  readonly jobs: ImageJobs;
  /** Whether an image can be made here at all: the provider's key is set. */
  readonly ordering: boolean;
  readonly charge: FeatureCharge;
  /** How often a person, and an address, may order one. */
  readonly limiter: RequestLimiter;
  readonly business: string;
  /** Checks what the page sent and writes the order from it, with the items of the request's business (B90); null when it
   * is not valid. */
  readonly orderFrom: (sent: unknown) => WrittenOrder | null;
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const failure = (status: number, code: string, message: string) => json({ error: { code, message } }, status);
const withHeader = (response: Response, name: string, value: string) => { response.headers.set(name, value); return response; };
const notFound = () => failure(404, 'NOT_FOUND', 'There is no such image.');
const wrongMethod = (allowed: string) => withHeader(failure(405, 'METHOD_NOT_ALLOWED', `Use ${allowed}.`), 'Allow', allowed);
const limited = () => withHeader(failure(429, 'RATE_LIMITED', 'Please wait a minute before generating another image.'), 'Retry-After', '60');
/** What every image request is answered where images are not set up: no key, or nowhere to keep them. */
export const imagesUnavailable = () => failure(503, 'NOT_CONFIGURED', 'Image generation is temporarily unavailable. Please try again later.');

const view = (job: ImageJob): DesignImageView => ({ id: job.id, style: job.style, designId: job.designId, status: job.status, failure: job.failure,
  createdAt: job.createdAt, availableUntil: job.status === 'ready' ? job.expiresAt : null });

const fromElsewhere = (request: Request) => {
  const origin = request.headers.get('origin');
  return !!origin && origin !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site';
};

/** The body as JSON, read up to a fixed size: this also protects requests that omit or lie about Content-Length. */
async function readDesign(request: Request): Promise<unknown> {
  const text = await readBoundedText(request, MAX_REQUEST_BYTES);
  try { return JSON.parse(text); } catch { throw new RequestBodyError(400, 'The design request contains invalid JSON.'); }
}

/** Takes an order: the credits are held and the image is started, not waited for. The same order sent again, because its
 * answer was lost, is answered with the image it started. */
async function order(request: Request, { jobs, ordering, charge, limiter, business, orderFrom }: DesignImageDesk): Promise<Response> {
  if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') return failure(415, 'INVALID_CONTENT_TYPE', 'Send the design as JSON.');
  if (!ordering) return imagesUnavailable();
  if (!(await limiter.limit({ key: 'ip:' + (request.headers.get('CF-Connecting-IP') ?? 'local') })).success) return limited();
  // Identity is proven before the images are read; credits are held only once the order is written.
  const userId = await charge.authorize(request);
  if (!(await limiter.limit({ key: 'user:' + userId })).success) return limited();
  const written = orderFrom(await readDesign(request));
  if (!written) return failure(400, 'INVALID_DESIGN', 'A valid design specification and three distinct reference views are required.');
  const { spendId, balance, cost, earlier } = await charge.begin(request);
  const job = earlier ? await jobs.ordered(spendId) : await jobs.order({ owner: { userId, business }, spendId, ...written }).catch(async (error: unknown) => {
    // A ledger that is down as well gives them back later, as it does with every forgotten hold.
    await charge.giveBack(spendId, 'NOT_STARTED').catch(() => undefined);
    throw error;
  });
  if (!job) return earlier === 'open' ? failure(409, 'ORDER_PENDING', 'This order is still being taken.') : failure(409, 'NOT_STARTED', 'This order could not be started.');
  return json({ image: view(job), credits: { balance, cost } } satisfies DesignImageOrdered, 202);
}

/** One image of the person's: the picture itself (`file`), or its deletion. */
async function one(jobs: ImageJobs, owner: ImageOwner, id: string, file: boolean): Promise<Response> {
  if (!file) return await jobs.remove(owner, id) ? new Response(null, { status: 204 }) : notFound();
  const picture = await jobs.open(owner, id);
  return picture ? new Response(picture.body, { headers: { 'Content-Type': picture.mimeType, 'Cache-Control': 'private, no-store' } }) : notFound();
}

/** What a request that failed is answered: a refusal as it is, any other fault with a reference to its log. */
function failedRequest(error: unknown): Response {
  if (error instanceof CreditError) return creditFailure(error);
  if (error instanceof RequestBodyError) return failure(error.status, error.status === 413 ? 'TOO_LARGE' : 'INVALID_REQUEST', error.message);
  const requestId = crypto.randomUUID();
  // The log never holds a design, an image, a token or a key.
  console.error(JSON.stringify({ event: 'design_image_request_failed', requestId, error: safeError(error) }));
  return withHeader(failure(502, 'GENERATION_FAILED', 'Image generation is temporarily unavailable. Please try again.'), 'X-Request-ID', requestId);
}

const IMAGE_PATH = /^\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(\/file)?$/;

/** `/api/design-images`: order one (POST), or list the person's and how each is doing (GET). `/<id>`: delete it (DELETE).
 * `/<id>/file`: the picture. */
export async function handleDesignImages(request: Request, desk: DesignImageDesk): Promise<Response> {
  const { method } = request, path = new URL(request.url).pathname.slice(DESIGN_IMAGES.length);
  const [, id, file] = IMAGE_PATH.exec(path) ?? [];
  if (path && !id) return notFound();
  const allowed = !id ? ['GET', 'POST'] : file ? ['GET'] : ['DELETE'];
  if (!allowed.includes(method)) return wrongMethod(allowed.join(', '));
  if (fromElsewhere(request)) return failure(403, 'ORIGIN_REJECTED', 'Generate images from the design editor.');
  try {
    if (method === 'POST') return await order(request, desk);
    const owner: ImageOwner = { userId: await desk.charge.authorize(request), business: desk.business };
    return id ? await one(desk.jobs, owner, id, !!file) : json({ images: (await desk.jobs.list(owner)).map(view) });
  } catch (error) { return failedRequest(error); }
}
