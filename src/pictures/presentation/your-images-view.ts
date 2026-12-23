import { bindLoadingImage } from '../../kit/presentation/components/loading-image';
import { currentLanguage } from '../../kit/presentation/i18n/language';
import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import { IMAGE_DAYS, type DesignImageView } from '../application/projects/design-image';
import { IMAGE_STYLES } from './generate-image-dialog';
import type { YourImages } from './your-images';

/** Until when an image is kept, as a day in the language of the page. */
export const keptUntil = ({ availableUntil }: DesignImageView) => availableUntil
  ? 'Here until ' + new Intl.DateTimeFormat(currentLanguage(), { day: 'numeric', month: 'long' }).format(new Date(availableUntil)) : '';

interface Ports {
  readonly page: Document;
  readonly lifetime: Pick<ReturnType<typeof createEditorLifetime>, 'listen'>;
  readonly images: YourImages;
  /** Shows a finished image large. */
  open(image: DesignImageView): void;
  /** Goes back to making a new one. */
  back(): void;
}

/** "Your images": a card for each image the person ordered in the last days, being made, ready to open or failed. */
export function createYourImagesView({ page, lifetime, images, open, back }: Ports) {
  const element = page.createElement('section');
  element.className = 'ai-images-view';
  element.hidden = true;
  element.innerHTML = '<header class="ai-header"><h2>Your images</h2>'
    + `<p>Each image waits here for ${IMAGE_DAYS} days. Save the ones you want to keep.</p></header>`
    + '<ul class="ai-cards"></ul>'
    + `<p class="ai-images-empty" hidden>An image you create waits here for ${IMAGE_DAYS} days.</p>`
    + '<div class="ai-error" hidden><span></span> <button type="button" class="ai-retry">Try again</button></div>'
    + '<button type="button" class="ai-result-secondary ai-back">Create a new image</button>';
  const list = element.querySelector<HTMLElement>('.ai-cards')!, empty = element.querySelector<HTMLElement>('.ai-images-empty')!;
  const error = element.querySelector<HTMLElement>('.ai-error')!;

  function card(image: DesignImageView) {
    const item = page.createElement('li'), ready = image.status === 'ready', title = IMAGE_STYLES.find(style => style.value === image.style)?.title ?? '';
    item.className = 'ai-card'; item.dataset.id = image.id;
    const says = ready ? keptUntil(image) : image.status === 'making' ? 'Being created…' : 'Could not be created. Your credits are back.';
    const copy = `<span class="ai-card-copy"><b>${title}</b> <small>${says}</small></span>`;
    if (image.status === 'failed') item.innerHTML = copy + ' <button type="button" class="ai-card-remove">Remove</button>';
    else item.innerHTML = `<button type="button" class="ai-card-open"${ready ? '' : ' disabled'}><span class="ai-card-picture"><img alt="" hidden></span>${copy}</button>`;
    return item;
  }

  /** Fetches the pictures one after another, for as long as their cards are shown. */
  async function load(cards: readonly HTMLElement[]) {
    const waiting = cards.flatMap(item => { const img = item.querySelector('img'); return img ? [{ id: item.dataset.id!, img, done: bindLoadingImage(img, img.parentElement!) }] : []; });
    for (const { id, img, done } of waiting) {
      if (images.list.find(image => image.id === id)?.status !== 'ready') continue;
      if (!img.isConnected || element.hidden) return;
      await images.picture(id).then(({ url }) => { img.src = url; }, done);
    }
  }

  function render() {
    if (element.hidden) return;
    const root = element.getRootNode() as Document | ShadowRoot, focused = root.activeElement?.closest<HTMLElement>('.ai-card')?.dataset.id;
    const cards = images.list.map(card);
    list.replaceChildren(...cards);
    if (focused) (cards.find(item => item.dataset.id === focused)?.querySelector('button') ?? element.querySelector<HTMLElement>('.ai-back')!).focus();
    empty.hidden = !!cards.length || !images.known || !!images.problem;
    error.hidden = !images.problem;
    error.querySelector('span')!.textContent = images.problem ?? '';
    void load(cards);
  }

  lifetime.listen(list, 'click', (event: MouseEvent) => {
    const button = (event.target as Element).closest('button'), image = images.list.find(one => one.id === button?.closest<HTMLElement>('.ai-card')?.dataset.id);
    if (!button || !image) return;
    if (image.status === 'ready') { open(image); return; }
    (button as HTMLButtonElement).disabled = true;
    // One that could not be removed stays as it was; it goes by itself in the end.
    images.remove(image.id).catch(render);
  });
  lifetime.listen(element.querySelector('.ai-retry')!, 'click', () => { void images.refresh(); });
  lifetime.listen(element.querySelector('.ai-back')!, 'click', back);
  images.subscribe(render);

  return { element, show() { element.hidden = false; render(); } };
}
