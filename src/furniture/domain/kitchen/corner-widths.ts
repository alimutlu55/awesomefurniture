import { unitAxes } from '../../../basics/domain/geometry/turned';
import { kitchenFrontThickness } from './installation-parts';
import { RUN_TOLERANCE } from './kitchen-runs';
import { isFixture, installationKind, kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';
import { worktopOverhangOf, type WorktopDesign } from './worktop-values';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { handleExtent, resolveHandle } from '../../../catalogue/domain/wardrobe/handles';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
export interface CornerCabinet {
  readonly id: number | string; readonly x: number; readonly z: number; readonly y?: number | undefined; readonly angle: number;
  readonly state: Pick<EditorDesign, 'w' | 'h' | 'd' | 'product' | 'unit' | 'cornerStrip'> & Partial<Pick<EditorDesign, 'frontThickness' | 'materials' | 'fin' | 'shape'>> & WorktopDesign;
}
type Cabinet = CornerCabinet;
export interface FaceWidth { readonly from: number; readonly to: number; readonly covered: boolean; readonly strip?: boolean }
export interface CornerReturnJoint {
  readonly side: -1 | 1;
  readonly otherId: number | string;
  readonly blind: boolean;
  /** From the other carcass front to this module's end; actual positions are never corrected here. */
  readonly bodyGap: number;
  readonly frontProjection: number;
  /** Blind return: gross allowance includes the overlapping front. Open corner: two full strips. */
  readonly requiredGap: number;
  readonly stripWidth: number;
}
// Numerical tolerance only (centimetres). Real gaps and offsets are never snapped or rounded here.
const EPS = 1e-5;
// The editor recognises quarter-turn alignment within half a degree. Keep actual angles for intersections.
const QUARTER_TURN = Math.sin(.5 * Math.PI / 180);
/** Less than a hundredth of a millimetre: round-off, never a real gap at a carcass end (centimetres). */
const SLIVER = 1e-3;
// Remove trigonometric round-off before display rounding (e.g. 611.4999999999999 mm at a half-mm stop).
const stable = (cm: number) => Math.round(cm * 1e9) / 1e9;
const cabinet = (p: Cabinet) => p.state.product === 'kitchen' && !isFixture(p.state) && !installationKind(p.state);
/** Room a drawer or a door keeps passing a handle at a corner, cm. */
const PASSING = .2;
/** The least a corner allows, cm, from the carcass face: the shut front beside it and the handle on that front, with room
 * for the return's drawers and doors to pass. Less, and they open into the handle. */
export function cornerLeast(studioCtx: StudioContext, d: Partial<Pick<EditorDesign, 'product' | 'materials' | 'fin' | 'frontThickness' | 'shape'>>): number {
  if (d.product !== 'kitchen') return 0;
  const front = kitchenFrontThickness(studioCtx, { ...d, fin: d.fin ?? 'White' }), handle = resolveHandle(studioCtx, resolveMaterials({ ...d, fin: d.fin ?? 'White' }));
  return Math.ceil((front + (handle.none ? 0 : handleExtent(handle, 70).proud) + PASSING) * 10 - 1e-6) / 10;
}
/** Blind-corner gross allocation from the carcass face (not an extra width beyond the finished front): the piece's or its
 * business's, never less than its fronts and handles need (cornerLeast). On the blind cabinet this is the long strip; its
 * return leg deducts the overlapping front thickness. */
export const cornerStripWidth = (studioCtx: StudioContext, d: { cornerStrip?: number | undefined } & Parameters<typeof cornerLeast>[1]) =>
  Math.max(d.cornerStrip && d.cornerStrip > 0 ? d.cornerStrip : 4, cornerLeast(studioCtx, d));
/** The strip of `d` at the corner it makes with `other`: never less than the fronts and handles of either need. A unit that
 * is pushed open beside one with handles leaves room for those handles. */
export const cornerStripBeside = (studioCtx: StudioContext, d: Parameters<typeof cornerStripWidth>[1], other: Parameters<typeof cornerLeast>[1]) => Math.max(cornerStripWidth(studioCtx, d), cornerLeast(studioCtx, other));

/** A hinged front intersecting the perpendicular return cannot operate there: it is a fixed cover in the
 * installed view. Front coordinates and width segments are measured from the same cabinet left edge. */
export function frontCoveredByReturn(x0: number, x1: number, widths: readonly FaceWidth[]): boolean {
  return widths.some(s => (s.covered || s.strip) && Math.min(x1, s.to) - Math.max(x0, s.from) > EPS);
}

/** Width along the carcass front, from its left edge, split by a perpendicular return in the same run.
 * A return can stop just beyond the front (a worktop overhang / joint), rather than on its exact plane.
 * Extend only the return's side ends for detection; its front/back planes still set the exact width stops.
 * All values remain in model centimetres. Carcass cutting sizes and the overall cabinet width are unchanged. */
function coveredWidths(studioCtx: StudioContext, box: Cabinet, others: readonly Cabinet[]): (FaceWidth & { readonly by: readonly Cabinet[] })[] {
  const w = box.state.w, plain = [{ from: 0, to: w, covered: false, by: [] }];
  if (!cabinet(box)) return plain;
  const { u, v } = unitAxes(box.angle), front = { x: box.x + v.x * box.state.d / 2, z: box.z + v.z * box.state.d / 2 };
  const allowance = RUN_TOLERANCE + (kitchenUnit(box.state.unit).worktop ? worktopOverhangOf(box.state) : 0);
  const finish = Math.max(allowance, kitchenFrontThickness(studioCtx, { ...box.state, fin: box.state.fin ?? 'White' }));
  const covered: [number, number, Cabinet[]][] = [];
  for (const other of others) {
    if (other.id === box.id || !cabinet(other)) continue;
    if ((other.y ?? 0) >= (box.y ?? 0) + box.state.h - EPS || (other.y ?? 0) + other.state.h <= (box.y ?? 0) + EPS) continue;
    const axes = unitAxes(other.angle);
    if (Math.abs(u.x * axes.u.x + u.z * axes.u.z) > QUARTER_TURN + EPS) continue;
    // A cabinet entirely behind this front does not hide it, even if its projected width lines up.
    const normal = (other.x - front.x) * v.x + (other.z - front.z) * v.z;
    const reach = Math.abs(axes.u.x * v.x + axes.u.z * v.z) * other.state.w / 2
      + Math.abs(axes.v.x * v.x + axes.v.z * v.z) * other.state.d / 2;
    if (normal + reach < -EPS) continue;
    const join = Math.max(cornerStripWidth(studioCtx, box.state), cornerStripWidth(studioCtx, other.state)) + finish;
    let lo = -w / 2, hi = w / 2;
    for (const [axis, half] of [[axes.u, other.state.w / 2 + join], [axes.v, other.state.d / 2]] as const) {
      const origin = (front.x - other.x) * axis.x + (front.z - other.z) * axis.z;
      const dir = u.x * axis.x + u.z * axis.z;
      if (Math.abs(dir) < EPS) {
        if (Math.abs(origin) > half + EPS) { hi = lo; break; }
      } else {
        const a = (-half - origin) / dir, b = (half - origin) / dir;
        lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b));
      }
    }
    if (hi - lo > EPS) covered.push([stable(lo + w / 2), stable(hi + w / 2), [other]]);
  }
  // Union overlapping returns before splitting: duplicate/overlapping neighbours cannot create extra ticks.
  const merged: [number, number, Cabinet[]][] = [];
  for (const span of covered.sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1];
    if (last && span[0] <= last[1] + EPS) { last[1] = Math.max(last[1], span[1]); last[2].push(...span[2]); }
    else merged.push([...span]);
  }
  // A return placed to the tenth of a millimetre leaves round-off slivers at the carcass ends (a right-hand return's turn
  // is computed through sines): a cover that stops within SLIVER of an end reaches it.
  for (const span of merged) {
    if (span[0] < SLIVER) span[0] = 0;
    if (w - span[1] < SLIVER) span[1] = w;
  }
  const out: ReturnType<typeof coveredWidths> = [];
  let from = 0;
  for (const [a, b, by] of merged) {
    if (a - from > EPS) out.push({ from, to: a, covered: false, by: [] });
    out.push({ from: a, to: b, covered: true, by }); from = b;
  }
  if (w - from > EPS) out.push({ from, to: w, covered: false, by: [] });
  return out.length ? out : plain;
}

