/**
 * One hinged door leaf on its piece: its outline under the top and over the foot, the straight stretch of its hinge edge,
 * how many leaves an opening takes and how many hinges a leaf takes. Apart from where the doors stand (door-layout.ts),
 * so the drawings of a single leaf read it without the openings. Centimetres.
 */
import { MAX_LEAVES } from '../../../design/domain/wardrobe/front-settings';
import { hingesCarrying, type HingeDef } from './hinge-rules';
import { doorFit, doorThickness, leafKg } from './door-fit';
import { DEFAULT_HINGE_SPEC } from './hinge-kinematics';
import { hingeThrow } from './hinge-room';
import { openingShape } from './shape/opening-shape';
import { HINGE_ENTRY } from '../../../catalogue/domain/hardware/hinges-hardware';
import { interiorFloorOf, wardrobePanelThickness } from './carcass';
import { ceilingPieces, ceilingPolyline, outerPolyline, resolveShape } from './shape/wardrobe-shape';
import { topThickness } from './top-values';
import { builtCorners } from './shape/corner-boards';
import { floorPolyline, outerBottomPolyline } from './shape/bottom-profile';
import { pieceSidesFrom } from '../make/method-parts';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** The largest hinged door leaf that hangs true on its hinges (decision D1): wider or taller leaves sag. Centimetres. */
export const DOOR_LIMITS = {
  width: HINGE_ENTRY.rules.maxLeafMm.width / 10,
  height: HINGE_ENTRY.rules.maxLeafMm.height / 10,
} as const;
const OVER = 1e-9;
/** A top that rises less than this over a door is level: less than the gap over it. Centimetres. */
const LEVEL = .1;
/** Whether a leaf this wide is more than hangs true. */
export const leafTooWide = (width: number): boolean => width > DOOR_LIMITS.width + OVER;
/** Whether a leaf this tall is more than hangs true. */
export const leafTooTall = (height: number): boolean => height > DOOR_LIMITS.height + OVER;
/** How wide each of `leaves` equal leaves across `width` is, a reveal apart. */
export const leafWidth = (width: number, leaves: number, reveal: number): number => (width - (leaves - 1) * reveal) / leaves;
/** Whether an opening this wide is more than its widest pair closes. */
export const tooWideForDoors = (width: number, reveal: number): boolean => leafTooWide(leafWidth(width, MAX_LEAVES, reveal));

/** The hinges a leaf takes along `length` cm of its hinge edge, on `hinge`: by that length and by the leaf's weight
 * (hinge-rules.ts hingesCarrying), weighed as the blank it is cut from, up to the highest point of its top (a full-height
 * leaf's `y1` is open: the piece's top closes it). One count for Make, the 3D view, the drawer spacers and the door's facts. */
export const leafHingeCount = (studioCtx: StudioContext, design: EditorDesign,
  leaf: { readonly decorId?: string | undefined; readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }, hinge: Pick<HingeDef, 'loadKg'>, length: number) =>
  hingesCarrying(Math.round(length * 10), leafKg(studioCtx, design, leaf, Math.min(leaf.y1, doorHigh(studioCtx, design, { ...leaf, y1: Infinity })) - leaf.y0), hinge.loadKg);

/** A leaf's top edge without what runs up over a riser beside its opening: a step in the top stands on the upright two bays
 * share, and the leaf laps half of that board's edge. Those few millimetres are no part of a door: it stops at the low side. */
function besideRisers(line: readonly { x: number; y: number }[], stock: number): { x: number; y: number }[] {
    const cutLeft = (q: readonly { x: number; y: number }[], away: (x: number) => number) => {
        const k = q.findIndex((p, i) => i > 0 && away(p.x) <= stock + 1e-6 && Math.abs(p.x - q[i - 1]!.x) < 1e-9 && q[i - 1]!.y > p.y + 1e-6);
        return k < 0 ? [...q] : [{ x: q[0]!.x, y: q[k]!.y }, ...q.slice(k + 1)];
    };
    const x0 = line[0]!.x, x1 = line[line.length - 1]!.x;
    return cutLeft(cutLeft(line, x => x - x0).reverse(), x => x1 - x).reverse();
}

