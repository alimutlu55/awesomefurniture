import { derivingOnce } from '../../domain/drawings/derive-once';
import { placedOnce } from '../../domain/drawings/room-pieces';
import { fitDefects } from '../../domain/fit/fit-proof';
import { cornerCabinetWidths } from '../../domain/kitchen/corner-widths';
import { openFloorRefusal, openFloorsProblem } from '../../domain/wardrobe/open-floor-rules';
import { legsLost } from '../../domain/furniture/stand-choice';
import { topOverFrontsProblem } from '../../domain/wardrobe/top-over-fronts';
import { makePlacedPiece, type MakePiece } from '../../domain/make/make-parts';
import { stripDefects } from '../../domain/make/strip-verify';
import { drawingInputOf } from '../engine/scene-input';
import type { EditorCabinet, EditorScene } from './editor-scene';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';

/**
 * The editor's gate on what fits: whether an edit leaves a piece that cannot stand shut, open or shut again, from the same
 * proof every build is held to (domain/fit/fit-proof.ts). An edit that does is not kept (editor/reporting-history.ts), and
 * an agent's design with one is refused (spec/build-from-spec.ts). A bay open to the floor is held here too: an edit that
 * puts what needs a floor board in it, or a piece on a wall or on sliding doors with one, is not kept (open-floor-rules.ts).
 * So is a filler strip nothing can screw on from inside (make/strip-verify.ts).
 * So is a top standing out over the fronts: one it would cover the grip of, or stop from lifting, is not chosen
 * (top-over-fronts.ts). And legs in sight that could carry the piece no longer (furniture/stand-choice.ts).
 *
 * Only what the edit brings counts: a design saved before the proof opens, and can be changed, with what it already had.
 */
export interface Misfit {
  readonly piece: EditorCabinet;
  /** What is wrong, in a few words ("cargo front opens only 40 of 480 mm"). */
  readonly what: string;
}

interface Fault { readonly rule: string; readonly what: string }
/** The same fault whatever its size: an old one that measures a little different is not new. */
const faultOf = (d: Fault) => d.rule + '|' + d.what.replace(/[\d.]+/g, '#');
/** A piece's design without what is only being looked at (the chosen bay, fitting and board, its doors shown open). */
export const designKey = (c: EditorCabinet) => JSON.stringify({ ...c.state, sel: 0, item: -1, divider: -1, space: null, open: false, proposal: null });

/** A new fit fault found in an edit, under the studio's items. */
export function createMisfit({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createMisfit');

  /** What a piece's neighbours leave of its front at a corner: moving one of them changes what it can open. */
  const frontKey = (c: EditorCabinet, scene: EditorScene) => JSON.stringify(cornerCabinetWidths(studioCtx, c, scene.wardrobes));

  const faultsOf = (made: MakePiece): Fault[] => [...fitDefects(studioCtx, made), ...stripDefects(made).map(d => ({ rule: d.kind, what: d.what }))];
  /** The faults of some of a scene's pieces, each made as it stands in its room (a corner's covered fronts, its neighbours). */
  function faults(scene: EditorScene, wanted: ReadonlySet<number>): Map<number, Fault[]> {
    return derivingOnce(() => {
      const placed = placedOnce(studioCtx, drawingInputOf(scene));
      return new Map(placed.filter(p => wanted.has(p.id)).map(p => {
        const made = makePlacedPiece(studioCtx, p, placed);
        return [p.id, made ? faultsOf(made) : []];
      }));
    });
  }

  /** Why a bay open to the floor, the legs under the piece, or a top over the fronts, cannot be, as the piece stands. */
  const builtFault = (c: EditorCabinet | undefined) => {
    const problem = c && openFloorsProblem(studioCtx, c.state);
    return problem ? openFloorRefusal(problem) : c && (legsLost(c.state) ?? topOverFrontsProblem(studioCtx, c.state));
  };

  /** The first fault `after` has that `before` had not, in a piece that was added or changed, or whose front another now
   * covers differently at a corner; null when all is well. With no `before`, any fault at all (a design being opened). */
  function newMisfit(before: EditorScene | null, after: EditorScene): Misfit | null {
    const old = new Map(before?.wardrobes.map(c => [c.id, c]) ?? []);
    const changed = after.wardrobes.filter(c => { const was = old.get(c.id); return !was || designKey(was) !== designKey(c) || frontKey(was, before!) !== frontKey(c, after); });
    if (!changed.length) return null;
    for (const piece of changed) { const what = builtFault(piece); if (what && !builtFault(old.get(piece.id))) return { piece, what }; }
    const now = faults(after, new Set(changed.map(c => c.id))), wrong = changed.filter(c => now.get(c.id)?.length);
    if (!wrong.length) return null;
    const then = before ? faults(before, new Set(wrong.filter(c => old.has(c.id)).map(c => c.id))) : new Map<number, Fault[]>();
    for (const piece of wrong) {
      const known = (then.get(piece.id) ?? []).map(faultOf);
      for (const fault of now.get(piece.id)!) {
        const at = known.indexOf(faultOf(fault));
        if (at < 0) return { piece, what: fault.what[0]!.toLowerCase() + fault.what.slice(1) };
        known.splice(at, 1);
      }
    }
    return null;
  }
  return { newMisfit };
}
