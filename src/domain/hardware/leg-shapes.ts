/**
 * What a furniture leg looks like: the legs a person sees under a sideboard, a chest or a bench, screwed to a plate under the
 * base board, or welded into a frame the whole piece stands on. One place for its lines, read by the 3D view and Make, the
 * front and side drawings, and the small pictures it is chosen from, so none of them can differ. Millimetres; `up` is from
 * the floor, `half` is half its width there.
 */
export type LegFormKey = 'tapered' | 'turned' | 'square' | 'slim' | 'frame';
export interface LegPoint { readonly up: number; readonly half: number }

export interface LegForm {
  readonly key: LegFormKey;
  /** What it is made of: wood is stained or painted in a leg finish, metal takes the piece's handle metal. */
  readonly material: 'wood' | 'metal';
  /** Its section: round as turned on a lathe, or square with its corners eased by `easeMm`. */
  readonly section: 'round' | 'square';
  readonly easeMm: number;
  /** The steel plate it is screwed on by: how wide (square, or a disc under a round metal leg), and how thick. */
  readonly plateMm: number;
  readonly plateThickMm: number;
  /** How far its foot stands out past its top, toward the outside of the piece both ways: for each millimetre of its height (it
   * leans), and by itself (its taper is on its inner faces). */
  readonly splay: number;
  readonly outMm: number;
  /** A frame under the whole piece: the tube it is welded from. Absent: four legs, one near each corner. */
  readonly tubeMm?: number;
  /** The longest stretch of the piece between two of its legs before another stands between them (`leg-places.ts`). */
  readonly stretchMm: number;
  /** The nylon or felt glide it stands on: how tall, and half its width. */
  readonly glide: { readonly tallMm: number; readonly half: number };
  /** Its lines from the top of its glide to the underside of its plate, `heightMm` from the floor. */
  outline(heightMm: number): readonly LegPoint[];
}

/** A round part of a turned leg between two heights, bulging by `out` at its fullest: a bead. */
const bead = (from: number, to: number, neck: number, out: number, steps = 10): LegPoint[] => Array.from({ length: steps + 1 }, (_, k) => {
  const a = Math.PI * k / steps;
  return { up: from + (to - from) * (1 - Math.cos(a)) / 2, half: neck + out * Math.sin(a) };
});
/** A smooth line between two points, level at both ends. */
const flowing = (a: LegPoint, b: LegPoint, steps = 14): LegPoint[] => Array.from({ length: steps + 1 }, (_, k) => {
  const t = k / steps, s = t * t * (3 - 2 * t);
  return { up: a.up + (b.up - a.up) * t, half: a.half + (b.half - a.half) * s };
});

/** An 18 mm base board is carried at least every 80 cm; one on a steel frame's rails every 100 cm (two rails of
 * 20 × 2 mm square tube 100 cm long sag about 2 mm under 50 kg spread over them). IKEA stands a plain leg under the middle of a 120 cm BESTÅ and two under 180 cm, one
 * every 60 cm. Both to confirm with a workshop. */
const BASE_STRETCH = 800, FRAME_STRETCH = 1000;
/** The glides under our legs are 3 mm thick, a little narrower than the foot. */
const GLIDE = 3;

const TAPERED: LegForm = {
  // Turned from solid wood, Ø 46 mm at the plate to Ø 24 at the floor, leaning 11° out to the corner (common for the bought
  // ones: 8 to 12°; to confirm with a workshop).
  key: 'tapered', material: 'wood', section: 'round', easeMm: 0, plateMm: 70, plateThickMm: 2.5, splay: .14, outMm: 0, stretchMm: BASE_STRETCH, glide: { tallMm: GLIDE, half: 10 },
  outline: h => [{ up: GLIDE, half: 11 }, { up: GLIDE + 1, half: 12 }, { up: h - 1, half: 23 }, { up: h, half: 22 }],
};

const TURNED: LegForm = {
  // A classic turned leg: a collar under the plate, a bead between two crisp rings, a swelling like a vase, a slim ankle, a ring
  // and a round toe. The rings keep their size, the swelling takes the leg's height.
  key: 'turned', material: 'wood', section: 'round', easeMm: 0, plateMm: 70, plateThickMm: 2.5, splay: 0, outMm: 0, stretchMm: BASE_STRETCH, glide: { tallMm: GLIDE, half: 11 },
  outline: h => {
    const collar = h - 9, topBead = collar - 2.5, beadFoot = topBead - 11, vase = beadFoot - 3, toe = Math.max(17, h * .15), ring = toe + 7, ankle = ring + 1.5, belly = ankle + (vase - ankle) * .64;
    return [...bead(GLIDE, toe, 13, 3.5), { up: toe, half: 12 }, ...bead(toe + 1, ring, 12.5, 4), { up: ring, half: 11.5 }, { up: ankle, half: 11.5 },
      ...flowing({ up: ankle, half: 11.5 }, { up: belly, half: 25 }), ...flowing({ up: belly, half: 25 }, { up: vase, half: 15 }), { up: vase, half: 18 }, { up: beadFoot, half: 18 },
      ...bead(beadFoot, topBead, 19, 7), { up: topBead, half: 20 }, { up: collar, half: 20 }, { up: collar, half: 25 }, { up: collar + 1, half: 26 }, { up: h - 1, half: 26 }, { up: h, half: 25 }];
  },
};

