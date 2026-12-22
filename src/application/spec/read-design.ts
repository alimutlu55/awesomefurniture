import { designInput } from '../engine/engine-service';
import type { EditorScene } from '../projects/editor-scene';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
import type { BoardReading, Extent, FittingReading } from '../../domain/practice/read-piece';
import { derivingOnce } from '../../domain/drawings/derive-once';
import { type PracticeReview, practiceReview } from '../../domain/practice/practice-rules';
import { outlineRoom, readPieces, type RoomPiece, type RoomReading } from '../../domain/practice/read-room';
import { r1 } from '../../domain/practice/wall-place';
import { type CableHoleReport, createSceneDescriber, type SceneReport, type WardrobeReport } from './describe-scene';
import type { PieceDress } from './describe-piece';
import { createRoomCounter, type RoomFor } from './room-for';

/**
 * A design as the text an agent reads: the room and its pieces exactly as they are built (domain/practice), with how each
 * piece is dressed, what the scene's report warns of, and the places a door could still go. One reading, told at three
 * lengths: the whole in short, one piece in full, or everything at once.
 */
export interface DesignPiece extends Omit<RoomPiece, 'inside'>, RoomFor, Partial<Pick<WardrobeReport, Kept>> {
  readonly dress: PieceDress;
  readonly inside: readonly (RoomPiece['inside'][number] & FittingOwn)[];
  /** The bays with no floor board (`bay-floor`), and the cable holes (`cable-hole`), each with its bay. */
  readonly openFloor?: readonly number[];
  readonly cableHoles?: readonly (CableHoleReport & { readonly bay: number })[];
  /** The openings no door hangs on, as an action names each. */
  readonly noDoor?: readonly (Extent & { readonly door: string })[];
  /** How far its sides, back and top are off the nearest thing; null where nothing is near. */
  readonly gaps: Readonly<Record<'left' | 'right' | 'back' | 'top', number | null>>;
}
export interface DesignReading extends Omit<RoomReading, 'pieces'> { readonly pieces: readonly DesignPiece[]; readonly person?: SceneReport['person']; readonly room: SceneReport['room']; readonly ceilings: SceneReport['ceilings'];
  /** What is badly planned in it (practice-rules.ts). */
  readonly review?: PracticeReview }

/** Where the text tells each field of a piece's report: `dress`, in its dress; `kept`, as the report has it, left out where
 * there is nothing of it; `read`, in what is read of the piece as it is built (domain/practice/read-piece.ts) or in
 * `dressedPiece`. A field the report gains does not compile here until it says which: what an action sets, an agent sees. */
const TOLD = {
  finishes: 'dress', handle: 'dress', metal: 'dress', fronts: 'dress', stand: 'dress', drawerFronts: 'dress', strips: 'dress', drawerSizing: 'dress',
  equalDoors: 'dress', drawerRunner: 'dress', quality: 'dress', settings: 'dress',
  hob: 'kept', usedBy: 'kept', topBoard: 'kept', onTop: 'kept', legs: 'kept', skirting: 'kept', holds: 'kept', warnings: 'kept',
  wardrobe: 'read', name: 'read', kind: 'read', against: 'read', from: 'read', side: 'read', x: 'read', z: 'read', turn: 'read', width: 'read', height: 'read', depth: 'read',
  top: 'read', sections: 'read', insideFloor: 'read', boardThicknessMm: 'read', boards: 'read', doors: 'read', gaps: 'read',
} as const satisfies Readonly<Record<keyof PieceDress, 'dress'>> & Readonly<Record<Exclude<keyof WardrobeReport, keyof PieceDress>, 'kept' | 'read'>>;
type Kept = { [K in keyof typeof TOLD]: (typeof TOLD)[K] extends 'kept' ? K : never }[keyof typeof TOLD];
const told = <K extends keyof WardrobeReport>(as: 'dress' | 'kept') => (Object.keys(TOLD) as K[]).filter(k => TOLD[k] === as);
const DRESS = told<keyof PieceDress>('dress'), KEPT = told<Kept>('kept');
const nothing = (value: unknown) => value == null || typeof value === 'object' && !Object.keys(value).length;

/** What a fitting has of its own beside its kind and place, from the report's own list of it. */
type FittingOwn = Omit<WardrobeReport['sections'][number]['fittings'][number], 'kind' | 'purpose' | 'width' | 'height' | 'from' | 'left'>;
function ownOf(w: WardrobeReport, { bay, fitting }: FittingReading): FittingOwn {
  const { kind: _k, purpose: _p, width: _w, height: _h, from: _f, left: _l, ...own } = w.sections[bay - 1]!.fittings[fitting - 1]!;
  return own;
}
/** A piece read exactly, with what its report adds. */
export function dressedPiece(read: RoomPiece, w: WardrobeReport): DesignPiece {
  const open = read.bays ? w.doors.filter(d => d.leaves === 0) : [], y = read.bottom;
  const openFloor = w.sections.flatMap((s, i) => s.floor === 'open' ? [i + 1] : []), cableHoles = w.sections.flatMap((s, i) => (s.cable ?? []).map(hole => ({ bay: i + 1, ...hole })));
  return {
    ...read, dress: Object.fromEntries(DRESS.map(k => [k, w[k]])) as unknown as PieceDress, ...Object.fromEntries(KEPT.flatMap(k => nothing(w[k]) ? [] : [[k, w[k]]])),
    inside: read.inside.map(f => ({ ...f, ...ownOf(w, f) })),
    ...(openFloor.length ? { openFloor } : {}),
    ...(open.length ? { noDoor: open.map(d => ({ door: d.door, across: [d.from, r1(d.from + d.width)] as const, up: [r1(y + d.bottom), r1(y + d.bottom + d.height)] as const })) } : {}),
    gaps: { left: w.gaps.left, right: w.gaps.right, back: w.gaps.back, top: w.gaps.top },
  };
}

