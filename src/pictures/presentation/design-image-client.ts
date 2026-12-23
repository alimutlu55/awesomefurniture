import { DESIGN_IMAGES, type DesignImageOrdered, type DesignImageRequest, type DesignImageView } from '../application/projects/design-image';
import { DesignImageUserError } from './design-image-errors';

export function isDebugMode(): boolean {
  if (typeof __LOG_LEVEL__ !== 'undefined' && __LOG_LEVEL__.toLowerCase() === 'debug') return true;
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.has('debug') || params.get('mode') === 'debug') return true;
    try {
      if (window.localStorage?.getItem('debug') === 'true') return true;
    } catch {
      // Ignore storage errors in restrictive environments
    }
  }
  return false;
}

/** The headers of one request: who asks (a token that is fresh each time), and what else it says. */
export type RequestHeaders = (more?: Record<string, string>) => Promise<Record<string, string>>;

/** How often the server is asked whether an image is ready. It answers a person 60 times a minute, whatever they ask. */
const ASK_EVERY = 4_000;
const pause = (signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const stop = () => { clearTimeout(timer); reject(signal.reason as Error); };
  const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ASK_EVERY);
  signal.addEventListener('abort', stop, { once: true });
});

async function refusal(response: Response): Promise<DesignImageUserError> {
  const said = await response.json().catch(() => null) as { error?: { code?: unknown; cost?: unknown; balance?: unknown } } | null;
  return new DesignImageUserError(said?.error?.code, said?.error);
}

/** Orders an image: its credits are taken and the server starts on it. Each order has a key of its own, so a request that
 * is repeated on the way is never charged twice. */
export async function orderDesignImage(input: DesignImageRequest, signal: AbortSignal, headers: RequestHeaders): Promise<DesignImageOrdered> {
  const response = await fetch(DESIGN_IMAGES, { method: 'POST', body: JSON.stringify(input), signal,
    headers: await headers({ 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID(), ...(isDebugMode() ? { 'X-Debug-Mode': 'true' } : {}) }) });
  if (!response.ok) throw await refusal(response);
  return await response.json() as DesignImageOrdered;
}

/** Asks until the server answers: a lost connection or a busy server is tried again, a refusal is not. */
async function answered(path: string, signal: AbortSignal, headers: RequestHeaders): Promise<Response> {
  for (;; await pause(signal)) {
    const sent = await headers();
    const response = await fetch(`${DESIGN_IMAGES}/${path}`, { signal, headers: sent }).catch((error: unknown) => { if (signal.aborted) throw error; return null; });
    if (response?.ok) return response;
    if (response && response.status < 500 && response.status !== 429) throw await refusal(response);
  }
}

/** Waits for an ordered image and fetches it. `signal` stops the waiting; the server makes the image all the same. */
export async function finishedDesignImage(id: string, signal: AbortSignal, headers: RequestHeaders): Promise<Blob> {
  for (;; await pause(signal)) {
    const { image } = await (await answered(id, signal, headers)).json() as { image: DesignImageView };
    if (image.status === 'failed') throw new DesignImageUserError(image.failure);
    if (image.status === 'ready') return (await answered(id + '/file', signal, headers)).blob();
  }
}
