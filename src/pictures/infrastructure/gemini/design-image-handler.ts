import { MAX_REQUEST_BYTES, createDesignImageContract } from './design-image-contract.ts';
import { createDesignImageGenerator, ImageGenerationError, GEMINI_IMAGE_MODEL } from './generate-design-image.ts';
import { CreditError } from '../../../account/application/credits/credit-service.ts';
import { creditFailure } from '../../../account/infrastructure/credits/credit-http.ts';
import type { ChargeHold, FeatureCharge } from '../../../account/infrastructure/credits/image-charge.ts';
import { readBoundedText, RequestBodyError } from '../../../kit/infrastructure/http/request-body';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

export interface ImageServiceEnvironment {
  GEMINI_API_KEY?: string | undefined;
  LOG_LEVEL?: string | undefined;
  AI_MOCK_DELAY_MS?: string | number | undefined;
  AI_RATE_LIMITER: { limit(options: { key: string }): Promise<{ success: boolean }> };
}
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const failure = (status: number, code: string, message: string) => json({ error: { code, message } }, status);

/** Bounded streaming read also protects requests that omit or lie about Content-Length. */
async function readRequest(request: Request) {
  try {
    return JSON.parse(await readBoundedText(request, MAX_REQUEST_BYTES)) as unknown;
  } catch (error) {
    if (error instanceof RequestBodyError) throw new ImageGenerationError(error.status,
      error.status === 413 ? 'TOO_LARGE' : 'INVALID_REQUEST', error.message);
    throw new ImageGenerationError(400, 'INVALID_JSON', 'The design request contains invalid JSON.');
  }
}

/** What of the request itself turns it away, before anyone is asked or counted; null when it may go on. */
function wrongRequest(request: Request): Response | null {
  if (request.method !== 'POST') {
    const response = failure(405, 'METHOD_NOT_ALLOWED', 'Use POST to generate a design image.');
    response.headers.set('Allow', 'POST');
    return response;
  }
  const origin = request.headers.get('origin');
  if ((origin && origin !== new URL(request.url).origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return failure(403, 'ORIGIN_REJECTED', 'Generate images from the design editor.');
  }
  return request.headers.get('content-type')?.split(';')[0]?.trim() === 'application/json' ? null
    : failure(415, 'INVALID_CONTENT_TYPE', 'Send the design as JSON.');
}

/** Whether a mock is asked for, which only local development answers: by its log level, the address or a header. */
const asksForMock = (request: Request, env: ImageServiceEnvironment) => env.LOG_LEVEL?.toLowerCase() === 'debug'
  || new URL(request.url).searchParams.has('debug') || request.headers.get('x-debug-mode') === 'true';

/** Whether an image was asked for too often: from this address, or by this person, who proves who they are in between. */
async function overLimit(request: Request, limiter: ImageServiceEnvironment['AI_RATE_LIMITER'], charge: FeatureCharge | undefined): Promise<boolean> {
  const ipLimit = await limiter.limit({ key: 'ip:' + (request.headers.get('CF-Connecting-IP') ?? 'local') });
  if (!ipLimit.success) return true;
  const userId = await charge?.authorize(request);
  return !!userId && !(await limiter.limit({ key: 'user:' + userId })).success;
}
function limited() {
  const response = failure(429, 'RATE_LIMITED', 'Please wait a minute before generating another image.');
  response.headers.set('Retry-After', '60');
  return response;
}

type DesignInput = NonNullable<ReturnType<ReturnType<typeof createDesignImageContract>['parseDesignImageRequest']>>;
type Generated = ReturnType<ReturnType<typeof createDesignImageGenerator>['generateDesignImage']>;
/** One attempt at an image: the credits held for it, and what ends it early (`signal`: the person leaves, or its time is up). */
interface Attempt {
  readonly request: Request;
  readonly hold: ChargeHold | null;
  readonly timeout: AbortSignal;
  readonly signal: AbortSignal;
}

/** The mock of local development: the design's own front view, after the time an image takes. */
async function mockImage(input: DesignInput, env: ImageServiceEnvironment, { hold, signal }: Attempt) {
  if (signal.aborted) throw new DOMException('The operation was aborted', 'AbortError');
  const delay = typeof env.AI_MOCK_DELAY_MS !== 'undefined' ? Number(env.AI_MOCK_DELAY_MS) : 10_000;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, delay);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('The operation was aborted', 'AbortError'));
    }, { once: true });
  });
  const ref = input.references.find(r => r.view === 'front') ?? input.references[0]!;
  // A mock is not an image anyone paid for: a live ledger gives the credits back; test mode keeps them to show the flow.
  if (hold?.mode === 'live') await hold.refund('mock'); else await hold?.commit({ mock: 1 });
  return {
    model: GEMINI_IMAGE_MODEL,
    image: { mimeType: ref.mimeType, data: ref.data },
    text: 'Photorealistic visualization of configured board decors in natural daylight (Debug Mock).',
  };
}

