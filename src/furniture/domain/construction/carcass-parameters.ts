import { defineParameter } from './parameter-registry';
import { carriesWorktop } from '../../../design/domain/furniture/piece-stand';
import { saveField, savedField } from './construction-fields';
import { CARCASS_CONSTRUCTION_MM } from '../../../design/domain/make/make-construction';
import { TOP_RAIL_DEPTH_MM } from '../../../catalogue/domain/make/carcass-values';

/**
 * The carcass methods' own numbers (construction/carcass-methods.ts). Each applies only while its method is the piece's
 * (`gateByMethods`).
 *
 * - `topRailDepth`: how deep, front to back, each of the two rails is that stands under a worktop in place of a full top.
 */

export const TOP_RAIL_DEPTH = defineParameter({
  key: 'topRailDepth', unit: 'mm', platform: CARCASS_CONSTRUCTION_MM.topRailDepthMm, levels: ['business', 'piece'],
  group: 'carcass', label: 'Top rail depth', field: false,
  help: 'How deep, front to back, each of the two rails under the worktop is, in place of a full top.',
  saved: savedField('topRailDepthMm', carriesWorktop),
  fallback: () => TOP_RAIL_DEPTH_MM,
  assign: saveField('topRailDepthMm', carriesWorktop),
  // The two rails leave an open gap between them: neither reaches the middle of the piece.
  range: (d, platform) => ({ min: platform.min, max: Math.max(platform.min, Math.min(platform.max, Math.floor(d.d * 10 / 2) - 10)) }),
  appliesTo: carriesWorktop,
});

export const CARCASS_PARAMETERS = [TOP_RAIL_DEPTH] as const;