const SQUARE: LegForm = {
  // Square solid wood, 46 mm at the plate to 30 at the floor. Its two outer faces stand upright and the taper is on the inner
  // ones, as a cabinet maker cuts it: the foot stands out by half the taper.
  key: 'square', material: 'wood', section: 'square', easeMm: 2, plateMm: 70, plateThickMm: 2.5, splay: 0, outMm: 8, stretchMm: BASE_STRETCH, glide: { tallMm: GLIDE, half: 13 },
  outline: h => [{ up: GLIDE, half: 14 }, { up: GLIDE + 1, half: 15 }, { up: h, half: 23 }],
};

const SLIM: LegForm = {
  // A round steel leg: Ø 16 mm bar on a round plate, a collar where it is welded, a black glide at the floor.
  key: 'slim', material: 'metal', section: 'round', easeMm: 0, plateMm: 64, plateThickMm: 4, splay: .06, outMm: 0, stretchMm: BASE_STRETCH, glide: { tallMm: 7, half: 10 },
  outline: h => [{ up: 7, half: 8 }, { up: h - 6, half: 8 }, { up: h - 5, half: 11 }, { up: h, half: 13 }],
};

const FRAME: LegForm = {
  // Welded from 20 × 20 mm steel tube, painted or plated: a rail round under the base, a leg at each corner on a glide.
  key: 'frame', material: 'metal', section: 'square', easeMm: 1.5, plateMm: 20, plateThickMm: 0, splay: 0, outMm: 0, tubeMm: 20, stretchMm: FRAME_STRETCH, glide: { tallMm: GLIDE, half: 8 },
  outline: h => [{ up: GLIDE, half: 10 }, { up: h, half: 10 }],
};

export const LEG_FORMS: Readonly<Record<LegFormKey, LegForm>> = Object.freeze({ tapered: TAPERED, turned: TURNED, square: SQUARE, slim: SLIM, frame: FRAME });

/** How far a leg's foot stands out past its top, both ways, millimetres. */
export const footOut = (form: LegForm, heightMm: number): number => form.splay * heightMm + form.outMm;

/** One part of a leg seen square on, centimetres: `x` from the middle of its top (or of its frame), `y` up from the floor. */
export type LegShape = readonly { readonly x: number; readonly y: number }[];
const rect = (x0: number, x1: number, y0: number, y1: number): LegShape => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

/** How far a leg's middle stands out at a height, millimetres, its foot out by `out`. */
const leanAt = (form: LegForm, tall: number, up: number) => footOut(form, tall) * (1 - up / tall);

/** A leg seen from one side, its foot standing out by `toward` (-1 to the left, 0 straight down, 1 to the right): its plate,
 * the leg and its glide. */
export function legSilhouette(form: LegForm, heightMm: number, toward: number): LegShape[] {
  const tall = heightMm - form.plateThickMm, line = form.outline(tall), half = form.plateMm / 20, foot = footOut(form, tall) * toward / 10, g = form.glide;
  const at = (p: LegPoint, side: number) => ({ x: (side * p.half + leanAt(form, tall, p.up) * toward) / 10, y: p.up / 10 });
  return [...(form.plateThickMm ? [rect(-half, half, tall / 10, heightMm / 10)] : []),
    [...line.map(p => at(p, 1)), ...[...line].reverse().map(p => at(p, -1))], rect(foot - g.half / 10, foot + g.half / 10, 0, g.tallMm / 10)];
}
/** A frame seen from the front (`wide`) or the side: its two legs, the rail over them and the glides, from its middle, and its
 * legs `between` them behind. */
export function frameSilhouette(form: LegForm, heightMm: number, wide: number, between: readonly number[] = []): LegShape[] {
  const t = (form.tubeMm ?? 0) / 10, x = wide / 2, h = heightMm / 10, low = form.glide.tallMm / 10, g = form.glide.half / 10;
  return [[{ x: -x, y: low }, { x: t - x, y: low }, { x: t - x, y: h - t }, { x: x - t, y: h - t }, { x: x - t, y: low }, { x, y: low }, { x, y: h }, { x: -x, y: h }],
    ...between.map(at => rect(at - t / 2, at + t / 2, low, h - t)), ...[-1, 1].map(side => side * (x - t / 2)).concat(between).map(at => rect(at - g, at + g, 0, low))];
}
