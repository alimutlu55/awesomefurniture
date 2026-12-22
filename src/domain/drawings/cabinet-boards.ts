import type { AssemblyStage, MountTarget } from '../hardware/hardware-types';
import { backBoards } from '../make/back-construction';
import type { FaceWidth } from '../kitchen/corner-widths';
import { kitchenFrontThickness, singleBoardSpec } from '../kitchen/installation-parts';
import { defaultMaterials, resolveMaterials } from '../materials/configured-materials';
import { findDecor, knownDecors } from '../materials/decor-catalog';
import { stocksOf } from '../materials/material-stocks';
import { hasStockBackedRole } from '../make/board-values';
import { fitsStock, stockSheetOf, type StockSheetSize } from '../make/stock-sheet';
import { depthSlopedTopBoards, depthSlopedUpright, frontGrain, throughPartition, uprightFrontBand, uprightGrain } from './board-grain';
import type { EditorDesign } from '../wardrobe/editor-design';
import {
  backFaceOf, baseDepthOf, behindInnerFronts, besideInnerFrontDepth, boardDepth, innerFront, partitionSetbackFor, plinthOf, wardrobeBackThickness, wardrobePanelThickness, wardrobeShelfThickness,
} from '../wardrobe/carcass';
import { type BoardPolygon, ceilingPieces, ceilingPolyline, resolveShape, shapeBoards } from '../wardrobe/shape/wardrobe-shape';
import { depthSlopeOf, type DepthSlope } from '../wardrobe/shape/depth-shape';
import { neutralInset } from '../make/formed-method';
import { CORNER_STEPS, cornerCurve, cornerInnerBend, cornerLength } from '../wardrobe/shape/corners';
import { doorFit, doorBottom, doorTop, fittingDepthOf, frontInside, leafThickness, partitionInside } from '../wardrobe/door-layout';
import { drawerSpacers, hingesInTheWay, type HingesInTheWay } from '../wardrobe/hinge-spacers';
import { isShoeTray, TRAY_FRONT, trayFrontHeight } from '../wardrobe/shoe-tray';
import type { FittingKind } from '../wardrobe/fittings';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { fittingPanels, sectionDividerBoards, sectionUprights } from '../geometry/shared-board-spans';
import { kitchenShelfSpan } from '../kitchen/kitchen-shelves';
import { pulloutRoomIn, seatHeight } from '../kitchen/kitchen-seats';
import { frontRevealOf, innerFrontFit, innerFrontThickness } from '../wardrobe/front-values';
import { frontMotionKind, overlaysFronts, piecefronts } from './fronts';
import { hingePosts } from './hinge-posts';
import { FRONT_TYPES } from '../wardrobe/front-types';
import { frontsBehindDoors } from '../wardrobe/door-contents';
import { drawerFrontForm, overlayDrawerFront } from '../wardrobe/drawer-fronts';
import { infillCm, infillRects } from '../wardrobe/sliding-doors';
import { pieceMethodBoards, pieceMethodCarcass, pieceSidesFrom } from '../make/method-parts';
import { baseSpan, bottomCornerBands, outerBottomPolyline, sideFrom } from '../wardrobe/shape/bottom-profile';
import type { P } from './drawing';
import { withContour, type BoardContour, type BoardForm } from './board-shape';
import { frontOwn, frontStyleMark, pieceFront, type FrontOwn } from '../wardrobe/made-fronts';
import { bandingFromCode, edgeCodeFromBanding, type EdgeBandMap } from '../factory/part-edges';
import type { StudioContext } from '../catalog/studio-context';
import type { CutFor } from './cut-for';
/** What a board is cut from. */
export type BoardStock = 'carcass' | 'back' | 'front' | 'door' | 'shelf' | 'plinth';

/**
 * One board of a cabinet as it is built, centimetres: across its width from the left face (`x`), up from its bottom
 * (`y`) and through its depth from the back (`z`). A board under a sloped top carries its front outline (`outline`);
 * otherwise it is the box `x0..x1 × y0..y1 × z0..z1`. `cut` is its cutting size, length along the grain first, and
 * `edges` its edge banding: how many long and short edges (L1 = one long edge, L2 W2 = all four).
 */
