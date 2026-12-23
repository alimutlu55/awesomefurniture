import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import { unitAxes } from '../../basics/domain/geometry/turned';
import { pieceBoards } from '../../furniture/domain/boards/piece-boards';
import { cabinetLighting } from '../../furniture/domain/kitchen/cabinet-lighting';
import { roomHeight, type Studio } from '../../design/domain/studio/studio';
import { elevationDimensions } from './elevation-dimensions';
import { elevationShell } from '../../build/domain/drawings/shell-boundaries';
import { kitchenSpans } from '../../furniture/domain/kitchen/kitchen-runs';
import { plinthOf } from '../../furniture/domain/wardrobe/carcass';
import { legsFromSide, outlineFrom } from './leg-drawing';
import { type Dimensions, type Item, line, mm, rect, stops } from '../../basics/domain/drawings/drawing';
import { wallGeometry } from '../../layout/domain/room-pieces';
import { pieceFront, pieceHeights } from './piece-front';
import { elevationOpeningItems } from './opening-notes';
import { cornerFaceWidths, cornerWidthStops, installationWidthStops, withStripStops } from '../../furniture/domain/boards/corner-widths';
import { cornerChainLabels, cornerElevationSetout } from './corner-setout';
import { installedCorners } from '../../build/domain/drawings/corner-joints';
import { stripFronts } from './strip-marks';
import { wallStripsOf } from '../../furniture/domain/wardrobe/wall-strips';

import { acrossTop } from './top-drawing';
import type { StudioContext } from '../../catalogue/domain/studio-context';
/** How far the floor line runs past the wall's ends. Millimetres. */
const FLOOR_RUN = 300;
/** A piece on another wall this close to this wall's face is seen at its end, as a return. Centimetres. */
const RETURN = 5;

/**
 * A wall seen from the room, as a carpenter fits against it: the wall's face from end to end and floor to its
 * height, its openings, and every piece standing against it, with the worktop and plinth of a kitchen run.
 * Along the floor: the floor-standing pieces with the gaps beside them, then the wall's length; above: the wall
 * units and the openings. On the left, zone heights, installation datums and the outer floor-to-ceiling total; on the right each opening's sill and head. Millimetres from
 * the wall's left end and the floor.
 */
