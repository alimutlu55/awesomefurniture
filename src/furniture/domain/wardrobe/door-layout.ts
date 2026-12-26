import type { FrontStyle, FrontTypeKey, LeafHandleOverride } from '../../../design/domain/wardrobe/front-settings';
import { leafRect, type FrontEdge, type FrontEdges } from './front-rect';
import { HINGE_LEAST_EDGE } from './hinge-rules';
import { doorFit } from './door-fit';
import { autoLeafCount, doorSides, higherSide, leafWidth, type DoorArea } from './door-leaf';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { dividerBoardRect, interiorFloorOf, wardrobeDividerThickness, wardrobePanelThickness, wardrobeShelfThickness, type PanelStockDesign } from './carcass';
import { ceilingMin, ceilingPieces, resolveShape, sectionInsides, sectionOrigins, sectionWidths } from './shape/wardrobe-shape';
import { leafKey, resolveFronts } from './front-styles';
import { handleOnEdge, resolveLeafHandle } from '../../../catalogue/domain/wardrobe/handles';
import { groupOpenings, type OpeningGroup } from './door-groups';
import { uprightsOf, type Clear, type DoorColumns } from './door-columns';
import { slides } from './sliding-doors';

import { fittingsShowFronts } from '../../../design/domain/furniture/furniture-traits';
import { fixedTopFronts, ownedFrontRects } from '../kitchen/owned-fronts';
import { kitchenUnit } from '../../../design/domain/kitchen/kitchen-units';

import type { StudioContext } from '../../../catalogue/domain/studio-context';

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
export function cabinetOpenings(studioCtx: StudioContext, design: EditorDesign, columns: DoorColumns = 'every upright'): DoorOpening[] {
    return openingsAtBoards(studioCtx, design, [], columns);
}

function openingsAtBoards(studioCtx: StudioContext, design: EditorDesign, owned: readonly DoorArea[], columns: DoorColumns): DoorOpening[] {
    const widths = sectionWidths(studioCtx, design);
    const stock = wardrobePanelThickness(studioCtx, design), floor = interiorFloorOf(studioCtx, design);
    const pieces = ceilingPieces(resolveShape(studioCtx, design), stock), result: DoorOpening[] = [], fit = doorFit(studioCtx, design);
    // Each edge of a door is the piece's outer side, base or top, or a board it meets (front-rect.ts): its leaf stands
    // off it as the overlay and reveal say.
    const origins = sectionOrigins(studioCtx, design);
    widths.forEach((width, section) => {
        const boards = design.dividers.filter(d => d.i === section), bay: DoorArea[] = [], origin = origins[section]!;
        const roof = (r: { x0: number; x1: number }) => ceilingMin(pieces, origin + r.x0, origin + r.x1) - floor;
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
    });
    return result;
}

/**
 * The spaces a door can go on: the door openings (cabinetOpenings) less the fronts a fitting shows itself (fittings.ts
 * ownsFront: a kitchen unit's drawers, appliances, pull-outs, flap and open shelves) and the fixed ones at the top of its
 * bays (a sink's, over its bowl). Each opening an owned front crosses
 * is cut into bands at the fronts' bottoms and tops, the owned stretches taken out of each band, and stretches of equal
 * width in neighbouring bands joined again; a cut edge stands half a reveal off the owned front, as a seam between two
 * fronts does. Rows are numbered bottom to top, then left to right, in each bay. The rectangles are the ones the drawings
 * read (kitchen/owned-fronts.ts), so a door and a fitting's front never disagree. A kitchen installation strip, end
 * panel or worktop fixture has none. A wardrobe's or storage piece's fittings own no front: its door spaces are its
 * openings.
 */