export interface Board extends FrontOwn {
  readonly name: string;
  readonly decorId?: string | undefined;
  readonly stock: BoardStock;
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z0: number; readonly z1: number;
  readonly outline?: readonly P[] | undefined;
  /** Side-elevation `(z, y)` outline for boards sloped front-to-back (attic eaves top, trapezoidal sides/partitions). */
  readonly sideOutline?: readonly P[] | undefined;
  /** Its face is a rectangle with rounded corners, cut on a CNC (board-shape.ts). */
  readonly contour?: BoardContour | undefined;
  /** It is formed to a curve about the depth: a rounded carcass corner (board-shape.ts); `outline` is its band. */
  readonly form?: BoardForm | undefined;
  readonly cut: { readonly length: number; readonly width: number; readonly thickness: number };
  /** Material removed from the stock envelope, in board/world-local coordinates. */
  readonly machining?: readonly { readonly outline: readonly P[]; readonly z0: number; readonly z1: number; readonly kind: 'rebate' | 'groove' }[];
  readonly edges: string;
  /** Physical per-edge banding map in the board's local `(u, v)` grain/across frame (factory/part-edges.ts). */
  readonly banding?: EdgeBandMap | undefined;
  readonly note?: string | undefined;
  readonly cutFor?: CutFor | undefined;
  /** The fitting whose own front it is (a drawer front inside a wardrobe). */
  readonly kind?: FittingKind | undefined;
  /** A drawer front a door covers (door-contents.ts frontsBehindDoors): a plain board with a finger grip, no handle (D4). */
  readonly behindDoor?: boolean | undefined;
  /** A drawer front over the carcass, where no door covers it on a piece set to overlay (wardrobe/drawer-fronts.ts). */
  readonly overlay?: boolean | undefined;
  /** A front's made style (made-fronts.ts frontStyleMark): its id, and its label as Make and the cut list name it (Shaker
   * 80/8); absent on a plain slab and on every other board. */
  readonly styleKey?: string | undefined;
  readonly styleLabel?: string | undefined;
  /** Held by its own fittings, joined to no board (a plinth board clipped onto legs, B28): Make sets out no connector
   * between it and the boards it touches, and puts it in in the stage those fittings go in (their entry's). */
  readonly clipped?: AssemblyStage | undefined;
  /** A loose shelf made shorter: the ends that stand on no board (attachments.js boardRun). The back is nailed into its
   * edge to hold it there (make-joints.ts backFixing); with no back it is held by nothing (make-verify.ts). */
  readonly openEnds?: readonly ('left' | 'right')[] | undefined;
}

const span = (pts: readonly P[], axis: 'x' | 'y') => Math.max(...pts.map(p => p[axis])) - Math.min(...pts.map(p => p[axis]));
/** A board's cutting size from its extent: the thinnest way is its thickness; its length runs with the grain, across
 * the cabinet for a horizontal board (`x`), upright for a side, partition, back or front (`y`), front to back for a bearer (`z`). */
/** The board's function in the assembly, independent of its stock and display name. */
export type BoardRole = Exclude<MountTarget, 'wall' | 'floor' | 'worktop'>
  | 'fixed-front' | 'end-panel' | 'drawer-bottom' | 'sliding-door' | 'sliding-infill';
export interface MountedBoard extends Board { readonly role: BoardRole }

/** Makes one board, its cutting size from its extent (`board`): what a method's parts builder is given (method-parts.ts). */
export type BoardMaker = typeof board;
function board(name: string, stock: BoardStock, role: BoardRole, box: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }, edges: string, grain: 'x' | 'y' | 'z', extra: Partial<Board> = {}): MountedBoard {
  const extent = { x: box.x1 - box.x0, y: box.y1 - box.y0, z: box.z1 - box.z0 }, thin = (Object.keys(extent) as ('x' | 'y' | 'z')[]).sort((a, b) => extent[a] - extent[b])[0]!;
  const along = grain === thin ? (grain === 'x' ? 'y' : 'x') : grain, across = (['x', 'y', 'z'] as const).find(k => k !== along && k !== thin)!;
  const banding = extra.banding ?? bandingFromCode(edges, 0, extra.decorId);
  const edgeCode = extra.banding ? edgeCodeFromBanding(extra.banding) : edges;
  return { name, stock, role, ...box, cut: { length: extent[along], width: extent[across], thickness: extent[thin] }, edges: edgeCode, banding, ...extra };
}

/** The outline of an upright board from `y0` up to the underside of the top over x0..x1 (shaped tops cut it to slope). */
function underTop(studioCtx: StudioContext, design: EditorDesign, x0: number, x1: number, y0: number): P[] {
  const pieces = ceilingPieces({ ...resolveShape(studioCtx, design), back: undefined }, wardrobePanelThickness(studioCtx, design));
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, ...ceilingPolyline(pieces, x0, x1).reverse()];
}
/** An upright under the top: its box, and its outline (front or side trapezoid under a depth slope). */
function upright(studioCtx: StudioContext, name: string, stock: BoardStock, role: BoardRole, design: EditorDesign, x0: number, x1: number, y0: number, z0: number, z1: number, edges: string, decorId?: string, depthSlope?: DepthSlope) {
  if (depthSlope?.kind === 'planar' && stock !== 'back') {
    return depthSlopedUpright(studioCtx, board, name, stock, role, { x0, x1, y0, z0, z1 }, edges, decorId, depthSlope);
  }
  const grain = stock === 'back' ? 'y' : uprightGrain(studioCtx, decorId);
  const outline = underTop(studioCtx, design, x0, x1, y0), top = Math.max(...outline.map(p => p.y)), sloped = span(outline.slice(2), 'y') > .05;
  return board(name, stock, role, { x0, x1, y0, y1: top, z0, z1 }, edges, grain, {
    ...uprightFrontBand(grain, edges, decorId),
    ...(sloped ? { outline, note: 'cut to the top, see Inside' } : {}),
  });
}

