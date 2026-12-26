import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { cornerFaceWidths } from '../../../furniture/domain/boards/corner-widths';
import { piecefronts } from '../../../furniture/domain/drawings/fronts';
import { sectionInsides } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import { pieceKind } from '../../../furniture/domain/piece-kind';
import { holdsHood } from '../../../design/domain/kitchen/hob-kinds';
import { installationKind } from '../../../design/domain/kitchen/kitchen-units';
import type { Studio } from '../../../design/domain/studio/studio';
import { cabinetDoors } from '../../../furniture/domain/wardrobe/door-layout';
import { fitting, type FittingDef, hasTrait } from '../../../design/domain/wardrobe/fittings';
import { slides } from '../../../furniture/domain/wardrobe/sliding-doors';
import { type Ahead, type FrontOut, frontsOut, type StoppedFront, stoppedFront } from './front-room';
import { placeOf } from './piece-place';
import { r1, turned } from '../../../room/domain/wall-place';

/**
 * What the practice rules (practice-rules.ts) ask of a piece, read from its design and its place alone: no board is set
 * out for it, so every piece of a room is read after every change. The whole of a piece is read-piece.ts.
 */
export interface PieceFacts {
  /** The number an action names it by, and its scene id. */
  readonly piece: number; readonly id: number; readonly kind: string;
  /** It stands in a kitchen's rows (a cabinet, not a strip or an end panel). */
  readonly unit: boolean;
  readonly fixture?: NonNullable<PlacedPiece['fixture']>;
  readonly against: number | string | null; readonly side?: 'back'; readonly from: number; readonly to: number;
  readonly x: number; readonly z: number; readonly turn: number; readonly bottom: number; readonly top: number; readonly width: number; readonly depth: number;
  /** Centimetres of its front behind the row that turns at the corner, and left open to the room (strips are neither). */
  readonly hidden: number; readonly reached: number;
  /** The bay behind that row with the least of its front left open, from 1: how wide it is and how much of it is open. */
  readonly cornerBay?: { readonly bay: number; readonly width: number; readonly open: number };
  /** From each end of the piece to the far side of the bay there, cm: what a row turning at that end leaves a way into. */
  readonly endBays: readonly [number, number];
  /** Bays with neither a fitting nor a board in them that ought to have, from 1, of how many; whether a door closes any of them. */
  readonly emptyBays: readonly number[]; readonly emptyShut: boolean; readonly bays: number;
  /** The clear floor in front of where it opens; null where nothing is near. What bounds it: another piece or loose
   * furniture by its scene id, or a wall. */
  readonly inFront: number | null; readonly inFrontBy?: Ahead['by'];
  /** Bays with something that pulls out into the piece that stands right against this one's end, from 1. */
  readonly blockedBays: readonly number[];
  /** How far its fronts come into the room as they open. Asked only of a piece with something near its front. */
  readonly comesOut?: ComesOut;
  /** The front that meets something before it is open. */
  readonly stopped?: StoppedFront;
  /** It holds something that comes out of its front; that is one made for a corner; it is a cooker hood; what part of a
   * kitchen's work it does. */
  readonly pullsOut: boolean; readonly cornerPullout: boolean; readonly hood: boolean; readonly works: readonly KitchenWork[];
}
export type KitchenWork = NonNullable<FittingDef['works']>;

/** In a piece lower than this an open bay beside the others is meant so: a desk's place for knees, a TV unit's niche, cm. */
const NICHE = 100;

/** What comes out of a piece's face as it opens, and how far, cm: its widest door hung at the side, a door that falls open
 * laid flat, its longest drawer or pull-out. */
export interface ComesOut { readonly door: number; readonly falls: number; readonly drawer: number }
function comesOutOf(studioCtx: StudioContext, design: PlacedPiece['design'], faces: ReturnType<typeof cornerFaceWidths>, out: readonly FrontOut[]): ComesOut {
  const most = (what: FrontOut['what']) => Math.max(0, ...out.filter(f => f.what === what).map(f => f.out));
  return { door: r1(Math.max(0, ...piecefronts(studioCtx, design, faces).fronts.filter(f => f.opens === 'side').map(f => f.x1 - f.x0))), falls: most('falls'), drawer: most('drawer') };
}

/** The bays whose drawers and pull-outs come out where `behind` says something stands. A bay's drawer is as wide as the bay. */
function blockedBays(studioCtx: StudioContext, design: PlacedPiece['design'], behind: readonly (readonly [number, number])[]): number[] {
  if (!behind.length) return [];
  return sectionInsides(studioCtx, design).flatMap((bay, i) => behind.some(([a, b]) => Math.min(b, bay.x1) - Math.max(a, bay.x0) > .1) && design.secs[i]?.some(q => hasTrait(q.k, 'pullout')) ? [i + 1] : []);
}