export function wallElevation(studioCtx: StudioContext, studio: Studio, wallId: string, pieces: readonly PlacedPiece[]): Item[] {
  const w = studio.walls.find(x => x.id === wallId), g = w && wallGeometry(studio, w);
  if (!w || !g) return [];
  const { face, line: l } = g, length = face.length, height = w.height, x = (t: number) => t - face.start;
  const mine = pieces.filter(p => p.wall === wallId), out: Item[] = [];
  out.push(...elevationShell(studio, w, length));
  out.push(line({ x: -FLOOR_RUN, y: 0 }, { x: mm(length) + FLOOR_RUN, y: 0 }, 'cut'));
  for (const o of g.openings) {
    const a = x(o.offset - o.width / 2), b = x(o.offset + o.width / 2);
    out.push(...elevationOpeningItems(o, a, b));
  }
  /** How far along this wall a footprint reaches, and how close it comes to the wall's face. */
  const reach = (cx: number, cz: number, angle: number, w: number, d: number) => {
    const { u, v } = unitAxes(angle), pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: cx + u.x * a! * w / 2 + v.x * b! * d / 2, z: cz + u.z * a! * w / 2 + v.z * b! * d / 2 }));
    const ts = pts.map(q => face.start + (q.x - face.from.x) * l.ux + (q.z - face.from.z) * l.uz), ss = pts.map(q => (q.x - face.from.x) * l.nx + (q.z - face.from.z) * l.nz);
    return { t0: Math.min(...ts), t1: Math.max(...ts), near: Math.min(...ss) < RETURN && Math.max(...ts) > face.start + .5 && Math.min(...ts) < face.end - .5 };
  };
  // Worktops and plinths over the runs standing here, and the ends of runs along the walls beside it (returns).
  const ids = new Set(mine.map(p => p.id)), poses = pieces.map(p => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, state: p.design }));
  const worktops: number[] = [];
  for (const s of kitchenSpans(studioCtx, poses)) {
    const r = reach(s.x, s.z, s.angle, s.length, s.depth);
    if (!s.units.some(id => ids.has(id as number)) && !r.near) continue;
    out.push(rect(mm(x(r.t0)), mm(s.y), mm(x(r.t1)), mm(s.y + s.height), s.kind === 'worktop' ? 'outline' : 'thin'));
    if (s.kind === 'worktop') worktops.push(s.y, s.y + s.height);
  }
  for (const p of mine) out.push(...seenFront(studioCtx, p, x(p.lo), pieces));
  for (const p of mine) for (const s of cabinetLighting(studioCtx, p.design))
    out.push(line({ x: mm(x(p.lo) + s.a.x), y: mm(p.y + s.a.y) }, { x: mm(x(p.lo) + s.b.x), y: mm(p.y + s.b.y) }, 'lighting'));
  // A piece on the next wall that comes into this wall's corner is seen from its side: its outline and mark.
  // One closed to this wall by its filler strip comes into the corner as one touching it does.
  const returns = pieces.filter(p => p.wall !== wallId && !p.fixture).map(p => {
    const { left = 0, right = 0 } = wallStripsOf(p.design), { u } = unitAxes(p.angle), off = (right - left) / 2;
    return { p, ...reach(p.x + u.x * off, p.z + u.z * off, p.angle, p.design.w + left + right, p.design.d) };
  }).filter(r => r.near);
  const blindReturns = new Set(installedCorners(studioCtx, pieces).filter(j => j.blind && j.owner.wall === wallId).map(j => j.other.id));
  for (const { p, t0, t1 } of returns) {
    const top = Math.max(...pieceHeights(studioCtx, p)), plinth = plinthOf(p.design), foot = outlineFrom(p.design), { v } = unitAxes(p.angle), faces = v.x * l.ux + v.z * l.uz;
    out.push(rect(mm(x(t0)), mm(p.y + foot), mm(x(t1)), mm(top), 'outline'));
    out.push(...legsFromSide(studioCtx, p.design, (z, y) => ({ x: mm(x(faces > 0 ? t0 + z : t1 - z)), y: mm(p.y + y) })));
    if (blindReturns.has(p.id)) out.push(rect(mm(x(t0)), mm(p.y + plinth), mm(x(t1)), mm(top), 'outline', 'hatch'));
    if (plinth > foot) out.push(line({ x: mm(x(t0)), y: mm(p.y + plinth) }, { x: mm(x(t1)), y: mm(p.y + plinth) }, 'thin'));
    if (p.id > 0) out.push({ kind: 'tag', at: { x: mm(x((t0 + t1) / 2)), y: mm((p.y + top) / 2) }, text: p.mark });
  }
  // The overview's return depth includes its rear service void, as in a wall-to-front installation
  // dimension. Keep the rear gap/body split on plan depth chains and the cabinet section.
  const side = (hung: boolean) => returns.filter(r => r.p.raised === hung).map(r => ({
    lo: r.t0 <= face.start + RETURN ? face.start : r.t0,
    hi: r.t1 >= face.end - RETURN ? face.end : r.t1,
  }));
  const upper = mine.filter(p => p.raised || !p.fixture && p.y + p.design.h >= 120);
  const floor = [...mine.filter(p => !p.raised && !p.fixture), ...side(false)], hung = [...upper, ...side(true)];
  const across = (values: readonly number[], up: boolean, row: number) => {
    const d: Dimensions = { kind: 'dims', origin: { x: 0, y: up ? mm(height) : 0 }, dir: { x: 1, y: 0 }, side: up ? 1 : -1, clear: 0, row,
      stops: stops([0, mm(length), ...values.map(mm)]) };
    out.push(!up && row === 0 ? cornerChainLabels(studioCtx, d, wallId,
      pieces, (cx, cz) => (cx - face.from.x) * l.ux + (cz - face.from.z) * l.uz) : d);
  };
  let below = 0, above = 0;
  const widthStops = (p: PlacedPiece) => installationWidthStops(studioCtx, p, pieces).map(s => x(p.lo + s));
  if (floor.length) across([...mine.filter(p => !p.raised && !p.fixture).flatMap(widthStops), ...side(false).flatMap(p => [x(p.lo), x(p.hi)])], false, below++);
  across([], false, below);
  out.push(...cornerElevationSetout(studioCtx, studio, wallId, pieces));
  if (hung.length) across([...upper.flatMap(widthStops), ...side(true).flatMap(p => [x(p.lo), x(p.hi)])], true, above++);
  if (g.openings.length) across(g.openings.flatMap(o => [x(o.offset - o.width / 2), x(o.offset + o.width / 2)]), true, above);
  const adjacent = studio.walls.filter(q => q.id !== w.id && (q.a === w.a || q.b === w.a));
  out.push(...elevationDimensions(studioCtx, mine.length ? mine : returns.map(r => r.p), worktops, roomHeight(studio), Math.max(0, ...adjacent.map(q => q.thickness))));
  if (g.openings.length) {
    const right = studio.walls.filter(q => q.id !== w.id && (q.a === w.b || q.b === w.b));
    out.push({ kind: 'dims', origin: { x: mm(length), y: 0 }, dir: { x: 0, y: 1 }, side: -1,
      clear: mm(Math.max(0, ...right.map(q => q.thickness))), row: 0,
      stops: stops([0, mm(height), ...g.openings.flatMap(o => [mm(o.sill), mm(o.sill + o.height)])]) });
  }
  return out;
}