/** The strip `box` takes beside a part of its front that others cover; none beside one they do not. */
const stripBeside = (studioCtx: StudioContext, box: Cabinet, s: ReturnType<typeof coveredWidths>[number] | undefined) =>
  s?.covered ? Math.max(...s.by.map(other => cornerStripBeside(studioCtx, box.state, other.state))) : 0;
/** The strips `box` takes on its own front at its corners: how wide each is built and how wide it has to be. Empty where
 * nothing covers its front, or what covers it leaves none of it open. */
export function cornerStrips(studioCtx: StudioContext, box: Cabinet, others: readonly Cabinet[]): { readonly width: number; readonly needed: number }[] {
  const widths = coveredWidths(studioCtx, box, others);
  return widths.flatMap((s, i) => {
    if (s.covered) return [];
    const left = stripBeside(studioCtx, box, widths[i - 1]), right = stripBeside(studioCtx, box, widths[i + 1]), room = s.to - s.from;
    return [...left ? [{ width: Math.min(left, room), needed: left }] : [], ...right ? [{ width: Math.min(right, Math.max(0, room - left)), needed: right }] : []];
  });
}
/** The least the corners `box` makes allow, cm (cornerLeast of every unit that meets there); 0 where it makes none. */
export function cornerLeastAt(studioCtx: StudioContext, box: Cabinet, others: readonly Cabinet[]): number {
  const met = [...coveredWidths(studioCtx, box, others).flatMap(s => s.by), ...cornerReturnJoints(studioCtx, box, others).flatMap(j => others.filter(p => p.id === j.otherId))];
  return met.length ? Math.max(cornerLeast(studioCtx, box.state), ...met.map(p => cornerLeast(studioCtx, p.state))) : 0;
}

