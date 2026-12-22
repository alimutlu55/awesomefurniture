import { type ContourCorner, type FaceCorner, faceOutline } from '../drawings/board-shape';
import type { EditorDesign } from '../wardrobe/editor-design';
import { CORNER_STEPS, cornerCurve } from '../wardrobe/shape/corners';
import { type FaceSide, cornerTaped, partRoute, tapedSides } from './contour-parts';
import { formedProduction } from './formed-parts';
import { WIDEST_BIT_MM } from './make-joints';
import { cutOnSite, type MakePart, type MakePiece } from './make-parts';
import { thinAxis } from './make-measures';
import { compilePartProgram } from '../factory/part-program';
import { partProgramToDxf } from '../factory/cam/dxf-post';

import type { StudioContext } from '../catalog/studio-context';
/**
 * The production files of a piece's rounded parts, as drawing data: one per CNC
 * part (its outline as the CNC cuts it, before it is edged, with its holes and machining in the same frame) and one per
 * former or template (the curve at 1:1). Millimetres, the part's own face: x along its first face axis, y along its
 * second, from its low corner before edging. An arc is a true arc (a vertex's `bulge`, as DXF keeps it); a parabola is
 * its sampled line. The presentation writes the file (presentation/make/dxf-writer.ts).
 */

/** The layer each operation is drawn on. A CAM's mapping reads layer names, and no standard names them: a client whose
 * CAM wants others changes this one table. */
export const DXF_LAYERS = {
  cut: 'CUT_OUTLINE',
  finished: 'FINISHED_OUTLINE',
  drill: (dMm: number, depthMm: number) => `DRILL_D${num(dMm)}_Z${depthMm ? num(depthMm) : 'THRU'}`,
  /** A round hole right through that no bit is wide enough for: milled. */
  round: (dMm: number) => `MILL_ROUND_D${num(dMm)}_ZTHRU`,
  edgeDrill: (dMm: number, depthMm: number) => `EDGE_DRILL_D${num(dMm)}_Z${num(depthMm)}`,
  pocket: (kind: string, depthMm: number) => `${kind.toUpperCase()}_Z${num(depthMm)}`,
  slot: (widthMm: number, depthMm: number) => `KERF_SLOT_W${num(widthMm)}_Z${num(depthMm)}`,
  /** A joint's slot (a loose tenon's mortise, a biscuit's groove), cut with the joiner: its mouth in the face, or a line
   * into an end or an edge as deep as it goes. */
  jointSlot: (widthMm: number, depthMm: number) => `JOINER_SLOT_W${num(widthMm)}_Z${num(depthMm)}`,
  template: 'TEMPLATE_1TO1',
  text: 'MARK',
} as const;
const num = (v: number) => String(Math.round(v * 10) / 10).replace('.', '_');

export interface DxfVertex { readonly x: number; readonly y: number; /** tan(¼ of the arc's angle) to the next vertex; 0 straight. */ readonly bulge?: number }
export type DxfEntity =
  | { readonly kind: 'polyline'; readonly layer: string; readonly points: readonly DxfVertex[]; readonly closed: boolean }
  | { readonly kind: 'circle'; readonly layer: string; readonly x: number; readonly y: number; readonly r: number }
  | { readonly kind: 'line'; readonly layer: string; readonly a: DxfVertex; readonly b: DxfVertex }
  | { readonly kind: 'text'; readonly layer: string; readonly x: number; readonly y: number; readonly height: number; readonly text: string };
export interface DxfDrawing { readonly file: string; readonly entities: readonly DxfEntity[] }

const mm = (cm: number) => Math.round(cm * 1e4) / 1e3;
/** The corners anticlockwise from the low corner, and the sides each runs along to the next. */
const ORDER: readonly FaceCorner[] = ['00', '10', '11', '01'];

/** A rectangle with rounded corners as DXF vertices, anticlockwise from its low corner: an arc corner as one bulged
 * span, a parabola as its line. Millimetres. */
export function contourPath(a0: number, a1: number, b0: number, b1: number, corners: readonly ContourCorner[]): DxfVertex[] {
  const box: Record<FaceCorner, { x: number; y: number; dx: number; dy: number; before: 'x' | 'y' }> = {
    '00': { x: a0, y: b0, dx: 1, dy: 1, before: 'y' }, '10': { x: a1, y: b0, dx: -1, dy: 1, before: 'x' },
    '11': { x: a1, y: b1, dx: -1, dy: -1, before: 'y' }, '01': { x: a0, y: b1, dx: 1, dy: -1, before: 'x' },
  };
  const out: DxfVertex[] = [];
  for (const at of ORDER) {
    const c = box[at], corner = corners.find(k => k.at === at && k.r > 0);
    if (!corner) { out.push({ x: c.x, y: c.y }); continue; }
    const r = Math.min(corner.r, (a1 - a0) / 2, (b1 - b0) / 2), curve = cornerCurve(corner.curve);
    const point = (u: number, v: number) => {
      const [along, across] = c.before === 'y' ? [u, v] : [v, u];
      return { x: c.x + c.dx * along, y: c.y + c.dy * across };
    };
    if (curve.circular) {
      // A quarter circle anticlockwise: bulge tan(π/8).
      out.push({ ...point(0, r), bulge: Math.tan(Math.PI / 8) }, point(r, 0));
    } else for (let k = 0; k <= CORNER_STEPS; k++) { const p = curve.at(r, k / CORNER_STEPS); out.push(point(p.u, p.v)); }
  }
  return out;
}

