import type { StudioContext } from '../catalog/studio-context';
import type { MountedBoard } from '../drawings/cabinet-boards';
import { cornerFaceWidths } from '../drawings/corner-widths';
import { type Front, piecefronts } from '../drawings/fronts';
import { type PlacedPiece, pieceName } from '../drawings/room-pieces';
import { pieceBoards } from '../drawings/unit-detail';
import { pieceKind } from '../furniture/piece-kind';
import { openRooms } from '../geometry/open-rooms';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { installationKind } from '../kitchen/kitchen-units';
import type { Studio } from '../studio/studio';
import { fittingFrontType, FRONT_TYPES } from '../wardrobe/front-types';
import { sectionOrigins } from '../wardrobe/shape/wardrobe-shape';
import { placeOnWall, r1, turned } from './wall-place';

/**
 * A piece of furniture as text: everything built in it and where, for someone who cannot see it (an agent). Read from the
 * boards the piece is cut from (cabinet-boards.ts), its fronts and its layout, so what it says is what is built:
 * practice-text-exact.test.ts holds it to the piece Make builds, both ways.
 *
 * Centimetres to a millimetre. Every height (`bottom`, `top`) is off the room's floor, so a cabinet, a window and a
 * worktop compare as they are; `from` and `to` of a part are from the piece's left side. `insideFloor` is what an
 * action's heights inside the piece are measured from.
 */
export interface PieceReading {
  readonly name: string; readonly kind: string;
  /** The wall it stands or hangs on, on that wall's front face unless `side` says its back, and where along it. */
  readonly wall: number | string | null; readonly side?: 'back'; readonly from: number | null; readonly to: number | null;
  /** The middle of its footprint on the floor and the way it faces, whatever it is against (what a `place` takes). */
  readonly x: number; readonly z: number; readonly turn: number;
  readonly bottom: number; readonly top: number; readonly width: number; readonly depth: number;
  readonly insideFloor: number;
  /** What it is where it is no cabinet: a sink or a hob in the worktop, a shelf on the wall. */
  readonly fixture?: 'sink' | 'hob' | 'shelf';
  readonly bays: readonly { readonly from: number; readonly to: number }[];
  readonly inside: readonly FittingReading[];
  readonly boards: readonly BoardReading[];
  /** The rooms nothing is set in, from board to board: what a shelf, a fitting or the things themselves go in. */
  readonly open: readonly OpenRoom[];
  readonly fronts: readonly FrontReading[];
  /** Stretches of its front behind the row that turns at the corner: nobody reaches in there. */
  readonly hidden?: readonly (readonly [number, number])[];
  /** Panes built on to its sides by the settings of the piece: how wide each is. */
  readonly sidePanels?: Readonly<Partial<Record<'left' | 'right', number>>>;
}
/** A fitting by its bay and its number there, as an action names it, and what it is used for. */
export interface FittingReading { readonly bay: number; readonly fitting: number; readonly what: string; readonly keeps: string | null;
  readonly from: number; readonly to: number; readonly bottom: number; readonly top: number }
/** A shelf or partition inside. A loose one has its number (`board`) and `at`, as an action moves it: a shelf's height above
 * the inside floor, a partition's place from the bay's left. */
export interface BoardReading { readonly kind: 'shelf' | 'partition'; readonly board?: number; readonly bay?: number; readonly at?: number; readonly held?: 'pins' | 'fixed';
  readonly from: number; readonly to: number; readonly bottom: number; readonly top: number; readonly thicknessMm: number }
export interface OpenRoom { readonly bay: number; readonly from: number; readonly to: number; readonly bottom: number; readonly top: number; readonly height: number }
/** A door, drawer front, panel or an appliance's own face: how it opens, and the side its hinges are on. */
export interface FrontReading { readonly door?: string; readonly opens: string; readonly hinges?: 'left' | 'right'; readonly stopsAt90?: true; readonly strip?: true; readonly own?: true;
  readonly from: number; readonly to: number; readonly bottom: number; readonly top: number }

type Rect = { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number };
/** A room narrower or lower than this holds nothing: a joint, not a room. */
const LEAST_ROOM = 5;
const middle = (b: Rect) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] as const;
const holds = (f: Rect, [x, y]: readonly [number, number]) => x > f.x0 && x < f.x1 && y > f.y0 && y < f.y1;

