import type { PlacedPiece } from '../../../../furniture/domain/placed-piece';
import { unitAxes } from '../../../../basics/domain/geometry/turned';
import { obstacles } from '../../../../build/domain/drawings/obstacles';
import { roomDoorOperation } from '../../../../build/domain/drawings/operation';
import { intersects } from '../../../../basics/domain/drawings/overlap';
import { leafSwing } from '../../../../build/domain/drawings/leaf-swing';
import { local, plan, quarterArc } from '../../../../basics/domain/drawings/plan-point';
import { pieceBoards } from '../../../../furniture/domain/boards/piece-boards';
import { mm, type P } from '../../../../basics/domain/drawings/drawing';
import { piecefronts, isFrontBoard, type Front } from '../../../../furniture/domain/drawings/fronts';
import type { Board } from '../../../../furniture/domain/boards/cabinet-boards';
import { cornerFaceWidths } from '../../../../furniture/domain/boards/corner-widths';
import { wallGeometry } from '../../../../layout/domain/room-pieces';
import { limitValues } from '../../../../catalogue/domain/construction/parameter-limit';
import { common } from '../../../../basics/domain/geometry/outline-overlap';
import { frontMotions, type Motion } from '../../../../build/domain/front-motions';
import { stripWidthKeyOf } from '../../../../furniture/domain/construction/strip-parameters';
import { resolveMaterials } from '../../../../catalogue/domain/materials/configured-materials';
import { fillerBesideDoor, handleProjection } from '../../../../furniture/domain/wardrobe/door-room';
import { frontSolids } from '../../../../build/domain/wardrobe/front-travel';
import { doorHandleHeight } from '../../../../furniture/domain/wardrobe/front-values';
import { handleExtent, handlePlacement, resolveLeafHandle } from '../../../../catalogue/domain/wardrobe/handles';
import { wallNumber } from '../../../../room/domain/wall-place';
import { stripProblem } from '../../../../furniture/domain/wardrobe/wall-strips';
import type { ManufacturingFinding } from '../manufacturing-validation';
import type { Rule } from './index';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/** The doors this rule answers for: hung on the carcass, not an appliance's own or a fixed face. Design check's room
 * clearances (engine/rules/clearance-pack.ts) say nothing of these against a wall or a piece, so it is never said twice. */
export const swungHere = (f: Front) => f.opens === 'side' && !f.label && !f.own;
/** The whole degrees a leaf opens before it meets something. */
const opensBefore = (swept: (degrees: number) => readonly P[], full: number, solid: readonly P[]) => {
  let clear = 0, stopped = full;
  while (stopped - clear > 1) { const mid = Math.floor((clear + stopped) / 2); if (intersects(swept(mid), solid)) stopped = mid; else clear = mid; }
  return clear;
};
/** How far past its own width a leaf may reach once it is open, its thickness and its handle on it. Centimetres. */
const OVER = 10;
/** The leaf as it turns on its hinge, thickness and all, its handle on it: its outlines on the plan `degrees` open. A line
 * from the pivot, as the plan draws it, misses both, and the handle is what meets a wall first. */
function turning(studioCtx: StudioContext, p: PlacedPiece, f: Front, b: Board, motion: Extract<Motion, { kind: 'swing' }>) {
  const { design } = p, handle = resolveLeafHandle(studioCtx, resolveMaterials(design), f.handle), out = handleProjection(studioCtx, design, f);
  const boxes: Pick<Board, 'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1'>[] = [b];
  if (out) {
    const at = handlePlacement({ ...b, door: true, hinge: f.hinge }, handle, doorHandleHeight(design)), { along, across } = handleExtent(handle, b.y1 - b.y0);
    boxes.push({ x0: at.x - across / 2, x1: at.x + across / 2, y0: at.y - along / 2, y1: at.y + along / 2, z0: b.z1, z1: b.z1 + out });
  }
  // The boards are measured from the piece's back left corner, its place from its middle.
  const { u, v } = unitAxes(p.angle), corner = { x: p.x - (u.x * design.w + v.x * design.d) / 2, y: p.y, z: p.z - (u.z * design.w + v.z * design.d) / 2, angle: p.angle };
  return (degrees: number) => frontSolids(boxes, corner, motion, degrees * Math.PI / 180 / motion.angle);
}

/** The least strip this business offers that is as wide as a door needs beside a wall, centimetres; none where the piece
 * takes no strip on that side, or none that wide is offered. */
function stripFor(studioCtx: StudioContext, design: PlacedPiece['design'], side: 'left' | 'right', needed: number): number | undefined {
  if (stripProblem(design, side)) return undefined;
  const width = limitValues(studioCtx.limits.limitFor(studioCtx, stripWidthKeyOf(side), design)).find(w => w >= needed);
  return width === undefined ? undefined : width / 10;
}

