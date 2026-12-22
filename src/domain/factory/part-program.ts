import type { Board } from '../drawings/cabinet-boards';
import { type ContourCorner, type FaceCorner, faceOutline } from '../drawings/board-shape';
import { flatFrame, flatHoles, flatOutline, type FlatHole } from '../make/make-assembly';
import { formedProduction } from '../make/formed-parts';
import { type Groove, type HoleKind, WIDEST_BIT_MM } from '../make/make-joints';
import { cutOnSite, type MakePart, type MakePiece } from '../make/make-parts';
import { edgePreMillOf, hasGrain } from '../make/stock-sheet';
import { frontManufacturingSpec, type FrontFaceOp } from '../wardrobe/made-fronts';
import {
  boardAxes,
  cutSizeFromBanding,
  edgeDeductionsMm,
  edgeMapTag,
  pieceBanding,
  resolveBanding,
  type EdgeBandMap,
  type EdgeBandPolicy,
  type EdgeDeductionsMm,
} from './part-edges';
import { offsetEdges } from '../geometry/polygon-offset';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Unified 6-sided manufacturing operation IR (`PartProgram`) in part-local millimetres.
 *
 * Every downstream factory consumer — layered DXF, HOMAG WoodWOP (.mpr), Biesse (.cix),
 * panel-saw CSVs, shop drawings, and part labels — translates directly from `PartProgram`.
 *
 * Coordinate frame:
 * - `u` along cut length / grain (`0 .. cutLengthMm` in `'pre-edge'` datum, `0 .. finishedLengthMm` in `'finished'`)
 * - `v` across cut width (`0 .. cutWidthMm` in `'pre-edge'` datum, `0 .. finishedWidthMm` in `'finished'`)
 * - `face`: `'top'` (+thin), `'bottom'` (-thin), `'u0'`/`'u1'` (ends), `'v0'`/`'v1'` (long edges)
 */

export type MachineFace = 'top' | 'bottom' | 'u0' | 'u1' | 'v0' | 'v1';
export type ProgramDatum = 'pre-edge' | 'finished';
export type MachineRoute = 'saw' | 'saw-drill' | 'cnc' | 'formed';

export interface Point2Mm { readonly u: number; readonly v: number }

export interface DrillOp {
  readonly kind: 'drill';
  readonly face: MachineFace;
  readonly uMm: number;
  readonly vMm: number;
  /** Distance from the board's bottom face into the thickness for horizontal edge bores; undefined for face bores. */
  readonly zMm?: number | undefined;
  readonly diameterMm: number;
  readonly depthMm: number;
  readonly through: boolean;
  readonly purpose: HoleKind;
}

/** A round hole through the board that no bit is wide enough for (`WIDEST_BIT_MM`): milled round its centre from the top
 * face, the tool inside it. */
export interface RoundOp {
  readonly kind: 'round';
  readonly uMm: number;
  readonly vMm: number;
  readonly diameterMm: number;
  readonly purpose: HoleKind;
}

export interface GrooveOp {
  readonly kind: 'groove';
  readonly face: 'top' | 'bottom';
  readonly u0Mm: number;
  readonly v0Mm: number;
  readonly u1Mm: number;
  readonly v1Mm: number;
  readonly depthMm: number;
  readonly grooveKind: 'groove' | 'rebate' | 'track' | 'drawer-bottom';
}

export interface PocketOp {
  readonly kind: 'pocket';
  readonly face: 'top' | 'bottom';
  readonly u0Mm: number;
  readonly v0Mm: number;
  readonly u1Mm: number;
  readonly v1Mm: number;
  readonly depthMm: number;
  readonly purpose: 'shaker-recess' | 'grip' | 'panel-recess' | 'moulded-border' | 'cutout';
  /** The radius of its four corners: a worktop's cut-out. */
  readonly cornerRadiusMm?: number | undefined;
  readonly profile?: string | undefined;
  readonly archMm?: number | undefined;
}