/** A piece seen from the front with the filler strips beside and over it. */
function seenFront(studioCtx: StudioContext, p: PlacedPiece, left: number, pieces: readonly PlacedPiece[]): Item[] {
  const front = pieceFront(studioCtx, p, left, { faceWidths: cornerFaceWidths(studioCtx, p, pieces) });
  return p.design.wallStrips ? [...front, ...stripFronts(studioCtx, p, pieceBoards(studioCtx, p, pieces), left)] : front;
}

/** A piece standing free (or with no room around it) seen from the front: its width along the floor, its heights on
 * the left. Millimetres from its left face and the floor. */
export function pieceElevation(studioCtx: StudioContext, p: PlacedPiece, studio?: Studio, pieces: readonly PlacedPiece[] = [p]): Item[] {
  const out = seenFront(studioCtx, p, 0, pieces);
  out.push(line({ x: -FLOOR_RUN, y: mm(p.y) }, { x: mm(p.design.w) + FLOOR_RUN, y: mm(p.y) }, p.y < .5 ? 'cut' : 'thin'));
  const widths = withStripStops(p, cornerWidthStops(studioCtx, p, pieces));
  out.push({ kind: 'dims', origin: { x: 0, y: mm(p.y) }, dir: { x: 1, y: 0 }, side: -1, clear: 0, row: 0, stops: stops(widths.map(mm)) });
  if (widths.length > 2) out.push({ kind: 'dims', origin: { x: 0, y: mm(p.y) }, dir: { x: 1, y: 0 }, side: -1, clear: 0, row: 1, stops: stops([Math.min(...widths), Math.max(p.design.w, ...widths)].map(mm)) });
  // Its width over its top's ends, under its carcass's.
  const over = acrossTop(studioCtx, p.design);
  if (over.length > 2) out.push({ kind: 'dims', origin: { x: 0, y: mm(p.y) }, dir: { x: 1, y: 0 }, side: -1, clear: 0, row: 1, stops: stops([over[0]!, over.at(-1)!].map(mm)) });
  out.push(...elevationDimensions(studioCtx, [p], [], studio ? roomHeight(studio) : Math.max(p.y + p.design.h, ...pieceHeights(studioCtx, p))));
  return out;
}
