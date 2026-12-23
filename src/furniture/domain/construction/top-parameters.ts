import { defineParameter, type ParameterAssignContext, type ParameterDesign } from './parameter-registry';
import { hasOwnTop, topThicknessMm } from '../wardrobe/top-values';
import { withTop, type TopChange } from '../wardrobe/top-change';
import { saveField, savedField } from './construction-fields';
import { carcassThicknessMm } from '../../../catalogue/domain/make/board-values';
import { TOP_CONSTRUCTION_MM } from '../../../design/domain/make/make-construction';
import { TOP_EDGE_RADIUS_MM, TOP_SLANT_EDGE_MM } from '../boards/top-edge-values';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * A piece's own top as parameters (wardrobe/top-values.ts): how thick it is, how far it stands out, and the numbers of its
 * edge, which apply only with their edge method (`gateByMethods`). A piece that saves none builds its top as its carcass
 * does. Setting one goes through `withTop` (wardrobe/top-change.ts), which gives the inside the height that is left.
 */

function setTop(studioCtx: StudioContext, design: ParameterDesign, change: TopChange, context?: ParameterAssignContext): ParameterDesign | null {
  if (!hasOwnTop(design)) return null;
  const next = withTop(studioCtx, design, change);
  if ('refusal' in next) { context?.onReject?.('does-not-fit', next.refusal); return null; }
  return next.design;
}

const TOP_THICKNESS = defineParameter({
  key: 'topThickness', unit: 'mm', platform: TOP_CONSTRUCTION_MM.topThicknessMm, levels: ['business', 'piece'],
  group: 'carcass', label: 'Top thickness', field: false, measure: 'stock',
  help: 'How thick the top board of a wardrobe or a storage piece is, where it is not cut from the carcass board.',
  saved: savedField('topThicknessMm', hasOwnTop),
  unsaved: 'As thick as the carcass boards.',
  fallback: (design, studioCtx) => carcassThicknessMm(studioCtx, design),
  assign: (design, thicknessMm, studioCtx, context) => setTop(studioCtx, design, { thicknessMm }, context),
  appliesTo: hasOwnTop,
});

const TOP_FRONT_REACH = defineParameter({
  key: 'topFrontReach', unit: 'mm', platform: TOP_CONSTRUCTION_MM.topFrontReachMm, levels: ['business', 'piece'],
  group: 'carcass', label: 'Top past the fronts', field: false,
  help: 'How far the top stands out past the fronts, which then end under it; 0 is level with them.',
  saved: savedField('topFrontReachMm', hasOwnTop),
  unsaved: 'Flush with the carcass\'s front edge, the fronts over it.',
  fallback: () => 0,
  assign: (design, frontMm, studioCtx, context) => setTop(studioCtx, design, { frontMm }, context),
  appliesTo: hasOwnTop,
});

const TOP_SIDE_REACH = defineParameter({
  key: 'topSideReach', unit: 'mm', platform: TOP_CONSTRUCTION_MM.topSideReachMm, levels: ['business', 'piece'],
  group: 'carcass', label: 'Top past the sides', field: false,
  help: 'How far the top stands out past the sides, at both ends alike; the piece\'s width stays its carcass\'s.',
  saved: savedField('topSideReachMm', hasOwnTop),
  unsaved: 'Flush with the sides.',
  fallback: () => 0,
  assign: (design, sideMm, studioCtx, context) => setTop(studioCtx, design, { sideMm }, context),
  appliesTo: hasOwnTop,
});

const TOP_EDGE_RADIUS = defineParameter({
  key: 'topEdgeRadius', unit: 'mm', platform: TOP_CONSTRUCTION_MM.topEdgeRadiusMm, levels: ['business', 'piece'],
  group: 'carcass', label: 'Rounded top edge', field: false,
  help: 'The radius a rounded top edge is milled with, above and below; no more than half the board.',
  saved: savedField('topEdgeRadiusMm', hasOwnTop),
  fallback: () => TOP_EDGE_RADIUS_MM,
  assign: saveField('topEdgeRadiusMm', hasOwnTop),
  range: (design, platform, studioCtx) => ({ min: platform.min, max: Math.max(platform.min, Math.min(platform.max, Math.floor(topThicknessMm(studioCtx, design) / 2))) }),
  appliesTo: hasOwnTop,
});

const TOP_SLANT_EDGE = defineParameter({
  key: 'topSlantEdge', unit: 'mm', platform: TOP_CONSTRUCTION_MM.topSlantEdgeMm, levels: ['business', 'piece'],
  group: 'carcass', label: 'Slanted top edge, visible height', field: false,
  help: 'How much of a slanted top edge is left to see: its underside is cut away behind it, so a thick top looks this thin.',
  saved: savedField('topSlantEdgeMm', hasOwnTop),
  fallback: () => TOP_SLANT_EDGE_MM,
  assign: saveField('topSlantEdgeMm', hasOwnTop),
  range: (design, platform, studioCtx) => ({ min: platform.min, max: Math.max(platform.min, Math.min(platform.max, topThicknessMm(studioCtx, design) - 2)) }),
  appliesTo: hasOwnTop,
});

export const TOP_PARAMETERS = [TOP_THICKNESS, TOP_FRONT_REACH, TOP_SIDE_REACH, TOP_EDGE_RADIUS, TOP_SLANT_EDGE] as const;
