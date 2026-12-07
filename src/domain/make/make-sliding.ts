import type { Board } from '../drawings/cabinet-boards';
import type { PlacedPiece } from '../drawings/room-pieces';
import { isKitchen } from '../furniture/furniture';
import { PANEL } from '../wardrobe/catalog.js';
import { handleFittingSize, handlePlacement } from '../wardrobe/handles';
import { FRAME, profileCuts, slides, slidingPull, slidingDepth, slidingLeaves, slidingOpenShift, slidingSetup, slidingSpan, trackGrooves, type SlidingLeaf } from '../wardrobe/sliding-doors';
import type { Fitting, Groove } from './make-joints';
import type { Vec3 } from './make-measures';

/**
 * Sliding doors in Make (domain/wardrobe/sliding-doors.ts): the grooves routed for their tracks, the gear, dampers,
 * frame profiles and pulls (the handle registry's, sliding-doors.ts slidingPull) they are bought and fitted with, and how their leaves run when the piece is shown open.
 */

/** The boards of one sliding leaf: the leaf board, or the infill panels its frame holds. */
export const leafBoards = (boards: readonly Board[], leaf: SlidingLeaf) => boards.flatMap((b, i) => b.name.startsWith('Sliding door')
  && b.x0 >= leaf.x0 - .3 && b.x1 <= leaf.x1 + .3 && b.y0 >= leaf.y0 - .3 && b.y1 <= leaf.y1 + .3 && Math.abs((b.z0 + b.z1) / 2 - leaf.z) < .5 ? [i] : []);
/**
 * Sliding doors (sliding-doors.ts): each track let into a groove routed under the top and in the base (trackGrooves),
 * flush, pressed and glued in, nothing screwed or drilled; a soft-close damper at each end of every leaf's run; each
 * aluminium leaf's frame as the lengths of profile it is cut from (sized in millimetres, so its price follows its length);
 * a board leaf's flush pull from the handle registry.
 */
export function slidingHardware(piece: PlacedPiece, boards: readonly Board[], grooves: Groove[], fittings: Fitting[]) {
  const { design } = piece;
  if (isKitchen(design) || !slides(design)) return;
  const setup = slidingSetup(design), leaves = slidingLeaves(design), { x0, x1 } = slidingSpan(design), pull = slidingPull(design);
  const z = design.d - slidingDepth(design) / 2, run = Math.round((x1 - x0) * 10);
  const sold = setup.system.lengthsMm.find(l => l >= run) ?? setup.system.lengthsMm.at(-1) ?? run;
  const under = (x: number) => boards.findIndex(b => b.name === 'Top' && b.x0 <= x && b.x1 >= x);
  // The gear carries the leaves: it names their boards with the top and base its tracks are let into.
  const on = new Set<number>(leaves.flatMap(l => leafBoards(boards, l)));
  for (const g of slidingTrackGrooves(piece, boards)) { grooves.push(g); on.add(g.board); }
  fittings.push({ kind: 'slidingTrack', at: [design.w / 2, design.h - PANEL, z], axis: 0, boards: [...on], size: sold + ' mm, ' + setup.system.name.toLowerCase() });
  for (const leaf of leaves) {
    const mine = leafBoards(boards, leaf), top = under((leaf.x0 + leaf.x1) / 2);
    if (setup.softClose) for (const x of [leaf.x0 + 7.5, leaf.x1 - 7.5]) fittings.push({ kind: 'slidingDamper', at: [x, design.h - PANEL, leaf.z], axis: 0, boards: top >= 0 ? [top] : [] });
    // Each length of the frame where it stands, on its centre line: the handle profiles up the leaf's edges, the rails
    // along its top and bottom, a transom at each split.
    const mid = (leaf.x0 + leaf.x1) / 2, rows = [leaf.y0 + FRAME.rail / 2, leaf.y1 - FRAME.rail / 2, ...leaf.panels.slice(1).map(p => p.y0)];
    for (const cut of profileCuts(leaf)) for (let k = 0; k < cut.qty; k++) {
      const upright = cut.name === 'Handle profile', row = cut.name === 'Transom' ? rows[2 + k]! : rows[k]!;
      const at: Vec3 = upright ? [k ? leaf.x1 - FRAME.stile / 2 : leaf.x0 + FRAME.stile / 2, (leaf.y0 + leaf.y1) / 2, leaf.z] : [mid, row, leaf.z];
      fittings.push({ kind: 'slidingProfile', at, axis: upright ? 1 : 0, boards: mine, size: String(Math.round(cut.length * 10)) });
    }
    // A board leaf's pull (sliding-doors.ts slidingPull: flush, from the handle registry), where the 3D view draws it; an
    // aluminium leaf's upright profile is its grip.
    if (leaf.build === 'board' && mine.length) {
      const b = boards[mine[0]!]!, at = handlePlacement({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, door: true, hinge: leaf.grip === 'left' ? 'right' : 'left' }, pull);
      fittings.push({ kind: 'handle', at: [at.x, at.y, b.z1], axis: 2, boards: [mine[0]!], size: handleFittingSize(pull) });
    }
  }
}
/** The grooves routed for a sliding front's tracks (sliding-doors.ts trackGrooves) in the boards they fall in: under the
 * Top and in the Base, across the run, as deep as the gear says. Connectors keep clear of them (make-joints.ts). */
export function slidingTrackGrooves(piece: PlacedPiece, boards: readonly Board[]): Groove[] {
  const { design } = piece;
  if (isKitchen(design)) return [];
  return trackGrooves(design).flatMap(cut => boards.flatMap((b, i): Groove[] => {
    if (b.name !== (cut.at === 'head' ? 'Top' : 'Base')) return [];
    const x0 = Math.max(b.x0, cut.x0), x1 = Math.min(b.x1, cut.x1), z0 = Math.max(b.z0, cut.z0), z1 = Math.min(b.z1, cut.z1);
    if (x1 - x0 < 1e-6 || z1 - z0 < 1e-6) return [];
    const [y0, y1] = cut.at === 'head' ? [b.y0, b.y0 + cut.depth] : [b.y1 - cut.depth, b.y1];
    return [{ board: i, lo: [x0, y0, z0], hi: [x1, y1, z1], kind: 'groove' }];
  }));
}

/** The leaves' boards and how far each runs along its track when the piece is shown open (cm, negative: to the left):
 * each as far as it goes to show what is behind it. */
export function slidingGlides(piece: PlacedPiece, boards: readonly Board[]): [number, number][] {
  const leaves = isKitchen(piece.design) ? [] : slidingLeaves(piece.design), shift = slidingOpenShift(leaves);
  return leaves.flatMap((leaf, k) => shift[k] ? leafBoards(boards, leaf).map((i): [number, number] => [i, shift[k]!]) : []);
}

/** The boards of each sliding leaf (its slab, or the infill panels of its frame), the leaves on the back track first and
 * each track's from the left: the order they are hung in (sliding-film.ts). */
export function leafGroups(boards: readonly Board[]): number[][] {
  const groups = new Map<string, number[]>();
  boards.forEach((b, i) => {
    if (b.stock !== 'door' || !b.name.startsWith('Sliding door')) return;
    const key = Math.round(b.x0 * 10) + ':' + Math.round((b.z0 + b.z1) * 5);
    groups.set(key, [...groups.get(key) ?? [], i]);
  });
  const mid = (g: number[], k: 'x0' | 'z0') => Math.min(...g.map(i => boards[i]![k]));
  return [...groups.values()].sort((a, b) => mid(a, 'z0') - mid(b, 'z0') || mid(a, 'x0') - mid(b, 'x0'));
}
