import type { EditorItem } from '../../domain/wardrobe/editor-design';
import { updateCargoUI } from './cargo-presenter';
import { updateShoeTrayUI } from './shoe-tray-presenter';

/** The chosen fitting's own options in the item settings popover: a cargo pull-out's tiers, baskets and mount, a shoe
 * pull-out's tray. Each shows only for its fitting. */
export function updateFittingOptions(popover: HTMLElement, item: EditorItem): void {
  updateCargoUI(popover, item);
  updateShoeTrayUI(popover, item);
}
