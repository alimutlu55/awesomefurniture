import { pulloutRoomOf } from '../../domain/kitchen/kitchen-seats';
import type { EditorState } from '../../application/projects/editor-scene';
import { updateCargoUI } from './cargo-presenter';
import { updateShoeTrayUI } from './shoe-tray-presenter';
import type { KnownItems } from '../../domain/catalog/known-items';

/** The chosen fitting's own options in the item settings popover: a cargo pull-out's tiers, baskets and mount, a shoe
 * pull-out's tray. Each shows only for its fitting. */
export function updateFittingOptions(popover: HTMLElement, design: EditorState, layoutOf: (bay: number) => Parameters<typeof pulloutRoomOf>[3], known: KnownItems): void {
  const item = design.secs[design.sel]![design.item]!, room = pulloutRoomOf(design, design.sel, design.item, layoutOf(design.sel), known);
  updateCargoUI(popover, item, room.y1 - room.y0);
  updateShoeTrayUI(popover, item);
}
