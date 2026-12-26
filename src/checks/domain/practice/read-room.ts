import type { DrawingInput, PlacedPiece } from '../../../furniture/domain/placed-piece';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { startingElevation } from '../../../furniture/domain/catalog/starting-values';
import { cornerFaceWidths } from '../../../furniture/domain/boards/corner-widths';
import { placedOnce } from '../../../layout/domain/room-pieces';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { narrowSizes } from '../../../furniture/domain/size-limit-values';
import { cornerLeast, cornerStripBeside } from '../../../furniture/domain/kitchen/corner-widths';
import { holdsHood } from '../../../design/domain/kitchen/hob-kinds';
import { worktopSteps } from '../../../furniture/domain/kitchen/kitchen-runs';
import { installationKind, kitchenUnit, type KitchenUnitKey } from '../../../design/domain/kitchen/kitchen-units';
import { furnishingBoxes } from '../../../room/domain/furnishings/furnishing-place';
import type { PlacedBox } from '../../../room/domain/scene-gaps';
import { roomHeight, type Studio, type StudioWall, wallFace, wallLine, type WallSide } from '../../../design/domain/studio/studio';
import { ceilingAt } from '../../../room/domain/studio-ceiling';
import { wallSides } from '../../../room/domain/studio-draw';
import { wallStripsOf } from '../../../furniture/domain/wardrobe/wall-strips';
import { type Ahead, clearAhead } from './front-room';
import { type PieceFacts, pieceFacts } from './piece-facts';
import { openHeights } from './open-ends';
import { type PieceReading, readPiece } from './read-piece';
import { roomSolids } from './room-solids';
import { type Footing, r1, turned, wallNumber } from '../../../room/domain/wall-place';
import { readWays, type RoomWays } from './ways';
import { readWorkRoom, type WorkRoom } from './work-room';

/**
 * A room and the furniture in it as text, for someone who cannot see it (an agent): along each wall, from its left end,
 * what stands on the floor, what hangs, its doors and windows, and the exact stretches that are free; the pieces
 * themselves (read-piece.ts); and the work places of a kitchen. Centimetres to a millimetre, heights off the floor.
 *
 * A piece takes a wall where its footprint comes up to it, whichever wall it is placed against: the row that turns at a
 * corner is in the next wall's row too, by its side (`sideOn`).
 */
export interface RoomReading { readonly walls: readonly WallReading[]; readonly pieces: readonly RoomPiece[]; readonly work: WorkReading | null }
/** A piece with the number an action names it by, and the clear floor in front of where it opens, from its carcass to the
 * next thing (null: nothing near). A sink, a hob and a wall shelf have none. */
export type RoomPiece = PieceReading & { readonly piece: number; readonly roomInFront?: number | null };
export interface WallReading {
  readonly wall: number | string; readonly side?: 'back'; readonly length: number; readonly height: number;
  readonly openings: readonly { readonly opening: number | string; readonly kind: string; readonly from: number; readonly to: number; readonly bottom: number; readonly top: number }[];
  /** What else takes a stretch of it: a fixture, or loose furniture up against it. */
  readonly standing?: readonly WallThing[];
  /** What stands along it at the height of base cabinets, and at the height of wall cabinets (a tall piece is in both). */
  readonly floorRow: readonly RowPiece[]; readonly wallRow: readonly RowPiece[];
  /** Stretches a corner strip, an end panel or a piece's own filler strip closes: taken, though no piece stands there. */
  readonly closed?: readonly (readonly [number, number])[];
  /** Where nothing stands at base cabinet height; where nothing hangs and no window is at wall cabinet height; and where
   * it is clear from the floor to a tall cabinet's height. */
  readonly freeAtFloor: readonly FreeStretch[]; readonly freeAtWallCabinets: readonly FreeStretch[]; readonly freeFullHeight: readonly FreeStretch[];
}
export interface WallThing { readonly what: string; readonly from: number; readonly to: number; readonly bottom: number; readonly top: number }
export interface RowPiece { readonly piece: number; readonly from: number; readonly to: number; readonly bottom: number; readonly top: number; readonly sideOn?: true }
/** `clearTo`: the lowest thing over it, a window's sill, a cabinet or the ceiling. `facedBy`: a piece at its end that stands
 * side on and opens into it, and how far from its front a cabinet can start (the corner strip); what is put nearer than
 * its doors need keeps them shut. */
