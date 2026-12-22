import type { StudioContext } from '../catalog/studio-context';
import type { Board } from '../drawings/cabinet-boards';
import { FURNITURE_LEG_ENTRY, legForm } from '../hardware/furniture-legs-hardware';
import { DEFAULT_LEG_FINISH, type LegFinishKey } from '../hardware/leg-finishes';
import { footOut, LEG_FORMS, type LegFormKey } from '../hardware/leg-shapes';
import { LEG_ENTRY } from '../hardware/legs-brackets-hardware';
import { pieceVariant } from '../hardware/piece-variants';
import type { EditorDesign } from '../wardrobe/editor-design';
import { plinthOf } from '../wardrobe/plinth-values';
import { trackGrooves } from '../wardrobe/sliding-doors';

/**
 * Where a piece's furniture legs stand: the one rule the 3D view, Make, the drawings, the lists and the load checks read.
 *
 * A leg stands near each corner of the piece, its plate wholly under the base board, clear of the joints at the board's ends
 * and back from the front edge for toes; however it leans, its foot stays inside the carcass. A frame runs under the
 * outline of the whole piece with a leg at each corner. Where the base is longer than its board carries between two of
 * them (`LegForm.stretchMm`), the plain adjustable leg helps in between, set back out of sight and under an upright where there
 * is one near enough. A base split to fit the stock sheet stands on one at each side of the split.
 *
 * Centimetres in the piece's frame: x from its left face, z from its back.
 */

/** A leg, or the frame, as it stands: `form` its shape, `lean` the way its foot stands out (−1, 0 or 1 across and in depth),
 * `frame` how wide and deep a frame is over all, `screws` where its screws go from its own middle. */
export interface PlacedLeg {
  readonly form: LegFormKey;
  readonly heightMm: number;
  readonly lean: readonly [number, number];
  readonly finish?: LegFinishKey;
  readonly frame?: { readonly w: number; readonly d: number };
  readonly screws: readonly (readonly [number, number])[];
}
export interface LegPlace { readonly x: number; readonly z: number; readonly base: number }
export interface LegPlaces {
  readonly legs: readonly (LegPlace & { readonly leg: PlacedLeg })[];
  /** Where a plain adjustable leg helps, out of sight. */
  readonly helpers: readonly LegPlace[];
}

/** A leg's middle in from the piece's sides, back and front: its plate's screws pass the 50 mm screws of the joints at the
 * base's ends. In a shallow piece the front and rear legs move apart, as far as their plates stay under the base. */
const INSET = 8, LEAST_INSET = 4.5, PLATES_APART = 1;
/** A frame stands this far inside the outline, so it is seen in shadow under the edge. */
const FRAME_INSET = 1;
/** A frame is screwed on through a tab at each corner and at most this far apart along its long rails. */
const TAB_SPACING = 40, TAB_IN = 1.5;
/** The helpers stand in one row behind the middle, where the piece hides them from someone standing in front of it; under a deep piece, in two. Shares of the depth from the back. */
const ONE_ROW = [.4], TWO_ROWS = [.25, .65], DEEP = 50;

const round = (v: number) => Math.round(v * 100) / 100;

/** Where help stands between two supports `from` and `to` so that no stretch is longer than `most`: under the fewest of the
 * `uprights` that do it, the most evenly spread of those; where uprights alone cannot, under all of them, and evenly spread
 * in each stretch still too long. */
export function helpBetween(from: number, to: number, uprights: readonly number[], most: number): number[] {
  if (to - from <= most + 1e-6) return [];
  const inside = [...new Set(uprights)].filter(x => x > from && x < to).sort((a, b) => a - b);
  const longest = (at: readonly number[]) => Math.max(...[...at, to].map((x, i) => x - (i ? at[i - 1]! : from)));
  let best: { at: number[]; stretch: number } | undefined;
  const pick = (at: number[], start: number) => {
    const stretch = longest(at);
    if (stretch <= most + 1e-6 && (!best || at.length < best.at.length || at.length === best.at.length && stretch < best.stretch - 1e-6)) best = { at, stretch };
    if (best && at.length >= best.at.length) return;
    for (let i = start; i < inside.length; i++) pick([...at, inside[i]!], i + 1);
  };
  pick([], 0);
  if (best) return best.at;
  return [...inside, to].flatMap((x, i) => {
    const start = i ? inside[i - 1]! : from, parts = Math.ceil((x - start) / most - 1e-6);
    return [...Array.from({ length: parts - 1 }, (_, k) => round(start + (x - start) * (k + 1) / parts)), ...(x === to ? [] : [x])];
  });
}