/** A door leaf's top edge between x0 and x1 (from the left outer face), left to right: one reveal under the outer top
 * plus any board an overlay leaves showing, or for an inset leaf one reveal under the top boards' underside, as under a
 * top that stands out over the fronts. It follows a sloped or stepped top; under a slope it is as far below as a door
 * needs to open under a ceiling lying on that top (opening-shape.ts). */
export function doorTop(studioCtx: StudioContext, design: EditorDesign, x0: number, x1: number): { x: number; y: number }[] {
    const fit = doorFit(studioCtx, design), stock = wardrobePanelThickness(studioCtx, design);
    const reach = hingeThrow((stock - fit.showing) * 10, doorThickness(studioCtx, design) * 10, DEFAULT_HINGE_SPEC) / 10;
    const shape = openingShape(resolveShape(studioCtx, design), reach);
    // Under a level top standing out over it: as far below its underside as below its upper face where it covers it.
    if (fit.underTop) return [x0, x1].map(x => ({ x, y: design.h - topThickness(studioCtx, design) - fit.ends }));
    return fit.inset ? ceilingPolyline(ceilingPieces(shape, stock), x0, x1).map(p => ({ x: p.x, y: p.y - fit.reveal }))
        : besideRisers(outerPolyline(shape, x0, x1, stock), stock).map(p => ({ x: p.x, y: p.y - fit.showing - fit.ends }));
}

/** How far up a door over `area` goes, as it is cut: an opening that runs up to the piece's top has no top of its own (`y1`
 * infinite), so the door's own top edge ends it, at its highest. Under a slope that is the slope over this door, never the
 * piece's full height. */
export const doorHigh = (studioCtx: StudioContext, design: EditorDesign, { x0, x1, y1 }: Pick<DoorArea, 'x0' | 'x1' | 'y1'>): number =>
    Number.isFinite(y1) ? y1 : Math.max(...doorTop(studioCtx, design, x0, x1).map(p => p.y));

/** How far up each side of a door over `area` goes, as it is cut: under a slope one side is lower than the other, and hinges
 * go on a side. */
export function doorSides(studioCtx: StudioContext, design: EditorDesign, { x0, x1, y1 }: Pick<DoorArea, 'x0' | 'x1' | 'y1'>): { readonly left: number; readonly right: number } {
    if (Number.isFinite(y1)) return { left: y1, right: y1 };
    const top = doorTop(studioCtx, design, x0, x1);
    return { left: top[0]!.y, right: top.at(-1)!.y };
}

/** The side a door between x0 and x1 is higher on: the one nearer the high end of the sloped top over it; none under a top
 * that ends as high as it starts. Hung on it a door turns away from the slope, on the other it meets the ceiling that slope
 * lies under as soon as it moves. A rounded corner is the piece's own and lies under nothing. */
export function higherSide(studioCtx: StudioContext, design: EditorDesign, { x0, x1 }: Pick<DoorArea, 'x0' | 'x1'>): 'left' | 'right' | null {
    const { corners: _own, ...shape } = resolveShape(studioCtx, design), stock = wardrobePanelThickness(studioCtx, design);
    const line = besideRisers(outerPolyline(shape, x0, x1, stock), stock), rise = line.at(-1)!.y - line[0]!.y;
    return Math.abs(rise) < LEVEL ? null : rise > 0 ? 'right' : 'left';
}

/** A door leaf's lower edge between its sides, left to right: flat at its foot, or, on a door at the piece's foot, the
 * bottom profile's rounded corners (bottom-profile.ts) as far above the underside (overlay) or the floor (inset) as its
 * foot is. */