/** The back over x0..x1: from the underside (up a rounded bottom corner's outer line, bottom-profile.ts) to the top. */
function backUpright(studioCtx: StudioContext, design: EditorDesign, x0: number, x1: number, sidesFrom: number, back: number, depthSlope?: DepthSlope): MountedBoard {
  if (depthSlope?.kind === 'planar') {
    const y1 = Math.min(depthSlope.underAt(0), depthSlope.underAt(back));
    return board('Back', 'back', 'back', { x0, x1, y0: plinthOf(design), y1, z0: 0, z1: back }, '—', 'y');
  }
  const standing = upright(studioCtx, 'Back', 'back', 'back', design, x0, x1, plinthOf(design), 0, back, '—');
  const under = outerBottomPolyline(studioCtx, design, sidesFrom, x0, x1);
  if (span(under, 'y') <= .05) return standing;
  const outline = [...under, ...underTop(studioCtx, design, x0, x1, 0).slice(2)];
  return board('Back', 'back', 'back', { x0, x1, y0: Math.min(...under.map(p => p.y)), y1: standing.y1, z0: 0, z1: back }, '—', 'y', { outline, note: 'cut to the corners, see Inside' });
}
/** A rounded corner's formed board: its band as its outline, its form, and its cut the length along the line it bends about
 * (`neutralInset`: a kerfed board's skin, else its middle) by the depth. */
function formedCorner(b: Pick<BoardPolygon, 'points' | 'corner' | 'side'>, at: 'top' | 'bottom', stock: number, d: number, box: MountedBoard, inset: number): MountedBoard {
  const corner = b.corner!, n = CORNER_STEPS, line = b.points.slice(0, n + 1), developed = cornerLength(corner, inset);
  return { ...box, outline: b.points, cut: { length: developed, width: d, thickness: stock }, note: `formed, ${cornerCurve(corner.curve).label.toLowerCase()} corner`,
    form: { ...corner, corner: `${at}${b.side === 'left' ? 'Left' : 'Right'}`, line, developed, innerBend: cornerInnerBend(corner, stock) } };
}
/** A formed board's box: the extent of its band. */
function bandBox(points: readonly P[]) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** The centre lines of the partitions between bays, from the left face. */
function partitionLines(widths: readonly number[], thickness: number): number[] {
  const lines: number[] = [];
  widths.slice(0, -1).reduce((x, sw) => { lines.push(x + sw + thickness / 2); return x + sw + thickness; }, thickness);
  return lines;
}

/**
 * A board across the piece from `x0` to `x1` (`make` builds it): one board, or, when that is larger than a stock sheet
 * (D9), split over the partition nearest the middle of the span, and again, until each piece fits. A span with no
 * partition left to split over, or only one at its end (under a step of the top), stays whole (the manufacturing check
 * refuses it). `sheet` is the piece's own (`stockSheetOf`).
 *
 * `gap` is how far each piece stops short of the partition's centre line. The back and the plinth rails meet on it
 * (0): the back is nailed or grooved into the partition as into the sides, and each rail end has its own bearer. The
 * top and the base stop at the partition's faces (half a board): it runs through between them, so each piece is joined
 * into its face like a shelf. Two boards sharing its 18 mm edge would leave 9 mm for each, and a connector 1 mm from a face.
 */
function overPartitions(studioCtx: StudioContext, x0: number, x1: number, lines: readonly number[], decor: string, sheet: StockSheetSize, make: (x0: number, x1: number) => MountedBoard, gap = 0): MountedBoard[] {
  // No piece shorter than 5 cm is left at an end: any riser is thinner.
  const whole = make(x0, x1), inside = lines.filter(x => x - gap > x0 + 5 && x + gap < x1 - 5);
  if (!inside.length || fitsStock(studioCtx, Math.round(whole.cut.length * 10), Math.round(whole.cut.width * 10), decor, sheet)) return [whole];
  const middle = (x0 + x1) / 2, at = inside.reduce((a, b) => Math.abs(b - middle) < Math.abs(a - middle) ? b : a);
  return [...overPartitions(studioCtx, x0, at - gap, lines, decor, sheet, make, gap), ...overPartitions(studioCtx, at + gap, x1, lines, decor, sheet, make, gap)];
}
/** The partition lines a run of split boards meets at: between each board and the next. */
const seamsOf = (boards: readonly Board[]) => boards.slice(0, -1).map((b, i) => (b.x1 + boards[i + 1]!.x0) / 2);
const near = (lines: readonly number[], x: number) => lines.some(v => Math.abs(v - x) < .01);

