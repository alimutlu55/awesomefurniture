import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';
import type { ImageNews, YourImages } from './your-images';

interface Ports {
  readonly page: Document;
  readonly lifetime: Pick<ReturnType<typeof createEditorLifetime>, 'listen' | 'cleanup'>;
  readonly images: YourImages;
  /** The person asks for the images they have. */
  toImages(): void;
}

/** The bar under the editor's top buttons that says what became of an image. It stays until it is tapped: an image takes
 * a minute, and a line that goes by itself is missed. */
export function createImageNews({ page, lifetime, images, toImages }: Ports) {
  const element = page.createElement('div');
  element.className = 'ai-news'; element.setAttribute('role', 'status');
  let shown: ImageNews | null = null;

  function render() {
    const latest = images.news.at(-1) ?? null;
    if (latest === shown) return;
    shown = latest;
    if (!latest) { element.replaceChildren(); return; }
    const bar = page.createElement('div'), { text, image } = latest, ready = image?.status === 'ready' ? image : null;
    bar.innerHTML = `${ready ? '<img alt="" hidden>' : ''}<p></p>${ready ? '<button type="button" class="ai-news-view" data-i18n-sense="open it">View</button>' : ''}`
      + '<button type="button" class="ai-news-close" aria-label="Dismiss"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg></button>';
    bar.querySelector('p')!.textContent = text;
    element.replaceChildren(bar);
    const picture = bar.querySelector('img');
    // The bar is as good without it.
    if (picture && ready) images.picture(ready.id).then(({ url }) => { picture.src = url; picture.hidden = false; }, () => undefined);
  }
  lifetime.listen(element, 'click', (event: MouseEvent) => {
    const button = (event.target as Element).closest('button');
    if (button?.matches('.ai-news-view')) toImages(); else if (button && shown) images.heard(shown);
  });
  lifetime.cleanup(images.subscribe(render));
  render();
  return element;
}
