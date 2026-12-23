import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import { leafHinge } from '../../../furniture/domain/drawings/leaf-swing';
import { pieceBoards } from '../../../furniture/domain/boards/piece-boards';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { MountedBoard } from '../../../furniture/domain/boards/cabinet-boards';
import { cornerFaceWidths } from '../../../furniture/domain/boards/corner-widths';
import { type Front, piecefronts } from '../../../furniture/domain/drawings/fronts';
import { pieceName } from '../../../layout/domain/room-pieces';
import { standsInRuns } from '../../../design/domain/furniture/furniture-traits';
import { pieceKind } from '../../../furniture/domain/piece-kind';
import { openRooms } from '../../../furniture/domain/geometry/open-rooms';
import { createWardrobeGeometry } from '../../../furniture/domain/geometry/wardrobe-geometry.js';
import { installationKind } from '../../../design/domain/kitchen/kitchen-units';
import type { Studio } from '../../../design/domain/studio/studio';
import { cabinetDoors } from '../../../furniture/domain/wardrobe/door-layout';
import { leafKey, parseLeafKey } from '../../../furniture/domain/wardrobe/front-styles';
import { fittingFrontType, FRONT_TYPES } from '../../../furniture/domain/wardrobe/front-types';
import { slides } from '../../../furniture/domain/wardrobe/sliding-doors';
import { wardrobePanelThickness, wardrobeShelfThickness } from '../../../furniture/domain/wardrobe/carcass';
import { resolveShape, sectionOrigins } from '../../../furniture/domain/wardrobe/shape/wardrobe-shape';
import { type OpenEnds, openEnds } from './open-ends';
import { placeOf } from './piece-place';
import { r1, r2, turned } from '../../../room/domain/wall-place';

/**
 * A piece of furniture as text: everything built in it and where, for someone who cannot see it (an agent). Read from the
 * boards the piece is cut from (cabinet-boards.ts), its fronts and its layout, so what it says is what is built:
 * practice-text-exact.test.ts holds it to the piece Make builds, both ways.
 *
 * Centimetres, a part's edges to a tenth of a millimetre as it is cut. Every height (`bottom`, `top`, `up`) is off the
 * room's floor, so a cabinet, a window and a worktop compare as they are. `insideFloor` is what an action's heights inside
 * the piece are measured from.
 */
export interface PieceReading {
  /** What it is; its name where it has one of its own (a kitchen unit is known by its kind). */
  readonly kind: string; readonly name?: string;
  /** The wall it stands or hangs on, on that wall's front face unless `side` says its back, and where along it. */
  readonly against: number | string | null; readonly side?: 'back'; readonly from: number | null; readonly to: number | null;
  /** The middle of its footprint on the floor and the way it faces, whatever it is against (what a `place` takes). */
  readonly x: number; readonly z: number; readonly turn: number;
  readonly bottom: number; readonly top: number; readonly width: number; readonly depth: number;
  readonly insideFloor: number;
  /** What it is where it is no cabinet: a sink or a hob in the worktop, a shelf on the wall. */
  readonly fixture?: NonNullable<PlacedPiece['fixture']>;
  /** A cabinet's bays, each from its left to its right side, the thickness of its carcass boards, and that of its shelves where it is another (mm). */
  readonly bays?: readonly Reach[]; readonly boardThicknessMm?: number; readonly shelfThicknessMm?: number;
  /** The top of a piece whose top is not flat: [from its left side, height off the floor] along it. */
  readonly outline?: readonly Reach[];
  readonly inside: readonly FittingReading[];
  readonly boards: readonly BoardReading[];
  /** The rooms nothing is set in, from board to board: what a shelf, a fitting or the things themselves go in. */
  readonly open: readonly OpenRoom[];
  readonly fronts: readonly FrontReading[];
  /** Stretches of its front behind the row that turns at the corner: nobody reaches in there. */
  readonly hidden?: readonly Reach[];
  /** Panes built on to its sides by the settings of the piece: how wide each is. */
  readonly sidePanels?: Readonly<Partial<Record<'left' | 'right', number>>>;
  /** Its sides that nothing stands against: the heights they are seen at, and the finish they show. */
  readonly openEnds?: OpenEnds;
}
export type Reach = readonly [number, number];
/** Where a part is on its piece: `across` from the piece's left side, `up` off the room's floor. */
export interface Extent { readonly across: Reach; readonly up: Reach }
/** A fitting by its bay and its number there, as an action names it, and what it is used for. `from` and `left` are its place as
 * an action takes it: its underside above the inside floor, and its left edge from the bay's left side (left out at 0). */
