import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import { ventilationGrille } from '../../furniture/domain/kitchen/ventilation';
import { getDecor } from '../../catalogue/domain/materials/decor-catalog';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { plinthOf } from '../../furniture/domain/wardrobe/carcass';
import { doorTop } from '../../furniture/domain/wardrobe/door-leaf';
import { doorFit } from '../../furniture/domain/wardrobe/door-fit';
import { topThickness } from '../../furniture/domain/wardrobe/top-values';
import { legsFromFront, outlineFrom } from './leg-drawing';
import { standingTop, topFace } from './top-drawing';
import { resolveShape } from '../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { type Item, type Line, type P, line, mm, note, rect } from '../../basics/domain/drawings/drawing';
import { type Front, piecefronts } from '../../furniture/domain/drawings/fronts';
import { pieceName } from '../../layout/domain/room-pieces';
import type { FaceWidth } from '../../furniture/domain/kitchen/corner-widths';

import type { StudioContext } from '../../catalogue/domain/studio-context';
/** How far a hidden outline stands in from its true edges. Centimetres. */
const INSET = 1;

/** The height of a design's top at `x` from its left face: the lower of two points at a step. Centimetres. */
export function topAt(studioCtx: StudioContext, design: EditorDesign, x: number) {
  const top = resolveShape(studioCtx, design).top;
  let best = Infinity;
  for (let k = 0; k < top.length - 1; k++) {
    const a = top[k]!, b = top[k + 1]!;
    if (x < a.x - 1e-6 || x > b.x + 1e-6) continue;
    best = Math.min(best, b.x - a.x < 1e-6 ? Math.min(a.y, b.y) : a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x));
  }
  return Number.isFinite(best) ? best : design.h;
}

/** How a front opens, drawn on it: two long-dashed lines from the edge that moves meeting at the hinges (a door at
 * its hinge side, a lift-up flap at its top, a fall-down door at its bottom). Drawers and fixed fronts have none. */
function swing(f: Front, at: (x: number, y: number) => P, top: (x: number) => number): Line[] {
  const y1 = (x: number) => Math.min(f.y1, top(x)), mid = (f.x0 + f.x1) / 2, path = (a: P, apex: P, b: P): Line => ({ kind: 'line', stroke: 'swing', points: [a, apex, b] });
  if (f.opens === 'side') {
    const hinge = f.hinge === 'right' ? f.x1 : f.x0, free = f.hinge === 'right' ? f.x0 : f.x1;
    return [path(at(free, f.y0), at(hinge, (f.y0 + y1(hinge)) / 2), at(free, y1(free)))];
  }
  if (f.opens === 'slide') {
    // A sliding leaf: a level arrow both ways a third of the way up, and its track (a back leaf's edges, where the leaf in
    // front overlaps it, stay as drawn: the overlap is the leaf's own width).
    const y = f.y0 + (f.y1 - f.y0) / 3, a = f.x0 + (f.x1 - f.x0) * .25, b = f.x1 - (f.x1 - f.x0) * .25, head = Math.min(4, (b - a) / 6);
    return [path(at(a + head, y + head / 2), at(a, y), at(a + head, y - head / 2)), { kind: 'line', stroke: 'swing', points: [at(a, y), at(b, y)] },
      path(at(b - head, y + head / 2), at(b, y), at(b - head, y - head / 2))];
  }
  if (f.opens === 'up') return [path(at(f.x0, f.y0), at(mid, y1(mid)), at(f.x1, f.y0))];
  if (f.opens === 'down') return [path(at(f.x0, y1(f.x0)), at(mid, f.y0), at(f.x1, y1(f.x1)))];
  return [];
}

/** A piece seen from the front, its left face `left` along the elevation and its bottom at its own height: the outline
 * (following a sloped or stepped top), the plinth or the legs in sight under it, its fronts with how each opens and what appliance it is, what is
 * behind them dashed (a cupboard's shelves, a wardrobe's fittings and rails), and its mark. A sink or hob is its centre
 * line on the worktop; a shelf its board. Millimetres. */
