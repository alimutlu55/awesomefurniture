import { STRIP_SIDES, type StripSide } from '../../../design/domain/wardrobe/wall-strips';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';
import { stripWidthKeyOf } from '../../../furniture/domain/construction/strip-parameters';
import { cabinetBox, carcassBox } from '../../domain/pieces/pieces';
import { gapAtFront, stripGap } from '../../domain/strip-gap';
import { setWallStrips, stripCloses, stripProblem, withStrip } from '../../../furniture/domain/wardrobe/wall-strips';
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';

/** What each strip closes the gap to, as the app names it. */
export const STRIP_WALLS = { left: 'Left wall', right: 'Right wall', top: 'Ceiling' } as const satisfies Readonly<Record<StripSide, string>>;
/** A strip that is gone after an edit, and why. */
export interface StripGone { readonly piece: EditorCabinet; readonly side: StripSide; readonly why: string }
const AT = { left: 'the filler strip at the left wall', right: 'the filler strip at the right wall', top: 'the filler strip under the ceiling' } as const satisfies Readonly<Record<StripSide, string>>;
/** One short message on the strips an edit left without a gap; nothing where it left them all one. */
export const stripsGoneText = ([first, ...more]: readonly StripGone[]): string[] =>
  first ? [(more.length ? `${more.length + 1} filler strips are gone. ` : `${first.piece.name}: ${AT[first.side]} is gone. `) + first.why] : [];

/**
 * Filler strips keep to their walls. A strip is as wide as the gap it closes, so whatever changes that gap (the piece
 * moved, turned or made another size, a wall or the ceiling moved, another piece put in between) changes the strip; where
 * no gap is left that one closes, the strip goes. This is the one place that does it, for every way a design changes: the
 * editor's edits (build/application/projects/after-edit.ts) and an agent's (spec/build-from-spec.ts).
 */
export function createStripsFollow({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createStripsFollow');

  const others = (scene: EditorScene, cabinet: EditorCabinet) => scene.wardrobes.filter(c => c.id !== cabinet.id).map(c => cabinetBox(studioCtx, c));
  /** The gap beside or over a piece as a strip would close it (cm, to a tenth rounded down); none where no wall or ceiling
   * is within a strip's reach. */
  const gapOf = (scene: EditorScene, cabinet: EditorCabinet, side: StripSide): number | undefined =>
    stripGap(carcassBox(studioCtx, cabinet), others(scene, cabinet), scene.studio, side);
  /** How far that wall or the ceiling is (cm), however far; none where something else stands there first. */
  const wallAt = (scene: EditorScene, cabinet: EditorCabinet, side: StripSide): number | undefined =>
    gapAtFront(carcassBox(studioCtx, cabinet), others(scene, cabinet), scene.studio, side);
  /** Whether the business offers a strip this wide on this side. */
  const offers = (cabinet: EditorCabinet, side: StripSide, gap: number) =>
    stripCloses(gap) && !studioCtx.limits.refusal(studioCtx, stripWidthKeyOf(side), cabinet.state, Math.round(gap * 10));

  /** Gives every strip in the scene the width of its gap as the scene now stands. Returns the strips that are gone. */
  function followWalls(scene: EditorScene): StripGone[] {
    const gone: StripGone[] = [];
    for (const piece of scene.wardrobes) for (const side of STRIP_SIDES) {
      const was = piece.state.wallStrips?.[side];
      if (was === undefined) continue;
      const problem = stripProblem(piece.state, side), gap = problem ? undefined : gapOf(scene, piece, side);
      if (gap === was) continue;
      const keeps = gap !== undefined && offers(piece, side, gap);
      setWallStrips(piece.state, withStrip(piece.state.wallStrips, side, keeps ? gap : undefined));
      if (!keeps) gone.push({ piece, side, why: problem ?? 'There is no gap there now that a strip closes.' });
    }
    return gone;
  }
  return { gapOf, wallAt, offers, followWalls };
}