export interface FittingReading extends Extent { readonly bay: number; readonly fitting: number; readonly what: string; readonly keeps?: string; readonly from: number; readonly left?: number }
/** A shelf or partition inside, and what it is part of. A loose one has its number (`board`) and `at`, as an action moves it: a
 * shelf's height above the inside floor, a partition's place from the bay's left. One a fitting brings has that `fitting`'s
 * number; one between two bays, both (`between`); any other its `name`. `thicknessMm` where it is not the carcass's. */
export interface BoardReading extends Extent { readonly kind: 'shelf' | 'partition'; readonly board?: number; readonly bay?: number; readonly fitting?: number;
  readonly between?: Reach; readonly name?: string; readonly at?: number; readonly held?: 'pins' | 'fixed'; readonly thicknessMm?: number }
export interface OpenRoom extends Extent { readonly bay: number; readonly height: number }
/** A door, drawer front, panel or an appliance's own face, by the name an action gives it (`door`; a `fitting`'s own, by its bay
 * and number; a sliding `leaf` and its `panel`, from 1): how it opens, the side its hinges are on, the spaces one door closes
 * where they are several (`closes`), and the door a drawer's front stands behind (`behind`; every leaf, on sliding doors).
 * `covered` is the part of one the row round the corner stands before: fixed. One that is no door and no fitting's has its `name`. */
export interface FrontReading extends Extent { readonly door?: string; readonly bay?: number; readonly fitting?: number; readonly leaf?: number; readonly panel?: number;
  readonly opens: string; readonly hinges?: 'left' | 'right'; readonly stopsAt90?: true;
  readonly closes?: readonly string[]; readonly behind?: string; readonly covered?: true; readonly strip?: true; readonly own?: true; readonly name?: string }

type Rect = { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number };
/** A room narrower or lower than this holds nothing: a joint, not a room. */
const LEAST_ROOM = 5;

