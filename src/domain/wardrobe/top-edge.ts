import type { EdgeCuts } from '../construction/top-edge-methods';

/**
 * A top's shaped edge as the board carries it (`Board.profile`): the section of each edge its method shapes, read by the
 * 3D view, Make and the drawings, so none works it out again. Centimetres.
 */

/** A point of an edge's section: how far in from the edge's face, and how far up from the board's underside. */
export interface EdgePoint { readonly in: number; readonly up: number }
/** The section of one edge, from the underside round to the upper face. */
export type EdgeSection = readonly EdgePoint[];
export interface BoardProfile {
  /** The edge method's key and its name as Make and the cutting list say it. */
  readonly key: string;
  readonly label: string;
  /** The edges it runs along: the front one, and the ends that stand out. Absent: that edge stays square. */
  readonly front?: EdgeSection | undefined;
  readonly left?: EdgeSection | undefined;
  readonly right?: EdgeSection | undefined;
}
export const PROFILE_EDGES = ['front', 'left', 'right'] as const;
export type ProfileEdge = typeof PROFILE_EDGES[number];

/** The straight pieces a milled quarter circle is drawn with. */
const ARC_STEPS = 6;

/** The section of an edge cut so, on a board `thickness` mm thick. */
export function edgeSection(cuts: EdgeCuts, thickness: number): EdgeSection {
  const { lower, upper } = cuts, cm = (inward: number, up: number): EdgePoint => ({ in: inward / 10, up: up / 10 });
  // Along a quarter circle a corner is cut from one end of its cut to the other, else straight between them.
  const corner = (at: (t: number) => EdgePoint) => cuts.round ? Array.from({ length: ARC_STEPS + 1 }, (_, k) => at(k / ARC_STEPS)) : [at(0), at(1)];
  const arc = (t: number) => cuts.round ? { from: 1 - Math.sin(t * Math.PI / 2), to: 1 - Math.cos(t * Math.PI / 2) } : { from: 1 - t, to: t };
  return [
    ...(lower ? corner(t => cm(lower.in * arc(t).from, lower.up * arc(t).to)) : [cm(0, 0)]),
    ...(upper ? corner(t => cm(upper.in * arc(t).to, thickness - upper.up * arc(t).from)) : [cm(0, thickness)]),
  ];
}

/** How far an edge's section stands in from its face at a height `up` its board, cm. */
export function insetAt(section: EdgeSection | undefined, up: number): number {
  if (!section) return 0;
  const k = section.findIndex(p => p.up >= up - 1e-9);
  if (k <= 0) return section[k < 0 ? section.length - 1 : 0]!.in;
  const a = section[k - 1]!, b = section[k]!;
  return b.up - a.up < 1e-9 ? b.in : a.in + (b.in - a.in) * (up - a.up) / (b.up - a.up);
}

/** The heights at which any of a profile's edges turns, from the underside up, cm: between them the board's outline moves
 * in or out evenly. */
export function profileLevels(profile: BoardProfile, thickness: number): number[] {
  const ups = PROFILE_EDGES.flatMap(edge => profile[edge]?.map(p => p.up) ?? []);
  return [0, thickness, ...ups].sort((a, b) => a - b).filter((up, k, all) => !k || up - all[k - 1]! > 1e-6);
}
