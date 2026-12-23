import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { interiorFloorOf } from '../../domain/wardrobe/carcass';
import { topThickness } from '../../domain/wardrobe/top-values';
import { keepSizing, stretchStacks } from '../../domain/wardrobe/drawer-stacks';
import { overlaysDrawers } from '../../domain/wardrobe/drawer-fronts';
import type { EditorState } from '../../../editing/application/projects/editor-scene';

/** Drawers set out by their fronts, through a change of the piece's height. */
export function createDrawerRefits({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDrawerRefits');
  /**
   * `refit` (the piece's own refit to its new height), with every stack of drawers that was equal or growing in `before`
   * still so after it: one the lower top runs into gives up the height as a whole, not its highest drawer alone, and one
   * that grew with the piece is set out again. Where a piece made taller leaves its drawers as they are, so does this,
   * except in a `fresh` one, built at its preset's height and made the height asked for: its fronts over the carcass are
   * set out there.
   */
  function refitDrawers(before: EditorState, state: EditorState, refit: () => void, fresh = false) {
    const top = state.h - interiorFloorOf(studioCtx, state) - topThickness(studioCtx, state);
    state.secs = stretchStacks(studioCtx, { ...before, secs: state.secs }, highest => Math.min(0, top - ((highest.y ?? NaN) + highest.h)) || 0);
    refit();
    state.secs = keepSizing(studioCtx, before, state, !fresh || !overlaysDrawers(before));
  }
  return { refitDrawers };
}
