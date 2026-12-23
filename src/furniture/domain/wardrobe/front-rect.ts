import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { plinthOf } from './carcass';
import type { DoorArea } from './door-leaf';
import type { DoorFit } from './door-fit';

/**
 * One geometry for every front (C2): where a front stands from the boards and fronts round its opening, by the piece's
 * overlay and reveal (door-fit.ts doorFit: its fronts' overlay, its kind's share of the reveal at the ends and how its
 * fronts stand). A wardrobe's doors (cabinetOpenings) and a kitchen unit's fronts (kitchen/owned-fronts.ts) both read it.
 *
 * Each edge of an opening is one of: the piece's `outer` side, base or top (its outer `face`: the right side's is the
 * piece's width unless given, the top's open unless given); a `board` it meets, centred `board` cm from the left face or the floor, `thickness` thick
 * (a partition, a fixed shelf or a divider); a board the front runs `over`, from the opening's clear edge `over` by `by`
 * (a kitchen unit's: the whole side panel at its edge, half a partition, the bottom and top boards); or a `seam` with the
 * front beside it, at `seam`. Centimetres from the piece's left outer face and the floor.
 *
 * - a top the front ends under (`beneath`, its underside): one that stands out past the fronts (top-reach.ts).
 *
 * - `frontRect`: the line each edge of the front runs to. An overlay front covers what its overlay says of an outer board
 *   and meets its neighbour on a board's centre line; an inset one stops at the board's face. An outer top with no face is
 *   open (Infinity): the front follows the piece's top (doorTop).
 * - `leafRect`: the leaf hung there, its reveal taken off each edge: half a reveal at a seam or an overlay board, a whole
 *   one from an inset board, and the kind's share at the base and the top (DoorFit.ends).
 */
export type FrontEdge = { readonly outer: true; readonly face?: number | undefined } | { readonly board: number; readonly thickness: number }
  | { readonly over: number; readonly by: number } | { readonly seam: number } | { readonly beneath: number };
export interface FrontEdges { readonly left: FrontEdge; readonly right: FrontEdge; readonly bottom: FrontEdge; readonly top: FrontEdge }
type Side = keyof FrontEdges;
type Design = Pick<EditorDesign, 'w'> & Parameters<typeof plinthOf>[0];

const toward = (side: Side) => side === 'left' || side === 'bottom' ? 1 : -1;

/** Where an outer edge's front runs to, and its leaf, `extra` further in (each one sum, as the openings were laid out). */
function outerLine(design: Design, fit: DoorFit, side: Side, face: number | undefined, extra: number): number {
  if (side === 'left') return extra ? fit.showing + extra : fit.showing;
  if (side === 'right') return (face ?? design.w) - (extra ? fit.showing + extra : fit.showing);
  if (side === 'bottom') return extra ? plinthOf(design) + fit.showing + extra : plinthOf(design) + fit.showing;
  return face === undefined ? Infinity : face - (extra ? fit.showing + extra : fit.showing);
}

/** The line an edge runs to, `extra` (a reveal share) further into the opening. */
function line(design: Design, fit: DoorFit, side: Side, edge: FrontEdge, extra: number): number {
  const dir = toward(side);
  if ('seam' in edge) return extra ? edge.seam + dir * extra : edge.seam;
  if ('beneath' in edge) return extra ? edge.beneath + dir * extra : edge.beneath;
  if ('over' in edge) return extra ? edge.over - dir * edge.by + dir * extra : edge.over - dir * edge.by;
  if ('board' in edge) {
    const off = fit.inset ? edge.thickness / 2 + extra : extra;
    return off ? edge.board + dir * off : edge.board;
  }
  return outerLine(design, fit, side, edge.face, extra);
}

/** How far a leaf stands inside the line its edge runs to: its share of the reveal there. */
function reveal(fit: DoorFit, side: Side, edge: FrontEdge): number {
  if ('seam' in edge || 'over' in edge) return fit.reveal / 2;
  if ('board' in edge) return fit.inset ? fit.reveal : fit.reveal / 2;
  if (side === 'left' || side === 'right') return fit.inset ? fit.reveal : fit.reveal / 2;
  return fit.inset ? fit.reveal : fit.ends;
}

const rect = (design: Design, fit: DoorFit, edges: FrontEdges, leaf: boolean): DoorArea => {
  const at = (side: Side) => line(design, fit, side, edges[side], leaf ? reveal(fit, side, edges[side]) : 0);
  return { x0: at('left'), x1: at('right'), y0: at('bottom'), y1: at('top') };
};

/** The rectangle a front covers over its opening, before its reveal. */
export const frontRect = (design: Design, fit: DoorFit, edges: FrontEdges): DoorArea => rect(design, fit, edges, false);

/** The leaf hung over its opening: the front's rectangle with its reveal taken off each edge. */
export const leafRect = (design: Design, fit: DoorFit, edges: FrontEdges): DoorArea => rect(design, fit, edges, true);
