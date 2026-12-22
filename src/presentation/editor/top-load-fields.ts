import { createTopLoadChoices } from '../../application/commands/top-load-commands';
import type { TopLoadKey } from '../../domain/engine/physics/top-loads';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { choiceRow, markBlockedChoices, syncChoiceRow } from './choice-row';
import { currentLengthUnit, lengthWithUnit } from './length-unit-state';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** The Size panel's row for what stands, or sits, on the chosen piece's top (application/commands/top-load-commands.ts),
 * under Construction after how the top is made (top-fields.ts): what Design check counts the top for. */
export const topLoadRow = () => choiceRow('on-top', 'On top', 'top-row');
/** What a press on one of the row's buttons asks for, or null for any other button. */
export const topLoadOfButton = (button: HTMLElement) => button.getAttribute('data-on-top') as TopLoadKey | null;

export function createTopLoadFields({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createTopLoadFields');
  const { topLoadOffer } = createTopLoadChoices({ studioCtx });
  /** Shows the row for the chosen piece, `y` over the floor; whether it is shown. A piece with a top too high to put
   * things on, or none of its own, has none. */
  function syncTopLoadField(root: HTMLElement, design: EditorDesign, y: number): boolean {
    const group = root.querySelector<HTMLElement>('[data-on-top-row]')!, offer = topLoadOffer(design, y);
    syncChoiceRow(group, 'on-top', offer.map(o => o.key), Object.fromEntries(offer.map(o => [o.key, o.lengthCm === undefined ? o.label : `${o.label}, ${lengthWithUnit(o.lengthCm)}`])),
      offer.find(o => o.chosen)?.key ?? '', currentLengthUnit());
    markBlockedChoices(group, 'on-top', Object.fromEntries(offer.flatMap(o => o.blocked ? [[o.key, o.blocked]] : [])));
    return offer.length > 1;
  }
  return { syncTopLoadField };
}
