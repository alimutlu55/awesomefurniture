import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import { noopAnalytics, type TrackEvent } from '../../usage/application/analytics-port';
import type { DesignImageOrdered, DesignImageRequest, DesignImageView, RenderPromptConfig, RenderStyle } from '../application/projects/design-image';
import { countImages } from './design-image-analytics';
import type { DesignImageRequests } from './design-image-client';
import { DesignImageUserError, designImageErrorMessage } from './design-image-errors';

/** How often the server is asked while an image is being made. It answers one address 60 times a minute, all requests together. */
const ASK_EVERY = 4_000;
/** An order without an answer is sent again after 4 seconds, then after twice as long each time, up to a minute (the server
 * takes three a minute and puts the others off); after ten minutes it is given up, so that nobody pays for one they have forgotten. */
const MOST_WAIT = 60_000, ORDER_FOR = 600_000;
/** What else the server says to an order sent again without telling what became of it. To a new order they are a refusal. */
const UNDECIDED = new Set<string | null>(['RATE_LIMITED', 'CREDITS_UNAVAILABLE', 'GENERATION_FAILED']);

/** The server knows no account: the request came from a guest, or without a session. */
const NO_ACCOUNT = new Set<string | null>(['ACCOUNT_REQUIRED', 'SIGN_IN_REQUIRED']);

const NOT_LOADED = 'Your images could not be loaded.';

/** A fetched picture: an address the page can show and save it from, and what kind it is. */
export interface Picture { readonly url: string; readonly type: string }

/** An image as it is ordered: the design, and the look that was chosen for it. */
export type DesignImageOrder = DesignImageRequest & { renderConfig: RenderPromptConfig & { style: RenderStyle } };

/** Something the person has to hear, until they say that they have. `image`: the one it is about, if it is about one. */
export interface ImageNews { readonly text: string; readonly image: DesignImageView | null }

interface Ports {
  readonly requests: DesignImageRequests;
  /** Renews the session of the person's account. False when nobody is signed in, or not any more; throws when that cannot be found out. */
  readonly renewAccount: () => Promise<boolean>;
  /** The page's: an image is made, and waited for, whatever becomes of the editor it was ordered in. */
  readonly lifetime: Pick<ReturnType<typeof createEditorLifetime>, 'timeout' | 'cancelTimeout' | 'cleanup' | 'disposed'>;
  readonly track?: TrackEvent;
}

/**
 * The person's images as this page knows them, for as long as the page is open. While one of them is being made the server is
 * asked now and then; what comes of it is kept as news, and as new, until the person has seen it. Each picture is fetched
 * once, when it is first shown.
 */
