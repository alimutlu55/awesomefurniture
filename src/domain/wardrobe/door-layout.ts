import { leafRect, type FrontEdge, type FrontEdges } from './front-rect';
import { getDecor } from '../materials/decor-catalog';
import { boardMass, isPane, substrateOf } from '../materials/substrate';
import { HINGE_LEAST_EDGE, type HingeDef, hingesCarrying } from './hinges';
import { resolveMaterials } from '../materials/configured-materials';
import type { EditorDesign } from './editor-design';
import { HINGE_ENTRY } from '../hardware/hinges-hardware';
import { hasLegacyWholePieceStock } from '../make/board-values';
import { fittingDepth, fittingSetbackOf, backFaceOf, dividerBoardRect, interiorFloorOf, wardrobeDividerThickness, wardrobePanelThickness, wardrobeShelfThickness, type PanelStockDesign } from './carcass';
import { ceilingMin, ceilingPieces, ceilingPolyline, outerPolyline, resolveShape } from './shape/wardrobe-shape';
import { MAX_LEAVES, frontOverlay, leafKey, resolveFronts, type FrontStyle, type LeafHandleOverride } from './front-styles';
import type { FrontTypeKey } from './front-types';
import { handleOnEdge, resolveLeafHandle } from './handles';
import { groupOpenings, type OpeningGroup } from './door-groups';
import { uprightsOf, type Clear, type DoorColumns } from './door-columns';
import { slides, slidingDepth } from './sliding-doors';
import { topReach } from './top-reach';
import { topThickness } from './top-values';
import { doorStandoff, frontThicknessFallback, frontThicknessOf } from './front-values';
import { ownsFront } from './fittings';

import { furnitureModule } from '../furniture/furniture';
import { fittingsShowFronts } from '../furniture/furniture-traits';
import { kitchenItemFrontRects } from '../kitchen/owned-fronts';
import { kitchenUnit } from '../kitchen/kitchen-units';
import { builtCorners } from './shape/corner-boards';
import { floorPolyline, outerBottomPolyline } from './shape/bottom-profile';
import { pieceSidesFrom } from '../make/method-parts';

import type { StudioContext } from '../catalog/studio-context';
/** The largest hinged door leaf that hangs true on its hinges (decision D1): wider or taller leaves sag. Centimetres. */
export const DOOR_LIMITS = {
  width: (HINGE_ENTRY.rules.maxLeafMm?.width ?? 600) / 10,
  height: (HINGE_ENTRY.rules.maxLeafMm?.height ?? 2400) / 10,
} as const;

/** A leaf's front decor: its own (set per leaf), else the cabinet's. */
export const leafDecorId = (design: Pick<EditorDesign, 'materials'>, leaf: { readonly decorId?: string | undefined }) =>
  leaf.decorId ?? resolveMaterials(design).frontDecorId;
/** A glass or mirror leaf: one in a glass decor, or every leaf of a cabinet whose doors are glass. Its face is glass:
 * no handle is screwed through it. */
export const leafGlass = (studioCtx: StudioContext, design: Pick<EditorDesign, 'materials' | 'doors'>, leaf: { readonly decorId?: string | undefined }) =>
  design.doors === 'glass' || getDecor(studioCtx, leafDecorId(design, leaf)).category === 'glass_mirror';
/** A leaf that hangs on clamp hinges with nothing bored in it: glass through and through (substrate.ts isPane), or every
 * leaf of a cabinet whose doors are glass over a wooden front. A mirror on its carrier board is a board door: it hangs
 * on cup hinges bored in the carrier. */
export const leafClamped = (studioCtx: StudioContext, design: Pick<EditorDesign, 'materials' | 'doors'>, leaf: { readonly decorId?: string | undefined }) => {
  const decor = getDecor(studioCtx, leafDecorId(design, leaf));
  return decor.category === 'glass_mirror' ? isPane(studioCtx, decor.id) : design.doors === 'glass';
};
type DoorStock = Pick<EditorDesign, 'materials' | 'doors' | 'frontThickness'> & PanelStockDesign;
/** A leaf's thickness. Glass keeps the thickness of the glazing stock (a new piece's door for glass doors over a wooden
 * front); an old whole-piece stock's wooden leaves follow its carcass; a leaf with its own decor takes that decor's;
 * every other leaf is the piece's front thickness (front-values.ts), saved or not. Centimetres. */