/** The CNC file of a part with a contour: its cut outline before edging (and finished, for reference), every hole bored
 * into its face as a circle, every hole into an edge as a line as deep as it goes, its grooves and rebates. */
export function contourPartDxf(piece: MakePiece, part: MakePart, name: string, tapeMm: number): DxfDrawing | undefined {
  const b = part.boards[0]!;
  if (partRoute(b) !== 'cnc') return undefined;
  const thin = thinAxis(b), [a, c] = faceOutline(b, thin).axes, taped = tapedSides(b), t = (side: FaceSide) => taped.has(side) ? tapeMm / 10 : 0;
  // The part before it is edged: each taped side in by the tape, a taped corner tighter by it.
  const ox = b[`${a}0`] + t('a0'), oy = b[`${c}0`] + t('b0'), A = b[`${a}1`] - t('a1') - ox, B = b[`${c}1`] - t('b1') - oy;
  const corners = (b.contour?.corners ?? []).map(k => ({ ...k, r: mm(k.r - (cornerTaped(k.at, taped) ? tapeMm / 10 : 0)) }));
  const local = (p: { x: number; y: number }) => ({ x: mm(p.x - ox), y: mm(p.y - oy) });
  const entities: DxfEntity[] = [
    { kind: 'polyline', layer: DXF_LAYERS.cut, points: contourPath(0, mm(A), 0, mm(B), corners), closed: true },
    { kind: 'polyline', layer: DXF_LAYERS.finished, closed: true,
      points: contourPath(mm(b[`${a}0`] - ox), mm(b[`${a}1`] - ox), mm(b[`${c}0`] - oy), mm(b[`${c}1`] - oy), (b.contour?.corners ?? []).map(k => ({ ...k, r: mm(k.r) }))) },
  ];
  const axes = { x: 0, y: 1, z: 2 } as const, ia = axes[a], ic = axes[c], it = axes[thin];
  for (const h of piece.holes.filter(h => h.board === part.ids[0])) {
    const p = local({ x: h.at[ia], y: h.at[ic] });
    if (h.slot?.bores && h.axis === it) {
      // A pocket drilled as overlapping bores: each bore, as the machine drills it.
      for (const at of h.slot.bores) {
        const c = h.slot.along === ia ? { x: p.x + at, y: p.y } : { x: p.x, y: p.y + at };
        entities.push({ kind: 'circle', layer: DXF_LAYERS.drill(h.d, h.depth), x: c.x, y: c.y, r: h.d / 2 });
      }
    } else if (h.slot && h.axis === it) {
      const half = h.slot.length / 2, run = h.slot.along === ia ? { x: half, y: 0 } : { x: 0, y: half };
      entities.push({ kind: 'line', layer: DXF_LAYERS.jointSlot(h.d, h.depth), a: { x: p.x - run.x, y: p.y - run.y }, b: { x: p.x + run.x, y: p.y + run.y } });
    } else if (h.axis === it) entities.push({ kind: 'circle', layer: h.depth === 0 && h.d > WIDEST_BIT_MM ? DXF_LAYERS.round(h.d) : DXF_LAYERS.drill(h.d, h.depth), x: p.x, y: p.y, r: h.d / 2 });
    else if (h.slot) {
      const along = h.axis === ia ? { x: h.sign * h.depth, y: 0 } : { x: 0, y: h.sign * h.depth };
      entities.push({ kind: 'line', layer: DXF_LAYERS.jointSlot(h.d, h.depth), a: p, b: { x: p.x + along.x, y: p.y + along.y } });
    }
    else {
      const along = h.axis === ia ? { x: h.sign * h.depth, y: 0 } : { x: 0, y: h.sign * h.depth };
      entities.push({ kind: 'line', layer: DXF_LAYERS.edgeDrill(h.d, h.depth), a: p, b: { x: p.x + along.x, y: p.y + along.y } });
    }
  }
  for (const m of b.machining ?? []) {
    entities.push({ kind: 'polyline', layer: DXF_LAYERS.pocket(m.kind, (m.z1 - m.z0) * 10), closed: true, points: m.outline.map(p => local(p)) });
  }
  entities.push({ kind: 'text', layer: DXF_LAYERS.text, x: 0, y: -8, height: 5, text: `${part.n} ${part.name}` });
  const onSite = cutOnSite(part);
  if (onSite) entities.push({ kind: 'text', layer: DXF_LAYERS.text, x: 0, y: -16, height: 5, text: onSite });
  return { file: `${name}-part-${part.n}.dxf`, entities };
}