/** The provider's image, its credits kept once it is there, if someone is still there to have it. */
async function paidImage(input: DesignInput, { hold, signal }: Attempt, generate: () => Generated) {
  const started = Date.now();
  const { usage, ...result } = await generate();
  signal.throwIfAborted();
  await hold?.commit(usage);
  // The cost of each image for Workers Logs; credit_spends keeps the same counts per spend.
  console.info(JSON.stringify({ event: 'ai_image_delivered', model: GEMINI_IMAGE_MODEL, style: input.renderConfig?.style ?? null,
    category: input.renderConfig?.category ?? null, latencyMs: Date.now() - started, ...usage }));
  return result;
}

/** An attempt that brought no image: its credits go back, with why, and the person is told when its time was up or they
 * left. Any other fault is thrown on. */
async function undelivered(error: unknown, { request, hold, timeout }: Attempt): Promise<Response> {
  await hold?.refund(timeout.aborted ? 'timeout' : request.signal.aborted ? 'cancelled' : error instanceof ImageGenerationError ? error.code : 'failed');
  if (timeout.aborted) return failure(504, 'TIMEOUT', 'Image generation took too long. Please try again.');
  if (request.signal.aborted) return failure(499, 'CANCELLED', 'Image generation was cancelled.');
  throw error;
}

/** What a request that failed is answered: a refusal by the credits as it is, any other fault with a reference to its log. */
function failedRequest(error: unknown): Response {
  if (error instanceof CreditError) return creditFailure(error);
  const requestId = crypto.randomUUID();
  // Failure logs exclude request payloads, tokens, provider bodies and keys.
  const known = error instanceof ImageGenerationError ? error : null;
  console.error(JSON.stringify({ event: 'design_image_failed', requestId, model: GEMINI_IMAGE_MODEL,
    code: known ? known.code : 'GENERATION_FAILED',
    providerStatus: known?.providerStatus ?? null,
    providerReason: known?.provider?.reason ?? null,
    providerMessage: known?.provider?.message ?? null }));
  const response = known ? failure(known.status, known.code, known.message)
    : failure(502, 'GENERATION_FAILED', 'Image generation is temporarily unavailable. Please try again.');
  response.headers.set('X-Request-ID', requestId);
  return response;
}

/** `charge` takes credits for each image (src/app/api-router.ts always passes it); a failed or cancelled generation refunds them.
 * `studioCtx` is the studio context of the request's business: the design is checked and described with its items (B90). */
export async function handleDesignImage(request: Request, env: ImageServiceEnvironment, fetcher: typeof fetch,
  charge: FeatureCharge | undefined, options: { allowMock?: boolean; studioCtx: StudioContext }) {
  const { allowMock = false, studioCtx } = options;
  const { generateDesignImage } = createDesignImageGenerator({ studioCtx });
  const { parseDesignImageRequest } = createDesignImageContract({ studioCtx });
  const wrong = wrongRequest(request);
  if (wrong) return wrong;
  const mocked = allowMock && asksForMock(request, env);
  if (!mocked && !env.GEMINI_API_KEY?.trim()) return failure(503, 'NOT_CONFIGURED', 'Image generation is temporarily unavailable. Please try again later.');
  try {
    if (await overLimit(request, env.AI_RATE_LIMITER, charge)) return limited();
    // Identity is proven before the images are read; credits are reserved only after the request is validated.
    const input = parseDesignImageRequest(await readRequest(request));
    if (!input) return failure(400, 'INVALID_DESIGN', 'A valid design specification and three distinct reference views are required.');
    const hold = await charge?.begin(request) ?? null;
    const timeout = AbortSignal.timeout(150_000), signal = AbortSignal.any([request.signal, timeout]);
    const credits = hold ? { credits: { balance: hold.balance, cost: hold.cost } } : {}, attempt: Attempt = { request, hold, timeout, signal };
    try {
      const image = mocked ? await mockImage(input, env, attempt)
        : await paidImage(input, attempt, () => generateDesignImage(input, env.GEMINI_API_KEY!, signal, fetcher, env.LOG_LEVEL));
      return json({ ...image, ...credits });
    } catch (error) { return await undelivered(error, attempt); }
  } catch (error) { return failedRequest(error); }
}
