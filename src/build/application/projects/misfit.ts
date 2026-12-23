import { designKey } from '../../../design/domain/design-settings';
import { derivingOnce } from '../../../kit/domain/drawings/derive-once';
import type { RoomUnder } from '../../../layout/application/projects/room-under';
import { letInBodies } from '../../../layout/domain/kitchen/let-in-bodies';
import { worktopsOf } from '../../../layout/domain/kitchen/on-worktop';
import { placedOnce } from '../../../layout/domain/room-pieces';
import type { RoomAt } from '../../../layout/domain/kitchen/worktop-places';
import { fitDefects } from '../../domain/fit/fit-proof';
import { type Fault, newFault } from '../../domain/fit/new-fault';
import { roomUnder as roomUnderPieces } from '../../domain/fit/room-under';
import { cornerCabinetWidths } from '../../../furniture/domain/kitchen/corner-widths';
import { openFloorRefusal, openFloorsProblem } from '../../../furniture/domain/wardrobe/open-floor-rules';
import { legsLost } from '../../../furniture/domain/stand-choice';
import { topOverFrontsProblem } from '../../../furniture/domain/wardrobe/top-over-fronts';
import { makePlacedPiece, type MakePiece } from '../../domain/make-parts';
import { stripDefects } from '../../domain/strip-verify';
import { drawingInputOf } from '../../../layout/application/scene-input';
import type { EditorCabinet, EditorScene } from '../../../editing/application/projects/editor-scene';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

/**
 * The editor's gate on what fits: whether an edit leaves a piece that cannot stand shut, open or shut again, from the same
 * proof every build is held to (build/domain/fit/fit-proof.ts). An edit that does is not kept (after-edit.ts), and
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

/** A new fit fault found in an edit, and what can be let into a worktop without one, under the studio's items. */
export function createMisfit({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createMisfit');

  /** What a piece's neighbours leave of its front at a corner: moving one of them changes what it can open. */
  const frontKey = (c: EditorCabinet, scene: EditorScene) => JSON.stringify(cornerCabinetWidths(studioCtx, c, scene.wardrobes));

  /** What hangs in each piece from the worktop over it: a sink moved along changes the cabinet it is over. */
  const lettingIn = ({ wardrobes }: EditorScene) => derivingOnce(() => letInBodies(studioCtx, worktopsOf(studioCtx, wardrobes), wardrobes));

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

  /** The first fault `after` has that `before` had not, in a piece that was added or changed, whose front another now
   * covers differently at a corner, or in which another now hangs differently; null when all is well. With no `before`, any fault at all (a design being opened). */
  function newMisfit(before: EditorScene | null, after: EditorScene): Misfit | null {
    const old = new Map(before?.wardrobes.map(c => [c.id, c]) ?? []);
    const hung = before && lettingIn(before), hangs = lettingIn(after), sameInside = (c: EditorCabinet) => JSON.stringify(hung?.get(c.id)) === JSON.stringify(hangs.get(c.id));
    const changed = after.wardrobes.filter(c => { const was = old.get(c.id); return !was || designKey(was.state) !== designKey(c.state) || frontKey(was, before!) !== frontKey(c, after) || !sameInside(c); });
    if (!changed.length) return null;
    for (const piece of changed) { const what = builtFault(piece); if (what && !builtFault(old.get(piece.id))) return { piece, what }; }
    const now = faults(after, new Set(changed.map(c => c.id))), wrong = changed.filter(c => now.get(c.id)?.length);
    if (!wrong.length) return null;
    const then = before ? faults(before, new Set(wrong.filter(c => old.has(c.id)).map(c => c.id))) : new Map<number, Fault[]>();
    for (const piece of wrong) {
      const fault = newFault(then.get(piece.id) ?? [], now.get(piece.id)!);
      if (fault) return { piece, what: fault.what[0]!.toLowerCase() + fault.what.slice(1) };
    }
    return null;
  }
  /** Asked of a sink's or hob's place before it is put there; the scene is made when the first place is asked. */
  const roomUnder: RoomUnder = scene => {
    let room: RoomAt | undefined;
    return fixture => (room ??= roomUnderPieces(studioCtx, placedOnce(studioCtx, drawingInputOf(scene))))(fixture);
  };
  return { newMisfit, roomUnder };
}