export interface SlotOp {
  readonly kind: 'slot';
  /** A kerf or a decorative groove is cut in a face; a joint's slot also in an end or an edge. */
  readonly face: MachineFace;
  readonly u0Mm: number;
  readonly v0Mm: number;
  readonly u1Mm: number;
  readonly v1Mm: number;
  /** Distance from the board's bottom face into the thickness for a slot in an end or an edge. */
  readonly zMm?: number | undefined;
  readonly widthMm: number;
  readonly depthMm: number;
  /** `joint`: a loose tenon's mortise or a biscuit's groove, from its mouth's one end to the other, cut with the joiner
   * at the bench: the machine programs leave it out and the part's note names it. */
  readonly purpose: 'kerf' | 'decorative' | 'joint';
  readonly shape?: string | undefined;
}

export type MachiningOp = DrillOp | RoundOp | GrooveOp | PocketOp | SlotOp;

export interface PartProgram {
  readonly partCode: string;
  readonly name: string;
  readonly qty: number;
  readonly decorId: string;
  readonly datum: ProgramDatum;
  readonly route: MachineRoute;
  readonly grain: 'length' | 'none';
  readonly finishedMm: { readonly length: number; readonly width: number; readonly thickness: number };
  readonly cutMm: { readonly length: number; readonly width: number; readonly thickness: number };
  /** Offset subtracted from finished `(u, v)` to reach the working datum (`{ u: 0, v: 0 }` in `'finished'` mode). */
  readonly datumOffsetMm: { readonly u: number; readonly v: number };
  readonly banding: EdgeBandMap;
  readonly edgeCode: string;
  readonly edgeMap: string;
  readonly outlineFinishedMm: readonly Point2Mm[];
  readonly outlineCutMm: readonly Point2Mm[];
  readonly contourCornersMm: readonly ContourCorner[];
  readonly operations: readonly MachiningOp[];
  readonly note?: string | undefined;
  /** What is still cut away on site (make-parts.ts `cutOnSite`), written on the part's drawing beside its size. */
  readonly onSite?: string | undefined;
}

export interface CompileProgramOptions {
  readonly partCode?: string | undefined;
  readonly datum?: ProgramDatum | undefined;
  /** Override all banded edges with one thickness (mm), or leave undefined to use `edgePolicy` / catalog banding. */
  readonly bandOverrideMm?: number | undefined;
  /** Role-based tape thicknesses and pre-milling (tape ignored when `bandOverrideMm` is set); pre-milling left unset is
   *  the piece's own (`edgePreMillOf`). */
  readonly edgePolicy?: EdgeBandPolicy | undefined;
}

/** The file a part's CNC program is saved as: one name for the post-processors, the job cut list and the part labels. */
export function programFileName(partCode: string, extension: 'dxf' | 'mpr' | 'cix', filePrefix?: string): string {
  const slug = partCode.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `${filePrefix ? `${filePrefix}-` : ''}${slug}.${extension}`;
}

const mm = (cm: number) => Number((cm * 10).toPrecision(10));
const round1 = (v: number) => Math.round(v * 100) / 100;

function mapFlatFace(face: FlatHole['face']): MachineFace {
  if (face === '+') return 'top';
  if (face === '-') return 'bottom';
  return face;
}

function grooveToOp(b: Board, g: Groove, offset: { u: number; v: number }): GrooveOp | null {
  const { along, across, thin } = flatFrame(b);
  const lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1];
  const u0 = round1(mm(g.lo[along]! - lo[along]!) - offset.u);
  const u1 = round1(mm(g.hi[along]! - lo[along]!) - offset.u);
  const v0 = round1(mm(g.lo[across]! - lo[across]!) - offset.v);
  const v1 = round1(mm(g.hi[across]! - lo[across]!) - offset.v);
  const depthMm = round1(mm(g.hi[thin]! - g.lo[thin]!));
  if (u1 - u0 <= .01 || v1 - v0 <= .01 || depthMm <= .01) return null;
  const distHi = Math.abs(hi[thin]! - g.hi[thin]!), distLo = Math.abs(g.lo[thin]! - lo[thin]!);
  const face: 'top' | 'bottom' = distHi <= distLo ? 'top' : 'bottom';
  const grooveKind: GrooveOp['grooveKind'] = b.note === 'drawer box'
    ? 'drawer-bottom'
    : g.kind ?? 'groove';
  return { kind: 'groove', face, u0Mm: u0, v0Mm: v0, u1Mm: u1, v1Mm: v1, depthMm, grooveKind };
}