export function leafThickness(studioCtx: StudioContext, design: DoorStock, leaf: { readonly decorId?: string | undefined }): number {
  if (leafGlass(studioCtx, design, leaf)) {
    if (leaf.decorId) return getDecor(studioCtx, leaf.decorId).thicknessMm / 10;
    const front = design.materials ? getDecor(studioCtx, design.materials.frontDecorId) : undefined;
    return front?.category === 'glass_mirror' ? front.thicknessMm / 10 : frontThicknessFallback(studioCtx, {});
  }
  if (hasLegacyWholePieceStock(studioCtx, design)) return wardrobePanelThickness(studioCtx, design);
  return leaf.decorId ? getDecor(studioCtx, leaf.decorId).thicknessMm / 10 : frontThicknessOf(studioCtx, design);
}
export const doorThickness = (studioCtx: StudioContext, design: DoorStock) => leafThickness(studioCtx, design, {});
/** A leaf's weight, kilograms: its board, its glass, or its mirror on its carrier (substrate.ts), `height` cm tall. */
export function leafKg(studioCtx: StudioContext, design: DoorStock, leaf: { readonly decorId?: string | undefined; readonly x0: number; readonly x1: number }, height: number): number {
  const t = leafThickness(studioCtx, design, leaf);
  return boardMass(substrateOf(studioCtx, leafDecorId(design, leaf), t), (leaf.x1 - leaf.x0) * height * t);
}
/** The hinges a leaf takes along `length` cm of its hinge edge, on `hinge`: by that length and by the leaf's weight
 * (hinges.ts hingesCarrying), weighed as the blank it is cut from, up to the highest point of its top (a full-height
 * leaf's `y1` is open: the piece's top closes it). One count for Make, the 3D view, the drawer spacers and the door's facts. */
export const leafHingeCount = (studioCtx: StudioContext, design: EditorDesign,
  leaf: { readonly decorId?: string | undefined; readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }, hinge: Pick<HingeDef, 'loadKg'>, length: number) =>
  hingesCarrying(Math.round(length * 10), leafKg(studioCtx, design, leaf, Math.min(leaf.y1, Math.max(...doorTop(studioCtx, design, leaf.x0, leaf.x1).map(p => p.y))) - leaf.y0), hinge.loadKg);

/** How a cabinet's door leaves sit on it, from its fronts' overlay and reveal (front-styles.ts). Centimetres. */
export interface DoorFit {
    /** The gap between neighbouring leaves. */
    readonly reveal: number;
    /** The gap between a leaf and the plinth or the top: the piece's module's share of the reveal (FurnitureModule.doorFit). */
    readonly ends: number;
    /** Leaves sit between the carcass faces, their faces flush with its front edges. */
    readonly inset: boolean;
    /** How much of an outer board's front edge shows beside a leaf: none under a full overlay, half a board under half. */
    readonly showing: number;
    /** How far a leaf's middle stands in front of the carcass's front edges (behind them when negative). */
    readonly standoff: number;
    /** Depth the closed leaves take from inside the carcass: shelves, fittings and drawer fronts stop this much further
     * back. Inset leaves take their thickness; sliding doors their tracks (sliding-doors.ts slidingDepth). */
    readonly inside: number;
    /** Depth partitions between bays stop short of the front: sliding doors run past them. */
    readonly partitions: number;
    /** The fronts reaching the top end under it: it stands out over them (top-reach.ts). */
    readonly underTop: boolean;
}
/** What the fit reads; whether the fronts end under the top is read of a whole piece (its top's shape and its carcass). */
type FitDesign = Pick<EditorDesign, 'materials' | 'doors' | 'fronts' | 'product' | 'construction'> 
    & { readonly [K in 'w' | 'h' | 'd' | 'n' | 'shape' | 'corners']?: EditorDesign[K] | undefined };
