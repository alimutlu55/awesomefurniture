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

/** What the page asks the server about AI images. A refusal is thrown as a DesignImageUserError; a lost connection, or a
 * server that is away or busy, as any other error: the same can be asked again. */
export interface DesignImageRequests {
  /** Orders an image: its credits are taken and the server starts on it. By its `key` the server knows an order that is
   * sent again: it is never charged, or made, twice. */
  order(input: DesignImageRequest, key: string): Promise<DesignImageOrdered>;
  /** The person's images, the newest first. */
  list(): Promise<DesignImageView[]>;
  picture(id: string): Promise<Blob>;
  remove(id: string): Promise<void>;
}

async function refusal(response: Response): Promise<DesignImageUserError> {
  const said = await response.json().catch(() => null) as { error?: { code?: unknown; cost?: unknown; balance?: unknown } } | null;
  return new DesignImageUserError(said?.error?.code, said?.error);
}

/** `signal` ends every request, for a page that is left: an order goes on at the server all the same. */
export function createDesignImageRequests(headers: RequestHeaders, signal: AbortSignal): DesignImageRequests {
  async function ask(path = '', method = 'GET'): Promise<Response> {
    const response = await fetch(DESIGN_IMAGES + path, { method, signal, headers: await headers() });
    if (response.ok) return response;
    if (response.status >= 500 || response.status === 429) throw new Error(`The server answered ${response.status}.`);
    throw await refusal(response);
  }
  return {
    async order(input, key) {
      const response = await fetch(DESIGN_IMAGES, { method: 'POST', body: JSON.stringify(input), signal,
        headers: await headers({ 'Content-Type': 'application/json', 'Idempotency-Key': key, ...(isDebugMode() ? { 'X-Debug-Mode': 'true' } : {}) }) });
      if (response.ok) return await response.json() as DesignImageOrdered;
      const refused = await refusal(response);
      // A server in trouble that gives no reason of its own does not say what became of the order.
      throw response.status >= 500 && !refused.code ? new Error(`The server answered ${response.status}.`) : refused;
    },
    list: async () => (await (await ask()).json() as { images: DesignImageView[] }).images,
    picture: async id => (await ask(`/${id}/file`)).blob(),
    remove: async id => { await ask('/' + id, 'DELETE'); },
  };
}