/** `piece` as placed among `all` the pieces of the room, along the walls of `studio`. */
export function readPiece(studioCtx: StudioContext, piece: PlacedPiece, all: readonly PlacedPiece[], studio?: Studio): PieceReading {
  const design = piece.design, y = piece.y, faces = cornerFaceWidths(studioCtx, piece, all), boards = pieceBoards(studioCtx, piece, all);
  const editing = { ...design, sel: 0, item: -1, divider: -1, space: null }, geometry = createWardrobeGeometry(studioCtx, () => editing);
  const floor: number = geometry.interiorFloor(), widths = geometry.widths() as number[], origins = sectionOrigins(studioCtx, design);
  const place = placeOf(studioCtx, piece, all, studio);
  const span = (b: Rect): Extent => ({ across: [r2(b.x0), r2(b.x1)], up: [r2(y + b.y0), r2(y + b.y1)] });
  const cabinet = !piece.fixture && !installationKind(design);
  const layout = cabinet ? widths.map((_, i) => geometry.computeLayout(i) as (Rect & { x0: number; w: number })[]) : [];

  const carcassMm = Math.round(wardrobePanelThickness(studioCtx, design) * 10), shelfMm = Math.round(wardrobeShelfThickness(studioCtx, design) * 10);
  const outline = resolveShape(studioCtx, design).top;
  const inner = cabinet ? boards.filter(b => b.role === 'shelf' || b.role === 'partition') : [];
  const readBoard = (b: MountedBoard): BoardReading => {
    const level = b.role === 'shelf', { divider: n, item, afterBay } = b.cutFor ?? {}, own = n === undefined ? undefined : design.dividers?.[n];
    const part = own ? { board: n! + 1, bay: own.i + 1, at: r2((level ? own.y : own.x) ?? 0), ...(level ? { held: own.held ?? 'fixed' as const } : {}) }
      : item ? fittingWords(item) : afterBay !== undefined ? { between: [afterBay + 1, afterBay + 2] as const } : { name: b.name };
    const thickness = Math.round(b.cut.thickness * 10);
    return { kind: level ? 'shelf' : 'partition', ...part, ...span(b), ...(thickness === carcassMm ? {} : { thicknessMm: thickness }) };
  };
  const open = !cabinet ? [] : widths.flatMap((width, i) => {
    const left = origins[i]!, inBay = (b: Rect): Rect => ({ x0: b.x0 - left, x1: b.x1 - left, y0: b.y0, y1: b.y1 });
    const rooms = openRooms({ x0: 0, x1: width, y0: floor, y1: floor + (geometry.ih(i) as number) }, [...layout[i]!, ...inner.map(inBay)]);
    return rooms.map(q => ({ ...q, y1: Math.min(q.y1, floor + (geometry.ceilingTop(i, q.x0, q.x1) as number)) })).filter(q => q.x1 - q.x0 >= LEAST_ROOM && q.y1 - q.y0 >= LEAST_ROOM)
      .sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0).map(q => ({ bay: i + 1, ...span({ ...q, x0: q.x0 + left, x1: q.x1 + left }), height: r2(q.y1 - q.y0) }));
  });

  const hung = piecefronts(studioCtx, design, faces).fronts, doors = cabinet && !slides(design) ? cabinetDoors(studioCtx, design, widths) : [];
  const readFront = (b: MountedBoard): FrontReading => {
    const { front, panel, item, behind } = b.cutFor ?? {}, f = front === undefined ? undefined : hung[front];
    const type = b.kind ? fittingFrontType(b.kind) : null, opens = f?.opens ?? (type && FRONT_TYPES[type].opens) ?? 'fixed';
    const spaces = f?.bay === undefined ? [] : doors.find(d => leafKey(d.bay, d.row) === openingOf(f.leaf))?.openings ?? [];
    const named = f?.leaf || f?.sliding || f?.installation || f?.item || item;
    return { ...(named ? {} : { name: b.name }), ...frontWords(f, item), ...(panel === undefined ? {} : { panel: panel + 1 }), opens, ...(opens === 'side' && f?.hinge ? { hinges: f.hinge } : {}),
      ...(f?.leaf && opens === 'side' && leafHinge(studioCtx, piece, f).angle === 90 ? { stopsAt90: true as const } : {}),
      ...(spaces.length > 1 ? { closes: spaces.map(o => leafKey(o.bay, o.row)) } : {}), ...(behind ? { behind } : {}), ...span(b) };
  };
  const fronts = [...boards.filter(b => b.stock === 'front' || b.stock === 'door').map(readFront), ...hung.filter(f => f.own).map(f => ({ ...frontWords(f), opens: f.opens, own: true as const, ...span(f) }))];
  const hidden = faces.filter(s => s.covered).map(s => [r1(s.from), r1(s.to)] as const);
  const ends = openEnds(studioCtx, piece, all, boards, studio);
  const panes = all.filter(p => p.attachedTo === piece.id).map(p => [p.mark.endsWith('L') ? 'left' : 'right', r1(p.design.w)] as const);
  return {
    kind: pieceKind(design), ...(standsInRuns(design) && !design.unitType ? {} : { name: pieceName(studioCtx, piece) }),
    against: place.against, ...(place.side ? { side: place.side } : {}), from: place.from, to: place.from === null ? null : r1(place.from + design.w),
    x: r1(piece.x), z: r1(piece.z), turn: turned(piece.angle), bottom: r1(y), top: r1(y + design.h), width: r1(design.w), depth: r1(design.d), insideFloor: r2(y + floor), ...(piece.fixture ? { fixture: piece.fixture } : {}),
    ...(cabinet ? { bays: widths.map((w, i) => [r2(origins[i]!), r2(origins[i]! + w)] as const), boardThicknessMm: carcassMm, ...(shelfMm === carcassMm ? {} : { shelfThicknessMm: shelfMm }) } : {}),
    ...(outline.some(q => Math.abs(q.y - design.h) > .05) ? { outline: outline.map(q => [r2(q.x), r2(y + q.y)] as const) } : {}),
    inside: layout.flatMap((bay, i) => bay.map((q, j) => ({ bay: i + 1, fitting: j + 1, what: design.secs[i]![j]!.k, ...(design.secs[i]![j]!.purpose ? { keeps: design.secs[i]![j]!.purpose } : {}),
      from: r2(q.y0 - floor), ...(r2(q.x0) ? { left: r2(q.x0) } : {}),
      ...span({ x0: origins[i]! + q.x0, x1: origins[i]! + q.x1, y0: q.y0, y1: q.y1 }) }))),
    boards: inner.map(readBoard).sort(inOrder), open,
    fronts: fronts.sort(inOrder),
    ...(hidden.length ? { hidden } : {}), ...(panes.length ? { sidePanels: Object.fromEntries(panes) } : {}), ...(Object.keys(ends).length ? { openEnds: ends } : {}),
  };
}
const inOrder = (a: Extent, b: Extent) => a.across[0] - b.across[0] || a.up[0] - b.up[0];
const fittingWords = ([bay, index]: readonly [number, number]) => ({ bay: bay + 1, fitting: index + 1 });
/** What an action calls a front: its door, its fitting, or its sliding leaf. */
const frontWords = (f: Front | undefined, item = f?.item) => ({ ...(f?.leaf ? { door: f.leaf } : {}), ...(item ? fittingWords(item) : {}),
  ...(f?.sliding ? { leaf: f.sliding.index + 1 } : {}), ...(f?.covered ? { covered: true as const } : {}), ...(f?.installation ? { strip: true as const } : {}) });
/** The opening ("bay.row") a leaf's key is on. */
const openingOf = (key: string | undefined) => { const at = key ? parseLeafKey(key) : undefined; return at && leafKey(at.bay, at.row); };
