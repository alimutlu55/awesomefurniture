/**
 * A drawer box's bottom and what holds it: a 6 mm board in a groove in the front and in both sides, and at the rear as the
 * back takes it, which the runner's mounting says (hardware/runner-geometry.ts). Its own leaf, so the backing's writer
 * (`backing-stock.ts`) reads the thickness without importing the drawer box. Centimetres.
 */
export const BOTTOM_THICKNESS = .6;
/** The bottom is cut this much short of each groove's floor, so it slides in and is centred with an equal gap each end. */
const BOTTOM_PLAY = .1;
/** The groove is cut this wide for the 6 mm bottom, so it slides in without forcing (a 6.5 mm cutter). */
const GROOVE_WIDTH = .65;
/** How deep a box board `wall` thick is cut for the bottom: 8 mm, and never more than half of a thinner one. */
export const grooveDepth = (wall: number): number => Math.min(.8, wall / 2);

/** How the back of a box takes the rear edge of its bottom. */
export type BottomSeatKey = 'grooved' | 'rebated';
export interface BottomSeat {
  /** The back's lower edge over the sides', for a bottom whose underside is `bottomUp` over it. */
  lowerEdge(bottomUp: number): number;
  /** How it is cut into the back: this much deeper than the bottom reaches into it, and this high. */
  readonly cut: { readonly kind: 'groove' | 'rebate'; readonly play: number; readonly height: number };
  /** The screws that hold it there, up through it into the back, where the cut alone does not. */
  readonly screws?: BottomScrews;
}
/** Screws up through a bottom into the back over it: their size, the hole through the bottom and the pilot hole in the back
 * (millimetres), and where they go between the sides of a box, from `x0` to `x1`. What the bench is told of them. */
export interface BottomScrews {
  readonly size: string;
  readonly throughMm: number;
  readonly pilot: { readonly dMm: number; readonly depthMm: number };
  places(x0: number, x1: number): readonly number[];
  readonly words: { readonly summary: string; readonly bench: string; readonly caption: string };
}
/** How far a bottom held so reaches into a back `wall` thick. */
export const reachInto = ({ cut }: BottomSeat, wall: number): number => grooveDepth(wall) - cut.play;

/** The cut the bottom slides into. */
export const GROOVE: BottomSeat['cut'] = { kind: 'groove', play: BOTTOM_PLAY, height: GROOVE_WIDTH };

/** Clear of the runners, which pass within 75 mm of each side under the bottom, and no further apart than this. */
const SCREW_FROM_SIDE = 8, SCREWS_APART = 15;
const REBATE_SCREW = '3 × 16';
/** The bottom's screws in a rebated back. Their size, holes and spacing are common practice for a 6 mm bottom, from no sheet:
 * to confirm with a workshop, above all in a 12 mm back, where they stand 3 mm from its front face. */
const REBATE_SCREWS: BottomScrews = {
  size: REBATE_SCREW, throughMm: 3, pilot: { dMm: 2, depthMm: 10 },
  places(x0, x1) {
    const from = x0 + SCREW_FROM_SIDE, room = x1 - SCREW_FROM_SIDE - from;
    if (room < SCREW_FROM_SIDE / 2) return [(x0 + x1) / 2];
    const gaps = Math.ceil(room / SCREWS_APART - 1e-9);
    return Array.from({ length: gaps + 1 }, (_, k) => from + room * k / gaps);
  },
  words: {
    summary: 'Screw the bottom up into the back from below.',
    bench: `Then push the bottom against the shoulder of the back's rebate and screw it up into the back from below with ${REBATE_SCREW} mm countersunk screws, their heads flush: the runners pass under them.`,
    caption: 'Bottom screwed up into the back, heads flush.',
  },
};

export const BOTTOM_SEATS: Readonly<Record<BottomSeatKey, BottomSeat>> = {
  /** In a groove like the front's, the back as low as the sides. */
  grooved: { lowerEdge: () => 0, cut: GROOVE },
  /** In a rebate along the back's lower edge, which stops at the bottom's underside: under it a runner passes. The bottom
   * goes right to the rebate's shoulder and is screwed up into the back, so all four of its edges are held. A groove would
   * leave no lip under it there, and a back standing on the bottom would leave 2 mm of wood under the runner's hook. */
  rebated: { lowerEdge: bottomUp => bottomUp, cut: { kind: 'rebate', play: 0, height: BOTTOM_THICKNESS }, screws: REBATE_SCREWS },
};