export interface FreeStretch { readonly from: number; readonly to: number; readonly width: number; readonly clearTo: number;
  readonly facedBy?: readonly { readonly piece: number; readonly strip: number }[] }
export interface WorkReading {
  /** Each sink and hob by its piece, and the cabinet it stands over (`on`). */
  readonly sinks: readonly { readonly piece: number; readonly on: number | null }[];
  /** `over`: the lowest piece above the hob, how far above it, and whether that is a hood. */
  readonly hobs: readonly { readonly piece: number; readonly on: number | null; readonly over: { readonly piece: number; readonly gap: number; readonly hood: boolean } | null }[];
  /** From the middle of the sink to the middle of the hob, in a straight line. */
  readonly sinkToHob: number | null;
  /** The narrowest floor between a row of the kitchen and what is opposite it, from worktop to worktop (ways.ts). */
  readonly passage: number | null;
}

type Span = readonly [number, number];
type Numbered = PlacedPiece & { readonly n: number };
/** A piece this near a wall's face takes that stretch of it. */
const TAKES = 3;
/** Under half a millimetre is no stretch: two pieces touch. */
const TOUCH = .05;
/** A closing strip is this much narrower than the gap it closes: the front it meets stands in the rest. */
const STRIP_LAP = 3;
const top = (p: PlacedPiece) => p.y + p.design.h;
const overlaps = (a: Span, b: Span, least = TOUCH) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > least;

function corners(p: Footing) {
  const { u, v } = unitAxes(p.angle);
  return [-1, 1].flatMap(s => [-1, 1].map(t => ({ x: p.x + u.x * s * p.w / 2 + v.x * t * p.d / 2, z: p.z + u.z * s * p.w / 2 + v.z * t * p.d / 2 })));
}
const footing = (p: PlacedPiece): Footing => ({ x: p.x, z: p.z, angle: p.angle, w: p.design.w, d: p.design.d });
/** What is left of 0..length once `taken` is out of it. */
function left(length: number, taken: readonly Span[]): Span[] {
  const out: Span[] = [];
  let at = 0;
  for (const [a, b] of [...taken].sort((p, q) => p[0] - q[0])) { if (a - at > TOUCH) out.push([at, Math.min(a, length)]); at = Math.max(at, b); }
  if (length - at > TOUCH) out.push([at, length]);
  return out.filter(([a, b]) => b - a > TOUCH);
}

/** The heights the rows are read at: base cabinets, wall cabinets where this studio hangs them, tall cabinets. */
function bandsOf(studioCtx: StudioContext) {
  const hung = startingElevation(studioCtx, 'upper', studioCtx.stamp.parameters);
  return { floor: [0, kitchenUnit('base').h] as Span, wall: [hung, hung + kitchenUnit('upper').h] as Span, full: [0, kitchenUnit('tall').h] as Span };
}

