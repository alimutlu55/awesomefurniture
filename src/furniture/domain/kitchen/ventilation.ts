import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { plinthOf } from '../wardrobe/carcass';
import { plinthSetbackOf } from '../wardrobe/plinth-setback';
import { isKitchenCarcass } from '../../../catalogue/domain/make/board-values';
import { fieldOf } from '../construction/construction-fields';

/** Configured grille OUTER envelope, centred in the plinth. Free area and the required cut-out are separate supplier data. */
export function ventilationGrille(d: Pick<EditorDesign, 'w' | 'd' | 'product' | 'unit' | 'plinthHeight' | 'plinthSetback' | 'ventilationWidth' | 'ventilationHeight'>) {
  const w = d.ventilationWidth ?? 0, h = d.ventilationHeight ?? 0, plinth = plinthOf(d);
  if (d.product !== 'kitchen' || !(w > 0 && h > 0 && w <= d.w && h <= plinth)) return undefined;
  return { x0: (d.w - w) / 2, x1: (d.w + w) / 2, y0: (plinth - h) / 2, y1: (plinth + h) / 2,
    z: d.d - plinthSetbackOf(d), width: w, height: h };
}

const savedWidthMm = fieldOf('ventGrilleWidthMm', isKitchenCarcass), savedHeightMm = fieldOf('ventGrilleHeightMm', isKitchenCarcass);
/** A person switches a grille on by typing one size on a unit that has none (both sizes 0 or unset). The other size then
 * takes the unit's saved grille size (B54: `ventGrilleWidth` / `ventGrilleHeight`, never a fallback), fitted to the unit:
 * a width no wider than the unit, a height no taller than its plinth. Returns that other size in cm, or undefined when
 * nothing is switched on: another key, a size of 0, a unit that already has a grille, or one that saves no size (the
 * public app, which sets only the typed size, as before B54). The typed size stays as typed. */
export function grilleSwitchedOn(state: EditorDesign, key: string, requested: number): number | undefined {
  if ((key !== 'ventilationWidth' && key !== 'ventilationHeight') || !(requested > 0)) return undefined;
  if ((state.ventilationWidth ?? 0) > 0 || (state.ventilationHeight ?? 0) > 0) return undefined;
  const otherIsWidth = key === 'ventilationHeight';
  const mm = otherIsWidth ? savedWidthMm(state) : savedHeightMm(state);
  if (mm === undefined) return undefined;
  const fitted = Math.min(mm / 10, otherIsWidth ? state.w : plinthOf(state));
  return fitted > 0 ? Math.round(fitted * 10) / 10 : undefined;
}
