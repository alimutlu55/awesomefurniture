import type { StripSide } from '../../../design/domain/wardrobe/wall-strips';
import { defineParameter } from './parameter-registry';
import type { FurnitureKind } from '../furniture';
import { STRIP_OVER_MM, WALL_STRIP_MM, takesWallStrips } from '../wardrobe/wall-strips';
import { saveField, savedField } from './construction-fields';
import { STRIP_CONSTRUCTION_MM } from '../../../design/domain/make/make-construction';

/**
 * Filler strips as parameters (wardrobe/wall-strips.ts): how wide a new strip is beside a wall and under the ceiling, and
 * the range a business offers for each, read when one is put on or made wider (catalog/starting-values.ts); and how much
 * wider than its gap a strip is cut, saved on the piece. Added after profiles were written: a profile saved before reads
 * with the platform's choice.
 */

const KIND = 'wardrobe' satisfies FurnitureKind;
const { usual, ...WIDTHS } = WALL_STRIP_MM;

const widthParameter = <const Key extends string>(key: Key, label: string, help: string) => defineParameter({
  key, unit: 'mm', platform: WIDTHS, levels: ['business'], group: 'wallStrips', field: false, readAtCreation: true,
  addedLater: { defaults: { [KIND]: usual } }, label, help,
  saved: () => undefined, fallback: () => usual, appliesTo: design => takesWallStrips(design),
});

export const WALL_STRIP_SIDE_PARAMETER = widthParameter('wallStripSide', 'Filler strip beside a wall',
  'How wide a filler strip beside a wall is when it is put on: the gap left between the piece and the wall.');
export const WALL_STRIP_TOP_PARAMETER = widthParameter('wallStripTop', 'Filler strip under the ceiling',
  'How wide a filler strip under the ceiling is when it is put on: the gap left between the piece and the ceiling.');

export const WALL_STRIP_OVER_PARAMETER = defineParameter({
  key: 'wallStripOver', unit: 'mm', platform: STRIP_CONSTRUCTION_MM.wallStripOverMm, levels: ['business', 'piece'],
  addedLater: { defaults: { [KIND]: STRIP_OVER_MM } },
  group: 'wallStrips', label: 'Extra to cut away on site', field: false,
  help: 'How much wider than its gap a filler strip is cut, so it can be cut on site to follow a wall that is not straight.',
  saved: savedField('wallStripOverMm', takesWallStrips), fallback: () => STRIP_OVER_MM,
  assign: saveField('wallStripOverMm', takesWallStrips), appliesTo: design => takesWallStrips(design),
});

export const STRIP_PARAMETERS = [WALL_STRIP_SIDE_PARAMETER, WALL_STRIP_TOP_PARAMETER, WALL_STRIP_OVER_PARAMETER] as const;
/** The key of how wide a strip on this side of a piece is when it is put on. */
export const stripWidthKeyOf = (side: StripSide) => (side === 'top' ? WALL_STRIP_TOP_PARAMETER : WALL_STRIP_SIDE_PARAMETER).key;
