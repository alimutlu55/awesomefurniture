import type { StudioContext } from '../catalog/studio-context';
import { startingElevation } from '../catalog/starting-values';
import { type DrawingInput, type PlacedPiece, placedOnce } from '../drawings/room-pieces';
import { furnitureModule } from '../furniture/furniture';
import { unitAxes } from '../kitchen/kitchen-runs';
import { kitchenUnit } from '../kitchen/kitchen-units';
import { furnishingBoxes } from '../studio/furnishings/furnishing-place';
import { gapsAround, type PlacedBox } from '../studio/scene-gaps';
import { roomHeight, type Studio, type StudioWall, wallFace, wallLine, type WallSide } from '../studio/studio';
import { ceilingAt } from '../studio/studio-ceiling';
import { wallSides } from '../studio/studio-draw';
import { FITTINGS } from '../wardrobe/fittings';
import { type PieceReading, readPiece } from './read-piece';
import { r1, turned, wallNumber } from './wall-place';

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
  /** What stands along it at the height of base cabinets, and at the height of wall cabinets (a tall piece is in both). */
  readonly floorRow: readonly RowPiece[]; readonly wallRow: readonly RowPiece[];
  /** Stretches a corner strip or an end panel closes: taken, though no piece stands there. */
  readonly closed?: readonly (readonly [number, number])[];
  /** Where nothing stands at base cabinet height; where nothing hangs and no window is at wall cabinet height; and where
   * it is clear from the floor to a tall cabinet's height. */
  readonly freeAtFloor: readonly FreeStretch[]; readonly freeAtWallCabinets: readonly FreeStretch[]; readonly freeFullHeight: readonly FreeStretch[];
}
export interface RowPiece { readonly piece: number; readonly from: number; readonly to: number; readonly bottom: number; readonly top: number; readonly sideOn?: true }
/** `clearTo`: the lowest thing over it, a window's sill, a cabinet or the ceiling. */
export interface FreeStretch { readonly from: number; readonly to: number; readonly width: number; readonly clearTo: number }
export interface WorkReading {
  /** Each sink and hob by its piece, and the cabinet it stands over (`on`). */
  readonly sinks: readonly { readonly piece: number; readonly on: number | null }[];
  /** `over`: the lowest piece above the hob, how far above it, and whether that is a hood. */
  readonly hobs: readonly { readonly piece: number; readonly on: number | null; readonly over: { readonly piece: number; readonly gap: number; readonly hood: boolean } | null }[];
  /** From the middle of the sink to the middle of the hob, in a straight line. */
  readonly sinkToHob: number | null;
  /** The narrowest floor between a cabinet of the kitchen and what is opposite it. */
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
const HOODS: ReadonlySet<string> = new Set(FITTINGS.filter(f => 'stands' in f.fits && f.fits.stands === 'hung').map(f => f.key));
const top = (p: PlacedPiece) => p.y + p.design.h;
const overlaps = (a: Span, b: Span, least = TOUCH) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > least;

function corners(p: PlacedPiece) {
  const { u, v } = unitAxes(p.angle);
  return [-1, 1].flatMap(s => [-1, 1].map(t => ({ x: p.x + u.x * s * p.design.w / 2 + v.x * t * p.design.d / 2, z: p.z + u.z * s * p.design.w / 2 + v.z * t * p.design.d / 2 })));
}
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
  const hung = startingElevation('upper', studioCtx.stamp.parameters, studioCtx);
  return { floor: [0, kitchenUnit('base').h] as Span, wall: [hung, hung + kitchenUnit('upper').h] as Span, full: [0, kitchenUnit('tall').h] as Span };
}

