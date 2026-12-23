import type { EditorState } from '../../editing/application/projects/editor-scene';
import type { EditorItem } from '../../design/domain/wardrobe/editor-design';
import { setIn, setsThatFit } from '../domain/wardrobe/fitting-sets';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

/** The Tall / Low choice of a fitting bought in fixed sizes (waste bins), under the studio's items. */
export function createSetChoicePresenter({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSetChoicePresenter');

  /** Shows which set is in the opening `width` wide in the item settings popover, where a tall and a low one both go in;
   * each with its litres. One set alone is no choice. */
  function updateSetChoiceUI(popover: HTMLElement, design: EditorState, item: EditorItem, width: number): void {
    const row = popover.querySelector<HTMLElement>('[data-editor-id="iset"], #iset');
    if (!row) return;
    const sets = setsThatFit(studioCtx, design, item.k, width, item.h), taken = setIn(studioCtx, design, item, width, item.h);
    row.hidden = sets.length < 2;
    if (row.hidden) return;
    const litres = ({ set }: typeof sets[number]) => Math.round(set.binsL.flat().reduce((sum, l) => sum + l, 0));
    row.querySelectorAll<HTMLButtonElement>('[data-set]').forEach(b => {
      const low = b.getAttribute('data-set') === 'low', set = sets.at(low ? -1 : 0)!, on = set === taken;
      b.textContent = `${low ? 'Low' : 'Tall'} · ${litres(set)} l`;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  return { updateSetChoiceUI };
}