/** Both faces at a perpendicular corner get a strip, including the returning cargo/ordinary cabinet.
 * The front-plane intersection determines the side; cabinet contents never select installation geometry. */
export function cornerCabinetWidths(studioCtx: StudioContext, box: Cabinet, others: readonly Cabinet[]): FaceWidth[] {
  const widths = coveredWidths(studioCtx, box, others), strip = (studioCtx: StudioContext, at: number) => stripBeside(studioCtx, box, widths[at]);
  return widths.flatMap((s, i): FaceWidth[] => {
    if (s.covered) return [{ from: s.from, to: s.to, covered: true }];
    const left = Math.min(strip(studioCtx, i - 1), s.to - s.from), right = Math.min(strip(studioCtx, i + 1), s.to - s.from - left);
    return [...(left > EPS ? [{ from: s.from, to: stable(s.from + left), covered: false, strip: true }] : []),
      ...(s.to - right - s.from - left > EPS ? [{ from: stable(s.from + left), to: stable(s.to - right), covered: false }] : []),
      ...(right > EPS ? [{ from: stable(s.to - right), to: s.to, covered: false, strip: true }] : [])];
  });
}

/** Sides of the returning unit that meet the blind cabinet front. Their strips are separate installation
 * parts outside this cabinet's width; a cargo/appliance front retains its full nominal module width. */
export function cornerReturnJoints(studioCtx: StudioContext, box: Cabinet, others: readonly Cabinet[]): CornerReturnJoint[] {
  if (!cabinet(box)) return [];
  const { u, v } = unitAxes(box.angle), front = { x: box.x + v.x * box.state.d / 2, z: box.z + v.z * box.state.d / 2 };
  const joints: CornerReturnJoint[] = [];
  for (const other of others) {
    if (other.id === box.id || !cabinet(other)) continue;
    if ((other.y ?? 0) >= (box.y ?? 0) + box.state.h - EPS || (other.y ?? 0) + other.state.h <= (box.y ?? 0) + EPS) continue;
    const axes = unitAxes(other.angle), dir = u.x * axes.v.x + u.z * axes.v.z;
    if (Math.abs(dir) < .99) continue;
    const covered = coveredWidths(studioCtx, other, [box]), blind = covered.some(s => s.covered) && covered.some(s => !s.covered), strip = cornerStripBeside(studioCtx, box.state, other.state);
    const plane = { x: other.x + axes.v.x * other.state.d / 2, z: other.z + axes.v.z * other.state.d / 2 };
    const at = ((plane.x - front.x) * axes.v.x + (plane.z - front.z) * axes.v.z) / dir + box.state.w / 2;
    const join = Math.max(strip, cornerStripWidth(studioCtx, other.state)) + Math.max(RUN_TOLERANCE + worktopOverhangOf(other.state), kitchenFrontThickness(studioCtx, { ...other.state, fin: other.state.fin ?? 'White' }));
    const ix = front.x + u.x * (at - box.state.w / 2), iz = front.z + u.z * (at - box.state.w / 2);
    const onOther = (ix - other.x) * axes.u.x + (iz - other.z) * axes.u.z + other.state.w / 2;
    const nearOtherEnd = Math.min(Math.abs(onOther), Math.abs(onOther - other.state.w)) <= join + EPS;
    const facesRoom = (other.x - front.x) * v.x + (other.z - front.z) * v.z >= -EPS
      && (box.x - plane.x) * axes.v.x + (box.z - plane.z) * axes.v.z >= -EPS;
    if (!blind && !(nearOtherEnd && facesRoom)) continue;
    const frontProjection = kitchenFrontThickness(studioCtx, { ...other.state, fin: other.state.fin ?? 'White' }) / Math.abs(dir);
    for (const side of [-1, 1] as const) {
      const end = side < 0 ? 0 : box.state.w;
      if (Math.abs(at - end) > join + EPS) continue;
      joints.push({ side, otherId: other.id, blind, bodyGap: stable(side * (at - end)), frontProjection,
        requiredGap: stable(strip + (blind ? 0 : frontProjection)), stripWidth: stable(strip - (blind ? frontProjection : 0)) });
    }
  }
  return joints.filter(({ side }) => !others.some(p => {
    if (p.id === box.id || !cabinet(p) || (p.y ?? 0) >= (box.y ?? 0) + box.state.h - EPS
      || (p.y ?? 0) + p.state.h <= (box.y ?? 0) + EPS) return false;
    const axes = unitAxes(p.angle);
    if (u.x * axes.u.x + u.z * axes.u.z < Math.cos(.5 * Math.PI / 180)) return false;
    const along = (p.x - box.x) * u.x + (p.z - box.z) * u.z;
    const across = (p.x - box.x) * v.x + (p.z - box.z) * v.z;
    return Math.abs(along - side * (box.state.w + p.state.w) / 2) <= RUN_TOLERANCE + EPS
      && Math.abs(across) < (box.state.d + p.state.d) / 2 - EPS;
  }));
}

export function cornerReturnSides(studioCtx: StudioContext, box: Cabinet, others: readonly Cabinet[]): (-1 | 1)[] {
  return [...new Set(cornerReturnJoints(studioCtx, box, others).map(j => j.side))];
}