/** Designs saved before B72: a part whose thickness was set before its role was stock-backed has no saved stock, so it is
 * picked as the design is read, the carcass family's first stock at that thickness among every known item (retired ones
 * included, in catalog order). A stock a business adds or retires can move it; a part saved since keeps its `decorId`. */
export function legacyPartStock(studioCtx: StudioContext, carcassDecorId: string, thicknessMm: number): string | undefined {
  return stocksOf(knownDecors(studioCtx), carcassDecorId, 'carcass').find(item => item.thicknessMm === thicknessMm)?.id;
}

/**
 * Every board of a piece as the 3D view builds it (frame-geometry.ts, fitting-renderer.ts, kitchen fronts): the top
 * boards over the sides, the sides standing under them, the base board between the sides from the back board's face
 * to the partition setback, the back between the sides, the plinth as a frame, the partitions, the boards of the
 * fittings and the shelves, the fronts or doors, and a wardrobe drawer's own front. A kitchen run's worktop and plinth
 * belong to the run, not to a unit. Where a door's hinges stand in the way of what pulls out behind it, the piece is cut
 * again with strips that hold it clear of them (hinge-spacers.ts).
 */
export function cabinetBoards(studioCtx: StudioContext, design: EditorDesign, faceWidths: readonly FaceWidth[] = []): MountedBoard[] {
  const plain = cutBoards(studioCtx, design, faceWidths, []), doors = overlaysFronts(design) ? [] : hingesInTheWay(studioCtx, design, plain, piecefronts(studioCtx, design, faceWidths).fronts);
  return doors.length ? cutBoards(studioCtx, design, faceWidths, doors) : plain;
}