function mapFrontFaceOp(op: FrontFaceOp, b: Board, offset: { u: number; v: number }): PocketOp | SlotOp {
  const { along } = flatFrame(b);
  // On a front (`thin = z`), leaf-local x is cabinet x and leaf-local y is cabinet y.
  // When grain runs vertically (`along = 1`), u = y and v = x; when horizontally (`along = 0`), u = x and v = y.
  const verticalGrain = along === 1;
  const toU = (xMm: number, yMm: number) => round1((verticalGrain ? yMm : xMm) - offset.u);
  const toV = (xMm: number, yMm: number) => round1((verticalGrain ? xMm : yMm) - offset.v);
  if (op.kind === 'pocket') {
    const aU = toU(op.x0Mm, op.y0Mm), bU = toU(op.x1Mm, op.y1Mm);
    const aV = toV(op.x0Mm, op.y0Mm), bV = toV(op.x1Mm, op.y1Mm);
    return {
      kind: 'pocket', face: 'top',
      u0Mm: Math.min(aU, bU), v0Mm: Math.min(aV, bV),
      u1Mm: Math.max(aU, bU), v1Mm: Math.max(aV, bV),
      depthMm: op.depthMm, purpose: op.purpose,
      ...(op.profile ? { profile: op.profile } : {}),
      ...(op.archMm ? { archMm: op.archMm } : {}),
    };
  }
  const p0 = op.axis === 'vertical' ? { x: op.atMm, y: op.fromMm } : { x: op.fromMm, y: op.atMm };
  const p1 = op.axis === 'vertical' ? { x: op.atMm, y: op.toMm } : { x: op.toMm, y: op.atMm };
  return {
    kind: 'slot', face: 'top',
    u0Mm: toU(p0.x, p0.y), v0Mm: toV(p0.x, p0.y),
    u1Mm: toU(p1.x, p1.y), v1Mm: toV(p1.x, p1.y),
    widthMm: op.widthMm, depthMm: op.depthMm, purpose: 'decorative', shape: op.shape,
  };
}

/** Whether a flat outline is a rectangle square to its axes (four corners, each on two of its sides). */
function isAxisRectangle(outline: readonly { u: number; v: number }[]): boolean {
  if (outline.length !== 4) return false;
  const us = outline.map(p => p.u), vs = outline.map(p => p.v), lo = [Math.min(...us), Math.min(...vs)], hi = [Math.max(...us), Math.max(...vs)];
  return outline.every(p => (p.u === lo[0] || p.u === hi[0]) && (p.v === lo[1] || p.v === hi[1]));
}

/** A shaped part's outline as cut: each straight side on the part's edge at u0, u1, v0 or v1 brought in by that edge's
 * banding deduction (`edgeDeductionsMm`), a sloped side left where it is, from the raw part's corner. Millimetres. */
function shapedCutOutline(outline: readonly { u: number; v: number }[], d: EdgeDeductionsMm): { u: number; v: number }[] {
  const us = outline.map(p => p.u), vs = outline.map(p => p.v);
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs), on = (a: number, b: number, at: number) => Math.abs(a - at) < .05 && Math.abs(b - at) < .05;
  const moved = offsetEdges(outline.map(p => ({ x: p.u, y: p.v })), (_, a, b) =>
    on(a.x, b.x, u0) ? d.u0 : on(a.x, b.x, u1) ? d.u1 : on(a.y, b.y, v0) ? d.v0 : on(a.y, b.y, v1) ? d.v1 : 0);
  return moved.map(p => ({ u: round1(p.x - u0 - d.u0), v: round1(p.y - v0 - d.v0) }));
}

function contourInLocalUv(b: Board, banding: EdgeBandMap, datum: ProgramDatum): ContourCorner[] {
  if (!b.contour?.corners.length) return [];
  const { along, thin } = boardAxes(b);
  const axes = faceOutline({ ...b, contour: undefined }, (['x', 'y', 'z'] as const)[thin]!).axes;
  const alongIsA = (['x', 'y', 'z'] as const)[along] === axes[0];
  const mapCorner = (at: FaceCorner): FaceCorner => {
    if (alongIsA) return at;
    return (`${at[1]}${at[0]}`) as FaceCorner;
  };
  const tape = (side: 'u0' | 'u1' | 'v0' | 'v1') => banding[side]?.thicknessMm ?? 0;
  return b.contour.corners.map(k => {
    const at = mapCorner(k.at);
    // Contour edgebanders do not straight-line pre-mill curved CNC contours: the CNC cuts the curve inset by full tape thickness.
    const meeting = [at[0] === '0' ? tape('u0') : tape('u1'), at[1] === '0' ? tape('v0') : tape('v1')];
    const shrink = datum === 'pre-edge' ? Math.max(...meeting) : 0;
    return { at, curve: k.curve, r: round1(Math.max(0, mm(k.r) - shrink)) };
  });
}

