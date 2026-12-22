import { bindBayFloorField } from './bay-floor-field';
import { bindCableHoleField } from './cable-hole-field';
import { bindHobKindField } from './hob-kind-field';
import { bindPieceStandFields } from './piece-stand-fields';
import { bindPieceUserField } from './piece-user-field';
import { bindWallStripFields } from './wall-strip-fields';

type SizeRowsPorts = Parameters<typeof bindPieceStandFields>[0] & Parameters<typeof bindHobKindField>[0] & Parameters<typeof bindWallStripFields>[0]
  & Parameters<typeof bindPieceUserField>[0] & Parameters<typeof bindBayFloorField>[0] & Parameters<typeof bindCableHoleField>[0];

/** The Size panel's rows about the piece itself: how it stands, its kind of hob, its filler strips, who uses it, and what
 * one of its sections has. Each goes in right under the sizes, so the last one here stands first. TO ADD A ROW: a module of
 * its own, bound here; what it shows is synced from resize-fields.js. */
export function bindSizeRows(ports: SizeRowsPorts) {
  bindPieceStandFields(ports);
  const hood = bindHobKindField(ports);
  bindWallStripFields(ports);
  bindPieceUserField(ports);
  bindBayFloorField(ports);
  bindCableHoleField(ports);
  return { hood };
}
