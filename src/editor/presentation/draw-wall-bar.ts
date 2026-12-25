import { icon } from '../../kit/presentation/editor-format.js';
import { showInToolbarPlace } from './toolbar-place';

/** The bar of Draw wall, in the toolbar's place while walls are drawn on the plan, as Measure's is: what the next tap does, Undo for what was drawn since it opened, and Done. */
export function createDrawWallBar(document: Pick<Document, 'createElement'>, view: HTMLElement, { undo, done }: { readonly undo: () => void; readonly done: () => void }) {
  const bar = document.createElement('div');
  bar.className = 'piece-picker tool-mode'; bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Draw wall');
  bar.innerHTML = '<span class="tm-icon" aria-hidden="true">' + icon('room-wall') + '</span><span class="pp-count"><b>Draw wall</b><small data-tool-hint role="status"></small></span>'
    + '<button type="button" class="tm-undo" data-tool-undo aria-label="Undo" title="Undo">' + icon('undo') + '</button>'
    + '<button type="button" class="pp-apply" data-tool-done>Done</button>';
  const hint = bar.querySelector<HTMLElement>('[data-tool-hint]')!, back = bar.querySelector<HTMLButtonElement>('[data-tool-undo]')!;
  back.addEventListener('click', undo);
  bar.querySelector('[data-tool-done]')!.addEventListener('click', done);
  view.append(bar);
  return {
    /** `started`: a wall has its first end; `drawn`: there is something to undo. */
    show(started: boolean, drawn: boolean) {
      back.disabled = !drawn;
      const says = started ? 'Tap where it ends' : 'Tap where the wall starts';
      if (hint.textContent !== says) hint.textContent = says;
      if (bar.hidden) showInToolbarPlace(view, bar, true);
    },
    hide() { if (!bar.hidden) showInToolbarPlace(view, bar, false); },
  };
}