/**
 * Door swing (P1-13): a hinged leaf, swung as far as it opens where it stands (its arc on the plan), stays clear of walls,
 * other pieces and room doors. Where it meets something in front, a hinge that folds the door right back keeps it out of
 * the way once open. Beside a wall it is stopped square already (resolveHinge), which is far enough: only where its handle, or
 * its own thickness as it turns, meets the wall before that does it need a filler, as wide as the handle stands out and a
 * finger. What else stands beside it and is met past square asks for the same stop. A warning: the door still opens, only
 * not as far.
 */
export const swing: Rule = (studioCtx: StudioContext, input, pieces) => {
  const out: ManufacturingFinding[] = [], solids = obstacles(studioCtx, input.studio, pieces);
  // Room doors whose handing is confirmed sweep their own arc.
  const doors = (input.studio?.walls ?? []).flatMap(wall => {
    const g = wallGeometry(input.studio!, wall);
    if (!g) return [];
    const at = (t: number, n: number) => plan(g.line.a.x + g.line.ux * t + g.line.nx * n, g.line.a.z + g.line.uz * t + g.line.nz * n);
    return g.openings.filter(o => o.kind === 'door' && o.hinge && o.swing).map(o => ({ key: 'Door ' + o.id, sill: o.sill, height: o.height,
      points: roomDoorOperation(at, o.offset - o.width / 2, wall.thickness / 2, o.width, o.height, o.hinge, o.swing).points }));
  });
  for (const p of pieces) {
    if (p.fixture) continue;
    const boards = pieceBoards(studioCtx, p, pieces);
    let motions: ReturnType<typeof frontMotions> | undefined;
    for (const f of piecefronts(studioCtx, p.design, cornerFaceWidths(studioCtx, p, pieces)).fronts) {
      if (!swungHere(f)) continue;
      const s = leafSwing(studioCtx, p, f), bottom = p.y + f.y0, top = p.y + f.y1, right = f.hinge === 'right', side = right ? 'right' : 'left', width = f.x1 - f.x0;
      const board = boards.findIndex(b => (b.stock === 'door' || b.stock === 'front') && isFrontBoard(f, b));
      const hingeX = right ? f.x1 : f.x0, sign = right ? -1 : 1, at = (u: number, t: number) => local(p, u - p.design.w / 2, t + p.design.d / 2);
      // What a square swing already meets is in front of the door; what stands past its hinge is beside it.
      const square = [at(hingeX, 0), ...quarterArc(at, hingeX, 0, width, sign)], past = hingeX - sign * (width + OVER);
      const beside = (deep: number) => [at(hingeX, 0), at(past, 0), at(past, deep), at(hingeX, deep)];
      const met = new Map<string, { inFront: boolean; opens: number; wall: boolean }>();
      const meets = (name: string, inFront: boolean, opens: number, wall = false) => {
        const was = met.get(name);
        met.set(name, { inFront: (was?.inFront ?? false) || inFront, opens: Math.min(was?.opens ?? s.angle, opens), wall });
      };
      for (const solid of solids) {
        if (solid.owners.includes(p.id) || solid.bottom >= top || solid.top <= bottom) continue;
        const name = solid.owners.length ? pieces.find(q => q.id === solid.owners[0])!.mark : 'wall ' + wallNumber(solid.key);
        if (intersects(square, solid.points)) { meets(name, true, opensBefore(s.swept, s.angle, solid.points)); continue; }
        const motion = board < 0 || !intersects(beside(width), solid.points) ? null : (motions ??= frontMotions(studioCtx, p, pieces, boards))[board];
        if (motion?.kind !== 'swing') continue;
        const leaf = turning(studioCtx, p, f, boards[board]!, motion), near = common(solid.points, beside(width + OVER));
        for (let degrees = 1; degrees <= s.angle; degrees++)
          if (leaf(degrees).some(q => q.bottom < solid.top && q.top > solid.bottom && intersects(q.points, near))) { meets(name, false, degrees - 1, !solid.owners.length); break; }
      }
      for (const door of doors) if (door.sill < top && door.sill + door.height > bottom && intersects(s.points, door.points)) meets(door.key, true, opensBefore(s.swept, s.angle, door.points));
      for (const [target, { inFront, opens, wall }] of met) {
        const needed = mm(fillerBesideDoor(studioCtx, p.design, f)), room = p.sides[side][wall ? 'wall' : 'piece'];
        const strip = wall && opens < 90 ? stripFor(studioCtx, p.design, side, needed) : undefined;
        out.push({ id: 'swing:' + p.mark + ':' + board + ':' + target, severity: 'warning', area: 'geometry', marks: [p.mark],
          message: `${p.mark} door opens ${opens}° of ${s.angle}°, then meets ${target}`, rule: 'A door opens clear of walls, other pieces and room doors', opens,
          ...(inFront ? { fix: 'Use 170° hinges' } : opens >= 90 ? { fix: 'Fit a 90° opening stop' }
            : { fix: strip === undefined ? `Add a ${needed} mm filler` : `Add a ${mm(strip)} mm filler strip`, limit: needed, ...(Number.isFinite(room) ? { measured: mm(room) } : {}),
              ...(strip === undefined ? {} : { strip: { side, width: strip } }) }),
          at: { mark: p.mark, board } });
      }
    }
  }
  return out;
};
