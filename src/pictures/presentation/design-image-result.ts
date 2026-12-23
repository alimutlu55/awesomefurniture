import { bindLoadingImage } from '../../kit/presentation/components/loading-image';
import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import type { DesignImageView } from '../application/projects/design-image';
import type { YourImages } from './your-images';
import { keptUntil } from './your-images-view';

interface Ports {
  readonly page: Document;
  readonly lifetime: Pick<ReturnType<typeof createEditorLifetime>, 'listen'>;
  readonly images: YourImages;
  /** Makes a new image of the design as it is now. */
  again(): void;
  saved(image: DesignImageView): void;
  /** The image it showed is deleted. */
  removed(): void;
}

/** One finished image, large: until when it is kept, saving it, deleting it, and making another. */
export function createImageResult({ page, lifetime, images, again, saved, removed }: Ports) {
  const element = page.createElement('section');
  element.className = 'ai-result-view';
  element.hidden = true;
  element.innerHTML = '<figure class="ai-result-figure"><img alt="AI-generated photograph of your design" hidden></figure>'
    + '<div class="ai-result-copy"><h2 id="ai-result-title">Your design, brought to life</h2>'
    + '<p>AI visualization · Details may vary from your exact design.</p>'
    + '<p><span class="ai-until"></span> · <span>Save it to keep it longer.</span></p></div>'
    + '<p class="ai-error" role="alert" hidden></p>'
    + '<div class="ai-result-actions">'
    + '<a class="ai-generate-button ai-download" aria-label="Download image">Save Image</a>'
    + '<button type="button" class="ai-result-secondary ai-again">Create another <span class="ai-cost" hidden></span></button>'
    + '<button type="button" class="ai-result-secondary ai-delete">Delete</button>'
    + '</div>'
    + '<div class="ai-result-actions ai-confirm" hidden>'
    + '<p>Delete this image for good?</p>'
    + '<button type="button" class="ai-result-secondary ai-delete-now">Delete for good</button>'
    + '<button type="button" class="ai-result-secondary ai-keep">Keep it</button>'
    + '</div>';
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => element.querySelector<T>(selector)!;
  const figure = $('.ai-result-figure'), picture = $<HTMLImageElement>('img'), download = $<HTMLAnchorElement>('.ai-download');
  const [actions, confirm] = element.querySelectorAll<HTMLElement>('.ai-result-actions') as unknown as [HTMLElement, HTMLElement];
  const remove = $<HTMLButtonElement>('.ai-delete-now');
  let shown: DesignImageView | null = null;

  const say = (message: string | null) => { const error = $('.ai-error'); error.hidden = !message; error.textContent = message ?? ''; };
  const ask = (asking: boolean) => { confirm.hidden = !asking; actions.hidden = asking; };

  async function show(image: DesignImageView) {
    shown = image;
    say(null); ask(false);
    $('.ai-until').textContent = keptUntil(image);
    picture.hidden = true; picture.removeAttribute('src'); download.removeAttribute('href');
    const done = bindLoadingImage(picture, figure);
    try {
      const { url, type } = await images.picture(image.id);
      if (shown !== image) return;
      picture.src = download.href = url;
      download.download = 'design-ai.' + (type === 'image/jpeg' ? 'jpg' : type.split('/')[1]);
    } catch {
      if (shown !== image) return;
      done(); say('The picture could not be loaded. Close this and open it again.');
    }
  }

  lifetime.listen(download, 'click', () => { if (shown && download.href) saved(shown); });
  lifetime.listen($('.ai-again'), 'click', again);
  lifetime.listen($('.ai-delete'), 'click', () => { ask(true); $('.ai-keep').focus(); });
  lifetime.listen($('.ai-keep'), 'click', () => { ask(false); $('.ai-delete').focus(); });
  lifetime.listen(remove, 'click', async () => {
    const image = shown;
    if (!image) return;
    remove.disabled = true;
    const failed = await images.remove(image.id).then(() => false, () => true);
    remove.disabled = false;
    // By now another image may be shown.
    if (shown?.id !== image.id) return;
    if (failed) { ask(false); say('The image could not be deleted. Please try again.'); } else { shown = null; removed(); }
  });

  return {
    element, show,
    /** The image it shows, or showed last. */
    get image() { return shown; },
  };
}
