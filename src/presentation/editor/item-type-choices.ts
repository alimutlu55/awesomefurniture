import { fitsPiece, type FitDesign } from '../../domain/furniture/fitting-fit';
import type { EditorState } from '../../application/projects/editor-scene';
import type { OffersFitting } from '../../domain/wardrobe/fitting-offer';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** Which fitting types the studio offers in a fitting's type menu. */
export function createItemTypeChoices({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createItemTypeChoices');

  /**
   * Whether the selected fitting's type menu offers a kind: it fits the piece (fitting-fit.ts, D4) and the business offers it
   * (B23). The fitting's own kind stays, offered or not, so a
   * saved design shows what it holds. Read by the item bar's type menu (`item-actions.js`) and the contextual toolbar's
   * replacements (`mount-editor-bindings.js`).
   */
  function offersItemType(state: Pick<EditorState, 'sel' | 'item' | 'secs'> & FitDesign, kind: string, offersFitting: OffersFitting): boolean {
    if (!fitsPiece(studioCtx, state, kind)) return false;
    return kind === state.secs[state.sel]?.[state.item]?.k || offersFitting(kind);
  }
  return { offersItemType };
}