/** The bays the row that turns at the corner stands in front of: the one with the least way in. */
function cornerBay(extents: readonly { readonly x0: number; readonly x1: number }[], faces: ReturnType<typeof cornerFaceWidths>): PieceFacts['cornerBay'] {
  const inside = (bay: typeof extents[number], list: typeof faces) => list.reduce((sum, s) => sum + Math.max(0, Math.min(s.to, bay.x1) - Math.max(s.from, bay.x0)), 0);
  return extents.map((bay, i) => ({ bay: i + 1, width: r1(bay.x1 - bay.x0), open: r1(inside(bay, faces.filter(s => !s.covered && !s.strip))), hidden: inside(bay, faces.filter(s => s.covered)) }))
    .filter(b => b.hidden > 1).sort((a, b) => a.open - b.open).map(({ bay, width, open }) => ({ bay, width, open }))[0];
}

/** The bays a door closes, from 0: every one behind sliding doors. */
function closedBays(studioCtx: StudioContext, design: PlacedPiece['design'], extents: readonly { readonly x0: number; readonly x1: number }[]): ReadonlySet<number> {
  return new Set(slides(design) ? extents.keys() : cabinetDoors(studioCtx, design, extents.map(b => b.x1 - b.x0)).filter(d => d.of > 0).flatMap(d => d.openings.map(o => o.bay)));
}

export function pieceFacts(studioCtx: StudioContext, p: PlacedPiece & { readonly n: number }, all: readonly PlacedPiece[], studio: Studio | undefined,
  { inFront, asked, behind, ahead }: { readonly inFront: Ahead | null; readonly asked: boolean; readonly behind: readonly (readonly [number, number])[]; readonly ahead: Parameters<typeof stoppedFront>[1] }): PieceFacts {
  const { design } = p, faces = p.fixture ? [] : cornerFaceWidths(studioCtx, p, all), bays = design.secs.slice(0, design.n), fittings = bays.flat().map(q => q.k);
  const at = placeOf(studioCtx, p, all, studio), wide = (list: typeof faces) => list.reduce((sum, s) => sum + s.to - s.from, 0);
  const cabinet = !p.fixture && !installationKind(design), from = at.from ?? 0;
  const things = bays.map((bay, i) => bay.filter(q => fitting(q.k)?.nature !== 'space').length + (design.dividers ?? []).filter(b => b.i === i).length);
  const extents = cabinet ? sectionInsides(studioCtx, design) : [], corner = cornerBay(extents, faces);
  const out = asked && cabinet ? frontsOut(studioCtx, design, faces) : [], stopped = stoppedFront(out, ahead);
  const empty = cabinet && (design.h > NICHE || things.every(n => !n)) ? things.flatMap((n, i) => n ? [] : [i]) : [], shut = empty.length ? closedBays(studioCtx, design, extents) : new Set<number>();
  return {
    piece: p.n, id: p.id, kind: pieceKind(design), unit: cabinet && furnitureTraits(design).sharedPlinth, ...(p.fixture ? { fixture: p.fixture } : {}),
    against: at.against, ...(at.side ? { side: at.side } : {}), from, to: r1(from + design.w), x: p.x, z: p.z, turn: turned(p.angle), bottom: r1(p.y), top: r1(p.y + design.h), width: r1(design.w), depth: r1(design.d),
    hidden: r1(wide(faces.filter(s => s.covered))), reached: r1(wide(faces.filter(s => !s.covered && !s.strip))),
    ...(corner ? { cornerBay: corner } : {}), endBays: [r1(extents[0]?.x1 ?? design.w), r1(design.w - (extents.at(-1)?.x0 ?? 0))],
    emptyBays: empty.map(i => i + 1), emptyShut: empty.some(i => shut.has(i)), bays: cabinet ? things.length : 0,
    inFront: inFront?.has ?? null, ...(inFront ? { inFrontBy: inFront.by } : {}), blockedBays: blockedBays(studioCtx, design, behind),
    ...(asked ? { comesOut: comesOutOf(studioCtx, design, faces, out) } : {}), ...(stopped ? { stopped } : {}),
    cornerPullout: fittings.some(k => hasTrait(k, 'blindCorner')), pullsOut: fittings.some(k => hasTrait(k, 'pullout')),
    hood: holdsHood(design), works: [...new Set(fittings.flatMap(k => fitting(k)?.works ?? []))],
  };
}
