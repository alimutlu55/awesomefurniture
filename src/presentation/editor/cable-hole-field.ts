import { CABLE_CHOICES, type CableChoice, cableBoardsIn, cableChoiceBoards, cableChoiceOf, cableHolesOf } from '../../domain/wardrobe/cable-hole';
import { cableBore, grommetSizes, offersCableHole } from '../../domain/wardrobe/cable-hole-rules';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { choiceRow, syncChoiceRow } from './choice-row';
import type { BindCableHolePorts } from './cable-hole-field.ports';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

const LABELS: Readonly<Record<CableChoice, string>> = { none: 'None', top: 'In top', back: 'In back', both: 'Both' };
const rowOf = (dom: BindCableHolePorts['dom'], row: string) => dom.$('#section-row').parentElement!.querySelector<HTMLElement>(`[data-${row}-row]`);

/**
 * The chosen section's cable hole, under its floor in Size: none, one in the top, one in the back, or both (cable-hole.ts).
 * Only the boards the section has are offered; what stands in the way there is said by the command that refuses it. Under
 * it, once the piece has one, how wide its holes are. One press, one undo step.
 */
export function bindCableHoleField({ dom, model, commands, inspector, lifetime }: BindCableHolePorts) {
  (rowOf(dom, 'bay-floor') ?? dom.$('#section-row')).insertAdjacentHTML('afterend', choiceRow('cable-hole', 'Cable hole') + choiceRow('cable-size', 'Hole size'));
  lifetime.listen(rowOf(dom, 'cable-hole')!, 'click', (event: Event) => {
    const choice = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-cable-hole]')?.dataset.cableHole;
    if (choice && commands.setCableHoles(model.activeCabinet().state.sel, cableChoiceBoards(choice as CableChoice))) inspector.update(true);
  });
  lifetime.listen(rowOf(dom, 'cable-size')!, 'click', (event: Event) => {
    const id = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-cable-size]')?.dataset.cableSize;
    if (id && commands.setCableGrommet(id)) inspector.update(true);
  });
}

/** The chosen section's cable hole, as Size offers it under the studio's items. */
export function createCableHoleField({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createCableHoleField');

  /** Shows the rows for the chosen section (section-fields.ts). */
  function syncCableHoleField(dom: BindCableHolePorts['dom'], design: EditorDesign & { readonly sel: number }) {
    const row = rowOf(dom, 'cable-hole'), size = rowOf(dom, 'cable-size');
    if (!row || !size) return;
    const now = cableChoiceOf(cableBoardsIn(design, design.sel));
    const offered = CABLE_CHOICES.filter(choice => choice === now || cableChoiceBoards(choice).every(board => offersCableHole(studioCtx, design, { bay: design.sel, in: board })));
    syncChoiceRow(row, 'cable-hole', offered, LABELS, now);
    const sizes = grommetSizes(studioCtx), across = cableBore(studioCtx, design);
    syncChoiceRow(size, 'cable-size', cableHolesOf(design).length ? sizes.map(one => one.id) : [], Object.fromEntries(sizes.map(one => [one.id, `${one.boreMm} mm`])),
      sizes.find(one => one.boreMm === across)?.id ?? '');
  }
  return { syncCableHoleField };
}
