import { bindFitToRoomFields } from './fit-to-room-fields';
import { bindHobKindField } from './hob-kind-field';

type SizeRowsPorts = Parameters<typeof bindHobKindField>[0] & Parameters<typeof bindFitToRoomFields>[0];

/** The Size panel's rows about the piece itself: its kind of hob, and the taps that fit it into its room. Each goes in right
 * under the sizes, so the last one here stands first. TO ADD A ROW: a module of its own, bound here; what it shows is synced
 * from resize-fields.js. */
export function bindSizeRows(ports: SizeRowsPorts) {
  bindHobKindField(ports);
  bindFitToRoomFields(ports);
}
