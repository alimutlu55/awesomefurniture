import { constructionOf } from '../../../design/domain/make/make-construction';
import type { Board, MountedBoard } from './cabinet-boards';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { backLipOf, interiorFloorOf, wardrobeBackThickness, wardrobePanelThickness } from '../wardrobe/carcass';
import { ceilingPieces, ceilingPolyline, resolveShape } from '../wardrobe/shape/wardrobe-shape';
import { depthSlopeOf } from '../wardrobe/shape/depth-shape';
import { thinAxis } from '../../../build/domain/make-measures';
import { floorPolyline } from '../wardrobe/shape/bottom-profile';
import { pieceSidesFrom } from '../make/method-parts';
import { CORNER_STEPS } from '../../../basics/domain/geometry/corners';
import { backMaking } from '../../../catalogue/domain/construction/back-methods';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** Nominal joinery, cm: 6 mm engagement into the boards around the back. A captured groove's rear lip is the piece's
 * own (backLipOf, back-values.ts). The engagement is the groove's depth; B58 makes it the grooved method's parameter. */
const BACK_JOINERY = { engagement: .6 } as const;

/** Stock envelopes. Their intentional overlap with the back is removed by backMachining. */
export function backBoards(studioCtx: StudioContext, boards: readonly MountedBoard[], design: EditorDesign): MountedBoard[] {
  const lip = backMaking(constructionOf(design).back).grooved ? backLipOf(design) : 0, e = BACK_JOINERY.engagement;
  const thickness = wardrobePanelThickness(studioCtx, design), back = wardrobeBackThickness(studioCtx, design);
  const resolved = resolveShape(studioCtx, design);
  const depthSlope = depthSlopeOf(resolved, design.d, thickness);
  const roof = ceilingPieces({ ...resolved, back: undefined }, thickness);
  // Set out to the middle of the upright they meet in (cabinet-boards.ts): nailed, they cover its rear edge so; grooved, each
  // goes the engagement in from its own side, so that a third of an 18 mm board stands between the two grooves, and that
  // upright alone runs to the rear. One that a single back runs behind stops in front of it.
  const backs = boards.filter(b => b.name === 'Back'), apart = lip > 0 ? thickness / 2 - e : 0;
  const meets = (b: MountedBoard) => lip > 0 && backs.some(k => k.x1 > b.x0 + 1e-9 && k.x1 < b.x1 - 1e-9);
  const stock = boards.map(b => {
    if (b.name === 'Back') {
      const x0 = b.x0 === thickness ? b.x0 - e : b.x0 + apart, x1 = Math.abs(b.x1 - (design.w - thickness)) < 1e-9 ? b.x1 + e : b.x1 - apart;
      if (depthSlope.kind === 'planar') {
        const y0 = b.overFeet ? b.y0 : interiorFloorOf(studioCtx, design) - e;
        const y1 = Math.min(depthSlope.underAt(lip), depthSlope.underAt(lip + back)) + e;
        return { ...b, x0, x1, y0, y1, z0: lip, z1: lip + back, outline: undefined, cut: { length: y1 - y0, width: x1 - x0, thickness: back } };
      }
      // The floor follows a rounded bottom corner's inner face (bottom-profile.ts), as the top follows the roof's. Over a bay
      // open to the floor its lower edge is where it was set out: there is no floor board to engage in.
      const inside = interiorFloorOf(studioCtx, design), drop = inside - e;
      const floor = b.overFeet ? [{ x: x0, y: b.y0 }, { x: x1, y: b.y0 }]
        : floorPolyline(studioCtx, design, pieceSidesFrom(design), x0, x1).map(p => ({ x: p.x, y: p.y - inside + drop }));
      const y0 = Math.min(...floor.map(p => p.y)), top = ceilingPolyline(roof, x0, x1).map(p => ({ x: p.x, y: p.y + e }));
      const y1 = Math.max(...top.map(p => p.y)), outline = [...floor, ...top.reverse()];
      const shaped = top.some(p => Math.abs(p.y - y1) > 1e-9) || floor.some(p => Math.abs(p.y - y0) > 1e-9);
      return { ...b, x0, x1, y0, y1, z0: lip, z1: lip + back,
        outline: shaped ? outline : undefined, cut: { length: y1 - y0, width: x1 - x0, thickness: back } };
    }
    const z0 = b.name === 'Base' || b.name === 'Partition' && meets(b) ? 0 : b.stock === 'carcass' && Math.abs(b.z0 - back) < 1e-9 ? b.z0 + lip : b.z0;
    if (z0 === b.z0) return b;
    const depth = b.z1 - z0, old = b.z1 - b.z0, cut = { ...b.cut };
    if (thinAxis(b) !== 'z') {
      if (Math.abs(cut.width - old) < 1e-9) cut.width = depth; else cut.length = depth;
    }
    if (b.sideOutline?.length === 4 && thinAxis(b) === 'x') {
      // Its sloped edge carried on to the new rear (under the roof board, or up through it: board-grain.ts).
      const front = b.sideOutline[2]!, rear = b.sideOutline[3]!, along = (front.y - rear.y) / (front.x - rear.x);
      const yRear = rear.y + along * (z0 - rear.x), yFront = front.y, y1 = Math.max(yRear, yFront);
      const sideOutline = [{ x: z0, y: b.y0 }, { x: b.z1, y: b.y0 }, { x: b.z1, y: yFront }, { x: z0, y: yRear }];
      // Its height is its cut length with the grain up, its cut width with the grain along the depth (board-grain.ts).
      const height = b.y1 - b.y0, tall = Math.abs(cut.length - height) < 1e-9 ? 'length' : Math.abs(cut.width - height) < 1e-9 ? 'width' : null;
      return { ...b, z0, y1, cut: tall ? { ...cut, [tall]: y1 - b.y0 } : cut, sideOutline };
    }
    return { ...b, z0, cut };
  });
  return stock.map(b => {
    if (b.stock !== 'carcass') return b;
    // A formed corner's band is not convex: it is clipped step by step, each step's quad convex (corner-boards.ts).
    const supports = b.form ? bandQuads(b.outline ?? []) : [boardPolygon(b)];
    const machining = stock.filter(back => back.name === 'Back').flatMap(back => supports.flatMap(support => {
      const z0=Math.max(b.z0,back.z0),z1=Math.min(b.z1,back.z1), outline=clipPolygon(boardPolygon(back),support);
      const area=Math.abs(outline.reduce((s,p,i)=>{const q=outline[(i+1)%outline.length]!;return s+p.x*q.y-q.x*p.y;},0))/2;
      return z1-z0>1e-9 && area>1e-9 ? [{outline,z0,z1,kind:lip ? 'groove' as const : 'rebate' as const}] : [];
    }));
    return machining.length ? {...b,machining} : b;
  });
}