export function doorFit(studioCtx: StudioContext, design: FitDesign): DoorFit {
    const fronts = resolveFronts(studioCtx, design), overlay = frontOverlay(fronts.overlay)!, t = doorThickness(studioCtx, design);
    if (slides(design)) {
        const track = slidingDepth(studioCtx, { ...design, w: design.w ?? 200 });
        return { reveal: fronts.reveal / 10, ends: fronts.reveal / 10, inset: false, showing: 0, standoff: -track / 2, inside: track, partitions: track, underTop: false };
    }
    const module = furnitureModule(design).doorFit, inset = overlay.inset && design.doors !== 'none' && !module.onEdge;
    const stock = wardrobePanelThickness(studioCtx, design);
    return { reveal: fronts.reveal / 10, ends: fronts.reveal / 10 * module.ends, inset, showing: inset ? stock : stock * (1 - overlay.cover),
        standoff: module.onEdge ? t / 2 : doorStandoff(t, inset), inside: inset ? t : 0, partitions: 0,
        underTop: !inset && design.construction?.topFrontReachMm !== undefined && topReach(studioCtx, design as EditorDesign).front !== undefined };
}
/** Depth a design's closed doors take from inside its carcass (see DoorFit.inside). */
export const frontInside = (studioCtx: StudioContext, design: Pick<EditorDesign, 'materials' | 'doors' | 'fronts' | 'product' | 'construction'> & { w?: number | undefined }) => doorFit(studioCtx, design).inside;
/** Depth partitions between bays stop behind the front: a sliding door's tracks (see DoorFit.partitions). */
export const partitionInside = (studioCtx: StudioContext, design: Pick<EditorDesign, 'materials' | 'doors' | 'fronts' | 'product' | 'construction'> & { w?: number | undefined }) => doorFit(studioCtx, design).partitions;
/** The depth shelves and fittings may use in a design: behind the carcass front, and behind inset doors. */
export const fittingDepthOf = (studioCtx: StudioContext, design: Pick<EditorDesign, 'd' | 'materials' | 'doors' | 'fronts' | 'product' | 'construction'> & { w?: number | undefined }) =>
  fittingDepth(design.d, frontInside(studioCtx, design), backFaceOf(studioCtx, design), fittingSetbackOf(design));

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
 * top that stands out over the fronts. It follows a
 * sloped or stepped top. */
