import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import type { Fitting, Groove } from '../../furniture/domain/boards/joinery';
import type { Vec3 } from '../../basics/domain/geometry/vec3';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import { takesSlidingDoors } from '../../design/domain/furniture/furniture-traits';
import { topThickness } from '../../furniture/domain/wardrobe/top-values';
import { handleFittingSize, handlePlacement } from '../../catalogue/domain/wardrobe/handles';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { doorHandleHeight } from '../../furniture/domain/wardrobe/front-values';
import { SLIDING_LIMITS, profileCuts, slides, slidingPull, slidingDepth, slidingLeaves, slidingOpenShift, slidingSetup, slidingSpan, trackGrooves, type SlidingLeaf } from '../../furniture/domain/wardrobe/sliding-doors';
import { frontGrips } from '../../furniture/domain/wardrobe/made-fronts';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/**
 * Sliding doors in Make (furniture/domain/wardrobe/sliding-doors.ts): the grooves routed for their tracks, the gear, dampers,
 * frame profiles and pulls (the handle registry's, sliding-doors.ts slidingPull) they are bought and fitted with, and how their leaves run when the piece is shown open.
 */

/** Whether a board is a sliding leaf, or a panel in one's frame. */
export const isSlidingLeaf = (b: Pick<Board, 'name'> | undefined): boolean => !!b?.name.startsWith('Sliding door');
/** The boards of one sliding leaf: the leaf board, or the infill panels its frame holds. */
export const leafBoards = (boards: readonly Board[], leaf: SlidingLeaf) => boards.flatMap((b, i) => isSlidingLeaf(b)
  && b.x0 >= leaf.x0 - .3 && b.x1 <= leaf.x1 + .3 && b.y0 >= leaf.y0 - .3 && b.y1 <= leaf.y1 + .3 && Math.abs((b.z0 + b.z1) / 2 - leaf.z) < .5 ? [i] : []);
/**
 * Sliding doors (sliding-doors.ts): each track let into a groove routed under the top and in the base (trackGrooves),
 * flush, pressed and glued in, nothing screwed or drilled; a soft-close damper at each end of every leaf's run; each
 * aluminium leaf's frame as the lengths of profile it is cut from (sized in millimetres, so its price follows its length);
 * a board leaf's flush pull from the handle registry.
 */
export function slidingTravelLimits(leaves: readonly SlidingLeaf[], i: number, x0: number, x1: number): readonly [number, number] {
  const leaf = leaves[i]!, earlier = leaves.slice(0, i).reverse().find(other => other.track === leaf.track);
  const later = leaves.slice(i + 1).find(other => other.track === leaf.track);
  const left = earlier ? earlier.x1 + SLIDING_LIMITS.side : x0;
  const right = later ? later.x0 - SLIDING_LIMITS.side : x1;
  return [Math.min(0, left - leaf.x0), Math.max(0, right - leaf.x1)];
}