/** `piece` as placed among `all` the pieces of the room, along the walls of `studio`. */
export function readPiece(studioCtx: StudioContext, piece: PlacedPiece, all: readonly PlacedPiece[], studio?: Studio): PieceReading {
  const design = piece.design, y = piece.y, faces = cornerFaceWidths(studioCtx, piece, all), boards = pieceBoards(studioCtx, piece, all);
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(studioCtx, () => editing);
  const floor: number = geometry.interiorFloor(), widths = geometry.widths() as number[], origins = sectionOrigins(studioCtx, design);
  const place = placeOnWall(studio, { x: piece.x, z: piece.z, angle: piece.angle, w: design.w, d: design.d });
  const span = (b: Rect) => ({ from: r1(b.x0), to: r1(b.x1), bottom: r1(y + b.y0), top: r1(y + b.y1) });
  const cabinet = !piece.fixture && !installationKind(design);
  const layout = cabinet ? widths.map((_, i) => geometry.computeLayout(i) as (Rect & { x0: number; w: number })[]) : [];

  const inner = cabinet ? boards.filter(b => b.role === 'shelf' || b.role === 'partition') : [];
  const loose = (design.dividers ?? []).map((d, n) => { const r = geometry.visibleRect(d) as Rect, x = origins[d.i] ?? 0; return { d, n, at: { x0: x + r.x0, x1: x + r.x1, y0: floor + r.y0, y1: floor + r.y1 } }; });
  const readBoard = (b: MountedBoard): BoardReading => {
    const level = b.role === 'shelf', own = loose.find(q => (q.d.orientation === 'horizontal') === level && holds(q.at, middle(b)));
    const moved = own && { board: own.n + 1, bay: own.d.i + 1, at: r1((level ? own.d.y : own.d.x) ?? 0), ...(level ? { held: own.d.held ?? 'fixed' as const } : {}) };
    return { kind: level ? 'shelf' : 'partition', ...moved, ...span(b), thicknessMm: Math.round(b.cut.thickness * 10) };
  };
  const open = !cabinet ? [] : widths.flatMap((width, i) => {
    const left = origins[i]!, inBay = (b: Rect): Rect => ({ x0: b.x0 - left, x1: b.x1 - left, y0: b.y0, y1: b.y1 });
    const rooms = openRooms({ x0: 0, x1: width, y0: floor, y1: floor + (geometry.ih(i) as number) }, [...layout[i]!, ...inner.map(inBay)]);
    return rooms.map(q => ({ ...q, y1: Math.min(q.y1, floor + (geometry.ceilingTop(i, q.x0, q.x1) as number)) })).filter(q => q.x1 - q.x0 >= LEAST_ROOM && q.y1 - q.y0 >= LEAST_ROOM)
      .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).map(q => ({ bay: i + 1, ...span({ ...q, x0: q.x0 + left, x1: q.x1 + left }), height: r1(q.y1 - q.y0) }));
  });

  const hung = piecefronts(studioCtx, design, faces).fronts;
  const readFront = (b: MountedBoard): FrontReading => {
    const f = hung.filter(q => !q.own && holds(q, middle(b))).sort((p, q) => (p.x1 - p.x0) - (q.x1 - q.x0))[0];
    const type = b.kind ? fittingFrontType(b.kind) : null, opens = f?.opens ?? (type && FRONT_TYPES[type].opens) ?? 'fixed';
    return { ...frontWords(f), opens, ...(opens === 'side' && f?.hinge ? { hinges: f.hinge } : {}), ...(f?.leaf && design.fronts?.leaves?.[f.leaf]?.stop90 ? { stopsAt90: true as const } : {}), ...span(b) };
  };
  const fronts = [...boards.filter(b => b.stock === 'front' || b.stock === 'door').map(readFront), ...hung.filter(f => f.own).map(f => ({ ...frontWords(f), opens: f.opens, own: true as const, ...span(f) }))];
  const hidden = faces.filter(s => s.covered).map(s => [r1(s.from), r1(s.to)] as const);
  const panes = all.filter(p => p.attachedTo === piece.id).map(p => [p.mark.endsWith('L') ? 'left' : 'right', r1(p.design.w)] as const);
  return {
    name: pieceName(studioCtx, piece), kind: pieceKind(design), wall: place.against, ...(place.side ? { side: place.side } : {}), from: place.from, to: place.from === null ? null : r1(place.from + design.w),
    x: r1(piece.x), z: r1(piece.z), turn: turned(piece.angle), bottom: r1(y), top: r1(y + design.h), width: r1(design.w), depth: r1(design.d), insideFloor: r1(y + floor), ...(piece.fixture ? { fixture: piece.fixture } : {}),
    bays: cabinet ? widths.map((w, i) => ({ from: r1(origins[i]!), to: r1(origins[i]! + w) })) : [],
    inside: layout.flatMap((bay, i) => bay.map((q, j) => ({ bay: i + 1, fitting: j + 1, what: design.secs[i]![j]!.k, keeps: design.secs[i]![j]!.purpose ?? null,
      ...span({ x0: origins[i]! + q.x0, x1: origins[i]! + q.x1, y0: q.y0, y1: q.y1 }) }))),
    boards: inner.map(readBoard).sort((a, b) => a.from - b.from || a.bottom - b.bottom), open,
    fronts: fronts.sort((a, b) => a.from - b.from || a.bottom - b.bottom),
    ...(hidden.length ? { hidden } : {}), ...(panes.length ? { sidePanels: Object.fromEntries(panes) } : {}),
  };
}
const frontWords = (f: Front | undefined) => ({ ...(f?.leaf ? { door: f.leaf } : {}), ...(f?.installation ? { strip: true as const } : {}) });