export function createYourImages({ requests, renewAccount, lifetime, track = noopAnalytics.track }: Ports) {
  let images: readonly DesignImageView[] = [], known = false, signedOut = false, problem: string | null = null, asked = 0;
  let timer: ReturnType<typeof lifetime.timeout> = 0;
  /** The orders the server has not answered yet. */
  let unanswered = 0;
  let news: readonly ImageNews[] = [];
  const changed = new Set<() => void>(), ended = new Set<(image: DesignImageView) => void>(), pictures = new Map<string, Promise<Picture>>();
  /** The images of this visit that are over, and of those the ones that are ready and have not been seen. The list can tell
   * that one is over before its order is answered: it is told once. */
  const told = new Set<string>(), unseen = new Set<string>();
  /** What is counted of each image that is being made for an order of this visit. */
  const count = countImages(track), counted = new Map<string, ReturnType<typeof count>>();
  const making = () => images.filter(image => image.status === 'making');
  const notify = () => changed.forEach(listener => listener());
  const listen = <Listener>(listeners: Set<Listener>) => (listener: Listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

  function tell(text: string, image: DesignImageView | null = null) { news = [...news, { text, image }]; notify(); }

  function set(next: readonly DesignImageView[], trouble: string | null = null, out = false) {
    const same = known && trouble === problem && out === signedOut && JSON.stringify(next) === JSON.stringify(images);
    images = next; problem = trouble; signedOut = out; known = true;
    if (!same) notify();
    lifetime.cancelTimeout(timer);
    if (making().length && !problem) timer = lifetime.timeout(() => { void refresh(); }, ASK_EVERY);
  }

  /** An image is ready, or could not be made. */
  function end(image: DesignImageView) {
    const error = image.status === 'failed' ? new DesignImageUserError(image.failure) : null, mine = counted.get(image.id);
    counted.delete(image.id);
    if (error) mine?.failed(error); else mine?.completed();
    if (told.has(image.id)) return;
    told.add(image.id);
    if (!error) unseen.add(image.id);
    tell(error ? 'An AI image could not be created. Your credits are back.' : 'Your image is ready', image);
    ended.forEach(listener => listener(image));
  }

  /** Takes the server's list, and tells of each image that was being made and is not any more. */
  function take(next: readonly DesignImageView[], trouble: string | null = null, out = false) {
    asked++;
    const waited = new Set(making().map(image => image.id));
    set(next, trouble, out);
    for (const image of next) if (waited.has(image.id) && image.status !== 'making') end(image);
  }

  /** The person's images; null when nobody is signed in. A session the server does not take is renewed once: the person is
   * asked to sign in only when it is over, and a server that still refuses is at fault. */
  async function ask(): Promise<readonly DesignImageView[] | null> {
    try { return await requests.list(); }
    catch (error) {
      if (!(error instanceof DesignImageUserError && NO_ACCOUNT.has(error.code))) throw error;
      if (!await renewAccount()) return null;
      return await requests.list();
    }
  }

  /** Asks the server for the images. While one is being made a lost connection or a busy server only delays it. */
  async function refresh() {
    const mine = ++asked;
    let next: readonly DesignImageView[] | null = images, trouble: string | null = null;
    try { next = await ask(); }
    catch (error) {
      if (error instanceof DesignImageUserError) trouble = NO_ACCOUNT.has(error.code) ? NOT_LOADED : designImageErrorMessage(error);
      else if (!making().length) trouble = NOT_LOADED;
    }
    // Something was ordered or deleted since, or asked again: this answer is out of date.
    if (lifetime.disposed || mine !== asked) return;
    if (making().length && (trouble || !next)) tell(trouble ?? 'Sign in to see your images.');
    take(next ?? [], trouble, !next);
  }

  /** Sends an order. One whose answer is lost may have been taken, and is being paid for: it is sent again as the same order
   * until the server says what became of it. */
  async function send(input: DesignImageOrder): Promise<DesignImageOrdered> {
    const key = crypto.randomUUID(), until = Date.now() + ORDER_FOR;
    for (let again = 0; ; again++) {
      try { return await requests.order(input, key); }
      catch (error) {
        if (error instanceof DesignImageUserError && error.code !== 'ORDER_PENDING' && !(again && UNDECIDED.has(error.code))) throw error;
        await new Promise<void>(resolve => { lifetime.timeout(resolve, Math.min(ASK_EVERY * 2 ** again, MOST_WAIT)); });
        // By the clock: a computer that was asleep does not order this morning what was asked for last night.
        if (Date.now() > until) { void refresh(); throw new DesignImageUserError('UNANSWERED'); }
      }
    }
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
    /** Nobody is signed in, so there are no images to show. */
    get signedOut() { return signedOut; },
    /** Why the images are not up to date, in the page's words. */
    get problem() { return problem; },
    /** Whether an image is being made, or is on its way to be. */
    get making() { return unanswered > 0 || (!problem && making().length > 0); },
    /** What the person has not heard yet, the latest last. */
    get news() { return news; },
    /** Whether an image got ready in this visit and has not been seen. */
    isNew: (id: string) => unseen.has(id),
    /** Hears each time anything here changes; answers with what ends that. */
    subscribe: listen(changed),
    /** Hears of each image that is ready, or could not be made. */
    onEnd: listen(ended),
    refresh, tell,
    /** The person has heard this. */
    heard(one: ImageNews) { news = news.filter(other => other !== one); notify(); },
    /** The person has seen the images there are, and with them what became of each. */
    seen() { unseen.clear(); news = news.filter(({ image }) => !image); notify(); },
    /** Orders an image. Fails when it was refused, or when nobody could say what became of it for too long. */
    async order(input: DesignImageOrder): Promise<DesignImageOrdered> {
      const mine = count(input.renderConfig.style, input.renderConfig.category);
      unanswered++; notify();
      try {
        const ordered = await send(input), { image } = ordered;
        counted.set(image.id, mine);
        take([image, ...images.filter(({ id }) => id !== image.id)]);
        if (image.status !== 'making') end(image);
        return ordered;
      } catch (error) { mine.failed(error); throw error; }
      finally { unanswered--; notify(); }
    },
    async remove(id: string) {
      await requests.remove(id).catch((error: unknown) => { if (!(error instanceof DesignImageUserError && error.code === 'NOT_FOUND')) throw error; });
      forget(id);
      take(images.filter(image => image.id !== id));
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