function readWall(studioCtx: StudioContext, studio: Studio, w: StudioWall, side: WallSide, placed: readonly Numbered[], bands: ReturnType<typeof bandsOf>): WallReading | null {
  const line = wallLine(studio, w), face = wallFace(studio, w, side);
  if (!line || !face) return null;
  const back = side === 'back', out = back ? -1 : 1, length = face.length;
  /** Along the face from its left end as someone facing it sees it. */
  const along = (t: number) => back ? face.end - t : t - face.start, off = w.thickness / 2;
  /** The stretch of this wall a box takes that comes up to it; null where it stands clear of it. */
  const taken = (box: Footing): Span | null => {
    const at = corners(box).map(c => ({ s: along((c.x - line.a.x) * line.ux + (c.z - line.a.z) * line.uz), o: ((c.x - line.a.x) * line.nx + (c.z - line.a.z) * line.nz) * out - off }));
    const near = Math.min(...at.map(q => q.o)), far = Math.max(...at.map(q => q.o)), from = Math.max(0, Math.min(...at.map(q => q.s))), to = Math.min(length, Math.max(...at.map(q => q.s)));
    return near > TAKES || far <= TOUCH || to - from <= TOUCH ? null : [from, to];
  };
  const onWall = placed.flatMap(p => {
    const span = taken(footing(p));
    if (!span) return [];
    const facing = Math.abs(turned(p.angle - line.angle - (back ? 180 : 0))) < 1, { v } = unitAxes(p.angle);
    /** Which way along the wall it opens: 1 to the right, -1 to the left, 0 neither. */
    const opens = Math.round((v.x * line.ux + v.z * line.uz) * out * 100) / 100;
    return [{ p, span, height: [p.y, top(p)] as Span, facing, opens: Math.abs(opens) === 1 ? opens : 0 }];
  });
  const pieces = onWall.filter(q => q.p.attachedTo === undefined && q.p.fixture !== 'sink' && q.p.fixture !== 'hob');
  const openings = studio.openings.filter(o => o.wall === w.id).map(o => {
    const a = along(o.offset - o.width / 2), b = along(o.offset + o.width / 2);
    return { o, span: [Math.min(a, b), Math.max(a, b)] as Span, height: [o.sill, o.sill + o.height] as Span };
  }).sort((a, b) => a.span[0] - b.span[0]);
  const standing = roomSolids(studioCtx, studio).flatMap(q => { const span = taken(q); return span ? [{ what: q.what, span, height: [q.y, q.y + q.h] as Span }] : []; }).sort((a, b) => a.span[0] - b.span[0]);
  const row = (band: Span): RowPiece[] => pieces.filter(q => overlaps(q.height, band)).sort((a, b) => a.span[0] - b.span[0] || a.height[0] - b.height[0])
    .map(q => ({ piece: q.p.n, from: r1(q.span[0]), to: r1(q.span[1]), bottom: r1(q.height[0]), top: r1(q.height[1]), ...(q.facing ? {} : { sideOn: true as const }) }));
  const all = [...onWall.filter(q => q.p.fixture !== 'sink' && q.p.fixture !== 'hob'), ...openings, ...standing];
  const fillers = pieces.filter(q => q.facing).flatMap(q => { const { left, right } = wallStripsOf(q.p.design), [from, to] = q.span;
    return [...(left ? [[from - left, from] as const] : []), ...(right ? [[to, to + right] as const] : [])].map(span => ({ span, height: q.height })); });
  const panels = [...onWall.filter(q => q.p.attachedTo !== undefined), ...fillers];
  /** The gap a strip or a panel stands in, whole: what is beside it there is the front it meets. */
  const shut = (band: Span) => left(length, pieces.filter(q => overlaps(q.height, band)).map(q => q.span)).filter(gap => {
    const by = panels.filter(q => overlaps(q.height, band) && overlaps(q.span, gap));
    return by.length > 0 && gap[1] - gap[0] - by.reduce((sum, q) => sum + q.span[1] - q.span[0], 0) < STRIP_LAP;
  });
  const ceiling = ([a, b]: Span) => {
    let low = roomHeight(studio);
    const steps = Math.max(1, Math.ceil((b - a) / 5));
    for (let k = 0; k <= steps; k++) {
      const s = a + TOUCH + (b - a - 2 * TOUCH) * k / steps, t = back ? face.end - s : s + face.start, o = (off + 1) * out;
      low = Math.min(low, ceilingAt(studio, { x: line.a.x + line.ux * t + line.nx * o, z: line.a.z + line.uz * t + line.nz * o }));
    }
    return low;
  };
  const facedBy = (gap: Span, band: Span) => pieces.filter(q => q.opens && !q.p.fixture && !installationKind(q.p.design) && overlaps(q.height, band) && Math.abs(q.span[q.opens > 0 ? 1 : 0] - gap[q.opens > 0 ? 0 : 1]) <= TOUCH)
    .map(q => ({ piece: q.p.n, strip: cornerLeast(studioCtx, q.p.design) && cornerStripBeside(studioCtx, q.p.design, q.p.design) }));
  const free = (band: Span): FreeStretch[] => left(length, [...all.filter(q => overlaps(q.height, band)).map(q => q.span), ...shut(band)]).map(gap => ({
    from: r1(gap[0]), to: r1(gap[1]), width: r1(gap[1] - gap[0]),
    clearTo: r1(Math.min(ceiling(gap), ...all.filter(q => overlaps(q.span, gap) && q.height[0] >= band[1] - TOUCH).map(q => q.height[0]))),
    ...((by => by.length ? { facedBy: by } : {})(facedBy(gap, band))),
  })).filter(q => q.clearTo > band[0]);
  const closed = shut(bands.floor).map(([a, b]) => [r1(a), r1(b)] as const);
  return {
    wall: wallNumber(w.id), ...(back ? { side: 'back' as const } : {}), length: r1(length), height: w.height,
    openings: openings.map(q => ({ opening: Number(q.o.id.slice(1)) || q.o.id, kind: q.o.kind, from: r1(q.span[0]), to: r1(q.span[1]), bottom: r1(q.height[0]), top: r1(q.height[1]) })),
    ...(standing.length ? { standing: standing.map(q => ({ what: q.what, from: r1(q.span[0]), to: r1(q.span[1]), bottom: r1(q.height[0]), top: r1(q.height[1]) })) } : {}),
    floorRow: row(bands.floor), wallRow: row(bands.wall), ...(closed.length ? { closed } : {}),
    freeAtFloor: free(bands.floor), freeAtWallCabinets: free(bands.wall), freeFullHeight: free(bands.full).filter(q => q.clearTo >= bands.full[1]),
  };
}