function readWall(studio: Studio, w: StudioWall, side: WallSide, placed: readonly Numbered[], bands: ReturnType<typeof bandsOf>): WallReading | null {
  const line = wallLine(studio, w), face = wallFace(studio, w, side);
  if (!line || !face) return null;
  const back = side === 'back', out = back ? -1 : 1, length = face.length;
  /** Along the face from its left end as someone facing it sees it. */
  const along = (t: number) => back ? face.end - t : t - face.start, off = w.thickness / 2;
  const onWall = placed.flatMap(p => {
    const at = corners(p).map(c => ({ s: along((c.x - line.a.x) * line.ux + (c.z - line.a.z) * line.uz), o: ((c.x - line.a.x) * line.nx + (c.z - line.a.z) * line.nz) * out - off }));
    const near = Math.min(...at.map(q => q.o)), far = Math.max(...at.map(q => q.o)), from = Math.max(0, Math.min(...at.map(q => q.s))), to = Math.min(length, Math.max(...at.map(q => q.s)));
    if (near > TAKES || far <= TOUCH || to - from <= TOUCH) return [];
    const facing = Math.abs(turned(p.angle - line.angle - (back ? 180 : 0))) < 1;
    return [{ p, span: [from, to] as Span, height: [p.y, top(p)] as Span, facing }];
  });
  const pieces = onWall.filter(q => q.p.attachedTo === undefined && q.p.fixture !== 'sink' && q.p.fixture !== 'hob');
  const openings = studio.openings.filter(o => o.wall === w.id).map(o => {
    const a = along(o.offset - o.width / 2), b = along(o.offset + o.width / 2);
    return { o, span: [Math.min(a, b), Math.max(a, b)] as Span, height: [o.sill, o.sill + o.height] as Span };
  }).sort((a, b) => a.span[0] - b.span[0]);
  const row = (band: Span): RowPiece[] => pieces.filter(q => overlaps(q.height, band)).sort((a, b) => a.span[0] - b.span[0] || a.height[0] - b.height[0])
    .map(q => ({ piece: q.p.n, from: r1(q.span[0]), to: r1(q.span[1]), bottom: r1(q.height[0]), top: r1(q.height[1]), ...(q.facing ? {} : { sideOn: true as const }) }));
  const all = [...onWall.filter(q => q.p.fixture !== 'sink' && q.p.fixture !== 'hob'), ...openings];
  const panels = onWall.filter(q => q.p.attachedTo !== undefined);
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
  const free = (band: Span): FreeStretch[] => left(length, [...all.filter(q => overlaps(q.height, band)).map(q => q.span), ...shut(band)]).map(gap => ({
    from: r1(gap[0]), to: r1(gap[1]), width: r1(gap[1] - gap[0]),
    clearTo: r1(Math.min(ceiling(gap), ...all.filter(q => overlaps(q.span, gap) && q.height[0] >= band[1] - TOUCH).map(q => q.height[0]))),
  })).filter(q => q.clearTo > band[0]);
  const closed = shut(bands.floor).map(([a, b]) => [r1(a), r1(b)] as const);
  return {
    wall: wallNumber(w.id), ...(back ? { side: 'back' as const } : {}), length: r1(length), height: w.height,
    openings: openings.map(q => ({ opening: Number(q.o.id.slice(1)) || q.o.id, kind: q.o.kind, from: r1(q.span[0]), to: r1(q.span[1]), bottom: r1(q.height[0]), top: r1(q.height[1]) })),
    floorRow: row(bands.floor), wallRow: row(bands.wall), ...(closed.length ? { closed } : {}),
    freeAtFloor: free(bands.floor), freeAtWallCabinets: free(bands.wall), freeFullHeight: free(bands.full).filter(q => q.clearTo >= bands.full[1]),
  };
}

const boxOf = (p: PlacedPiece): PlacedBox => ({ id: p.id, x: p.x, y: p.y, z: p.z, angle: p.angle, w: p.design.w, d: p.design.d, h: p.design.h });

/** The clear floor in front of where a piece opens: past the part of a corner unit the other row stands in front of. */
function roomInFront(p: PlacedPiece, read: PieceReading, boxes: readonly PlacedBox[], studio: Studio | undefined): number | null {
  const moving = read.fronts.filter(f => f.opens !== 'fixed'), box = boxOf(p), hidden = read.hidden?.length && moving.length;
  const from = hidden ? Math.min(...moving.map(f => f.from)) : 0, to = hidden ? Math.max(...moving.map(f => f.to)) : box.w;
  const { u } = unitAxes(p.angle), shift = (from + to) / 2 - box.w / 2;
  const gap = gapsAround({ ...box, x: box.x + u.x * shift, z: box.z + u.z * shift, w: to - from }, boxes, studio, ['front'])[0];
  return gap ? r1(gap.distance) : null;
}

function readWork(placed: readonly Numbered[], pieces: readonly RoomPiece[]): WorkReading | null {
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
    return p ? { piece: p.n, gap: r1(p.y - top(f)), hood: p.design.secs.flat().some(q => HOODS.has(q.k)) } : null;
  };
  const standing = pieces.filter(p => p.roomInFront && furnitureModule(placed.find(q => q.n === p.piece)!.design).sharedPlinth && p.bottom < 1).map(p => p.roomInFront!);
  return {
    sinks: sinks.map(p => ({ piece: p.n, on: on(p) })), hobs: hobs.map(p => ({ piece: p.n, on: on(p), over: over(p) })),
    sinkToHob: sinks[0] && hobs[0] ? r1(Math.hypot(sinks[0].x - hobs[0].x, sinks[0].z - hobs[0].z)) : null, passage: standing.length ? Math.min(...standing) : null,
  };
}

export function readRoom(studioCtx: StudioContext, input: DrawingInput): RoomReading {
  const number = new Map(input.pieces.map((p, i) => [p.id, i + 1])), studio = input.studio;
  const all = placedOnce(studioCtx, input), placed = all.map(p => ({ ...p, n: number.get(p.id) ?? 0 }));
  const boxes = [...placed.filter(p => p.attachedTo === undefined).map(boxOf), ...furnishingBoxes(studio)];
  const pieces = input.pieces.map((at, i): RoomPiece => {
    const p = all.find(q => q.id === at.id)!, read = readPiece(studioCtx, p, all, studio);
    return { piece: i + 1, ...read, ...(p.fixture ? {} : { roomInFront: roomInFront(p, read, boxes, studio) }) };
  });
  const bands = bandsOf(studioCtx), behind = studio ? wallSides(studio) : new Map<string, { back: number | null }>();
  const byNumber = [...studio?.walls ?? []].sort((a, b) => (Number(a.id.slice(1)) || 0) - (Number(b.id.slice(1)) || 0));
  const walls = byNumber.flatMap(w => {
    const front = readWall(studio!, w, 'front', placed, bands), back = readWall(studio!, w, 'back', placed, bands);
    return [...(front ? [front] : []), ...(back && (behind.get(w.id)?.back != null || pieces.some(p => p.wall === back.wall && p.side === 'back')) ? [back] : [])];
  });
  return { walls, pieces, work: readWork(placed, pieces) };
}
