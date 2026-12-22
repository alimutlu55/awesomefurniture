import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { cabinetBox, carcassBox } from '../../domain/pieces/pieces';
import { wallBehind } from '../../domain/studio/wall-behind';
import { widthsApart, withoutStaleWidths } from '../../domain/studio/wall-widths';
import { wallStripsOf } from '../../domain/wardrobe/wall-strips';
import type { EditorScene } from './editor-scene';

/** What is said once where a wall's three widths no longer hold. */
export const WIDTHS_GONE = 'The widths measured at three heights are gone: that wall has another length now.';

/**
 * A wall measured at three heights (domain/studio/wall-widths.ts), kept true to the room as it now stands. Its widths go
 * where the wall was made another length some other way: they are measures of the wall as it was. While they hold, the
 * filler strips of a piece with its back to it that close to a side wall at its ends are cut wider by how far the widths are
 * apart (`stripsWider`); a piece moved to another wall has its usual strips again. This is the one place that does it, for
 * every way a design changes, once each strip has its gap (strips-follow.ts): the editor's edits
 * (presentation/editor/reporting-history.ts) and an agent's (spec/build-from-spec.ts).
 */
export function createWidthsFollow({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createWidthsFollow');

  /** Drops the widths that no longer hold and gives every piece what its strips are cut wider by. Whether any went. */
  function followWidths(scene: EditorScene): boolean {
    const was = scene.studio;
    if (was) scene.studio = withoutStaleWidths(was);
    for (const piece of scene.wardrobes) {
      const { state } = piece;
      delete state.stripsWider;
      if (!scene.studio?.walls.some(w => w.widths)) continue;
      const strips = wallStripsOf(state), others = scene.wardrobes.filter(c => c !== piece).map(c => cabinetBox(studioCtx, c));
      const behind = strips.left || strips.right ? wallBehind(carcassBox(studioCtx, piece), others, scene.studio) : null;
      const apart = behind?.widths ? widthsApart(behind.widths) : 0, sides = behind?.sides.filter(side => strips[side]) ?? [];
      if (apart && sides.length) state.stripsWider = Object.fromEntries(sides.map(side => [side, apart]));
    }
    return scene.studio !== was;
  }
  return { followWidths };
}