function rectOutline(L: number, W: number): Point2Mm[] {
  return [{ u: 0, v: 0 }, { u: L, v: 0 }, { u: L, v: W }, { u: 0, v: W }];
}

/** Compile one `MakePart` of a `MakePiece` into its unified 6-sided factory `PartProgram`. */
export function compilePartProgram(
  studioCtx: StudioContext,
  piece: MakePiece,
  part: MakePart, options: CompileProgramOptions = {},
): PartProgram {
  const b = part.boards[0]!, boardIdx = part.ids[0]!;
  const datum: ProgramDatum = options.datum ?? 'pre-edge';
  const banding = resolveBanding(studioCtx, b, part.decorId, pieceBanding(edgePreMillOf(piece.piece.design), options));
  const deductions = edgeDeductionsMm(banding);
  const offset = datum === 'pre-edge' ? { u: deductions.u0, v: deductions.v0 } : { u: 0, v: 0 };
  const finishedMm = { length: round1(mm(part.cut.length)), width: round1(mm(part.cut.width)), thickness: round1(mm(part.cut.thickness)) };
  const cutCm = cutSizeFromBanding(part.cut, banding);
  const cutMm = { length: round1(mm(cutCm.length)), width: round1(mm(cutCm.width)), thickness: round1(mm(cutCm.thickness)) };

  const operations: MachiningOp[] = [];

  // 1. All 6-sided drilling operations from Make.
  const ownHoles = piece.holes.filter(h => h.board === boardIdx);
  const flat = flatHoles(b, ownHoles);
  const { thin } = flatFrame(b), lo = [b.x0, b.y0, b.z0];
  let joinerSlots = 0;
  flat.forEach((h, idx) => {
    const raw = ownHoles[idx]!;
    const face = mapFlatFace(h.face);
    const edgeBore = face !== 'top' && face !== 'bottom';
    // A pocket drilled as a row of overlapping bores (a Cabineo's) is drilled bore by bore on the machine.
    if (h.slot?.bores && h.slot.dir !== 't') {
      for (const at of h.slot.bores) operations.push({
        kind: 'drill', face,
        uMm: round1(h.u - offset.u + (h.slot.dir === 'u' ? at : 0)), vMm: round1(h.v - offset.v + (h.slot.dir === 'v' ? at : 0)),
        diameterMm: h.d, depthMm: h.depth, through: false, purpose: h.kind,
      });
      return;
    }
    if (h.slot) {
      const half = h.slot.length / 2, u = round1(h.u - offset.u), v = round1(h.v - offset.v);
      joinerSlots++;
      operations.push({
        kind: 'slot', face,
        u0Mm: h.slot.dir === 'u' ? round1(u - half) : u, v0Mm: h.slot.dir === 'v' ? round1(v - half) : v,
        u1Mm: h.slot.dir === 'u' ? round1(u + half) : u, v1Mm: h.slot.dir === 'v' ? round1(v + half) : v,
        ...(edgeBore ? { zMm: round1(mm(raw.at[thin]! - lo[thin]!)) } : {}),
        widthMm: h.d, depthMm: h.depth, purpose: 'joint',
      });
      return;
    }
    if (h.depth === 0 && h.d > WIDEST_BIT_MM) {
      operations.push({ kind: 'round', uMm: round1(h.u - offset.u), vMm: round1(h.v - offset.v), diameterMm: h.d, purpose: h.kind });
      return;
    }
    operations.push({
      kind: 'drill',
      face,
      uMm: round1(h.u - offset.u),
      vMm: round1(h.v - offset.v),
      ...(edgeBore ? { zMm: round1(mm(raw.at[thin]! - lo[thin]!)) } : {}),
      diameterMm: h.d,
      depthMm: h.depth,
      through: h.depth === 0,
      purpose: h.kind,
    });
  });

  // 2. All grooves & rebates (unified: back grooves/rebates, drawer-bottom grooves, sliding-track grooves).
  const seenGrooves = new Set<string>();
  for (const g of piece.grooves.filter(gr => gr.board === boardIdx)) {
    const op = grooveToOp(b, g, offset);
    if (!op) continue;
    const key = `${op.face}:${op.u0Mm}:${op.v0Mm}:${op.u1Mm}:${op.v1Mm}:${op.depthMm}`;
    if (seenGrooves.has(key)) continue;
    seenGrooves.add(key);
    operations.push(op);
  }
  for (const m of b.machining ?? []) {
    // A slot from the board's edge is in its cut outline (flatOutline).
    if (m.kind === 'slot') continue;
    const xs = m.outline.map(p => p.x), ys = m.outline.map(p => p.y);
    const g: Groove = {
      board: boardIdx, kind: m.kind,
      lo: [Math.min(...xs), Math.min(...ys), m.z0],
      hi: [Math.max(...xs), Math.max(...ys), m.z1],
    };
    const op = grooveToOp(b, g, offset);
    if (!op) continue;
    const key = `${op.face}:${op.u0Mm}:${op.v0Mm}:${op.u1Mm}:${op.v1Mm}:${op.depthMm}`;
    if (seenGrooves.has(key)) continue;
    seenGrooves.add(key);
    operations.push(op);
  }

  // 3. Formed corner kerf slots (when bent by kerfing).
  if (b.form) {
    const made = formedProduction(studioCtx, b, piece.piece.design);
    if (made) {
      for (const s of made.slots) {
        const at = round1(mm(s.at) - offset.u);
        operations.push({
          kind: 'slot', face: 'bottom',
          u0Mm: at, v0Mm: 0, u1Mm: at, v1Mm: cutMm.width,
          widthMm: round1(mm(s.width)), depthMm: round1(mm(s.depth)),
          purpose: 'kerf',
        });
      }
    }
  }

  // 4. Front-style CNC face milling (routed Shaker pocket, fluted grooves, J-pull/routed finger grip).
  if ((b.stock === 'door' || b.stock === 'front') && !b.behindDoor && !b.strip) {
    const { spec } = frontManufacturingSpec(studioCtx, piece.piece.design, b, b.cut.thickness, round1(mm(b.x0)));
    for (const faceOp of spec.faceOps) operations.push(mapFrontFaceOp(faceOp, b, offset));
  }

  const rawOutline = flatOutline(b).map(p => ({ u: round1(mm(p.x)), v: round1(mm(p.y)) }));
  // A side cut to a front-to-back slope (`sideOutline`) lies flat as a trapezoid, not a rectangle.
  const isRect = !b.outline && isAxisRectangle(rawOutline);
  const outlineFinishedMm = isRect ? rectOutline(finishedMm.length, finishedMm.width) : rawOutline;
  const outlineCutMm = isRect ? rectOutline(cutMm.length, cutMm.width) : shapedCutOutline(rawOutline, deductions);
  const contourCornersMm = contourInLocalUv(b, banding, datum);

  const hasCncFeature = contourCornersMm.length > 0
    || !isRect
    || operations.some(op => op.kind === 'pocket' || op.kind === 'round' || op.kind === 'slot' && op.purpose !== 'joint');
  const route: MachineRoute = b.form
    ? 'formed'
    : hasCncFeature
      ? 'cnc'
      : operations.length > 0
        ? 'saw-drill'
        : 'saw';

  const onSite = cutOnSite(part);
  return {
    partCode: options.partCode ?? `${piece.piece.mark}-P${part.n}`,
    name: part.name,
    qty: part.boards.length,
    decorId: part.decorId,
    datum,
    route,
    grain: hasGrain(studioCtx, part.decorId) ? 'length' : 'none',
    finishedMm,
    cutMm,
    datumOffsetMm: offset,
    banding,
    edgeCode: part.edges,
    edgeMap: edgeMapTag(banding),
    outlineFinishedMm,
    outlineCutMm,
    contourCornersMm,
    operations,
    ...(part.note || joinerSlots ? { note: [part.note, joinerSlots ? `${joinerSlots} joint slots cut with the joiner at the bench` : undefined].filter(Boolean).join('; ') } : {}),
    ...(onSite ? { onSite } : {}),
  };
}
