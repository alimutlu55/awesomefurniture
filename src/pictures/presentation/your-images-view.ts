import { bindLoadingImage } from '../../kit/presentation/components/loading-image';
import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import { noopAnalytics, type TrackEvent } from '../../usage/application/analytics-port';
import { IMAGE_DAYS, type DesignImageView } from '../application/projects/design-image';
import { lookName } from './image-looks';
import { createOneImage, fileName, lastDay, SAVE } from './one-image';
import type { YourImages } from './your-images';
import styles from './your-images.css?raw';

interface Ports {
  readonly page: Document;
  readonly lifetime: Pick<ReturnType<typeof createEditorLifetime>, 'listen'>;
  readonly images: YourImages;
  /** Lets the person sign in and comes back to this page; null where there are no accounts. */
  readonly signIn: (() => void) | null;
  readonly track?: TrackEvent;
}

/** "Your images", the page beside the person's designs: a large card for each image they ordered in the last days, being
 * made, ready to open or failed. */
export function createYourImagesView({ page, lifetime, images, signIn, track = noopAnalytics.track }: Ports) {
  const element = page.createElement('section');
  element.className = 'ai-images';
  element.innerHTML = `<style>${styles}</style><p class="ai-kept" hidden>Kept for ${IMAGE_DAYS} days, then deleted</p>`
    + '<div class="ai-trouble" role="status" hidden><p></p><button type="button">Try again</button></div>'
    + '<ul class="ai-cards"></ul>'
    + '<div class="ai-none" hidden><h2 tabindex="-1">No images yet.</h2><p>Open a design and tap “AI image” to create one.</p></div>'
    + `<div class="ai-none ai-signed-out" hidden><h2>Sign in to see your images.</h2>${signIn ? '<button type="button" class="primary">Sign in</button>' : ''}</div>`;
  const list = element.querySelector<HTMLElement>('.ai-cards')!, none = element.querySelector<HTMLElement>('.ai-none')!;
  const kept = element.querySelector<HTMLElement>('.ai-kept')!, out = element.querySelector<HTMLElement>('.ai-signed-out')!;
  const trouble = element.querySelector<HTMLElement>('.ai-trouble')!;
  const saved = ({ style }: DesignImageView) => { track('ai_image_downloaded', { style }); };
  const large = createOneImage({ page, lifetime, images, saved, removed: () => { land(null); } });
  element.append(large.element);
  let shown = false, names: ReadonlyMap<string, string> = new Map();

  /** Which design it is a picture of; nothing when that is not known, or the design is deleted. */
  function nameOn(card: HTMLElement, { designId }: DesignImageView) {
    const name = designId === null ? undefined : names.get(designId), copy = card.querySelector('.ai-card-copy');
    if (!name || !copy) return;
    const line = page.createElement('span');
    line.className = 'ai-card-name'; line.setAttribute('translate', 'no'); line.textContent = line.title = name;
    copy.prepend(line);
  }
  function card(image: DesignImageView) {
    const item = page.createElement('li'), ready = image.status === 'ready';
    item.className = 'ai-card'; item.dataset.id = image.id;
    const copy = (says: string) => `<span class="ai-card-copy">${lookName(image.style)} <small>${says}</small></span>`;
    if (image.status === 'failed') item.innerHTML = copy('Could not be created. Your credits are back.') + ' <button type="button" class="ai-card-remove">Remove</button>';
    else item.innerHTML = `<button type="button" class="ai-card-open"${ready ? '' : ' disabled'}><span class="ai-card-picture"><img alt="" hidden></span>`
      + `${images.isNew(image.id) ? '<em>New</em> ' : ''}${copy(ready ? 'Until ' + lastDay(image) : 'Being created…')}</button>`
      + (ready ? `<a class="ai-card-save" aria-label="Save image" download hidden>${SAVE}</a>` : '');
    nameOn(item, image);
    return item;
  }

  /** Puts the keyboard on the card of an image, or on the first there is. */
  function land(id: string | null) {
    const card = [...list.children].find(item => (item as HTMLElement).dataset.id === id) ?? list.firstElementChild;
    (card?.querySelector<HTMLElement>('button:not([disabled])') ?? none.querySelector('h2')!).focus();
  }

  /** Fetches the pictures one after another, for as long as their cards are shown. */
  async function load(cards: readonly HTMLElement[]) {
    const waiting = cards.flatMap(item => { const img = item.querySelector('img'); return img ? [{ id: item.dataset.id!, img, done: bindLoadingImage(img, img.parentElement!) }] : []; });
    for (const { id, img, done } of waiting) {
      if (images.list.find(image => image.id === id)?.status !== 'ready') continue;
      if (!img.isConnected || !shown) return;
      await images.picture(id).then(({ url, type }) => {
        img.src = url;
        const save = img.closest('.ai-card')!.querySelector<HTMLAnchorElement>('.ai-card-save')!;
        save.href = url; save.download = fileName(type); save.hidden = false;
      }, done);
    }
  }

  function render() {
    if (!shown) return;
    const root = element.getRootNode() as Document | ShadowRoot, focused = root.activeElement?.closest<HTMLElement>('.ai-card')?.dataset.id;
    const cards = images.list.map(card);
    list.replaceChildren(...cards);
    if (focused) land(focused);
    kept.hidden = !cards.length; out.hidden = !images.signedOut;
    none.hidden = !!cards.length || !images.known || images.signedOut || !!images.problem;
    trouble.hidden = !images.problem;
    trouble.querySelector('p')!.textContent = images.problem ?? '';
    void load(cards);
  }

  lifetime.listen(list, 'click', (event: MouseEvent) => {
    const button = (event.target as Element).closest('button, .ai-card-save'), image = images.list.find(one => one.id === button?.closest<HTMLElement>('.ai-card')?.dataset.id);
    if (!button || !image) return;
    if (button.matches('.ai-card-save')) { saved(image); return; }
    if (image.status === 'ready') { void large.open(image); return; }
    // One that could not be removed stays as it was; it goes by itself in the end.
    images.remove(image.id).catch(() => undefined);
  });
  lifetime.listen(trouble.querySelector('button')!, 'click', () => { void images.refresh(); });
  if (signIn) lifetime.listen(out.querySelector('button')!, 'click', signIn);
  images.subscribe(render);

  return {
    title: 'Your images', element,
    designs(next: ReadonlyMap<string, string>) { names = next; render(); },
    /** The page is on show, or not any more: then what was on it has been seen. */
    shown(on: boolean) {
      if (on === shown) return;
      shown = on;
      if (on) { render(); void images.refresh(); } else { large.close(); images.seen(); }
    },
    /** Whether an image waits here that has not been seen. */
    get waiting() { return images.list.some(({ id }) => images.isNew(id)); },
    subscribe: images.subscribe,
  };
}