function cutBoards(studioCtx: StudioContext, design: EditorDesign, faceWidths: readonly FaceWidth[], hingesMet: readonly HingesInTheWay[]): MountedBoard[] {
  const slab = singleBoardSpec(studioCtx, design);
  if (slab) return [slab];
  // A piece whose fittings show fronts over its carcass (a kitchen unit's) seats them and cuts their fronts (below); its
  // base is its methods', as every piece's.
  const overlay = overlaysFronts(design);
  const { w, d } = design, lift = plinthOf(design), out: MountedBoard[] = [];
  const shelfThickness = wardrobeShelfThickness(studioCtx, design);
  const stock = wardrobePanelThickness(studioCtx, design), back = wardrobeBackThickness(studioCtx, design);
  const sidesFrom = pieceSidesFrom(design), part = baseDepthOf(studioCtx, design), inside = frontInside(studioCtx, design), fit = fittingDepthOf(studioCtx, design);
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(studioCtx, () => editing), widths = geometry.widths(), iy = lift + stock;
  const lines = partitionLines(widths, stock), materials = resolveMaterials(design), carcass = materials.carcassDecorId, shelfDecor = materials.shelfDecorId;
  const innerFit = innerFrontFit(design), sheet = stockSheetOf(design);
  // The drawers a door covers, drawer by drawer: one in a space with no door is on show, whatever the rest has.
  const behindDoors = frontsBehindDoors(studioCtx, design, widths);
  const stockBackedCarcassOrShelf = hasStockBackedRole(design, 'carcass') || hasStockBackedRole(design, 'shelf');
  const partStockDecorId = (studioCtx: StudioContext, part: { thicknessMm?: number | undefined; decorId?: string | undefined }, fallbackDecor?: string): string | undefined => {
    if (part.decorId) return part.decorId;
    if (part.thicknessMm === undefined) return fallbackDecor;
    if (!stockBackedCarcassOrShelf) return undefined;
    if (shelfDecor && findDecor(studioCtx, shelfDecor)?.thicknessMm === part.thicknessMm) return shelfDecor;
    if (findDecor(studioCtx, carcass)?.thicknessMm === part.thicknessMm) return carcass;
    return legacyPartStock(studioCtx, carcass, part.thicknessMm);
  };
  // Where a split top or base stops either side of a partition, that partition runs through it (overPartitions).
  const topSeams = new Map<number, number>();
  const resolvedShape = resolveShape(studioCtx, design);
  const depthSlope = depthSlopeOf(resolvedShape, d, stock);
  if (depthSlope.kind === 'planar') {
    const { boards: pieces, y1 } = depthSlopedTopBoards(board, (a, z, mk) => overPartitions(studioCtx, a, z, lines, carcass, sheet, mk, stock / 2), w, d, stock, depthSlope);
    for (const x of seamsOf(pieces)) topSeams.set(Math.round(x * 100), y1);
    out.push(...pieces);
  } else for (const b of shapeBoards(resolvedShape, stock)) {
    const sloped = Math.abs(b.points[0]!.y - b.points[1]!.y) > .05, run = Math.hypot(b.points[1]!.x - b.points[0]!.x, b.points[1]!.y - b.points[0]!.y);
    const x0 = Math.min(...b.points.map(p => p.x)), x1 = Math.max(...b.points.map(p => p.x)), y0 = Math.min(...b.points.map(p => p.y)), y1 = Math.max(...b.points.map(p => p.y));
    const name = b.kind === 'riser' ? 'Top riser' : 'Top';
    // A rounded corner: one board formed to its curve, cut flat to its developed length (corner-boards.ts, D2).
    if (b.corner) { out.push(formedCorner(b, 'top', stock, d, board('Corner', 'carcass', 'top', { x0, x1, y0, y1, z0: 0, z1: d }, 'L1', 'x'), neutralInset(design, stock))); continue; }
    if (sloped) out.push({ ...board(name, 'carcass', 'top', { x0, x1, y0, y1, z0: 0, z1: d }, 'L1', 'x', { outline: b.points, note: 'sloped, ends cut to the angle' }),
      cut: { length: run, width: d, thickness: stock } });
    else if (b.kind === 'riser') out.push(board(name, 'carcass', 'partition', { x0, x1, y0, y1, z0: 0, z1: d }, 'L1', 'x'));
    else {
      const pieces = overPartitions(studioCtx, x0, x1, lines, carcass, sheet, (a, z) => board(name, 'carcass', 'top', { x0: a, x1: z, y0, y1, z0: 0, z1: d }, 'L1', 'x'), stock / 2);
      for (const x of seamsOf(pieces)) topSeams.set(Math.round(x * 100), y1);
      out.push(...pieces);
    }
  }
  // The bottom as one profile (bottom-profile.ts): a side stands on a rounded bottom corner's formed board, the base
  // spans between them; with none, the sides start where the methods start them and the base spans between the sides.
  out.push(upright(studioCtx, 'Side', 'carcass', 'side', design, 0, stock, sideFrom(studioCtx, design, sidesFrom, 'left'), 0, d, 'L1', carcass, depthSlope),
    upright(studioCtx, 'Side', 'carcass', 'side', design, w - stock, w, sideFrom(studioCtx, design, sidesFrom, 'right'), 0, d, 'L1', carcass, depthSlope));
  const methods = { design, studioCtx, stock, inside, board, across: (x0: number, x1: number, make: (x0: number, x1: number) => MountedBoard) => overPartitions(studioCtx, x0, x1, lines, carcass, sheet, make) };
  // The carcass the piece's methods build (method-parts.ts): its top and sides as they stand (rails under a worktop, the
  // sides through), the top over the sides where none reshapes them.
  out.splice(0, out.length, ...pieceMethodCarcass(out, methods));
  const baseRun = baseSpan(studioCtx, design, sidesFrom);
  const bases = overPartitions(studioCtx, baseRun.x0, baseRun.x1, lines, carcass, sheet, (x0, x1) => board('Base', 'carcass', 'base', { x0, x1, y0: lift, y1: lift + stock, z0: part.z0, z1: part.z1 }, 'L1', 'x'), stock / 2);
  const baseSeams = seamsOf(bases);
  out.push(...bases);
  for (const band of bottomCornerBands(studioCtx, design, sidesFrom))
    out.push(formedCorner(band, 'bottom', stock, d, board('Corner', 'carcass', 'base', { ...bandBox(band.points), z0: 0, z1: d }, 'L1', 'x'), neutralInset(design, stock)));
  out.push(...overPartitions(studioCtx, stock, w - stock, lines, materials.backingDecorId ?? carcass, sheet, (x0, x1) => backUpright(studioCtx, design, x0, x1, sidesFrom, back, depthSlope)));
  // The base the piece's methods build (method-parts.ts): a plinth frame's rails and bearers, legs' own plinth board.
  out.push(...pieceMethodBoards(methods));
  let bayL = stock;
  widths.forEach((sw, i) => {
    if (i < widths.length - 1) {
      // A partition a split base or top stops at runs through it: down to the base's underside, up to the top's face.
      const line = bayL + sw + stock / 2, from = near(baseSeams, line) ? lift : iy, through = topSeams.get(Math.round(line * 100));
      // Behind sliding doors a partition stops behind their tracks; behind hinged/glass doors it runs flush to the front.
      const between = boardDepth(d, partitionSetbackFor(design) + partitionInside(studioCtx, design), back);
      const standing = upright(studioCtx, 'Partition', 'carcass', 'partition', design, bayL + sw, bayL + sw + stock, from, between.z0, between.z1, 'L1', carcass, depthSlope);
      const partBox = { x0: standing.x0, x1: standing.x1, y0: from, y1: through ?? standing.y1, z0: between.z0, z1: between.z1 };
      out.push({ ...(through === undefined ? standing : throughPartition(studioCtx, board, partBox, carcass, depthSlope)), cutFor: { afterBay: i } });
    }
    const lay = geometry.computeLayout(i), items = design.secs[i] ?? [];
    if (overlay) {
      lay.forEach((pos, j) => {
        const seat = seatHeight(items[j]!.k, pos.y0, iy, stock);
        // A fitting over another fitting stands on a fixed shelf of its own, and a pull-out frame brings the boards its
        // runners need (kitchen-seats.ts), joined between the sides as the base is.
        for (const s of [...seat ? [{ y0: pos.y0, y1: pos.y0 + seat }] : [], ...pulloutRoomIn(items, lay, j, { floor: iy, ceiling: design.h - stock, stock }).boards])
          out.push(board('Shelf', 'carcass', 'shelf', { x0: bayL + pos.off, x1: bayL + pos.off + pos.w, ...s, z0: backFaceOf(studioCtx, design), z1: part.z1 }, 'L1', 'x', { note: 'fixed', cutFor: { item: [i, j] } }));
      });
    } else {
      const rects = geometry.sectionDividers(i).map(q => ({ ...geometry.dividerRect(q), orientation: q.orientation })), shared = sectionDividerBoards(rects, iy);
      const panels = fittingPanels(lay.map((q, j) => ({ ...q, k: items[j]!.k, thickness: wardrobeShelfThickness(studioCtx, design, items[j]) })), iy,
        (x0, x1) => iy + geometry.ceilingTop(i, x0, x1), shared, sectionUprights(sw, rects, iy), shelfThickness, b => geometry.boardUnder(i, b));
      panels.forEach((p, j) => {
        const it = items[j]!, pos = lay[j]!;
        const frontStock = innerFrontThickness(studioCtx, design, it), item = [i, j] as const;
        // A drawer with no door over it on a piece set to overlay shows its front over the carcass (drawer-fronts.ts); any
        // other drawer's front is set inside it.
        const form = drawerFrontForm(design, i, j, behindDoors);
        const front = form === 'inner' ? innerFront(d, p.front.y0, p.front.y1 - p.front.y0, innerFit, inside, frontStock) : null;
        // A shoe pull-out's upstand stands where a drawer's inner front would, in the interior's board (shoe-tray.ts): Make
        // builds its low tray box behind it.
        const tray = isShoeTray(it.k) ? innerFront(d, p.front.y0, trayFrontHeight(), innerFit, inside, stock) : null, inner = front ?? tray;
        if (form === 'overlay') {
          const x0 = bayL + pos.off, x1 = x0 + pos.w;
          const extent = overlayDrawerFront(studioCtx, design, { x0, x1, y0: p.front.y0, y1: p.front.y1, atLeft: Math.abs(x0 - stock) < .05, atRight: Math.abs(x1 - (w - stock)) < .05,
            floor: iy, ceiling: iy + geometry.ceilingTop(i, pos.off, pos.off + pos.w), under: p.bottom.length > 0, over: p.top.length > 0, stock }, frontStock);
          const decorId = it.decor ?? (it.f ? defaultMaterials(it.f).frontDecorId : undefined);
          out.push(board('Drawer front', 'front', 'front', extent, 'L2 W2', frontGrain(studioCtx, decorId ?? materials.frontDecorId), { kind: it.k, cutFor: { item }, overlay: true, ...(decorId ? { decorId } : {}),
            ...frontStyleMark(studioCtx, design, { ...extent, decorId, ...frontOwn(it) }) }));
        }
        // The boards over and under a drawer stop behind its front (carcass.ts).
        const deck = inner ? besideInnerFrontDepth(d, inside, backFaceOf(studioCtx, design), innerFit, front ? frontStock : stock) : fit;
        const itemShelfDecor = partStockDecorId(studioCtx, it, shelfDecor), shelfExtra = { cutFor: { item }, ...(itemShelfDecor ? { decorId: itemShelfDecor } : {}) };
        for (const s of [...p.top, ...p.bottom]) out.push(board('Shelf', 'carcass', 'shelf', { x0: bayL + s.x0, x1: bayL + s.x1, y0: s.y0, y1: s.y1, z0: deck.z0, z1: deck.z1 }, 'L1', 'x', shelfExtra));
        // The side a drawer stack's runners are screwed to where it has no upright (shared-board-spans.ts).
        for (const s of p.side) out.push(board('Divider', 'carcass', 'partition', { x0: bayL + s.x0, x1: bayL + s.x1, y0: s.y0, y1: s.y1, z0: deck.z0, z1: deck.z1 }, 'L1', 'y', { cutFor: { item } }));
        // What pulls out stands clear of the hinges of the door over it, its runners on the strip beside it.
        const clear = (y0: number, y1: number) => {
          const sp = drawerSpacers(hingesMet, { x0: bayL + pos.off, x1: bayL + pos.off + pos.w, y0, y1 }, deck.z0, [...p.top, ...p.bottom]);
          for (const s of sp.strips) out.push(board('Hinge spacer', 'carcass', 'partition', s, 'L1', 'y', { cutFor: { item } }));
          return sp;
        };
        if (tray) {
          const sp = clear(tray.y0, tray.y1);
          out.push(board(TRAY_FRONT, 'carcass', 'drawer-box', { x0: bayL + pos.off + sp.left + innerFit.side, x1: bayL + pos.off + pos.w - sp.right - innerFit.side, y0: tray.y0, y1: tray.y1,
            z0: tray.z0, z1: tray.z1 }, 'L1', 'x', { kind: it.k, cutFor: { item }, ...(it.tray === 'angled' ? { note: 'angled tray, on angled runner brackets' } : {}) }));
        }
        if (front) {
          const sp = clear(front.y0, front.y1);
          const extent = { x0: bayL + pos.off + sp.left + innerFit.side, x1: bayL + pos.off + pos.w - sp.right - innerFit.side, y0: front.y0, y1: front.y1, z0: front.z0, z1: front.z1 };
          // Its decor as the 3D view draws its face: the drawer's own (the Finish panel's), else its legacy finish's front decor.
          const decorId = it.decor ?? (it.f ? defaultMaterials(it.f).frontDecorId : undefined), behind = behindDoors.has(i + '.' + j), door = behindDoors.get(i + '.' + j);
          // A drawer's front on show is made in the piece's style (made-fronts.ts); behind doors it is a plain board.
          const style = behind ? {} : frontStyleMark(studioCtx, design, { ...extent, decorId, ...frontOwn(it) });
          out.push(board('Drawer front', 'front', 'front', extent, 'L2 W2', frontGrain(studioCtx, decorId ?? materials.frontDecorId), { kind: it.k, cutFor: { item, ...(door ? { behind: door } : {}) }, ...(decorId ? { decorId } : {}),
            ...(behind ? { note: 'finger grip', behindDoor: true } : {}), ...style }));
        }
      });
    }
    // A loose board in the bay, a kitchen unit's included: a divider is what a door between two spaces hinges on.
    for (const q of geometry.sectionDividers(i)) {
      const r = geometry.visibleRect(q), cutFor = { divider: editing.dividers.indexOf(q) }, shelf = q.orientation === 'horizontal', z1 = behindInnerFronts({ x0: bayL + r.x0, x1: bayL + r.x1, y0: iy + r.y0, y1: iy + r.y1 }, fit.z1, out);
      const dividerDecor = partStockDecorId(studioCtx, q, shelf ? shelfDecor : undefined);
      // A loose shelf on pins rests between the boards beside it, clear of them and of the front as a kitchen shelf is.
      if (shelf && q.held === 'pins') {
        const span = kitchenShelfSpan(studioCtx, design, bayL + r.x0, bayL + r.x1);
        out.push(board('Shelf', 'shelf', 'shelf', { x0: span.x0, x1: span.x1, y0: iy + r.y0, y1: iy + r.y1, z0: Math.max(fit.z0, span.z0), z1: Math.min(z1, span.z1) }, 'L1', 'x',
          { note: 'adjustable', cutFor, ...(dividerDecor ? { decorId: dividerDecor } : {}) }));
        continue;
      }
      // A shelf someone made shorter than its run stands on a board at one end only.
      const run = shelf ? geometry.boardRun(editing.dividers.indexOf(q)) : null, stored = geometry.dividerRect(q);
      const openEnds = run ? [...(stored.x0 > run.lo + .05 ? ['left' as const] : []), ...(stored.x1 < run.hi - .05 ? ['right' as const] : [])] : [];
      out.push(board(shelf ? 'Shelf' : 'Divider', 'carcass', shelf ? 'shelf' : 'partition',
        { x0: bayL + r.x0, x1: bayL + r.x1, y0: iy + r.y0, y1: iy + r.y1, z0: fit.z0, z1 }, 'L1', shelf ? 'x' : 'y',
        { cutFor, ...(dividerDecor ? { decorId: dividerDecor } : {}), ...(openEnds.length ? { openEnds } : {}) }));
    }
    bayL += sw + stock;
  });
  const { fronts } = piecefronts(studioCtx, design, faceWidths);
  // A door hinged where no upright is in reach hangs on a hinge post set there (hinge-posts.ts).
  for (const p of hingePosts(fronts, out, wardrobePanelThickness(studioCtx, design), d)) out.push(board('Hinge post', 'carcass', 'partition', p, 'L1', 'y'));
  for (const [front, f] of fronts.entries()) {
    // An appliance's own front and an open shelf's opening are not cut (front-types.ts `cut`).
    if (!f.type || !FRONT_TYPES[f.type].cut || f.own) continue;
    // A kitchen fitting's own front (a door of the unit is a leaf below, cut as a wardrobe's is).
    if (overlay && f.bay === undefined) {
      const gap = f.installation ? 0 : frontRevealOf(design) / 2, box = { x0: f.x0 + gap, x1: f.x1 - gap, y0: f.y0 + gap, y1: f.y1 - gap };
      // A front in its own decor (the fitting's) is cut from it, in the unit's front thickness, as the 3D view draws it.
      const own = f.decorId ? { decorId: f.decorId } : {}, style = f.installation ? {} : frontStyleMark(studioCtx, design, { ...box, ...own, ...frontOwn(f) });
      out.push(board(f.name, 'front', frontMotionKind(f) ? 'front' : 'fixed-front', { ...box, z0: d, z1: d + kitchenFrontThickness(studioCtx, design) },
        'L2 W2', frontGrain(studioCtx, f.decorId ?? materials.frontDecorId), { cutFor: { front }, ...own, ...style }));
      continue;
    }
    // A sliding leaf on its track: a board leaf whole, an aluminium one as the infill of each panel (its frame is
    // hardware, cut from profile: sliding-doors.ts profileCuts).
    if (f.sliding) {
      const l = f.sliding;
      if (l.build === 'board') {
        const style = frontStyleMark(studioCtx, design, { x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, decorId: l.decorId });
        out.push(board('Sliding door', 'door', 'sliding-door', { x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, z0: l.z - l.depth / 2, z1: l.z + l.depth / 2 }, 'L2 W2', frontGrain(studioCtx, l.decorId ?? materials.frontDecorId),
          { cutFor: { front }, ...(l.decorId ? { decorId: l.decorId } : {}), ...style }));
      } else for (const [panel, r] of infillRects(l).entries()) {
        const t = infillCm(studioCtx, r.decorId);
        out.push(board('Sliding door panel', 'door', 'sliding-infill', { x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1, z0: l.z - t / 2, z1: l.z + t / 2 }, '—', frontGrain(studioCtx, r.decorId),
          { cutFor: { front, panel }, decorId: r.decorId, note: 'infill, set in the aluminium frame' }));
      }
      continue;
    }
    // A door leaf stops one reveal under the top (doorTop, as door-renderer.ts draws it); under a slope it is cut to it.
    // A door at the foot of a piece with rounded bottom corners is cut to them too (doorBottom).
    const top = doorTop(studioCtx, design, f.x0, f.x1).map(p => ({ x: p.x, y: Math.min(p.y, f.y1) })), z = d + doorFit(studioCtx, design).standoff, foot = doorBottom(studioCtx, design, f);
    const sloped = Math.max(...top.map(p => p.y)) - Math.min(...top.map(p => p.y)) > .05 || span(foot, 'y') > .05;
    // A leaf in its own decor (a glass or mirror leaf among wood ones) is cut from it, at its thickness.
    const t = leafThickness(studioCtx, design, f), own = f.decorId ? { decorId: f.decorId } : {}, style = frontStyleMark(studioCtx, design, pieceFront(studioCtx, design, f));
    // Where a perpendicular return covers a door (a corner, clipToFaceWidths), that part is a fixed panel.
    const fixed = !frontMotionKind(f);
    const doorBox = { x0: f.x0, x1: f.x1, y0: f.y0, y1: Math.max(...top.map(p => p.y)), z0: z - t / 2, z1: z + t / 2 };
    const doorGrain = frontGrain(studioCtx, f.decorId ?? materials.frontDecorId);
    out.push(board(fixed ? f.name : 'Door', 'door', fixed ? 'fixed-front' : 'door', doorBox, 'L2 W2', doorGrain,
      { cutFor: { front }, ...own, ...style, ...(sloped ? { outline: [...foot, ...top.slice().reverse()], note: span(foot, 'y') > .05 ? 'cut to the corners, see Front' : 'top cut to the slope, see Front' } : {}) }));
  }
  // A front cut to its style's rounded corners takes them as its front outline (board-shape.ts withContour).
  return backBoards(studioCtx, out.map(b => b.contour && !b.outline ? withContour(b, b.contour, 'z') : b), design);
}
