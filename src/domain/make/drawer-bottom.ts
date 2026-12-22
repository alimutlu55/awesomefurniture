/**
 * A drawer box's bottom and what holds it: a 6 mm board in a groove in the front and in both sides, and at the rear as the
 * back takes it, which the runner's mounting says (hardware/runner-geometry.ts). Its own leaf, so the backing's writer
 * (`backing-stock.ts`) reads the thickness without importing the drawer box. Centimetres.
 */
export const BOTTOM_THICKNESS = .6;
/** The bottom is cut this much short of each groove's floor, so it slides in and is centred with an equal gap each end. */
export const BOTTOM_PLAY = .1;
/** The groove is cut this wide for the 6 mm bottom, so it slides in without forcing (a 6.5 mm cutter). */
export const GROOVE_WIDTH = .65;
/** How deep a box board `wall` thick is cut for the bottom: 8 mm, and never more than half of a thinner one. */
export const grooveDepth = (wall: number): number => Math.min(.8, wall / 2);

/** How the back of a box takes the rear edge of its bottom. */
export type BottomSeatKey = 'grooved';
export interface BottomSeat {
  /** The back's lower edge over the sides', for a bottom whose underside is `bottomUp` over it. */
  lowerEdge(bottomUp: number): number;
  /** How it is cut into the back: this much deeper than the bottom reaches into it, and this high. */
  readonly cut: { readonly kind: 'groove'; readonly play: number; readonly height: number };
}
/** How far a bottom held so reaches into a back `wall` thick. */
export const reachInto = ({ cut }: BottomSeat, wall: number): number => grooveDepth(wall) - cut.play;

/** The cut the bottom slides into. */
export const GROOVE: BottomSeat['cut'] = { kind: 'groove', play: BOTTOM_PLAY, height: GROOVE_WIDTH };

export const BOTTOM_SEATS: Readonly<Record<BottomSeatKey, BottomSeat>> = {
  /** In a groove like the front's, the back as low as the sides. */
  grooved: { lowerEdge: () => 0, cut: GROOVE },
};
