import { createTopChanges, type TopEdit, type TopOffer, type TopOption } from '../../application/commands/top-commands';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { choiceRow, markBlockedChoices, syncChoiceRow } from './choice-row';
import { currentLengthUnit, lengthWithUnit } from './length-unit-state';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

type Row = keyof TopOffer;
const ROWS = [['thickness', 'Top thickness'], ['front', 'Top stands out in front'], ['side', 'Top stands out at the sides'], ['edge', 'Top edge']] as const satisfies readonly (readonly [Row, string])[];

/** The Size panel's rows for the chosen piece's top (application/commands/top-commands.ts), under Construction with how it
 * stands (piece-stand-fields.ts): how thick it is, how far it stands out past the fronts and past the sides, and its edge.
 * A row that does not apply is hidden; a choice the piece cannot take now is dimmed and says why when pressed. */
export const topRows = () => ROWS.map(([row, label]) => choiceRow('top-' + row, label, 'top-row')).join('');

/** The change a press on one of the rows' buttons asks for, or null for any other button. */
export function topEditOf(button: HTMLElement): TopEdit | null {
  for (const [row] of ROWS) {
    const key = button.getAttribute(`data-top-${row}`);
    if (key === null) continue;
    if (row === 'edge') return { edge: key };
    const mm = key === 'none' ? null : Number(key);
    return row === 'thickness' ? { thicknessMm: mm } : row === 'front' ? { frontMm: mm } : { sideMm: mm ?? 0 };
  }
  return null;
}

/** What a button of the rows carries and says: its value in millimetres ("none": as the carcass has it) or its edge. */
const valueOf = (row: Row, option: TopOption) => row === 'edge' ? option.key : option.mm === null ? 'none' : String(option.mm);
const labelOf = (option: TopOption) => option.label ?? lengthWithUnit(option.mm! / 10);

/** A piece's top, as the Size panel offers it under the studio's items. */
export function createTopFields({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createTopFields');
  const { topOffer } = createTopChanges({ studioCtx });
  let read = '', offer: TopOffer | undefined;

  /** Shows the rows for the chosen piece; whether any is shown. What a piece offers is worked out again only when it changed. */
  function syncTopFields(root: HTMLElement, design: EditorDesign): boolean {
    const key = JSON.stringify({ ...design, sel: 0, item: -1, open: false });
    if (key !== read || !offer) { read = key; offer = topOffer(design); }
    for (const [row] of ROWS) {
      const group = root.querySelector<HTMLElement>(`[data-top-${row}-row]`)!, options = offer[row], unit = currentLengthUnit();
      syncChoiceRow(group, 'top-' + row, options.map(o => valueOf(row, o)), Object.fromEntries(options.map(o => [valueOf(row, o), labelOf(o)])),
        valueOf(row, options.find(o => o.chosen) ?? { key: '', label: '', chosen: false }), unit);
      markBlockedChoices(group, 'top-' + row, Object.fromEntries(options.flatMap(o => o.blocked ? [[valueOf(row, o), o.blocked]] : [])));
    }
    return ROWS.some(([row]) => offer![row].length > 1);
  }
  return { syncTopFields };
}
