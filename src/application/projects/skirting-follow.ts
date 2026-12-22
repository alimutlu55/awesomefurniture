import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { pieceMethods } from '../../domain/construction/piece-methods';
import { SKIRTING } from '../../domain/construction/skirting-methods';
import { skirtingToCut } from '../../domain/pieces/piece-skirting';
import type { EditorCabinet, EditorScene } from './editor-scene';

/** A piece whose sides can no longer be cut round the skirting behind it, and why. */
export interface CutLost { readonly piece: EditorCabinet; readonly why: string }
/** One short message on them; nothing where there are none. */
export const cutLostText = ([first, ...more]: readonly CutLost[]): string[] =>
  first ? [(more.length ? `The sides of ${more.length + 1} pieces are no longer cut round the skirting. ` : `${first.piece.name}: its sides are no longer cut round the skirting. `) + first.why] : [];

/**
 * A piece whose method is to be cut round the skirting is cut to the skirting behind it as the room now stands: moved off
 * the wall it is whole again, under a higher skirting its notch is higher. Where it cannot be cut the skirting is taken off
 * (domain/pieces/piece-skirting.ts) and the piece keeps its choice, so the cut comes back when it can be made. This is the
 * one place that does it, for every way a design changes: the editor's edits (presentation/editor/reporting-history.ts)
 * and an agent's (spec/build-from-spec.ts).
 */
export function createSkirtingFollow({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSkirtingFollow');

  /** Cuts every piece in the scene to the skirting behind it, or makes it whole. Returns those that lost their cut though a
   * skirting is still behind them. */
  function followSkirting(scene: EditorScene): CutLost[] {
    return scene.wardrobes.flatMap(piece => {
      const { state } = piece, was = state.skirtingCut, wanted = pieceMethods(state)[SKIRTING.key] === 'cut-round';
      if (!was && !wanted) return [];
      const answer = wanted ? skirtingToCut(studioCtx, scene.studio, { ...piece, design: state }) : undefined;
      if (answer?.cut) { if (JSON.stringify(was) !== JSON.stringify(answer.cut)) state.skirtingCut = answer.cut; return []; }
      delete state.skirtingCut;
      return was && answer ? [{ piece, why: answer.problem }] : [];
    });
  }
  return { followSkirting };
}