const boxOf = (p: PlacedPiece): PlacedBox => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, w: p.design.w, d: p.design.d, h: p.design.h });

/** The end of a piece's front that a piece on the next wall stands right against, from its left side: the corner of a
 * walk-in, whose end is reached from beside it. Kitchen rows that turn have their own strips (cornerFaceWidths). */
function endBehind(p: PlacedPiece, all: readonly PlacedPiece[]): Span[] {
  const { u, v } = unitAxes(p.angle), w = p.design.w;
  return all.filter(q => q.id !== p.id && !q.fixture && q.attachedTo === undefined && overlaps([p.y, top(p)], [q.y, top(q)]) && Math.abs(turned(q.angle - p.angle)) === 90).flatMap(q => {
    const at = corners(footing(q)).map(c => ({ s: (c.x - p.x) * u.x + (c.z - p.z) * u.z + w / 2, o: (c.x - p.x) * v.x + (c.z - p.z) * v.z - p.design.d / 2 }));
    const near = Math.min(...at.map(c => c.o)), from = Math.max(0, Math.min(...at.map(c => c.s))), to = Math.min(w, Math.max(...at.map(c => c.s)));
    return Math.abs(near) <= TAKES && to - from > TOUCH && to - from < w - TOUCH && (from <= TOUCH || to >= w - TOUCH) ? [[from, to] as Span] : [];
  });
}
/** The part of a piece's front that opens into the room: past a corner, whichever kind of row turns there. */
function reachedOf(studioCtx: StudioContext, p: PlacedPiece, all: readonly PlacedPiece[]): Span {
  const face = cornerFaceWidths(studioCtx, p, all), kitchen = face.filter(s => !s.covered && !s.strip).map(s => [s.from, s.to] as Span);
  const open = face.some(s => s.covered) ? kitchen : left(p.design.w, endBehind(p, all));
  return [Math.min(...open.map(s => s[0]), p.design.w), Math.max(...open.map(s => s[1]), 0)];
}
/** A piece as wide as the part of it that opens into the room; null where the other row stands in front of all of it. */
export function reachedBox(studioCtx: StudioContext, p: PlacedPiece, all: readonly PlacedPiece[]): PlacedBox | null {
  const box = boxOf(p), [from, to] = reachedOf(studioCtx, p, all), { u } = unitAxes(p.angle), shift = (from + to) / 2 - box.w / 2;
  return to <= from ? null : { ...box, x: box.x + u.x * shift, z: box.z + u.z * shift, w: to - from };
}
/** The clear floor in front of where a piece opens: past the part of it the other row stands in front of. */
function roomInFront(studioCtx: StudioContext, p: PlacedPiece, all: readonly PlacedPiece[], boxes: readonly PlacedBox[], studio: Studio | undefined): Ahead | null {
  const [from, to] = reachedOf(studioCtx, p, all);
  return to <= from ? null : clearAhead(p, [from, to], [0, p.design.h], boxes, studio);
}

