import type { StripSide } from '../../../design/domain/wardrobe/wall-strips';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { EdgeBandMap } from './part-edges';
import { shareMillimetres } from '../../../basics/domain/geometry/millimetres';
import { fitsStock, stockSheetOf } from '../make/stock-sheet';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { findDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { wardrobePanelThickness } from '../wardrobe/carcass';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { onFurnitureLegs } from '../stand-choice';
import { frontRevealOf } from '../wardrobe/front-values';
import { resolveShape } from '../wardrobe/shape/wardrobe-shape';
import { BATTEN_DEPTH_CM, stripOverOf, wallStripsOf } from '../wardrobe/wall-strips';
import type { Board, BoardMaker, MountedBoard } from './cabinet-boards';
import type { P } from '../../../basics/domain/drawings/drawing';

/**
 * The boards of a piece's filler strips (wardrobe/wall-strips.ts): for each, a face strip and the batten behind it, glued
 * into an L on the bench and screwed on from inside the carcass once the piece stands (make/strip-joints.ts).
 *
 * The face is flush with the doors where fronts stand over the carcass, with the same gap to the nearest as between two
 * doors, else flush with the carcass's front edge. It is cut from the fronts' board where the piece has fronts of board
 * (not glass or mirror), else from the carcass's. A side strip runs from the floor (from the piece's underside where it stands
 * on legs in sight) to the top of the piece, on up to the ceiling beside a strip over it; the top's lies between them.
 *
 * A strip is cut wider than its gap by what the piece allows (`stripOverOf`): that much is cut away on site to the line of
 * the wall. Its box here is the strip as it ends up; `strip.over` says how much of `cut.width` is cut away.
 */

/** Which strip a board is part of, and what it is of it. */
export interface StripPart {
  readonly side: StripSide;
  readonly part: 'face' | 'batten';
  /** How much of its cutting width is cut away on site to the line of the wall or ceiling, centimetres. */
  readonly over?: number | undefined;
}

/** What is cut away of a face strip on site, in words; none of a batten. */
export const stripOnSite = ({ side, over }: StripPart): string | undefined =>
  over ? `${Math.round(over * 10)} mm over, to cut to the ${side === 'top' ? 'ceiling' : 'wall'} on site` : undefined;

const EPS = .01;
const edge = (side: 'v0' | 'v1', decorId: string | undefined): EdgeBandMap =>
  ({ [side]: { thicknessMm: 0, preMillMm: 0, ...(decorId ? { decorId } : {}), role: 'exposed' } });

/** A front cut from a board, not glass or a mirror, on show: what a strip beside it can be cut from. */
function ofBoard(studioCtx: StudioContext, design: EditorDesign, b: Board): boolean {
  if (b.stock !== 'door' && b.stock !== 'front' || b.behindDoor || (b as MountedBoard).role === 'sliding-infill') return false;
  if (b.stock === 'door' && design.doors === 'glass' && !b.decorId) return false;
  return findDecor(studioCtx, b.decorId ?? resolveMaterials(design).frontDecorId)?.category !== 'glass_mirror';
}

/** How high the outside of the top is at `x`, depth `z`, a strip beside the piece following the slope at its end on out:
 * the front's line, or between the front's and the back's under a roof that slopes front to back. */
function topAt(studioCtx: StudioContext, design: EditorDesign): (x: number, z: number) => number {
  const shape = resolveShape(studioCtx, design), rear = shape.back;
  return (x, z) => {
    const last = shape.top.length - 1, [a, b] = x < design.w / 2 ? [0, 1] : [last - 1, last], along = (x - shape.top[a]!.x) / (shape.top[b]!.x - shape.top[a]!.x || 1);
    const on = (y: (i: number) => number) => y(a) + (y(b) - y(a)) * along, front = on(i => shape.top[i]!.y);
    return rear ? on(i => rear[i] ?? shape.top[i]!.y) + (front - on(i => rear[i] ?? shape.top[i]!.y)) * z / design.d : front;
  };
}

/** Every board of the piece's filler strips, `boards` being the piece's own as they are built. None without a strip. */
export function stripBoards(studioCtx: StudioContext, design: EditorDesign, boards: readonly MountedBoard[], make: BoardMaker): MountedBoard[] {
  const strips = wallStripsOf(design), { w, h, d } = design;
  if (strips.left === undefined && strips.right === undefined && strips.top === undefined) return [];
  const stock = wardrobePanelThickness(studioCtx, design), reveal = frontRevealOf(design), over = stripOverOf(design);
  const fronts = boards.filter(b => (b.stock === 'door' || b.stock === 'front') && b.z0 >= d - EPS), wood = boards.filter(b => ofBoard(studioCtx, design, b));
  const plane = fronts.length ? Math.max(...fronts.map(b => b.z1)) : d;
  /** The strip's inner edge, out from the side's (or the top's) outer face: one reveal from the nearest front, which may
   * lap that board's edge where the strip stands clear in front of it. */
  const lapOf = (reach: number | undefined, z0: number) => reach === undefined ? 0 : Math.max(-reveal, Math.min(z0 >= d - EPS ? stock : 0, reach - reveal));
  const near = (gap: (b: Board) => number) => fronts.map(gap).filter(v => v < stock);
  /** The front it matches: the board front nearest it, the tallest of those as near. */
  const match = (gap: (b: Board) => number) => [...wood].sort((a, b) => Math.round((gap(a) - gap(b)) * 100) || (b.y1 - b.y0) - (a.y1 - a.y0))[0];
  const reach = { left: (b: Board) => b.x0, right: (b: Board) => w - b.x1, top: (b: Board) => h - b.y1 };
  const face = (side: StripSide) => {
    const front = match(reach[side]), thick = front?.cut.thickness ?? stock, z0 = plane - thick, beside = near(reach[side]);
    return { z0, lap: lapOf(beside.length ? Math.min(...beside) : undefined, z0), stock: front ? 'front' as const : 'carcass' as const, ...(front?.decorId ? { decorId: front.decorId } : {}) };
  };
  const faces = { left: face('left'), right: face('right'), top: face('top') }, top = strips.top ?? 0, roof = topAt(studioCtx, design), out: MountedBoard[] = [];
  const cutWidth = (gap: number, lap: number) => gap + Math.max(0, lap) + over;
  for (const side of ['left', 'right'] as const) {
    const gap = strips[side];
    if (gap === undefined) continue;
    const f = faces[side], left = side === 'left', box = left ? { x0: -gap, x1: f.lap } : { x0: w - f.lap, x1: w + gap };
    const foot = Math.min(...boards.filter(b => b.role === 'side' && (left ? b.x0 < EPS : b.x1 > w - EPS)).map(b => b.y0)), low = onFurnitureLegs(design) ? foot : 0;
    const strip = make('Filler strip', f.stock, 'filler', { ...box, y0: low, y1: h + top, z0: f.z0, z1: plane }, 'L1', 'y', {
      ...(f.decorId ? { decorId: f.decorId } : {}), banding: edge(left ? 'v1' : 'v0', f.decorId), note: stripOnSite({ side, part: 'face', over }), strip: { side, part: 'face', over }, clipped: 'wall-strips' });
    // Under a slope its top follows the slope on across its own width, no higher than the roof at either of its faces.
    const at = (x: number) => Math.min(roof(x, f.z0), roof(x, Math.min(plane, d))), y = [at(box.x0), at(box.x1)] as const, high = top ? h + top : Math.max(...y);
    const outline: P[] | undefined = !top && Math.abs(y[0] - y[1]) > .05 ? [{ x: box.x0, y: low }, { x: box.x1, y: low }, { x: box.x1, y: y[1] }, { x: box.x0, y: y[0] }] : undefined;
    const sized = { ...strip, y1: high, cut: { ...strip.cut, length: high - low, width: cutWidth(gap, f.lap) }, ...(outline ? { outline } : {}) };
    // Cut long enough for the slope across what is still on at the wall too. Its top is cut in the workshop, as the sides' are.
    out.push(outline ? { ...sized, note: ['top cut to the slope, see Front', strip.note].filter(Boolean).join('; '), cut: { ...sized.cut, length: Math.max(...asCut(sized).outline!.map(p => p.y)) - low } } : sized);
    const xs = left ? { x0: -stock, x1: 0 } : { x0: w, x1: w + stock };
    const z0 = f.z0 - BATTEN_DEPTH_CM, batten = Math.min(...[xs.x0, xs.x1].flatMap(x => [roof(x, z0), roof(x, f.z0)]));
    out.push(make('Strip batten', 'carcass', 'batten', { ...xs, y0: foot, y1: batten, z0, z1: f.z0 }, '—', 'y', { strip: { side, part: 'batten' }, clipped: 'wall-strips' }));
  }
  if (strips.top !== undefined) {
    const f = faces.top, from = strips.left === undefined ? 0 : faces.left.lap, to = strips.right === undefined ? w : w - faces.right.lap;
    const decor = f.decorId ?? (f.stock === 'front' ? resolveMaterials(design).frontDecorId : resolveMaterials(design).carcassDecorId);
    for (const [x0, x1] of runs(studioCtx, design, decor, from, to)) {
      const strip = make('Filler strip', f.stock, 'filler', { x0, x1, y0: h - f.lap, y1: h + strips.top, z0: f.z0, z1: plane }, 'L1', 'x', {
        ...(f.decorId ? { decorId: f.decorId } : {}), banding: edge('v0', f.decorId), note: stripOnSite({ side: 'top', part: 'face', over }), strip: { side: 'top', part: 'face', over }, clipped: 'wall-strips' });
      out.push({ ...strip, cut: { ...strip.cut, length: x1 - x0, width: cutWidth(strips.top, f.lap) } });
      const behind = { x0: Math.max(0, x0), x1: Math.min(w, x1), y0: h, y1: h + stock, z0: f.z0 - BATTEN_DEPTH_CM, z1: f.z0 };
      out.push(make('Strip batten', 'carcass', 'batten', behind, '—', 'x', { strip: { side: 'top', part: 'batten' }, clipped: 'wall-strips' }));
    }
  }
  return out;
}

/** A board as it leaves the saw: a face strip with what is cut away on site still on, out past its edge at the wall (a
 * slope on its top carried on), so what is marked on it lying flat is measured from the board in hand. Any other board as
 * it is. */
export function asCut<B extends Board>(b: B): B {
  if (b.strip?.part !== 'face') return b;
  const up = b.strip.side === 'top', more = b.cut.width - (up ? b.y1 - b.y0 : b.x1 - b.x0);
  if (up) return { ...b, y1: b.y1 + more };
  const box = b.strip.side === 'left' ? { x0: b.x0 - more } : { x1: b.x1 + more };
  return { ...b, ...box, ...(b.outline ? { outline: wider(b, more) } : {}) };
}
/** A sloped strip's outline with its wall edge `more` further out, its top following the same slope. */
function wider(b: Board, more: number): P[] {
  const [foot0, foot1, top1, top0] = b.outline as [P, P, P, P], slope = (top1.y - top0.y) / (top1.x - top0.x);
  return b.strip!.side === 'left' ? [{ x: foot0.x - more, y: foot0.y }, foot1, top1, { x: top0.x - more, y: top0.y - slope * more }]
    : [foot0, { x: foot1.x + more, y: foot1.y }, { x: top1.x + more, y: top1.y + slope * more }, top0];
}

/** The lengths a strip across the piece is cut in: one, or as many equal ones as its sheet needs. */
function runs(studioCtx: StudioContext, design: EditorDesign, decorId: string, x0: number, x1: number): [number, number][] {
  const sheet = stockSheetOf(design);
  let n = 1;
  while (n < 9 && !fitsStock(studioCtx, Math.ceil((x1 - x0) * 10 / n), BATTEN_DEPTH_CM * 10, decorId, sheet)) n++;
  let at = x0;
  return shareMillimetres(Math.round((x1 - x0) * 10), Array(n).fill(1)).map((mm, i): [number, number] => { const from = at; at = i === n - 1 ? x1 : at + mm / 10; return [from, at]; });
}