export function doorTop(studioCtx: StudioContext, design: EditorDesign, x0: number, x1: number): { x: number; y: number }[] {
    const fit = doorFit(studioCtx, design), shape = resolveShape(studioCtx, design), stock = wardrobePanelThickness(studioCtx, design);
    // Under a level top standing out over it: as far below its underside as below its upper face where it covers it.
    if (fit.underTop) return [x0, x1].map(x => ({ x, y: design.h - topThickness(studioCtx, design) - fit.ends }));
    return fit.inset ? ceilingPolyline(ceilingPieces(shape, stock), x0, x1).map(p => ({ x: p.x, y: p.y - fit.reveal }))
        : besideRisers(outerPolyline(shape, x0, x1, stock), stock).map(p => ({ x: p.x, y: p.y - fit.showing - fit.ends }));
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
/** A door opening: its bay (from the left) and row (its place in the bay, from the bottom, then from the left). */
export interface DoorOpening extends DoorArea { bay: number; row: number }
/** One leaf hung in an opening: which of how many it is (from the left), and the side it hinges on. */
export interface DoorLeaf extends DoorOpening {
    leaf: number; of: number; hinge: 'left' | 'right';
    /** Its door's type (front-types.ts), as set on its opening; absent: hinged. */
    type?: FrontTypeKey | undefined;
    hingeKind?: string | undefined; decorId?: string | undefined; style?: FrontStyle | undefined; handle?: LeafHandleOverride | undefined }
export type DoorHang = 'auto' | 'left' | 'right';

/** Which side a wardrobe door leaf hinges on: the cabinet's chosen hang ('left' puts the handle on the right;
 * 'right' on the left), paired handle-to-handle (L, R, L, R) on even multi-bay wardrobes so no handle sits beside
 * a neighbour's hinge, or otherwise the side nearer the wardrobe's end. */
export function doorHingeSide(area: Pick<DoorArea, 'x0' | 'x1'> & { readonly bay?: number | undefined }, design: Pick<EditorDesign, 'w' | 'doorHang'>, bayCount?: number): 'left' | 'right' {
    if (design.doorHang === 'left' || design.doorHang === 'right') return design.doorHang;
    if (bayCount && bayCount >= 4 && bayCount % 2 === 0 && area.bay !== undefined) return area.bay % 2 === 0 ? 'left' : 'right';
    return (area.x0 + area.x1) / 2 <= design.w / 2 ? 'left' : 'right';
}

/** Structural boards divide a compartment's doors: a shelf that spans it, and an upright wherever it stands, over the height
 * it has (door-columns.ts). Ordinary fittings do not.
 * Clear bounds follow board faces; front bounds meet at board centre lines (partitions between bays included) and
 * stop half a reveal inside the outer faces. */
export function cabinetOpenings(studioCtx: StudioContext, design: EditorDesign, widths: readonly number[], columns: DoorColumns = 'every upright'): DoorOpening[] {
    return openingsAtBoards(studioCtx, design, widths, [], columns);
}

function openingsAtBoards(studioCtx: StudioContext, design: EditorDesign, widths: readonly number[], owned: readonly DoorArea[], columns: DoorColumns): DoorOpening[] {
    const stock = wardrobePanelThickness(studioCtx, design), floor = interiorFloorOf(studioCtx, design);
    const pieces = ceilingPieces(resolveShape(studioCtx, design), stock), result: DoorOpening[] = [], fit = doorFit(studioCtx, design);
    // Each edge of a door is the piece's outer side, base or top, or a board it meets (front-rect.ts): its leaf stands
    // off it as the overlay and reveal say.
    let origin = stock;
    widths.forEach((width, section) => {
        const boards = design.dividers.filter(d => d.i === section), bay: DoorArea[] = [], left0 = origin;
        const roof = (r: { x0: number; x1: number }) => ceilingMin(pieces, left0 + r.x0, left0 + r.x1) - floor;
        const uprights = uprightsOf(studioCtx, design, section, width, origin, roof, owned, columns);
        const visit = (clear: Clear, front: FrontEdges, remaining: typeof boards): void => {
            const index = remaining.findIndex(d => {
                if (d.orientation !== 'horizontal') return uprights.parts(d, clear);
                const r = dividerBoardRect(studioCtx, design, d);
                return r.x0 <= clear.x0 + .02 && r.x1 >= clear.x1 - .02 && r.y0 > clear.y0 + .02 && r.y1 < Math.min(clear.y1, roof(clear)) - .02;
            });
            if (index < 0) {
                const cut = uprights.level(clear, remaining);
                if (!cut) { bay.push(leafRect(design, fit, front)); return; }
                visit({ ...clear, y1: cut.under }, { ...front, top: cut.edge }, remaining);
                visit({ ...clear, y0: cut.over }, { ...front, bottom: cut.edge }, remaining);
                return;
            }
            const board = remaining[index]!, rest = remaining.filter((_, i) => i !== index), r = dividerBoardRect(studioCtx, design, board);
            if (board.orientation === 'vertical') {
                const at: FrontEdge = { board: origin + board.x!, thickness: r.x1 - r.x0 };
                visit({ ...clear, x1: r.x0 }, { ...front, right: at }, rest);
                visit({ ...clear, x0: r.x1 }, { ...front, left: at }, rest);
            } else {
                // A fixed floor flush on a drawer or appliance belongs entirely
                // behind the upper door. Splitting it at its centre would leave
                // a half-board sliver between that door and the fitting front.
                const seam = owned.find(f => Math.abs(f.y1 - (floor + r.y0)) < .01
                    && f.x0 <= origin + clear.x0 + .01 && f.x1 >= origin + clear.x1 - .01);
                const at: FrontEdge = seam ? { seam: seam.y1 } : { board: floor + (r.y0 + r.y1) / 2, thickness: r.y1 - r.y0 };
                visit({ ...clear, y1: r.y0 }, { ...front, top: at }, rest);
                visit({ ...clear, y0: r.y1 }, { ...front, bottom: at }, rest);
            }
        };
        // A leaf covers the outer sides (as its overlay says) and half of each partition: neighbours meet on its centre line.
        const outer = { outer: true } as const;
        const left: FrontEdge = section === 0 ? outer : { board: origin - stock / 2, thickness: stock };
        const right: FrontEdge = section === widths.length - 1 ? { outer: true, face: origin + width + stock } : { board: origin + width + stock / 2, thickness: stock };
        visit({ x0: 0, x1: width, y0: 0, y1: Infinity }, { left, right, bottom: outer, top: outer }, boards);
        bay.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).forEach((area, row) => result.push({ ...area, bay: section, row }));
        origin += width + stock;
    });
    return result;
}