export interface Point { readonly x: number; readonly y: number }
/** A formed corner's band (its outer line, then its inner line back) as one convex quad per step. */
function bandQuads(band: readonly Point[]): Point[][] {
  const n = CORNER_STEPS, outer = band.slice(0, n + 1), inner = band.slice(n + 1).reverse();
  if (inner.length !== n + 1) return [[...band]];
  return outer.slice(0, n).map((p, k) => [p, outer[k + 1]!, inner[k + 1]!, inner[k]!]);
}
export const boardPolygon = (b: Board): readonly Point[] => b.outline ?? [
  { x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }];
/** Clip the back profile against a convex support board (roof strip, side, base). */
export function clipPolygon(subject: readonly Point[], clip: readonly Point[]): Point[] {
  let out = [...subject];
  const area = clip.reduce((s,p,i) => { const q=clip[(i+1)%clip.length]!; return s+p.x*q.y-q.x*p.y; },0), sign = area >= 0 ? 1 : -1;
  clip.forEach((a,i) => {
    const b=clip[(i+1)%clip.length]!, cross=(p:Point)=>sign*((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x));
    const input=out; out=[];
    input.forEach((p,j)=>{
      const q=input[(j+1)%input.length]!, cp=cross(p),cq=cross(q);
      if(cp>=-1e-10) out.push(p);
      if((cp>=0)!==(cq>=0)) { const t=cp/(cp-cq);out.push({x:p.x+t*(q.x-p.x),y:p.y+t*(q.y-p.y)}); }
    });
  });
  return withoutSpikes(out);
}
/** A clipped outline without the lines it runs out and back along where the two only touch (a back beside the riser of a
 * stepped top): they have no width, but a cut measured by them would run the whole height of the board. */
function withoutSpikes(outline: Point[]): Point[] {
  const same = (p: Point, q: Point) => Math.abs(p.x - q.x) < 1e-9 && Math.abs(p.y - q.y) < 1e-9;
  let out = outline.filter((p, i) => !same(p, outline[(i + 1) % outline.length]!)), found = false;
  for (let i = 0; i < out.length && out.length > 3;) {
    const a = out[(i + out.length - 1) % out.length]!, p = out[i]!, b = out[(i + 1) % out.length]!;
    const back = same(a, b) || Math.abs((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) < 1e-9 && (p.x - a.x) * (b.x - p.x) + (p.y - a.y) * (b.y - p.y) < 0;
    if (!back) { i++; continue; }
    found = true;
    out = out.filter((_, k) => k !== i).filter((q, k, rest) => !same(q, rest[(k + 1) % rest.length]!));
    i = 0;
  }
  return found ? out : outline;
}