/** The files of a formed corner: its blank or layers with a kerfed blank's slots across them, and its former at 1:1. */
export function formedPartDxf(studioCtx: StudioContext, part: MakePart, design: EditorDesign, name: string): DxfDrawing[] {
  const b = part.boards[0]!, made = formedProduction(studioCtx, b, design);
  if (!made) return [];
  const rect = (L: number, W: number): DxfVertex[] => [{ x: 0, y: 0 }, { x: mm(L), y: 0 }, { x: mm(L), y: mm(W) }, { x: 0, y: mm(W) }];
  const blanks = made.blanks.map((blank, i): DxfDrawing => {
    const slots = i === 0 ? made.slots.flatMap((s): DxfEntity[] => [-1, 1].map(side => ({ kind: 'line', layer: DXF_LAYERS.slot(s.width * 10, s.depth * 10),
      a: { x: mm(s.at + side * s.width / 2), y: 0 }, b: { x: mm(s.at + side * s.width / 2), y: mm(blank.width) } }))) : [];
    // The back's groove or rebate runs along the formed board's inner face: on the blank, along its length at its depth
    // from the back edge (y from the back), cut before it is formed.
    const grooves = i === 0 ? [...new Map((b.machining ?? []).map(m => [`${m.kind}:${m.z0}:${m.z1}`, m])).values()].map((m): DxfEntity => ({ kind: 'polyline',
      layer: DXF_LAYERS.pocket(m.kind, (m.z1 - m.z0) * 10), closed: true, points: [{ x: 0, y: mm(m.z0 - b.z0) }, { x: mm(blank.length), y: mm(m.z0 - b.z0) },
        { x: mm(blank.length), y: mm(m.z1 - b.z0) }, { x: 0, y: mm(m.z1 - b.z0) }] })) : [];
    return { file: `${name}-part-${part.n}-${blank.name.toLowerCase().replace(/\s+/g, '-')}.dxf`, entities: [
      { kind: 'polyline', layer: DXF_LAYERS.cut, points: rect(blank.length, blank.width), closed: true }, ...slots, ...grooves,
      { kind: 'text', layer: DXF_LAYERS.text, x: 0, y: -8, height: 5, text: `${part.n} ${blank.name}, ${made.label}` }] };
  });
  const x0 = Math.min(...made.template.map(p => p.x)), y0 = Math.min(...made.template.map(p => p.y));
  const former: DxfDrawing = { file: `${name}-part-${part.n}-former.dxf`, entities: [
    { kind: 'polyline', layer: DXF_LAYERS.template, closed: false, points: made.template.map(p => ({ x: mm(p.x - x0), y: mm(p.y - y0) })) },
    { kind: 'text', layer: DXF_LAYERS.text, x: 0, y: -8, height: 5, text: `${part.n} ${made.label}: inner face at 1:1` }] };
  return [...blanks, former];
}

/** Every production file of a piece's rounded parts: none for a piece with none. */
export function pieceDxf(studioCtx: StudioContext, piece: MakePiece, name: string, tapeMm: (decorId: string) => number): DxfDrawing[] {
  return piece.parts.flatMap(part => {
    const b = part.boards[0]!;
    if (b.form) return formedPartDxf(studioCtx, part, piece.piece.design, name);
    const contour = contourPartDxf(piece, part, name, tapeMm(part.decorId));
    return contour ? [contour] : [];
  });
}

/** Universal factory CNC DXF files for EVERY machined, drilled, grooved, sloped, routed, or formed part of a piece. */
export function pieceAllPartDxf(studioCtx: StudioContext, piece: MakePiece, name: string, tapeMm?: (decorId: string) => number): DxfDrawing[] {
  return piece.parts.flatMap(part => {
    const b = part.boards[0]!;
    if (b.form) return formedPartDxf(studioCtx, part, piece.piece.design, name);
    if (partRoute(b) === 'cnc') {
      const contour = contourPartDxf(piece, part, name, tapeMm ? tapeMm(part.decorId) : 0);
      return contour ? [contour] : [];
    }
    const program = compilePartProgram(studioCtx, piece, part, {
      partCode: `${piece.piece.mark}-P${part.n}`,
      datum: 'pre-edge',
      ...(tapeMm ? { bandOverrideMm: tapeMm(part.decorId) } : {}),
    });
    return program.route === 'saw' ? [] : [partProgramToDxf(program, name)];
  });
}