/**
 * The spaces a door can go on: the door openings (cabinetOpenings) less the fronts a fitting shows itself (fittings.ts
 * ownsFront: a kitchen unit's drawers, appliances, pull-outs, flap and open shelves). Each opening an owned front crosses
 * is cut into bands at the fronts' bottoms and tops, the owned stretches taken out of each band, and stretches of equal
 * width in neighbouring bands joined again; a cut edge stands half a reveal off the owned front, as a seam between two
 * fronts does. Rows are numbered bottom to top, then left to right, in each bay. The rectangles are the ones the drawings
 * read (kitchen/owned-fronts.ts), so a door and a fitting's front never disagree. A kitchen installation strip, end
 * panel or worktop fixture has none. A wardrobe's or storage piece's fittings own no front: its door spaces are its
 * openings.
 */
export function doorSpaces(studioCtx: StudioContext, design: EditorDesign, widths: readonly number[], columns: DoorColumns = 'every upright'): DoorOpening[] {
    if (!fittingsShowFronts(design)) return cabinetOpenings(studioCtx, design, widths, columns);
    // An installation strip, an end panel and a sink, hob or wall shelf on its own have no inside to close.
    const unit = kitchenUnit(design.unit);
    if (unit.installation || unit.fixture) return [];
    const owned = kitchenItemFrontRects(studioCtx, design).filter(r => ownsFront(design.secs[r.bay]?.[r.index]?.k));
    const areas = openingsAtBoards(studioCtx, design, widths, owned, columns);
    if (!owned.length) return areas;
    const half = doorFit(studioCtx, design).reveal / 2, eps = .01, result: DoorOpening[] = [];
    for (const bay of [...new Set(areas.map(a => a.bay))]) {
        const spaces: DoorArea[] = [];
        for (const a of areas.filter(q => q.bay === bay)) {
            // The opening out to the lines its edges stand half a reveal from, so owned fronts cut it on their own edges.
            const g = { x0: a.x0 - half, x1: a.x1 + half, y0: a.y0 - half, y1: a.y1 + half };
            const hits = owned.filter(r => r.bay === bay && r.x0 < g.x1 - eps && r.x1 > g.x0 + eps && r.y0 < g.y1 - eps && r.y1 > g.y0 + eps);
            if (!hits.length) { spaces.push(a); continue; }
            const within = (y: number) => Math.max(g.y0, Math.min(g.y1, y));
            const ys = [...new Set([g.y0, g.y1, ...hits.flatMap(r => [within(r.y0), within(r.y1)])])].sort((p, q) => p - q), regions: DoorArea[] = [];
            for (let n = 0; n < ys.length - 1; n++) {
                const y0 = ys[n]!, y1 = ys[n + 1]!;
                if (y1 - y0 < eps) continue;
                const blocked = hits.filter(r => r.y0 < y1 - eps && r.y1 > y0 + eps).sort((p, q) => p.x0 - q.x0), gaps: [number, number][] = [];
                let x = g.x0;
                for (const r of blocked) { if (r.x0 > x + eps) gaps.push([x, Math.min(g.x1, r.x0)]); x = Math.max(x, r.x1); }
                if (x < g.x1 - eps) gaps.push([x, g.x1]);
                for (const [x0, x1] of gaps) {
                    const below = regions.find(q => Math.abs(q.x0 - x0) < eps && Math.abs(q.x1 - x1) < eps && Math.abs(q.y1 - y0) < eps);
                    if (below) below.y1 = y1; else regions.push({ x0, x1, y0, y1 });
                }
            }
            // An opening reaching the top is open-ended (y1 infinite): nothing is left of it above the piece's top.
            for (const q of regions.filter(r => r.y0 < design.h - eps)) spaces.push({ x0: q.x0 + half, x1: q.x1 - half, y0: q.y0 + half, y1: q.y1 - half });
        }
        spaces.filter(q => q.x1 - q.x0 > eps && q.y1 - q.y0 > eps).sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0)
            .forEach((q, row) => result.push({ ...q, bay, row }));
    }
    return result;
}

