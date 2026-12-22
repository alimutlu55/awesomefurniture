import { openFloorsOf } from '../../domain/wardrobe/open-floor';
import { offersOpenFloor } from '../../domain/wardrobe/open-floor-rules';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { choiceRow, syncChoiceRow } from './choice-row';
import type { BindBayFloorPorts } from './bay-floor-field.ports';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

const BAY_FLOORS = ['board', 'open'] as const, LABELS = { board: 'Floor board', open: 'Open to the floor' };
const rowOf = (dom: BindBayFloorPorts['dom']) => dom.$('#section-row').parentElement!.querySelector<HTMLElement>('[data-bay-floor-row]');

/**
 * The chosen section's floor, under Sections in Size: its floor board, or open down to the room's floor (open-floor.ts). It is
 * there only where the piece can be built with that section open; what stands in the section and needs the board is said by
 * the command that refuses it. One press, one undo step.
 */
export function bindBayFloorField({ dom, model, commands, inspector, lifetime }: BindBayFloorPorts) {
  dom.$('#section-row').insertAdjacentHTML('afterend', choiceRow('bay-floor', 'Section'));
  lifetime.listen(rowOf(dom)!, 'click', (event: Event) => {
    const floor = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-bay-floor]')?.dataset.bayFloor;
    if (floor && commands.setBayFloor(model.activeCabinet().state.sel, floor === 'open')) inspector.update(true);
  });
}

/** The chosen section's floor, as Size offers it under the studio's items. */
export function createBayFloorField({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createBayFloorField');

  /** Shows the row for the chosen section (inspector-presenter.js calls it with the section diagram). */
  function syncBayFloorField(dom: BindBayFloorPorts['dom'], design: EditorDesign & { readonly sel: number }) {
    const row = rowOf(dom);
    if (!row) return;
    const name = 'Section ' + (design.sel + 1);
    row.querySelector('span')!.textContent = name;
    row.setAttribute('aria-label', name);
    syncChoiceRow(row, 'bay-floor', offersOpenFloor(studioCtx, design, design.sel) ? BAY_FLOORS : [], LABELS, openFloorsOf(design).has(design.sel) ? 'open' : 'board');
  }
  return { syncBayFloorField };
}
