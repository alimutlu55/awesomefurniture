import type { createEditorDom } from '../../kit/presentation/editor-dom';
import type { createEditorLifetime } from '../../kit/presentation/viewport/editor-lifetime.js';

interface Ports {
  dom: ReturnType<typeof createEditorDom>;
  lifetime: ReturnType<typeof createEditorLifetime>;
  open(): void;
}

const SPARKLE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'
  + '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4"/></svg>';

/** The button of the AI images in the editor's top bar: it says whether one is being made. */
export function createImageButton({ dom, lifetime, open }: Ports) {
  const page = dom.host.ownerDocument, button = page.createElement('button'), name = page.createElement('span');
  button.type = 'button'; button.className = 'tb ai-image-button';
  button.innerHTML = `<i>${SPARKLE}</i>`; button.append(name);
  dom.$('#topright').prepend(button);
  lifetime.listen(button, 'click', open);

  return {
    show(making: boolean) {
      button.classList.toggle('ai-image-button--making', making);
      name.textContent = making ? 'Creating…' : 'AI image';
    },
  };
}
