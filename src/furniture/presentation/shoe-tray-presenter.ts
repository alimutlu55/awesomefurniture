import type { EditorItem } from '../../design/domain/wardrobe/editor-design';
import { isShoeTray, shoeTrayLie } from '../domain/wardrobe/shoe-tray';

/** Shows a shoe pull-out's Flat / Angled choice in the item settings popover, the way its tray lies marked. */
export function updateShoeTrayUI(popover: HTMLElement, item: EditorItem): void {
  const row = popover.querySelector<HTMLElement>('[data-editor-id="itray"], #itray');
  if (!row) return;
  row.hidden = !isShoeTray(item.k);
  if (row.hidden) return;
  const lie = shoeTrayLie(item);
  row.querySelectorAll<HTMLButtonElement>('[data-tray]').forEach(b => {
    const on = b.getAttribute('data-tray') === lie;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
}
