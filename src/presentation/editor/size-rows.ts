import { bindHobKindField } from './hob-kind-field';
import { bindPieceStandFields } from './piece-stand-fields';
import { bindWallStripFields } from './wall-strip-fields';

type SizeRowsPorts = Parameters<typeof bindPieceStandFields>[0] & Parameters<typeof bindHobKindField>[0] & Parameters<typeof bindWallStripFields>[0];

/** The Size panel's rows about the piece itself: how it stands, its kind of hob and its filler strips. Each goes in right under the sizes, so the last one here stands first. TO ADD A ROW: a module of
 * its own, bound here; what it shows is synced from resize-fields.js. */
export function bindSizeRows(ports: SizeRowsPorts) {
  bindPieceStandFields(ports);
  bindHobKindField(ports);
  bindWallStripFields(ports);
}