/** How many leaves an opening `width` wide gets (D8): the fewest equal leaves, a reveal apart, each within DOOR_LIMITS,
 * and at most MAX_LEAVES so every leaf hinges on a board (a wider opening needs a partition: the leaf-size rule says so).
 * Centimetres. */
export function autoLeafCount(width: number, reveal: number): number {
    let n = 1;
    while (n < MAX_LEAVES && (width - (n - 1) * reveal) / n > DOOR_LIMITS.width + 1e-9) n++;
    return n;
}

/** A door as the person shaped it: one opening or several joined (door-groups.ts), named by its first opening, with the
 * number of leaves it is hung with (0: left open). */
export interface CabinetDoor extends OpeningGroup<DoorOpening> { readonly of: number }

/** The leaves a door is hung with: none on a cabinet without doors; its first opening's own count, else none when the cabinet's spaces start open, else
 * the fewest that hang true (autoLeafCount). A kitchen unit's spaces follow its fittings (Shelves give way, drawers come
 * and go), so one too low for two hinges (HINGE_LEAST_EDGE) is left open unless a count is set for it. */
export function doorLeafCount(studioCtx: StudioContext,
    design: Pick<EditorDesign, 'materials' | 'doors' | 'fronts' | 'product' | 'construction'> & { readonly h?: number | undefined },
    door: Pick<DoorOpening, 'bay' | 'row' | 'x0' | 'x1'> & { readonly y0?: number | undefined; readonly y1?: number | undefined }): number {
    // Sliding doors run across the whole front: no opening hangs a door of its own (sliding-doors.ts).
    if (design.doors === 'none' || slides(design)) return 0;
    const fronts = resolveFronts(studioCtx, design), own = fronts.leaves[leafKey(door.bay, door.row)], set = own?.leaves;
    // A door of another type than hinged (a lift-up flap, a fixed panel: front-types.ts) is one leaf over its opening.
    const single = own?.type !== undefined && own.type !== 'hinged';
    if (set !== undefined) return single ? Math.min(1, set) : set;
    if (fronts.openByDefault) return 0;
    if (single) return 1;
    const tall = door.y0 === undefined || door.y1 === undefined || design.h === undefined ? Infinity : Math.min(door.y1, design.h) - door.y0;
    if (fittingsShowFronts(design) && tall < HINGE_LEAST_EDGE - 1e-9) return 0;
    return autoLeafCount(door.x1 - door.x0, doorFit(studioCtx, design).reveal);
}

/** Maximum gap across one board and its reveals when joining neighbouring door openings on `design`. */
export function doorJoinAcross(studioCtx: StudioContext, design: PanelStockDesign & { dividers?: EditorDesign['dividers'] | undefined }): number {
    return Math.max(
        wardrobePanelThickness(studioCtx, design),
        wardrobeShelfThickness(studioCtx, design),
        ...(design.dividers ?? []).map(d => wardrobeDividerThickness(studioCtx, design, d)),
    ) + 1;
}

