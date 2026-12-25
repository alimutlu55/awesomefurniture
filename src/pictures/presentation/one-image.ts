import { bindLoadingImage } from '../../kit/presentation/components/loading-image';
import { currentLanguage } from '../../kit/presentation/i18n/language';
import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import type { DesignImageView } from '../application/projects/design-image';
import { lookName } from './image-looks';
import type { YourImages } from './your-images';

/** Until when an image is kept: the day, in the language of the page. */
export const lastDay = ({ availableUntil }: DesignImageView) => availableUntil
  ? new Intl.DateTimeFormat(currentLanguage(), { day: 'numeric', month: 'long' }).format(new Date(availableUntil)) : '';

/** What its file is called when it is saved. */
export const fileName = (type: string) => 'design-ai.' + (type === 'image/jpeg' ? 'jpg' : type.split('/')[1]);

interface Ports {
  readonly page: Document;
  readonly lifetime: Pick<ReturnType<typeof createEditorLifetime>, 'listen'>;
  readonly images: YourImages;
  saved(image: DesignImageView): void;
  /** The image it showed is deleted. */
  removed(): void;
}

const icon = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
export const SAVE = icon('M12 4v11m-5-4 5 5 5-5M5 20h14');

/** One finished image on the whole screen: until when it is kept, saving it, and deleting it. */
export function createOneImage({ page, lifetime, images, saved, removed }: Ports) {
  const element = page.createElement('dialog');
  element.className = 'ai-one';
  element.setAttribute('aria-labelledby', 'ai-one-title');
  element.innerHTML = `<header><h2 id="ai-one-title"></h2><p></p></header><button type="button" class="ai-one-close" aria-label="Close">${icon('M6 6 18 18M18 6 6 18')}</button>`
    + '<figure><img alt="AI-generated photograph of your design" hidden></figure>'
    + '<p class="ai-one-error" role="alert" hidden></p>'
    + `<div class="ai-one-actions"><a class="ai-one-save" download>${SAVE}<span>Save image</span></a>`
    + `<button type="button" class="ai-one-delete" aria-label="Delete image">${icon('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13')}</button></div>`
    + '<div class="ai-one-actions" hidden><p>Delete this image for good?</p><button type="button" class="ai-one-gone">Delete for good</button><button type="button" class="ai-one-keep">Keep it</button></div>';
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => element.querySelector<T>(selector)!;
  const figure = $('figure'), picture = $<HTMLImageElement>('img'), save = $<HTMLAnchorElement>('.ai-one-save');
  const gone = $<HTMLButtonElement>('.ai-one-gone');
  const [actions, sure] = element.querySelectorAll<HTMLElement>('.ai-one-actions') as unknown as [HTMLElement, HTMLElement];
  let shown: DesignImageView | null = null;

  const say = (message: string | null) => { const error = $('.ai-one-error'); error.hidden = !message; error.textContent = message ?? ''; };
  const ask = (asking: boolean) => { sure.hidden = !asking; actions.hidden = asking; };
  function close() { shown = null; if (element.open) element.close(); }

  async function open(image: DesignImageView) {
    shown = image;
    say(null); ask(false);
    $('h2').innerHTML = lookName(image.style);
    $('header p').textContent = 'Kept until ' + lastDay(image);
    picture.hidden = true; picture.removeAttribute('src'); save.removeAttribute('href');
    element.showModal();
    const done = bindLoadingImage(picture, figure);
    try {
      const { url, type } = await images.picture(image.id);
      if (shown !== image) return;
      picture.src = save.href = url;
      save.download = fileName(type);
    } catch {
      if (shown !== image) return;
      done(); say('The picture could not be loaded. Close this and open it again.');
    }
  }

  lifetime.listen(save, 'click', () => { if (shown && save.href) saved(shown); });
  lifetime.listen(element, 'close', () => { shown = null; });
  lifetime.listen($('.ai-one-close'), 'click', close);
  lifetime.listen($('.ai-one-delete'), 'click', () => { ask(true); $('.ai-one-keep').focus(); });
  lifetime.listen($('.ai-one-keep'), 'click', () => { ask(false); $('.ai-one-delete').focus(); });
  lifetime.listen(gone, 'click', async () => {
    const image = shown;
    if (!image) return;
    gone.disabled = true;
    const failed = await images.remove(image.id).then(() => false, () => true);
    gone.disabled = false;
    // By now another image may be shown, or none.
    if (shown?.id !== image.id) return;
    if (failed) { ask(false); say('The image could not be deleted. Please try again.'); } else { close(); removed(); }
  });

  return { element, open, close };
}
