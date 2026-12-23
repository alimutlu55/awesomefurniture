import { carriesFront } from '../../domain/drawings/fronts';
import { findDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { forBoxesAlone } from '../../../catalogue/domain/materials/material-stocks';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import type { EditorDesign, EditorItem } from '../../../design/domain/wardrobe/editor-design';
import { withHandleOverride } from '../../../catalogue/domain/wardrobe/handles';
import type { ItemEdit } from './command-types';

/** A fitting's own front as an edit changes it: `problem` says why it cannot, `apply` sets or clears its style and handle as
 * front-commands.ts does a door leaf's (it mutates `it`; true when the edit names either). */
export function createFrontEdit({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createFrontEdit');
  return {
    /** Why the fitting's front cannot take a style or handle of its own, or null: a shelf shows no front, and a front hung on
     * the carcass (a fridge's door) keeps its settings on its opening (front-commands.ts). Or why no front is made of the
     * board chosen for it. Clearing one is never refused. */
    problem(design: EditorDesign, it: EditorItem, edit: ItemEdit): string | null {
      const board = edit.decor ? findDecor(studioCtx, edit.decor) : undefined;
      if (board && forBoxesAlone(board)) return `${board.name} is for the boxes of drawers, not for their fronts.`;
      return (edit.style || edit.handle) && !carriesFront(design, it) ? 'This fitting has no front to change.' : null;
    },
    apply(it: EditorItem, edit: ItemEdit): boolean {
      if (edit.style !== undefined) { if (edit.style === null) delete it.style; else it.style = edit.style; }
      if (edit.handle !== undefined) { if (edit.handle === null) delete it.handle; else it.handle = withHandleOverride(studioCtx, it.handle, edit.handle); }
      return edit.style !== undefined || edit.handle !== undefined;
    },
  };
}

/** After a fitting becomes another kind: a kind with no front of its own keeps no front settings. Mutates `it`. */
export function keepFrontSettings(design: EditorDesign, it: EditorItem): void {
  if (carriesFront(design, it)) return;
  delete it.style; delete it.handle;
}