/** A cabinet's doors: its openings, joined as its fronts say, each with its leaf count. Open ones (0 leaves) included. */
export function cabinetDoors(studioCtx: StudioContext, design: EditorDesign, widths: readonly number[], columns?: DoorColumns): CabinetDoor[] {
    return groupOpenings(doorSpaces(studioCtx, design, widths, columns), resolveFronts(studioCtx, design).leaves, doorJoinAcross(studioCtx, design)).map(g => ({ ...g, of: doorLeafCount(studioCtx, design, g) }));
}

/** The leaves hung in a cabinet's doors: each door (one opening, or several joined) split into its leaf count, equal
 * leaves a reveal apart. A single leaf hinges as set, or as the cabinet hangs its doors (doorHingeSide); a pair hinges
 * outward and meets in the middle, so the handles meet there too. A leaf is named by its door's first opening. */
export function cabinetDoorLeaves(studioCtx: StudioContext, design: EditorDesign, widths: readonly number[]): DoorLeaf[] {
    const fit = doorFit(studioCtx, design), { leaves: settings } = resolveFronts(studioCtx, design), materials = resolveMaterials(design);
    const auto = design.doorHang !== 'left' && design.doorHang !== 'right';
    const leaves = cabinetDoors(studioCtx, design, widths).flatMap(({ openings: _covered, of, ...opening }) => {
        const key = leafKey(opening.bay, opening.row), width = opening.x1 - opening.x0, each = (width - (of - 1) * fit.reveal) / of;
        return Array.from({ length: of }, (_, leaf): DoorLeaf => {
            const x0 = opening.x0 + leaf * (each + fit.reveal), x1 = leaf === of - 1 ? opening.x1 : x0 + each;
            // Only a single-leaf opening has uprights on both edges; in a 2-door pair each leaf can only hinge on its outer upright.
            const set = of === 1 ? (settings[leafKey(opening.bay, opening.row, leaf)]?.hinge ?? settings[key]?.hinge) : undefined;
            const hinge = set ?? (of === 1 ? doorHingeSide(opening, design, widths.length) : leaf < of / 2 ? 'left' : 'right');
            const own = settings[leafKey(opening.bay, opening.row, leaf)], hingeKind = own?.hingeKind ?? settings[key]?.hingeKind, decorId = own?.decor ?? settings[key]?.decor;
            const style = own?.style ?? settings[key]?.style, handle = own?.handle ?? settings[key]?.handle, type = settings[key]?.type;
            return { ...opening, x0, x1, leaf, of, hinge, ...(type && type !== 'hinged' ? { type } : {}), ...(hingeKind ? { hingeKind } : {}), ...(decorId ? { decorId } : {}), ...(style ? { style } : {}), ...(handle ? { handle } : {}) };
        });
    });
    // If an auto-hinged single-leaf door has a projecting edge/profile pull whose handle edge sits right beside
    // a neighbouring door's hinge (e.g. Bay 0 next to a 2-door Bay 1), flip it hinge-to-hinge so the neighbour opens freely.
    if (!auto) return leaves;
    return leaves.map(l => {
        const key = leafKey(l.bay, l.row), lkey = leafKey(l.bay, l.row, l.leaf);
        if (l.of !== 1 || settings[lkey]?.hinge || settings[key]?.hinge) return l;
        const h = resolveLeafHandle(studioCtx, materials, l.handle);
        if (h.none || !handleOnEdge(h.kind)) return l;
        const handleX = l.hinge === 'left' ? l.x1 : l.x0, otherX = l.hinge === 'left' ? l.x0 : l.x1;
        const hitsHinge = (x: number) => leaves.some(o => o !== l && o.y0 < l.y1 && o.y1 > l.y0 && Math.abs((o.hinge === 'left' ? o.x0 : o.x1) - x) < 1.5);
        return hitsHinge(handleX) && !hitsHinge(otherX) ? { ...l, hinge: l.hinge === 'left' ? 'right' : 'left' } : l;
    });
}