export function doorBottom(studioCtx: StudioContext, design: EditorDesign, area: DoorArea): { x: number; y: number }[] {
    const flat = [{ x: area.x0, y: area.y0 }, { x: area.x1, y: area.y0 }];
    if (area.y0 > interiorFloorOf(studioCtx, design) + .5) return flat;
    const inset = doorFit(studioCtx, design).inset, sidesFrom = pieceSidesFrom(design);
    const line = inset ? floorPolyline(studioCtx, design, sidesFrom, area.x0, area.x1) : outerBottomPolyline(studioCtx, design, sidesFrom, area.x0, area.x1);
    const lift = area.y0 - (inset ? interiorFloorOf(studioCtx, design) : interiorFloorOf(studioCtx, design) - wardrobePanelThickness(studioCtx, design));
    return line.length > 2 ? line.map(p => ({ x: p.x, y: Math.max(area.y0, p.y + lift) })) : flat;
}

/** A door leaf's outline from the left outer face and the floor: its lower edge (doorBottom), its top following the
 * piece's top under a slope or round a corner (as the 3D view draws it). */
export function doorLeafOutline(studioCtx: StudioContext, design: EditorDesign, area: DoorArea): { x: number; y: number }[] {
    const top = doorTop(studioCtx, design, area.x0, area.x1).map(p => ({ x: p.x, y: Math.min(p.y, area.y1) }));
    return [...doorBottom(studioCtx, design, area), ...top.reverse()];
}

/** The height of a polyline, left to right, straight up from `x`. */
function heightAt(line: readonly { x: number; y: number }[], x: number): number {
    const k = line.findIndex(p => p.x >= x - 1e-9);
    if (k <= 0) return line[k < 0 ? line.length - 1 : 0]!.y;
    const a = line[k - 1]!, b = line[k]!;
    return b.x - a.x < 1e-9 ? Math.max(a.y, b.y) : a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
}

/** The straight stretch of a hinged leaf's hinge edge, where its hinges may go: from its foot, or above a rounded bottom
 * corner's curve, up to its top, or below a rounded top corner's curve. Away from
 * a rounded corner it is the whole edge (`y1` Infinity: the caller's top binds). */
export function hingeEdge(studioCtx: StudioContext, design: EditorDesign, leaf: DoorArea & { readonly hinge?: 'left' | 'right' | undefined }): { y0: number; y1: number } {
    const x = leaf.hinge === 'right' ? leaf.x1 : leaf.x0, built = builtCorners(resolveShape(studioCtx, design), wardrobePanelThickness(studioCtx, design));
    const underCurve = !!built.left && x < built.left.r - 1e-9 || !!built.right && x > design.w - built.right.r + 1e-9;
    return { y0: Math.max(leaf.y0, heightAt(doorBottom(studioCtx, design, leaf), x)),
        y1: underCurve ? Math.min(leaf.y1, heightAt(doorTop(studioCtx, design, leaf.x0, leaf.x1), x)) : Infinity };
}

/** Front coordinates, measured from the left outer face and the floor.
 * An infinite cap means the leaf follows the outer roof profile. */
export interface DoorArea { x0: number; x1: number; y0: number; y1: number }

/** How many leaves an opening `width` wide gets (D8): the fewest equal leaves, a reveal apart, each within DOOR_LIMITS,
 * and at most MAX_LEAVES so every leaf hinges on a board (a wider opening needs a partition: the leaf-size rule says so).
 * Centimetres. */
export function autoLeafCount(width: number, reveal: number): number {
    let n = 1;
    while (n < MAX_LEAVES && leafTooWide(leafWidth(width, n, reveal))) n++;
    return n;
}
/** Whether the door of an opening `width` wide hangs by both its sides, as a pair does; a single leaf hangs by the one that holds it. */
export const hangsByBothSides = (width: number, reveal: number): boolean => autoLeafCount(width, reveal) > 1;
