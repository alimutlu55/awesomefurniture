import { standsInRuns } from '../../../design/domain/furniture/furniture-traits';
/**
 * The one place a piece is made from its data: `cabinetPiece`, `fixturePiece`, `furnishingPiece`, and the bodies of a
 * room's own pieces. Every rule, tool and test asks these, never a family's data directly.
 */
import type { Studio, StudioFixture, StudioFurnishing } from '../../../design/domain/studio/studio';
import { startFurnishingType } from '../../../design/domain/studio/furnishings/furnishing-kinds';
import { fixtureType } from '../../../design/domain/studio/fixtures/fixture-kinds';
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
import type { StudioContext } from '../../../catalogue/domain/studio-context';
export type RoomPiece = Cabinet | WallUnit | Fixture | Furnishing;

export function pieceOf(studioCtx: StudioContext, data: CabinetData): Cabinet | WallUnit;
export function pieceOf(studioCtx: StudioContext, data: StudioFixture): Fixture;
export function pieceOf(studioCtx: StudioContext, data: StudioFurnishing): Furnishing;
export function pieceOf(studioCtx: StudioContext, data: CabinetData | StudioFixture | StudioFurnishing): RoomPiece;
export function pieceOf(studioCtx: StudioContext, data: CabinetData | StudioFixture | StudioFurnishing): RoomPiece {
  if ('state' in data) {
    const mobility = pieceMobility(data.state);
    if (mobility === 'on-wall') return new WallUnit(studioCtx, data);
    if (mobility === 'on-worktop') return new WorktopPiece(studioCtx, data);
    return standsInRuns(data.state) ? new KitchenUnit(studioCtx, data) : new Cabinet(studioCtx, data);
  }
  if ('wall' in data) return new Fixture(studioCtx, data);
  // Catalogue-only callers may read fixture capabilities before a wall is assigned.
  if (fixturePieceKind(data.kind) && !furnishingPieceKind(data.kind)) return new Fixture(studioCtx, data as unknown as StudioFixture);
  return furnishingPieceKind(data.kind)?.blocks === false ? new Rug(studioCtx, data) : new Furnishing(studioCtx, data);
}

export const furnishingPiece = (studioCtx: StudioContext, f: StudioFurnishing) => pieceOf(studioCtx, f);
export const fixturePiece = (studioCtx: StudioContext, f: StudioFixture) => pieceOf(studioCtx, f);
export const cabinetPiece = (studioCtx: StudioContext, c: CabinetData) => pieceOf(studioCtx, c);

export function newFixturePiece(studioCtx: StudioContext, kind: string): Fixture | undefined {
  const type = startType(kind), entry = type && fixtureType(kind, type);
  return entry ? pieceOf(studioCtx, { id: '', kind, type: entry.id, wall: '', offset: 0, ...entry.size }) : undefined;
}

export function newFurnishingPiece(studioCtx: StudioContext, kind: string): Furnishing | undefined {
  const type = startFurnishingType(kind);
  return type && pieceOf(studioCtx, { id: '', kind, type: type.id, x: 0, z: 0, angle: 0, ...type.size });
}
/** A cabinet as the room measures it: to its top's ends. */
export const cabinetBox = (studioCtx: StudioContext, c: CabinetData) => bodyBox(cabinetPiece(studioCtx, c).body(undefined), c.id);
/** A cabinet's carcass, as its shape is measured (a ceiling's shape runs from its left side to its right one). */
export const carcassBox = (studioCtx: StudioContext, c: CabinetData) => ({ ...cabinetBox(studioCtx, c), w: c.state.w });

/** Every piece the room itself keeps (toilets, basins, beds, rugs), as pieces. */
export function studioPieces(studioCtx: StudioContext, studio: Studio | undefined) {
  return [...(studio?.fixtures ?? []).map(f => fixturePiece(studioCtx, f)), ...(studio?.furnishings ?? []).map(f => furnishingPiece(studioCtx, f))];
}
/** Their bodies. */
export const studioBodies = (studioCtx: StudioContext, studio: Studio | undefined): Body[] => studioPieces(studioCtx, studio).map(p => p.body(studio));
/** The room with its own pieces and the cabinets standing in it. */
export const roomOf = (studioCtx: StudioContext, studio: Studio | undefined, cabinets: readonly CabinetData[] = []): Room =>
  ({ studio, cabinets, bodies: [...cabinets.map(c => cabinetPiece(studioCtx, c).body(studio)), ...studioBodies(studioCtx, studio)] });
/** The room's own piece with this key, if it has one. */
export function studioPiece(studioCtx: StudioContext, studio: Studio | undefined, key: PieceKey) {
  if (key.family === 'fixture') { const f = studio?.fixtures?.find(x => x.id === key.id); return f && fixturePiece(studioCtx, f); }
  if (key.family === 'furnishing') { const f = studio?.furnishings?.find(x => x.id === key.id); return f && furnishingPiece(studioCtx, f); }
  return undefined;
}

/** The room's own piece families (toilets and basins, beds and rugs): the selections that are pieces. */
export const ROOM_PIECE_FAMILIES = (Object.keys(PIECE_KINDS_) as PieceFamily[]).filter(family => family !== 'cabinet');
/** The piece key of a selection, when the selection is one of the room's own pieces. */
export const roomPieceKey = (s: { readonly kind: string; readonly id: string } | null | undefined): PieceKey | null =>
  s && (ROOM_PIECE_FAMILIES as readonly string[]).includes(s.kind) ? { family: s.kind as PieceFamily, id: s.id } : null;
/** The selected piece of the room, if a piece is selected. */
export function selectedPiece(studioCtx: StudioContext, studio: Studio | undefined, s: { readonly kind: string; readonly id: string } | null | undefined) {
  const key = roomPieceKey(s);
  return key ? studioPiece(studioCtx, studio, key) : undefined;
}

/** Whether the room still has `part`: a wall, a door or window, a ceiling, or what stands or hangs there. */
export function inRoom(studioCtx: StudioContext, studio: Studio | undefined, part: { readonly kind: string; readonly id: string }): boolean {
  if (!studio) return false;
  if (roomPieceKey(part)) return !!selectedPiece(studioCtx, studio, part);
  const parts = part.kind === 'wall' ? studio.walls : part.kind === 'ceiling' ? studio.ceilings ?? [] : studio.openings;
  return parts.some(({ id }) => id === part.id);
}
/** The wall a piece stands against or hangs on; null for a piece standing free on the floor. */
export const pieceWall = (piece: RoomPiece | undefined, studio: Studio | undefined) => piece instanceof WallPiece ? piece.wallId(studio) : null;

export function roomPiece(studioCtx: StudioContext, room: Room, key: PieceKey): RoomPiece | undefined {
  if (key.family !== 'cabinet') return studioPiece(studioCtx, room.studio, key);
  const data = room.cabinets?.find(c => String(c.id) === key.id);
  return data && pieceOf(studioCtx, data);
}