export function slidingHardware(studioCtx: StudioContext, piece: PlacedPiece, boards: readonly Board[], grooves: Groove[], fittings: Fitting[]) {
  const { design } = piece;
  if (!slides(design)) return;
  const setup = slidingSetup(studioCtx, design), leaves = slidingLeaves(studioCtx, design), { x0, x1 } = slidingSpan(studioCtx, design), pull = slidingPull(studioCtx, design);
  const z = design.d - slidingDepth(studioCtx, design) / 2, run = Math.round((x1 - x0) * 10);
  const sold = setup.system.lengthsMm.find(l => l >= run) ?? setup.system.lengthsMm.at(-1) ?? run;
  const under = (x: number) => boards.findIndex(b => b.name === 'Top' && b.x0 <= x && b.x1 >= x);
  // The gear carries the leaves: it names their boards with the top and base its tracks are let into.
  const on = new Set<number>(leaves.flatMap(l => leafBoards(boards, l)));
  for (const g of slidingTrackGrooves(studioCtx, piece, boards)) { grooves.push(g); on.add(g.board); }
  fittings.push({ kind: 'slidingTrack', at: [design.w / 2, design.h - topThickness(studioCtx, design), z], axis: 0, boards: [...on], size: sold + ' mm, ' + setup.system.name.toLowerCase() });
  for (const leaf of leaves) {
    const mine = leafBoards(boards, leaf);
    if (setup.softClose) {
      const [left, right] = slidingTravelLimits(leaves, leaf.index, x0, x1);
      for (const x of [leaf.x0 + 7.5 + left, leaf.x1 - 7.5 + right]) {
        const top = under(x);
        fittings.push({ kind: 'slidingDamper', at: [x, design.h - topThickness(studioCtx, design), leaf.z], axis: 0, boards: top >= 0 ? [top] : [], slidingLeaf: leaf.index });
      }
    }
    for (const cut of profileCuts(leaf)) for (let k = 0; k < cut.qty; k++) {
      const upright = cut.name === 'Handle profile', at: Vec3 = upright ? [k ? leaf.x1 : leaf.x0, (leaf.y0 + leaf.y1) / 2, leaf.z] : [(leaf.x0 + leaf.x1) / 2, k ? leaf.y1 : leaf.y0, leaf.z];
      fittings.push({ kind: 'slidingProfile', at, axis: upright ? 1 : 0, boards: mine, size: String(Math.round(cut.length * 10)) });
    }
    // A board leaf's pull (sliding-doors.ts slidingPull: flush, from the handle registry), where the 3D view draws it, unless
    // its made style is its own grip (made-fronts.ts); an aluminium leaf's upright profile is its grip.
    if (leaf.build === 'board' && mine.length && !frontGrips(studioCtx, design, { x0: leaf.x0, x1: leaf.x1, y0: leaf.y0, y1: leaf.y1, decorId: leaf.decorId })) {
      const b = boards[mine[0]!]!, at = handlePlacement({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, door: true, hinge: leaf.grip === 'left' ? 'right' : 'left' }, pull, doorHandleHeight(design));
      fittings.push({ kind: 'handle', at: [at.x, at.y, b.z1], axis: 2, boards: [mine[0]!], size: handleFittingSize(pull), item: pull.kind.key,
        ...(pull.finish !== resolveMaterials(design).handleFinish ? { handleFinish: pull.finish } : {}) });
    }
  }
}
/** The grooves routed for a sliding front's tracks (sliding-doors.ts trackGrooves) in the boards they fall in: under the
 * Top and in the Base, across the run, as deep as the gear says. Connectors keep clear of them (make-joints.ts). */
export function slidingTrackGrooves(studioCtx: StudioContext, piece: PlacedPiece, boards: readonly Board[]): Groove[] {
  const { design } = piece;
  if (!takesSlidingDoors(design)) return [];
  return trackGrooves(studioCtx, design).flatMap(cut => boards.flatMap((b, i): Groove[] => {
    if (b.name !== (cut.at === 'head' ? 'Top' : 'Base')) return [];
    const x0 = Math.max(b.x0, cut.x0), x1 = Math.min(b.x1, cut.x1), z0 = Math.max(b.z0, cut.z0), z1 = Math.min(b.z1, cut.z1);
    if (x1 - x0 < 1e-6 || z1 - z0 < 1e-6) return [];
    const [y0, y1] = cut.at === 'head' ? [b.y0, b.y0 + cut.depth] : [b.y1 - cut.depth, b.y1];
    return [{ board: i, lo: [x0, y0, z0], hi: [x1, y1, z1], kind: 'track' }];
  }));
}

/** The leaves' boards and how far each runs along its track when the piece is shown open (cm, negative: to the left):
 * each as far as it goes to show what is behind it. */
export function slidingGlides(studioCtx: StudioContext, piece: PlacedPiece, boards: readonly Board[]): [number[], number][] {
  const leaves = takesSlidingDoors(piece.design) ? slidingLeaves(studioCtx, piece.design) : [], shift = slidingOpenShift(leaves);
  return leaves.flatMap((leaf, k) => shift[k] ? [[leafBoards(boards, leaf), shift[k]!]] : []);
}
