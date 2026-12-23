import type { EditFollowed } from '../../../editing/application/history/design-edits';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { createBowlFronts } from '../../../layout/application/projects/bowl-fronts';
import { createStripsFollow, stripsGoneText } from '../../../layout/application/projects/strips-follow';
import { createWorktopSettling, worktopSettled } from '../../../layout/application/projects/worktop-settling';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';
import { createMisfit, type Misfit } from './misfit';

/**
 * What every edit is held to once it is done (`EditRules.follow`), in this order: a piece whose boards became thicker keeps
 * the bays they leave room for; the filler strips of every piece take the width of their gaps as they are after it
 * (strips-follow.ts); a sink or hob goes along with the cabinet under it, to the nearest place on a worktop that has room
 * for it, or out with the worktop (worktop-settling.ts); a fixed front goes over a sink's bowl that shows (bowl-fronts.ts); an
 * edit that then leaves a piece whose fronts cannot open or shut, or whose parts stand in each other or in what hangs from
 * the worktop, is refused (misfit.ts).
 */
export function createAfterEdit({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createAfterEdit');
  const { newMisfit, roomUnder } = createMisfit({ studioCtx }), { followWalls } = createStripsFollow({ studioCtx }), { settleOnWorktops } = createWorktopSettling({ studioCtx, roomUnder }), { followBowls } = createBowlFronts({ studioCtx });

  const mostBays = (state: EditorDesign): number => createWardrobeGeometry(studioCtx, () => state).maxN();
  /** The bays each piece has room for between its boards; whether a piece lost one. One the edit left as it was loses none. */
  function fitBays(before: EditorScene, after: EditorScene): boolean {
    let lost = false;
    for (const { id, state } of after.wardrobes) {
      const most = mostBays(state), was = before.wardrobes.find(piece => piece.id === id)?.state;
      if (state.n <= most || (was?.n === state.n && mostBays(was) === most)) continue;
      state.n = most; lost = true;
    }
    return lost;
  }

  function follow(before: EditorScene, after: EditorScene): EditFollowed | { readonly refused: Misfit } {
    const fewer = fitBays(before, after);
    const strips = () => JSON.stringify(after.wardrobes.map(piece => piece.state.wallStrips)), were = strips();
    const known = new Set(before.wardrobes.map(piece => piece.id)), gone = followWalls(after).filter(strip => known.has(strip.piece.id));
    const moved = settleOnWorktops(before, after), fronted = followBowls(after), refused = newMisfit(before, after);
    if (refused) return { refused };
    return { changed: fewer || strips() !== were || moved.length > 0 || fronted, said: [...stripsGoneText(gone), ...moved.flatMap(one => worktopSettled(one) ?? [])] };
  }
  return { follow };
}
