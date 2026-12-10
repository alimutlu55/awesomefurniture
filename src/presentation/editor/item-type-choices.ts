import { furnitureModule } from '../../domain/furniture/furniture';
import type { EditorState } from '../../application/projects/editor-scene';
import type { OffersFitting } from '../../domain/wardrobe/fitting-offer';

/**
 * Whether the selected fitting's type menu offers a kind: the furniture takes it (kitchen fittings in a kitchen cabinet,
 * wardrobe fittings in a wardrobe) and the business offers it (B23). The fitting's own kind stays, offered or not, so a
 * saved design shows what it holds. Read by the item bar's type menu (`item-actions.js`) and the contextual toolbar's
 * replacements (`mount-editor-bindings.js`).
 */
export function offersItemType(state: Pick<EditorState, 'sel' | 'item' | 'secs'> & Parameters<typeof furnitureModule>[0],
  kind: string, offersFitting: OffersFitting): boolean {
  if (!furnitureModule(state).allows(kind, state as never)) return false;
  return kind === state.secs[state.sel]?.[state.item]?.k || offersFitting(kind);
}
