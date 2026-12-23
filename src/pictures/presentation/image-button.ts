import type { createEditorDom } from '../../kit/presentation/editor-dom';
import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';

interface Ports {
  dom: ReturnType<typeof createEditorDom>;
  lifetime: ReturnType<typeof createEditorLifetime>;
  open(): void;
}

const SPARKLE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'
  + '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4"/></svg>';
/** What keeps the two top bars of a phone apart, in px. */
const APART = 4;

/** The button of the AI images in the editor's top bar: it says whether one is being made. */
export function createImageButton({ dom, lifetime, open }: Ports) {
  const page = dom.host.ownerDocument, bar = dom.$('#topright'), views = dom.$('#view-modes'), button = page.createElement('button'), name = page.createElement('span');
  button.type = 'button'; button.className = 'tb ai-image-button';
  button.innerHTML = `<i>${SPARKLE}</i>`; button.append(name);
  bar.prepend(button);
  lifetime.listen(button, 'click', open);

  /** Where the bars would run into each other (the smallest phones, a language with longer words) the sparkle stands alone. */
  function fit() {
    button.classList.remove('ai-image-button--short');
    button.classList.toggle('ai-image-button--short', bar.getBoundingClientRect().left - views.getBoundingClientRect().right < APART);
  }
  // A frame later the words are in the person's language.
  const fitSoon = () => { lifetime.frame(fit); }, Resize = page.defaultView?.ResizeObserver;
  if (Resize) { const sizes = new Resize(fitSoon); for (const at of [views, dom.$('#app')]) lifetime.observe(sizes, at); }

  return {
    show(making: boolean) {
      button.classList.toggle('ai-image-button--making', making);
      name.textContent = making ? 'Creating…' : 'AI image';
      fitSoon();
    },
  };
}
