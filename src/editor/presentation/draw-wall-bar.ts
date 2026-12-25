import { icon } from '../../kit/presentation/editor-format.js';
import { showInToolbarPlace } from './toolbar-place';

/** The bar of Draw wall, in the toolbar's place while walls are drawn on the plan, as Measure's is: what the next tap does, and Done. */
export function createDrawWallBar(document: Pick<Document, 'createElement'>, view: HTMLElement, done: () => void) {
  const bar = document.createElement('div');
  bar.className = 'piece-picker tool-mode'; bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Draw wall');
  bar.innerHTML = '<span class="tm-icon" aria-hidden="true">' + icon('room-wall') + '</span><span class="pp-count"><b>Draw wall</b><small data-tool-hint role="status"></small></span>'
    + '<button type="button" class="pp-apply" data-tool-done>Done</button>';
  const hint = bar.querySelector<HTMLElement>('[data-tool-hint]')!;
  bar.querySelector('[data-tool-done]')!.addEventListener('click', done);
  view.append(bar);
  return {
    /** `started`: a wall has its first end. */
    show(started: boolean) {
      const says = started ? 'Tap where it ends' : 'Tap where the wall starts';
      if (hint.textContent !== says) hint.textContent = says;
      if (bar.hidden) showInToolbarPlace(view, bar, true);
    },
    hide() { if (!bar.hidden) showInToolbarPlace(view, bar, false); },
  };
}