function readWork(placed: readonly Numbered[], ways: RoomWays): WorkReading | null {
  const own = placed.filter(p => p.attachedTo === undefined), cabinets = own.filter(p => !p.fixture);
  const of = (what: PlacedPiece['fixture']) => own.filter(p => p.fixture === what).sort((a, b) => a.n - b.n), sinks = of('sink'), hobs = of('hob');
  if (!sinks.length && !hobs.length) return null;
  const local = (p: PlacedPiece, q: PlacedPiece) => { const { u, v } = unitAxes(p.angle), dx = q.x - p.x, dz = q.z - p.z; return [Math.abs(dx * u.x + dz * u.z), Math.abs(dx * v.x + dz * v.z)] as const; };
  const holds = (p: PlacedPiece, q: PlacedPiece) => { const [s, t] = local(p, q); return s <= p.design.w / 2 + TOUCH && t <= p.design.d / 2 + TOUCH; };
  const on = (f: Numbered) => cabinets.find(p => p.y < f.y && top(p) <= f.y + TOUCH && holds(p, f))?.n ?? null;
  const over = (f: Numbered) => {
    // Hung over it: any part of it above the hob, across its width.
    const above = (q: PlacedPiece) => { const [s, t] = local(f, q); return s < (q.design.w + f.design.w) / 2 - 1 && t < (q.design.d + f.design.d) / 2 - 1; };
    const p = own.filter(q => q.y >= top(f) - TOUCH && turned(q.angle - f.angle) === 0 && above(q)).sort((a, b) => a.y - b.y)[0];
    return p ? { piece: p.n, gap: r1(p.y - top(f)), hood: holdsHood(p.design) } : null;
  };
  const floor = cabinets.filter(p => furnitureTraits(p.design).sharedPlinth).flatMap(p => ways.ahead.get(p.id)?.between ?? []);
  return {
    sinks: sinks.map(p => ({ piece: p.n, on: on(p) })), hobs: hobs.map(p => ({ piece: p.n, on: on(p), over: over(p) })),
    sinkToHob: sinks[0] && hobs[0] ? r1(Math.hypot(sinks[0].x - hobs[0].x, sinks[0].z - hobs[0].z)) : null, passage: floor.length ? Math.min(...floor) : null,
  };
}

/** A room before its pieces are read one by one: its walls and work places, and for each piece what its text is made from
 * (`keys`: itself, the corner it turns, the panes on it, the floor in front of it, its open sides, a step in its worktop), so two states of
 * a design are compared without reading every piece twice. */
export interface RoomOutline {
  readonly walls: readonly WallReading[]; readonly work: WorkReading | null;
  readonly inFront: ReadonlyMap<number, number | null>; readonly keys: ReadonlyMap<number, string>;
  /** What the practice rules ask of each piece; the narrowest cabinet this studio stands and hangs, and how high it hangs one. */
  readonly pieces: readonly PieceFacts[]; readonly ways: RoomWays; readonly working: WorkRoom; readonly narrowest: { readonly floor: number; readonly wall: number }; readonly hangs: number;
}
/** Nearer than this in front of a piece, or beside a stretch it opens into, it is asked what its fronts need, cm. */
const NEAR = 120;
const narrowest = (studioCtx: StudioContext, unit: KitchenUnitKey) => narrowSizes(studioCtx, { product: 'kitchen', unit }, kitchenUnit(unit).sizes).w[0];
export function outlineRoom(studioCtx: StudioContext, input: DrawingInput): RoomOutline {
  const { studio } = input, number = new Map(input.pieces.map((p, i) => [p.id, i + 1])), all = placedOnce(studioCtx, input);
  const placed = all.map(p => ({ ...p, n: number.get(p.id) ?? 0 })), own = all.filter(p => p.attachedTo === undefined);
  const boxes = [...own.map(boxOf), ...furnishingBoxes(studio)], front = new Map(own.filter(p => !p.fixture).map(p => [p.id, roomInFront(studioCtx, p, all, boxes, studio)]));
  const inFront = new Map([...front].map(([id, at]) => [id, at?.has ?? null]));
  const steps = worktopSteps(studioCtx, own.map(p => ({ ...p, state: p.design })));
  const keys = new Map(own.map(p => [p.id, JSON.stringify([p.x, p.y, p.z, p.angle, p.name, p.design, cornerFaceWidths(studioCtx, p, all), inFront.get(p.id),
    all.filter(q => q.attachedTo === p.id).map(q => [q.mark.at(-1), q.design.w]), openHeights(studioCtx, p, all, studio), steps.filter(s => s.unit === p.id).map(s => [number.get(Number(s.beside)), s.by])])]));
  const walls = studio ? readWalls(studioCtx, studio, placed) : [], faced = new Set(walls.flatMap(w => [...w.freeAtFloor, ...w.freeAtWallCabinets].flatMap(g => g.facedBy?.map(f => f.piece) ?? [])));
  const pieces = placed.filter(p => p.attachedTo === undefined).sort((p, q) => p.n - q.n).map(p => { const clear = front.get(p.id) ?? null;
    return pieceFacts(studioCtx, p, all, studio, { inFront: clear, asked: clear !== null && clear.has < NEAR || faced.has(p.n), behind: endBehind(p, all),
      ahead: (across, up) => clearAhead(p, across, up, boxes, studio) }); });
  const ways = readWays(studioCtx, input, placed);
  return { walls, work: readWork(placed, ways), inFront, keys, pieces, ways, working: readWorkRoom(studioCtx, placed, studio), hangs: bandsOf(studioCtx).wall[0],
    narrowest: { floor: narrowest(studioCtx, 'base'), wall: narrowest(studioCtx, 'upper') } };
}