export function doorSpaces(studioCtx: StudioContext, design: EditorDesign, columns: DoorColumns = 'every upright'): DoorOpening[] {
    if (!fittingsShowFronts(design)) return cabinetOpenings(studioCtx, design, columns);
    // An installation strip, an end panel and a sink, hob or wall shelf on its own have no inside to close.
    const unit = kitchenUnit(design.unit);
    if (unit.installation || unit.fixture) return [];
    const owned = [...ownedFrontRects(studioCtx, design), ...fixedTopFronts(studioCtx, design)];
    const areas = openingsAtBoards(studioCtx, design, owned, columns);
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
export function cabinetDoors(studioCtx: StudioContext, design: EditorDesign, columns?: DoorColumns): CabinetDoor[] {
    return groupOpenings(doorSpaces(studioCtx, design, columns), resolveFronts(studioCtx, design).leaves, doorJoinAcross(studioCtx, design)).map(g => ({ ...g, of: doorLeafCount(studioCtx, design, g) }));
}

/** Whether each side of a door over `area` holds its hinges: long enough for them (under a slope the lower one may not be),
 * and with a board standing at it up to near its top. An outer side and a partition always stand there; an upright inside a bay
 * only over its own height, so a door over it has none on that side. */
export function hingeSides(studioCtx: StudioContext, design: EditorDesign, area: DoorArea): { readonly left: boolean; readonly right: boolean } {
    const stock = wardrobePanelThickness(studioCtx, design), floor = interiorFloorOf(studioCtx, design), high = doorSides(studioCtx, design, area);
    const insides = sectionInsides(studioCtx, design), end = insides.at(-1)!.x1;
    const beside = (x: number, board: number) => Math.abs(x - board) < stock;
    const holds = (x: number, y: number) => {
        if (y - area.y0 < HINGE_LEAST_EDGE - 1e-9) return false;
        if ([...insides.map(({ x0 }) => x0 - stock / 2), end + stock / 2].some(board => beside(x, board))) return true;
        const line = design.dividers.filter(d => d.orientation !== 'horizontal' && insides[d.i] !== undefined && beside(x, insides[d.i]!.x0 + d.x!)).map(d => dividerBoardRect(studioCtx, design, d));
        return line.some(r => Math.min(y, floor + r.y1) - Math.max(area.y0, floor + r.y0) >= HINGE_LEAST_EDGE) && y - Math.max(...line.map(r => floor + r.y1)) <= HINGE_LEAST_EDGE;
    };
    return { left: holds(area.x0, high.left), right: holds(area.x1, high.right) };
}

/** The leaves hung in a cabinet's doors: each door (one opening, or several joined) split into its leaf count, equal
 * leaves a reveal apart. A single leaf hinges as set, else under a slope on its higher side, the one it can open on
 * (higherSide), else as the cabinet hangs its doors (doorHingeSide); a pair hinges
 * outward and meets in the middle, so the handles meet there too. A leaf is named by its door's first opening. */
export function cabinetDoorLeaves(studioCtx: StudioContext, design: EditorDesign): DoorLeaf[] {
    const fit = doorFit(studioCtx, design), { leaves: settings } = resolveFronts(studioCtx, design), materials = resolveMaterials(design);
    const auto = design.doorHang !== 'left' && design.doorHang !== 'right', bays = sectionWidths(studioCtx, design).length;
    const sideOf = (opening: DoorOpening) => {
        const side = (auto ? higherSide(studioCtx, design, opening) : null) ?? doorHingeSide(opening, design, bays), other = side === 'left' ? 'right' : 'left';
        const holds = hingeSides(studioCtx, design, opening);
        return !holds[side] && holds[other] ? other : side;
    };
    const leaves = cabinetDoors(studioCtx, design).flatMap(({ openings: _covered, of, ...opening }) => {
        const key = leafKey(opening.bay, opening.row), width = opening.x1 - opening.x0, each = leafWidth(width, of, fit.reveal);
        return Array.from({ length: of }, (_, leaf): DoorLeaf => {
            const x0 = opening.x0 + leaf * (each + fit.reveal), x1 = leaf === of - 1 ? opening.x1 : x0 + each;
            // Only a single-leaf opening has uprights on both edges; in a 2-door pair each leaf can only hinge on its outer upright.
            const set = of === 1 ? (settings[leafKey(opening.bay, opening.row, leaf)]?.hinge ?? settings[key]?.hinge) : undefined;
            const hinge = set ?? (of === 1 ? sideOf(opening) : leaf < of / 2 ? 'left' : 'right');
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
        if (l.of !== 1 || settings[lkey]?.hinge || settings[key]?.hinge || higherSide(studioCtx, design, l)) return l;
        const h = resolveLeafHandle(studioCtx, materials, l.handle);
        if (h.none || !handleOnEdge(h.kind)) return l;
        const handleX = l.hinge === 'left' ? l.x1 : l.x0, otherX = l.hinge === 'left' ? l.x0 : l.x1;
        const hitsHinge = (x: number) => leaves.some(o => o !== l && o.y0 < l.y1 && o.y1 > l.y0 && Math.abs((o.hinge === 'left' ? o.x0 : o.x1) - x) < 1.5);
        return hitsHinge(handleX) && !hitsHinge(otherX) && hingeSides(studioCtx, design, l)[l.hinge === 'left' ? 'right' : 'left'] ? { ...l, hinge: l.hinge === 'left' ? 'right' : 'left' } : l;
    });
}
