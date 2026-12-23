import type { ImageMaker, Making } from '../../application/images/image-ports';
import { GENERATED_IMAGE_TYPES, type GeneratedImageType } from '../../application/projects/design-image.ts';
import { generatedImageData } from './design-image-contract.ts';
import { GEMINI_IMAGE_MODEL } from './design-image-order';

export interface ImageMakerEnvironment {
  GEMINI_API_KEY?: string | undefined;
  /** `debug` asks local development for the mock. */
  LOG_LEVEL?: string | undefined;
  AI_MOCK_DELAY_MS?: string | number | undefined;
}

/** Why the provider made no image: a code for the page, and for the log Google's status and redacted message. */
class NoImage extends Error {
  constructor(readonly code: string, readonly providerStatus: number | null = null,
    readonly provider: { reason: string | null; message: string | null } = { reason: null, message: null }) { super(code); }
}

const MAX_PROVIDER_ERROR_BYTES = 16 * 1024;
const MAX_PROVIDER_MESSAGE_CHARS = 300;

/**
 * Extracts only Google's canonical error status and a redacted, length-capped message from an
 * upstream failure. The raw body is never returned or logged: it is read up to a fixed size,
 * parsed as Google's `{ error: { status, message } }` shape and anything else is discarded.
 */
async function providerError(response: Response): Promise<{ reason: string | null; message: string | null }> {
  const none = { reason: null, message: null };
  const reader = response.body?.getReader();
  if (!reader) return none;
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (bytes < MAX_PROVIDER_ERROR_BYTES) {
      const chunk = await reader.read();
      if (chunk.done) break;
      chunks.push(chunk.value); bytes += chunk.value.byteLength;
    }
  } catch { return none; } finally { await reader.cancel().catch(() => {}); }
  try {
    const body = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    const error = (JSON.parse(new TextDecoder().decode(body)) as { error?: { status?: unknown; code?: unknown; message?: unknown } })?.error;
    // Google APIs use `status` (e.g. INVALID_ARGUMENT); the Interactions API may use a string `code` instead.
    const rawReason = typeof error?.status === 'string' ? error.status : typeof error?.code === 'string' ? error.code : null;
    const reason = rawReason && /^[A-Za-z_]{1,64}$/.test(rawReason) ? rawReason : null;
    const message = typeof error?.message === 'string' ? error.message
      .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted]')
      .replace(/[A-Za-z0-9+/=_-]{40,}/g, '[redacted]')
      .replace(/\s+/g, ' ').trim().slice(0, MAX_PROVIDER_MESSAGE_CHARS) : null;
    return { reason, message: message || null };
  } catch { return none; }
}

/** The token counts Google reports, kept with the credit spend so the real cost per image can be checked against
 * the price. Only whole numbers are kept; the field names are Google's. */
function tokenUsage(usage: Record<string, unknown> | undefined): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const [name, value] of Object.entries(usage ?? {}).slice(0, 16)) {
    if (/^[a-z_]{1,48}$/.test(name) && Number.isInteger(value) && (value as number) >= 0) counts[name] = value as number;
  }
  return counts;
}

/** The code for an answer that is not an image: too many requests, a key that is refused, or any other fault. */
const refusalCode = (status: number) => status === 429 ? 'PROVIDER_LIMIT' : status === 401 || status === 403 ? 'PROVIDER_CONFIGURATION' : 'PROVIDER_ERROR';
const isImageType = (type: string | undefined): type is GeneratedImageType => (GENERATED_IMAGE_TYPES as readonly (string | undefined)[]).includes(type);

/** Sends an order to Google and reads the image out of the answer. */
async function generate(order: string, apiKey: string, signal: AbortSignal, fetcher: typeof fetch): Promise<Extract<Making, { made: true }>> {
  const response = await fetcher('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: order,
  });
  if (!response.ok) throw new NoImage(refusalCode(response.status), response.status, await providerError(response));
  const result = await response.json() as {
    status?: string; steps?: { type: string; content?: { type: string; mime_type?: string; data?: string }[] }[];
    usage?: Record<string, unknown>;
  };
  const parts = result.status === 'completed'
    ? result.steps?.filter(step => step.type === 'model_output').flatMap(step => step.content ?? []) ?? [] : [];
  const image = parts.find(part => part.type === 'image' && part.data);
  if (!image || !generatedImageData.safeParse(image.data).success || !isImageType(image.mime_type)) throw new NoImage('NO_IMAGE');
  return { made: true, mimeType: image.mime_type, bytes: bytesOf(image.data!), usage: tokenUsage(result.usage) };
}
const bytesOf = (base64: string) => Uint8Array.from(atob(base64), char => char.charCodeAt(0));

/** Google's image model. Every image is logged, made or not, with what it took: `credit_spends` keeps the same counts. */
const geminiMaker = (apiKey: string, fetcher: typeof fetch): ImageMaker => async (order, { id: imageId, signal }) => {
  const started = Date.now();
  try {
    const image = await generate(order, apiKey, signal, fetcher);
    console.info(JSON.stringify({ event: 'design_image_made', imageId, model: GEMINI_IMAGE_MODEL, latencyMs: Date.now() - started, ...image.usage }));
    return image;
  } catch (error) {
    const known = error instanceof NoImage ? error : null, code = signal.aborted ? 'TIMEOUT' : known?.code ?? 'GENERATION_FAILED';
    // The log never holds an order, a provider's body or a key.
    console.error(JSON.stringify({ event: 'design_image_failed', imageId, model: GEMINI_IMAGE_MODEL, code, latencyMs: Date.now() - started,
      providerStatus: known?.providerStatus ?? null, providerReason: known?.provider.reason ?? null, providerMessage: known?.provider.message ?? null }));
    return { made: false, reason: code };
  }
};

/** The mock of local development: the design's own front view, after about the time an image takes. */
const mockMaker = (delay: number): ImageMaker => async order => {
  await new Promise(resolve => setTimeout(resolve, delay));
  const { input } = JSON.parse(order) as { input: { type: string; mime_type?: string; data?: string }[] };
  const front = input.find(part => part.type === 'image')!;
  return { made: true, mimeType: 'image/jpeg', bytes: bytesOf(front.data!), usage: { mock: 1 } };
};

/** Whether a mock is asked for, which only local development answers: by its log level, the address or a header. */
export const asksForMock = (request: Request, env: ImageMakerEnvironment) => env.LOG_LEVEL?.toLowerCase() === 'debug'
  || new URL(request.url).searchParams.has('debug') || request.headers.get('x-debug-mode') === 'true';

/** What makes the images here, and whether it can (`ready`): it needs the provider's key, or to be a mock. */
export function createImageMaker(env: ImageMakerEnvironment, { mocked = false, fetcher = fetch }: { mocked?: boolean; fetcher?: typeof fetch } = {}): { make: ImageMaker; ready: boolean } {
  if (mocked) return { make: mockMaker(Number(env.AI_MOCK_DELAY_MS ?? 10_000)), ready: true };
  const apiKey = env.GEMINI_API_KEY?.trim() ?? '';
  return { make: geminiMaker(apiKey, fetcher), ready: !!apiKey };
}