/** What stands along each wall, from the pieces' footprints alone. */
function readWalls(studioCtx: StudioContext, studio: Studio, placed: readonly Numbered[]): WallReading[] {
  const bands = bandsOf(studioCtx), behind = wallSides(studio);
  const byNumber = [...studio.walls].sort((a, b) => (Number(a.id.slice(1)) || 0) - (Number(b.id.slice(1)) || 0));
  return byNumber.flatMap(w => {
    const front = readWall(studioCtx, studio, w, 'front', placed, bands), back = readWall(studioCtx, studio, w, 'back', placed, bands);
    // The back of a wall is told where another room is behind it, or something stands there.
    const told = back && (behind.get(w.id)?.back != null || [...back.floorRow, ...back.wallRow].some(q => !q.sideOn));
    return [...(front ? [front] : []), ...(told ? [back] : [])];
  });
}

export type RowReading = Pick<WallReading, 'length' | 'openings'> & { readonly row: readonly RowPiece[]; readonly standing: readonly WallThing[]; readonly free: readonly FreeStretch[] };
/** One wall as something between two heights finds it: what stands there, its doors and windows, and where it is free under the ceiling. */
export function rowBetween(studioCtx: StudioContext, input: DrawingInput, wall: number | string, side: WallSide, band: Span): RowReading | null {
  const { studio } = input, w = studio?.walls.find(q => wallNumber(q.id) === wall), number = new Map(input.pieces.map((p, i) => [p.id, i + 1]));
  const read = studio && w && readWall(studioCtx, studio, w, side, placedOnce(studioCtx, input).map(p => ({ ...p, n: number.get(p.id) ?? 0 })), { floor: band, wall: band, full: band });
  if (!read) return null;
  const free = read.freeAtFloor.filter(q => q.clearTo >= band[1] - TOUCH), openings = read.openings.filter(o => overlaps([o.bottom, o.top], band));
  return { length: read.length, openings, row: read.floorRow, standing: read.standing?.filter(q => overlaps([q.bottom, q.top], band)) ?? [], free };
}

type Renumber = (piece: number) => number;
/** A wall and the work places with their pieces under other numbers, as when a piece before them is taken out. */
export const renumberWall = (w: WallReading, to: Renumber): WallReading => {
  const row = (r: readonly RowPiece[]) => r.map(q => ({ ...q, piece: to(q.piece) }));
  const free = (r: readonly FreeStretch[]) => r.map(q => q.facedBy ? { ...q, facedBy: q.facedBy.map(f => ({ ...f, piece: to(f.piece) })) } : q);
  return { ...w, floorRow: row(w.floorRow), wallRow: row(w.wallRow), freeAtFloor: free(w.freeAtFloor), freeAtWallCabinets: free(w.freeAtWallCabinets), freeFullHeight: free(w.freeFullHeight) };
};
export const renumberWork = (w: WorkReading, to: Renumber): WorkReading => {
  const at = <T extends { readonly piece: number; readonly on: number | null }>(q: T): T => ({ ...q, piece: to(q.piece), on: q.on && to(q.on) });
  return { ...w, sinks: w.sinks.map(at), hobs: w.hobs.map(h => ({ ...at(h), over: h.over && { ...h.over, piece: to(h.over.piece) } })) };
};

/** The pieces `numbers` names (all of them where none are given), read in full. */
export function readPieces(studioCtx: StudioContext, input: DrawingInput, { inFront }: Pick<RoomOutline, 'inFront'> = outlineRoom(studioCtx, input), numbers?: ReadonlySet<number>): RoomPiece[] {
  const all = placedOnce(studioCtx, input);
  return input.pieces.flatMap((at, i): RoomPiece[] => {
    if (numbers && !numbers.has(i + 1)) return [];
    const p = all.find(q => q.id === at.id)!, clear = inFront.get(p.id);
    return [{ piece: i + 1, ...readPiece(studioCtx, p, all, input.studio), ...(clear === undefined ? {} : { roomInFront: clear }) }];
  });
}

export function readRoom(studioCtx: StudioContext, input: DrawingInput): RoomReading {
  const outline = outlineRoom(studioCtx, input);
  return { walls: outline.walls, pieces: readPieces(studioCtx, input, outline), work: outline.work };
}
