import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { type KitchenSpan, kitchenSpans } from '../../../furniture/domain/kitchen/kitchen-runs';
import { bowlUnder, cornersIn, hasBowl, type WorktopCutout, worktopCutouts } from '../../../layout/domain/kitchen/worktop-cutouts';
import { hasTrait } from '../../../design/domain/wardrobe/fittings';
import { mm } from '../../../basics/domain/drawings/drawing';

/** The holes for sinks and hobs (kitchen/worktop-cutouts.ts) as the drawings and lists name and word them. */

/** A hole in a worktop, with the mark of the sink or hob it is for. */
export type RunCutout = WorktopCutout & { readonly mark: string };

const appliancesIn = (items: readonly { readonly k: string }[]) => items.filter(item => hasTrait(item.k, 'appliance')).length;
/** How the drawings name an appliance built into a cabinet: the cabinet's mark, and which of its appliances it is. */
export const applianceReference = (p: PlacedPiece, bay: number, index: number) =>
  p.mark + '.' + (appliancesIn(p.design.secs.slice(0, bay).flat()) + appliancesIn(p.design.secs[bay]!.slice(0, index)) + 1);

/** The holes in these worktops with their marks: a sink's or hob's own, one built into a cabinet as the drawings name it. */
export function markedCutouts(studioCtx: StudioContext, tops: readonly KitchenSpan[], pieces: readonly PlacedPiece[]): RunCutout[] {
  return worktopCutouts(studioCtx, tops, pieces.map(p => ({ ...p, state: p.design }))).map(cut => {
    const piece = pieces.find(p => p.id === cut.of.id)!, { item } = cut.of;
    return { ...cut, mark: item ? applianceReference(piece, item.i, item.j) : piece.mark };
  }).sort((a, b) => a.along - b.along);
}

/** A hole in words, as the cutting list, the appliance schedule and the factory's files all write it: its size, where it is
 * and its corners, in millimetres. `from`: where the slab it is cut in starts, for a worktop made of several (cm). */
export function cutoutWords({ mark, length, width, along, across, board, radius, turn, top }: RunCutout, from = 0): string {
  const place = turn ? [`its middle ${mm(along - from)} from the left end`, `${mm(top.depth - across)} from the front edge`, `turned ${Math.round(turn)}°`]
    : [`${mm(board.left - from)} from the left end`, `${mm(board.front)} from the front edge`];
  return [`cut-out ${mark} ${mm(length)} × ${mm(width)}`, ...place, `R${mm(radius)}`].join(', ');
}
/** What every list says after its holes: the maker's sheet decides. */
export const TEMPLATE_DECIDES = "check against the maker's template";

/** What a cabinet's own top board is told where a sink's bowl hangs through it: from where the bowl's middle is on the
 * cabinet, left and back (cm). A top of two rails is open there already. */
export function bowlsThrough(studioCtx: StudioContext, pieces: readonly PlacedPiece[]): readonly { readonly cabinet: PlacedPiece['id']; readonly x: number; readonly z: number; readonly note: string }[] {
  const units = pieces.map(p => ({ ...p, state: p.design })), tops = kitchenSpans(studioCtx, units).filter(s => s.kind === 'worktop');
  return markedCutouts(studioCtx, tops, pieces).filter(cut => hasBowl(cut.of)).flatMap(cut => {
    const under = bowlUnder(studioCtx, tops, units, cut);
    if (!under) return [];
    const { cabinet: { id, state }, bowl } = under, points = cornersIn(cut.of, bowl, under.cabinet), middle = (of: (p: { x: number; z: number }) => number) => points.reduce((sum, p) => sum + of(p), 0) / points.length;
    return [{ cabinet: Number(id), x: middle(p => p.x) + state.w / 2, z: middle(p => p.z) + state.d / 2, note: `cut open for the bowl of ${cut.mark}, or set the cabinet to rails under the worktop` }];
  });
}

/** Every hole of a kitchen's worktops, as the parts its runs share list them (run-parts.ts). */
export const worktopHoles = (studioCtx: StudioContext, pieces: readonly PlacedPiece[]): RunCutout[] =>
  markedCutouts(studioCtx, kitchenSpans(studioCtx, pieces.map(p => ({ ...p, state: p.design }))).filter(s => s.kind === 'worktop'), pieces);
