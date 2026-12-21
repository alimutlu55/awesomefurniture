import { standsInRuns } from '../furniture/furniture';
/**
 * The one place a piece is made from its data: `cabinetPiece`, `fixturePiece`, `furnishingPiece`, and the bodies of a
 * room's own pieces. Every rule, tool and test asks these, never a family's data directly.
 */
import type { Studio, StudioFixture, StudioFurnishing } from '../studio/studio';
import { startFurnishingType } from '../studio/furnishings/furnishing-kinds';
import { fixtureType } from '../studio/fixtures/fixture-kinds';
import { startType } from '../studio/fixtures/fixture-edit';
import { fixturePieceKind, furnishingPieceKind, pieceMobility } from './piece-kinds';
import { Furnishing, Rug } from './furnishing-piece';
import { Fixture } from './fixture-piece';
import { Cabinet, KitchenUnit, WallUnit, WorktopPiece, type CabinetData } from './cabinet-piece';

import { bodyBox } from './piece';
import type { Body, PieceFamily, PieceKey, Room } from './piece-model';

export { Furnishing, Rug, Fixture, Cabinet, KitchenUnit, WallUnit };
export type { CabinetData };

export { PIECE_KINDS } from './piece-kinds';
import { PIECE_KINDS as PIECE_KINDS_ } from './piece-kinds';
import { WallPiece } from './wall-piece';
import type { KnownItems } from '../catalog/known-items';
export type RoomPiece = Cabinet | WallUnit | Fixture | Furnishing;

export function pieceOf(data: CabinetData, known: KnownItems): Cabinet | WallUnit;
export function pieceOf(data: StudioFixture, known: KnownItems): Fixture;
export function pieceOf(data: StudioFurnishing, known: KnownItems): Furnishing;
export function pieceOf(data: CabinetData | StudioFixture | StudioFurnishing, known: KnownItems): RoomPiece;
export function pieceOf(data: CabinetData | StudioFixture | StudioFurnishing, known: KnownItems): RoomPiece {
  if ('state' in data) {
    const mobility = pieceMobility(data.state);
    if (mobility === 'on-wall') return new WallUnit(data, known);
    if (mobility === 'on-worktop') return new WorktopPiece(data, known);
    return standsInRuns(data.state) ? new KitchenUnit(data, known) : new Cabinet(data, known);
  }
  if ('wall' in data) return new Fixture(data, known);
  // Catalogue-only callers may read fixture capabilities before a wall is assigned.
  if (fixturePieceKind(data.kind) && !furnishingPieceKind(data.kind)) return new Fixture(data as unknown as StudioFixture, known);
  return furnishingPieceKind(data.kind)?.blocks === false ? new Rug(data, known) : new Furnishing(data, known);
}

export const furnishingPiece = (f: StudioFurnishing, known: KnownItems) => pieceOf(f, known);
export const fixturePiece = (f: StudioFixture, known: KnownItems) => pieceOf(f, known);
export const cabinetPiece = (c: CabinetData, known: KnownItems) => pieceOf(c, known);

export function newFixturePiece(kind: string, known: KnownItems): Fixture | undefined {
  const type = startType(kind), entry = type && fixtureType(kind, type);
  return entry ? pieceOf({ id: '', kind, type: entry.id, wall: '', offset: 0, ...entry.size }, known) : undefined;
}

export function newFurnishingPiece(kind: string, known: KnownItems): Furnishing | undefined {
  const type = startFurnishingType(kind);
  return type && pieceOf({ id: '', kind, type: type.id, x: 0, z: 0, angle: 0, ...type.size }, known);
}
export const cabinetBox = (c: CabinetData, known: KnownItems) => bodyBox(cabinetPiece(c, known).body(undefined), c.id);

/** Every piece the room itself keeps (toilets, basins, beds, rugs), as pieces. */
export function studioPieces(studio: Studio | undefined, known: KnownItems) {
  return [...(studio?.fixtures ?? []).map(f => fixturePiece(f, known)), ...(studio?.furnishings ?? []).map(f => furnishingPiece(f, known))];
}
/** Their bodies. */
export const studioBodies = (studio: Studio | undefined, known: KnownItems): Body[] => studioPieces(studio, known).map(p => p.body(studio));
/** The room with its own pieces and the cabinets standing in it. */
export const roomOf = (studio: Studio | undefined, known: KnownItems, cabinets: readonly CabinetData[] = []): Room =>
  ({ studio, cabinets, bodies: [...cabinets.map(c => cabinetPiece(c, known).body(studio)), ...studioBodies(studio, known)] });
/** The room's own piece with this key, if it has one. */
export function studioPiece(studio: Studio | undefined, key: PieceKey, known: KnownItems) {
  if (key.family === 'fixture') { const f = studio?.fixtures?.find(x => x.id === key.id); return f && fixturePiece(f, known); }
  if (key.family === 'furnishing') { const f = studio?.furnishings?.find(x => x.id === key.id); return f && furnishingPiece(f, known); }
  return undefined;
}

/** The room's own piece families (toilets and basins, beds and rugs): the selections that are pieces. */
export const ROOM_PIECE_FAMILIES = (Object.keys(PIECE_KINDS_) as PieceFamily[]).filter(family => family !== 'cabinet');
/** The piece key of a selection, when the selection is one of the room's own pieces. */
export const roomPieceKey = (s: { readonly kind: string; readonly id: string } | null | undefined): PieceKey | null =>
  s && (ROOM_PIECE_FAMILIES as readonly string[]).includes(s.kind) ? { family: s.kind as PieceFamily, id: s.id } : null;
/** The selected piece of the room, if a piece is selected. */
export function selectedPiece(studio: Studio | undefined, s: { readonly kind: string; readonly id: string } | null | undefined, known: KnownItems) {
  const key = roomPieceKey(s);
  return key ? studioPiece(studio, key, known) : undefined;
}
/** The wall a piece stands against or hangs on; null for a piece standing free on the floor. */
export const pieceWall = (piece: RoomPiece | undefined, studio: Studio | undefined) => piece instanceof WallPiece ? piece.wallId(studio) : null;

export function roomPiece(room: Room, key: PieceKey, known: KnownItems): RoomPiece | undefined {
  if (key.family !== 'cabinet') return studioPiece(room.studio, key, known);
  const data = room.cabinets?.find(c => String(c.id) === key.id);
  return data && pieceOf(data, known);
}
