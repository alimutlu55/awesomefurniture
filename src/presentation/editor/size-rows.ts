import { bindBayFloorField } from './bay-floor-field';
import { bindCableHoleField } from './cable-hole-field';
import { bindFitToRoomFields } from './fit-to-room-fields';
import { bindHobKindField } from './hob-kind-field';
import { bindPieceStandFields } from './piece-stand-fields';

type SizeRowsPorts = Parameters<typeof bindPieceStandFields>[0] & Parameters<typeof bindHobKindField>[0] & Parameters<typeof bindFitToRoomFields>[0]
  & Parameters<typeof bindBayFloorField>[0] & Parameters<typeof bindCableHoleField>[0];

/** The Size panel's rows about the piece itself: how its drawers sit, its kind of hob, the taps that fit it into its room, and
 * what one of its sections has. Each goes in right under the sizes, so the last one here stands first. TO ADD A ROW: a module of
 * its own, bound here; what it shows is synced from resize-fields.js. */
export function bindSizeRows(ports: SizeRowsPorts) {
  bindPieceStandFields(ports);
  bindHobKindField(ports);
  bindFitToRoomFields(ports);
  bindBayFloorField(ports);
  bindCableHoleField(ports);
}
