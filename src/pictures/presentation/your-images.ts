import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import type { DesignImageView } from '../application/projects/design-image';
import type { DesignImageRequests } from './design-image-client';
import { DesignImageUserError, designImageErrorMessage } from './design-image-errors';

/** How often the server is asked while an image is being made. It answers one address 60 times a minute, all requests together. */
const ASK_EVERY = 4_000;

/** A fetched picture: an address the page can show and save it from, and what kind it is. */
export interface Picture { readonly url: string; readonly type: string }

interface Ports {
  readonly requests: DesignImageRequests;
  readonly lifetime: Pick<ReturnType<typeof createEditorLifetime>, 'timeout' | 'cancelTimeout' | 'cleanup' | 'disposed'>;
  /** An image that was being made is ready, or could not be made. */
  finished(image: DesignImageView): void;
}

/**
 * The person's images as this page knows them. While one of them is being made the server is asked now and then, whether or
 * not the window is open; each picture is fetched once, when it is first shown.
 */
export function createYourImages({ requests, lifetime, finished }: Ports) {
  let images: readonly DesignImageView[] = [], known = false, problem: string | null = null, asked = 0;
  let timer: ReturnType<typeof lifetime.timeout> = 0;
  const listeners = new Set<() => void>(), pictures = new Map<string, Promise<Picture>>();
  const making = () => images.filter(image => image.status === 'making');

  function set(next: readonly DesignImageView[], trouble: string | null = null) {
    const same = known && trouble === problem && JSON.stringify(next) === JSON.stringify(images);
    images = next; problem = trouble; known = true;
    if (!same) listeners.forEach(listener => listener());
    lifetime.cancelTimeout(timer);
    if (making().length && !problem) timer = lifetime.timeout(() => { void refresh(); }, ASK_EVERY);
  }

  /** Asks the server for the images. While one is being made a lost connection or a busy server only delays it. */
  async function refresh() {
    const mine = ++asked;
    let next = images, trouble: string | null = null;
    try { next = await requests.list(); }
    catch (error) {
      if (error instanceof DesignImageUserError) trouble = designImageErrorMessage(error);
      else if (!making().length) trouble = 'Your images could not be loaded.';
    }
    // Something was ordered or deleted since, or asked again: this answer is out of date.
    if (lifetime.disposed || mine !== asked) return;
    const waited = new Set(making().map(image => image.id));
    set(next, trouble);
    for (const image of next) if (waited.has(image.id) && image.status !== 'making') finished(image);
  }

  function forget(id: string) {
    void pictures.get(id)?.then(({ url }) => URL.revokeObjectURL(url), () => undefined);
    pictures.delete(id);
  }
  lifetime.cleanup(() => { for (const id of [...pictures.keys()]) forget(id); });

  return {
    get list() { return images; },
    /** Whether the server has answered yet. */
    get known() { return known; },
    /** Why the images are not up to date, in the page's words. */
    get problem() { return problem; },
    subscribe(listener: () => void) { listeners.add(listener); },
    refresh,
    /** An image was ordered. */
    add(image: DesignImageView) { asked++; set([image, ...images]); },
    async remove(id: string) {
      await requests.remove(id).catch((error: unknown) => { if (!(error instanceof DesignImageUserError && error.code === 'NOT_FOUND')) throw error; });
      asked++; forget(id);
      set(images.filter(image => image.id !== id));
    },
    picture(id: string): Promise<Picture> {
      const fetched = pictures.get(id) ?? requests.picture(id).then(blob => ({ url: URL.createObjectURL(blob), type: blob.type }));
      pictures.set(id, fetched);
      // One that did not come is asked for again the next time.
      fetched.catch(() => { pictures.delete(id); });
      return fetched;
    },
  };
}
export type YourImages = ReturnType<typeof createYourImages>;
