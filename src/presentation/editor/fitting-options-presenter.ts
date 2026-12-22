import { pulloutRoomOf } from '../../domain/kitchen/kitchen-seats';
import type { EditorState } from '../../application/projects/editor-scene';
import { updateCargoUI } from './cargo-presenter';
import { updateShoeTrayUI } from './shoe-tray-presenter';
import { createDrawerSizingReader, showDrawerSizing } from './drawer-sizing-row';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** A fitting's options popover, under the studio's items. */
export function createFittingOptionsPresenter({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createFittingOptionsPresenter');
  const { sizingShown } = createDrawerSizingReader({ studioCtx });

  /** The chosen fitting's own options in the item settings popover: a cargo pull-out's tiers, baskets and mount, a shoe
   * pull-out's tray, how the fronts of a drawer's stack share their height. Each shows only for its fitting. */
  function updateFittingOptions(popover: HTMLElement, design: EditorState, layoutOf: (bay: number) => Parameters<typeof pulloutRoomOf>[4]): void {
    const item = design.secs[design.sel]![design.item]!, room = pulloutRoomOf(studioCtx, design, design.sel, design.item, layoutOf(design.sel));
    updateCargoUI(popover, item, room.y1 - room.y0);
    updateShoeTrayUI(popover, item);
    showDrawerSizing(popover.querySelector<HTMLElement>('[data-editor-id="isizing"], #isizing'), sizingShown(design, { bay: design.sel, item: design.item }));
  }
  return { updateFittingOptions };
}
