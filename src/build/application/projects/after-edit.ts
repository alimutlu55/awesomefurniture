import type { EditFollowed } from '../../../editing/application/history/design-edits';
import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import { createBowlFronts } from '../../../layout/application/projects/bowl-fronts';
import { createStripsFollow, stripsGoneText } from '../../../layout/application/projects/strips-follow';
import { createWorktopSettling, worktopSettled } from '../../../layout/application/projects/worktop-settling';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';
import { createMisfit, type Misfit } from './misfit';

/**
 * What every edit is held to once it is done (`EditRules.follow`), in this order: the filler strips of every piece take the
 * width of their gaps as they are after it (strips-follow.ts); a sink or hob goes along with the cabinet under it, to the
 * nearest place on a worktop that has room for it, or out with the worktop (worktop-settling.ts); a fixed front goes over a
 * sink's bowl that shows (bowl-fronts.ts); an edit that then leaves a piece whose fronts cannot open or shut, or whose parts
 * stand in each other or in what hangs from the worktop, is refused (misfit.ts).
 */
export function createAfterEdit({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createAfterEdit');
  const { newMisfit, roomUnder } = createMisfit({ studioCtx }), { followWalls } = createStripsFollow({ studioCtx }), { settleOnWorktops } = createWorktopSettling({ studioCtx, roomUnder }), { followBowls } = createBowlFronts({ studioCtx });

  function follow(before: EditorScene, after: EditorScene): EditFollowed | { readonly refused: Misfit } {
    const strips = () => JSON.stringify(after.wardrobes.map(piece => piece.state.wallStrips)), were = strips();
    const known = new Set(before.wardrobes.map(piece => piece.id)), gone = followWalls(after).filter(strip => known.has(strip.piece.id));
    const moved = settleOnWorktops(before, after), fronted = followBowls(after), refused = newMisfit(before, after);
    if (refused) return { refused };
    return { changed: strips() !== were || moved.length > 0 || fronted, said: [...stripsGoneText(gone), ...moved.flatMap(one => worktopSettled(one) ?? [])] };
  }
  return { follow };
}
