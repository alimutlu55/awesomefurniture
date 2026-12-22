import { pulloutRoomOf } from '../../domain/kitchen/kitchen-seats';
import type { EditorState } from '../../application/projects/editor-scene';
import { updateCargoUI } from './cargo-presenter';
import { updateShoeTrayUI } from './shoe-tray-presenter';
import { createSetChoicePresenter } from './set-choice-presenter';
import { createDrawerSizingReader, showDrawerSizing } from './drawer-sizing-row';
import { createInsertRow } from './insert-row';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** A fitting's options popover, under the studio's items. */
export function createFittingOptionsPresenter({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createFittingOptionsPresenter');
  const { sizingShown } = createDrawerSizingReader({ studioCtx }), { updateSetChoiceUI } = createSetChoicePresenter({ studioCtx });
  const { updateInsertRow } = createInsertRow({ studioCtx });

  /** The chosen fitting's own options in the item settings popover: a cargo pull-out's tiers, baskets and mount, a shoe
   * pull-out's tray, which set of waste bins, how the fronts of a drawer's stack share their height, the insert standing in
   * a drawer. Each shows only for its fitting. */
  function updateFittingOptions(popover: HTMLElement, design: EditorState, layoutOf: (bay: number) => Parameters<typeof pulloutRoomOf>[4]): void {
    const item = design.secs[design.sel]![design.item]!, layout = layoutOf(design.sel), room = pulloutRoomOf(studioCtx, design, design.sel, design.item, layout);
    updateCargoUI(popover, item, room.y1 - room.y0);
    updateShoeTrayUI(popover, item);
    updateSetChoiceUI(popover, design, item, layout[design.item]!.w);
    showDrawerSizing(popover.querySelector<HTMLElement>('[data-editor-id="isizing"], #isizing'), sizingShown(design, { bay: design.sel, item: design.item }));
    updateInsertRow(popover, design, { bay: design.sel, item: design.item });
  }
  return { updateFittingOptions };
}