/** The legs under a piece on furniture legs, from its boards. Asked only of a piece that stands on them. */
export function legPlaces(studioCtx: StudioContext, design: EditorDesign, boards: readonly Board[]): LegPlaces {
  const form = legForm(pieceVariant(studioCtx, design, FURNITURE_LEG_ENTRY)), heightMm = Math.round(plinthOf(design) * 10), { w, d } = design;
  const bases = boards.flatMap((b, base) => b.name === 'Base' ? [{ base, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 }] : []).sort((a, b) => a.x0 - b.x0);
  if (!bases.length) return { legs: [], helpers: [] };
  const partitions = [...new Set(boards.filter(b => b.name === 'Partition').map(b => round((b.x0 + b.x1) / 2)))];
  // The grooves a sliding front's tracks are let into the base by: the legs are screwed on behind them.
  const grooves = trackGrooves(studioCtx, design).filter(g => g.at === 'floor').map(g => g.z0), plate = form.plateMm / 20;
  const finish = form.material === 'wood' ? { finish: design.construction?.legFinish ?? DEFAULT_LEG_FINISH } : {};
  const at = (x: number) => bases.find(b => x >= b.x0 - .01 && x <= b.x1 + .01)?.base ?? bases[0]!.base;
  const legs: (LegPlace & { leg: PlacedLeg })[] = [], ends = form.tubeMm ? FRAME_INSET + form.tubeMm / 20 : INSET;
  if (form.tubeMm) {
    const wide = round(w - 2 * FRAME_INSET), deep = round(d - 2 * FRAME_INSET), t = form.tubeMm / 10;
    const x = wide / 2 - t - TAB_IN, z = deep / 2 - t - TAB_IN, spans = Math.max(1, Math.ceil(2 * x / TAB_SPACING));
    const screws = Array.from({ length: spans + 1 }, (_, i) => round(-x + 2 * x * i / spans)).flatMap(sx => [-1, 1].map(side => [sx, round(side * z)] as const));
    legs.push({ x: round(w / 2), z: round(d / 2), base: at(w / 2), leg: { form: form.key, heightMm, lean: [0, 0], frame: { w: wide, d: deep }, screws } });
  } else {
    const out = Math.sign(footOut(form, heightMm)), hole = round(plate - .9), s = form.section === 'round' && form.material === 'metal' ? round((plate - .6) / Math.SQRT2) : hole;
    const screws = [[-s, -s], [s, -s], [-s, s], [s, s]] as const;
    const deep = Math.min(INSET, Math.max(LEAST_INSET, (d - 2 * plate - PLATES_APART) / 2)), front = Math.min(d - deep, ...grooves.map(z => z - plate - .5));
    for (const [z, zs] of [[deep, -1], [front, 1]] as const) for (const [x, xs] of [[INSET, -1], [w - INSET, 1]] as const) {
      legs.push({ x: round(x), z: round(z), base: at(x), leg: { form: form.key, heightMm, lean: [xs * out, zs * out], ...finish, screws } });
    }
  }
  const foot = (LEG_ENTRY.rules.footprintMm ?? 0) / 20, rows = d > DEEP ? TWO_ROWS : ONE_ROW;
  const helpers = bases.flatMap((b, i) => {
    const from = i ? b.x0 + foot : ends, to = i < bases.length - 1 ? b.x1 - foot : w - ends;
    const seams = [...(i ? [from] : []), ...(i < bases.length - 1 ? [to] : [])];
    return [...seams, ...helpBetween(from, to, partitions, form.stretchMm / 10)].sort((p, q) => p - q)
      .flatMap(x => rows.map(share => ({ x: round(x), z: round(d * share), base: b.base })));
  });
  return { legs, helpers };
}

/** Half the widest a leg's foot is, cm. */
export const footHalf = (form: LegFormKey): number => LEG_FORMS[form].glide.half / 10;
/** Where a leg's feet stand on the floor, from the piece's left face and back: one under a leg, four under a frame. */
export function legFeet(x: number, z: number, leg: PlacedLeg): (readonly [number, number])[] {
  const form = LEG_FORMS[leg.form];
  if (leg.frame) {
    const t = (form.tubeMm ?? 0) / 20, dx = leg.frame.w / 2 - t, dz = leg.frame.d / 2 - t;
    return [[x - dx, z - dz], [x + dx, z - dz], [x - dx, z + dz], [x + dx, z + dz]];
  }
  const out = footOut(form, leg.heightMm - form.plateThickMm) / 10;
  return [[x + leg.lean[0] * out, z + leg.lean[1] * out]];
}
