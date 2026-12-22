import type { StudioContext } from '../catalog/studio-context';
import { type KitchenSpan, kitchenSpans } from '../kitchen/kitchen-runs';
import { type WorktopCutout, worktopCutouts } from '../kitchen/worktop-cutouts';
import { hasTrait } from '../wardrobe/fittings';
import { mm } from './drawing';
import type { PlacedPiece } from './room-pieces';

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

/** Every hole of a kitchen's worktops, as the parts its runs share list them (run-parts.ts). */
export const worktopHoles = (studioCtx: StudioContext, pieces: readonly PlacedPiece[]): RunCutout[] =>
  markedCutouts(studioCtx, kitchenSpans(studioCtx, pieces.map(p => ({ ...p, state: p.design }))).filter(s => s.kind === 'worktop'), pieces);