export function pieceFront(studioCtx: StudioContext, p: PlacedPiece, left: number, { inside: showInside = true, faceWidths = [] }: { inside?: boolean; faceWidths?: readonly FaceWidth[] } = {}): Item[] {
  const d = p.design, at = (x: number, y: number): P => ({ x: mm(left + x), y: mm(p.y + y) }), mid = d.w / 2;
  if (p.fixture === 'sink' || p.fixture === 'hob') {
    return [line(at(mid, -12), at(mid, 16), 'centre'), note(at(mid, 20), pieceName(studioCtx, p))];
  }
  if (p.fixture === 'shelf') return [rect(mm(left), mm(p.y), mm(left + d.w), mm(p.y + d.h), 'outline'),
    { kind: 'tag', at: at(mid, d.h + 12), text: p.mark }, note(at(mid, d.h + 28), pieceName(studioCtx, p))];
  const top = resolveShape(studioCtx, d).top, out: Item[] = [], under = (x: number) => topAt(studioCtx, d, Math.min(d.w, Math.max(0, x)));
  // A top that stands out: its ends past the sides, and its underside where the fronts end under it.
  const board = standingTop(studioCtx, d), over = board && topFace(board), level = doorFit(studioCtx, d).underTop ? Math.min(...doorTop(studioCtx, d, 0, d.w).map(q => q.y)) : Infinity;
  const foot = outlineFrom(d);
  out.push({ kind: 'line', stroke: 'outline', closed: true, points: [at(0, foot), at(d.w, foot), ...(over ? over.map(q => at(q.x, q.y)) : top.slice().reverse().map(q => at(q.x, q.y)))] });
  if (over && Number.isFinite(level)) out.push(line(at(over.at(-1)!.x, over.at(-1)!.y), at(over[0]!.x, over[0]!.y), 'outline'));
  const plinth = plinthOf(d);
  out.push(...legsFromFront(studioCtx, d, at));
  if (plinth > foot) out.push(line(at(0, plinth), at(d.w, plinth), 'thin'));
  const { fronts, inside, covered } = piecefronts(studioCtx, d, faceWidths), behind = covered || fronts.length > 0, stock = topThickness(studioCtx, d);
  for (const b of showInside ? inside : []) {
    const y1 = Math.min(b.y1, under((b.x0 + b.x1) / 2) - stock), stroke = behind ? 'hidden' : b.kind === 'rail' ? 'centre' : 'thin', solid = b.kind === 'box' || b.kind === 'bin';
    // Behind the fronts each outline stands a little in, so two dashed edges never merge into what reads as a solid one.
    const k = behind && solid ? Math.min(INSET, (b.x1 - b.x0) / 4, (y1 - b.y0) / 4) : 0;
    out.push(solid ? rect(mm(left + b.x0 + k), mm(p.y + b.y0 + k), mm(left + b.x1 - k), mm(p.y + y1 - k), stroke) : line(at(b.x0 + 2, b.y0), at(b.x1 - 2, b.y0), stroke));
  }
  for (const f of fronts) {
    const y1 = (x: number) => Math.min(f.y1, level, under(x));
    out.push({ kind: 'line', stroke: 'thin', closed: true, points: [at(f.x0, f.y0), at(f.x1, f.y0), at(f.x1, y1(f.x1)), at(f.x0, y1(f.x0))],
      ...(!f.own ? { fill: getDecor(studioCtx, resolveMaterials(d).frontDecorId).construction === 'lacquered_mdf' ? 'painted' as const : 'laminated' as const } : {}) });
    out.push(...swing(f, at, x => Math.min(level, under(x))));
    if (f.label) out.push({ ...note(at((f.x0 + f.x1) / 2, y1((f.x0 + f.x1) / 2) - 7), f.label), small: true });
  }
  const grille = ventilationGrille(d);
  if (grille) {
    out.push({ kind: 'line', stroke: 'outline', closed: true, points: [at(grille.x0, grille.y0), at(grille.x1, grille.y0), at(grille.x1, grille.y1), at(grille.x0, grille.y1)] });
    for (let y = grille.y0 + 1; y < grille.y1; y += 1) out.push(line(at(grille.x0, y), at(grille.x1, y), 'thin'));
  }
  const tall = Math.min(...top.map(q => q.y));
  if (p.id > 0) out.push({ kind: 'tag', at: at(mid, (plinth + tall) / 2), text: p.mark });
  return out;
}

/** The heights a piece adds to an elevation's height string: its bottom, its plinth, its top (highest point). */
export function pieceHeights(studioCtx: StudioContext, p: PlacedPiece): number[] {
  if (p.fixture === 'sink' || p.fixture === 'hob') return [];
  const d = p.design, plinth = plinthOf(d), top = Math.max(...resolveShape(studioCtx, d).top.map(q => q.y));
  return [p.y, ...(plinth > 0 ? [p.y + plinth] : []), p.y + (p.fixture ? d.h : top)];
}