export function createDesignReader({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDesignReader');
  const { countRoom } = createRoomCounter({ studioCtx });
  const { describeScene } = createSceneDescriber({ studioCtx });
  const readDesign = (scene: EditorScene): DesignReading => derivingOnce(() => {
    const report = describeScene(scene), input = designInput(scene), outline = outlineRoom(studioCtx, input), review = practiceReview(outline);
    return { ...(report.person ? { person: report.person } : {}), room: report.room, ceilings: report.ceilings, walls: outline.walls, work: outline.work,
      pieces: readPieces(studioCtx, input, outline).map((p, i) => ({ ...dressedPiece(p, report.wardrobes[i]!), ...countRoom(scene.wardrobes[i]!.state) })), ...(review ? { review } : {}) };
  });
  return { readDesign };
}

/** How the pieces are dressed, each value once with the pieces that have it ("all": every piece of the design, which has `of`);
 * what a piece has nothing of is not said of it. */
export function sharedDress(pieces: readonly DesignPiece[], parts: readonly (keyof PieceDress)[] = DRESS, of = pieces.length) {
  return Object.fromEntries(parts.flatMap(part => {
    const groups = new Map<string, { value: unknown; pieces: number[] }>();
    for (const p of pieces) {
      if (p.dress[part] === undefined) continue;
      const key = JSON.stringify(p.dress[part]), group = groups.get(key) ?? { value: p.dress[part], pieces: [] };
      group.pieces.push(p.piece); groups.set(key, group);
    }
    return groups.size ? [[part, [...groups.values()].map(g => {
      const which = g.pieces.length === of ? 'all' as const : g.pieces;
      return g.value && typeof g.value === 'object' ? { pieces: which, ...g.value } : { pieces: which, value: g.value };
    })]] : [];
  }));
}

const LEVEL: BoardReading['kind'] = 'shelf';
/** What a piece has inside, counted: its fittings by kind and its shelves. */
function counted(p: DesignPiece): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of p.inside) out[f.what] = (out[f.what] ?? 0) + 1;
  const shelves = p.boards.filter(b => b.kind === LEVEL).length;
  if (shelves) out.shelf = (out.shelf ?? 0) + shelves;
  return out;
}
function shortPiece(p: DesignPiece) {
  const has = counted(p), empty = !!p.bays && !Object.keys(has).length;
  return {
    piece: p.piece, kind: p.kind, ...(p.hob ? { hob: p.hob } : {}), ...(p.usedBy ? { usedBy: p.usedBy } : {}), against: p.against, ...(p.side ? { side: p.side } : {}), from: p.from, to: p.to, bottom: p.bottom, top: p.top, depth: p.depth,
    ...(p.against === null ? { x: p.x, z: p.z, turn: p.turn, width: p.width } : {}), ...(p.hidden ? { hidden: p.hidden } : {}),
    ...(empty ? { empty: true } : p.bays ? { has } : {}), ...(p.bays && p.bays.length > 1 ? { bays: p.bays.length } : {}),
    ...(p.noDoor ? { noDoor: p.noDoor.map(d => d.door) } : {}), ...(p.roomFor ? { roomFor: p.roomFor } : {}), ...(p.notCounted ? { notCounted: p.notCounted } : {}), ...(p.warnings ? { warnings: p.warnings } : {}),
  };
}

/** The design in short: its walls exactly, its work places, and each piece's place, size and what it has inside. */
export function shortDesign({ person, room, ceilings, walls, work, pieces, review }: DesignReading) {
  return {
    ...(person ? { person } : {}), room: room && { height: room.height, ...(room.rooms.length > 1 ? { rooms: room.rooms.map(r => ({ room: r.room, area: r.area })) } : {}),
      ...(ceilings.length ? { ceilings: ceilings.length } : {}), fixtures: room.fixtures.length, furnishings: room.furnishings.length },
    walls, ...(work ? { work } : {}), pieces: pieces.map(shortPiece), ...(pieces.length ? { dress: sharedDress(pieces, ['finishes', 'handle']) } : {}), ...(review ? { review } : {}),
  };
}
/** A piece in the whole: its dress is told once for all, and what stands round it by the walls, unless it stands off them. */
export const inTheWhole = ({ dress: _, gaps, ...p }: DesignPiece) => p.against === null || gaps.back ? { ...p, gaps } : p;
/** Everything there is to say of the design, in one answer. */
export const wholeDesign = ({ person, room, ceilings, walls, work, pieces, review }: DesignReading) => ({
  ...(person ? { person } : {}), room, ceilings, walls, work, pieces: pieces.map(inTheWhole), dress: sharedDress(pieces), ...(review ? { review } : {}),
});
