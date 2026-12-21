import { defineParameter } from '../construction/parameter-registry';
import type { ParameterDesign } from '../construction/parameter-types';
import { CORNER_MAKING } from '../construction/corner-methods';
import { pieceMethods } from '../construction/piece-methods';
import { METHODS } from '../construction/methods';
import { hasSheetParts } from '../kitchen/kitchen-units';
import { wardrobePanelThickness } from '../wardrobe/carcass';
import { cornerCurve } from '../wardrobe/shape/corners';
import { DEFAULT_CORNER_CM, cornerCurveOf, cornerRadiusOf } from '../wardrobe/shape/piece-corners';
import { saveField, savedField } from './construction-fields';
import { CONTOUR_LEAST_RADIUS_MM } from './contour-parts';
import { CORNER_CONSTRUCTION_MM } from './make-construction';

import type { StudioContext } from '../catalog/studio-context';
/**
 * Rounded parts as parameters. Every limit is a client's own number: the research
 * (2026-12-13) found no industry standard, so each platform value here is a starting value with its source, and a
 * business states its own in its profile.
 *
 * - `contourLeastRadius`: how tight a contour edgebander tapes 1 mm tape (a board with rounded corners, D3).
 * - `cornerRadius`: the leg of a piece's rounded carcass corners, saved on the design (`corners.r`), owned by the
 *   rounded corner methods; narrowed per piece to what its method, its curve and its board can be bent to.
 * - The kerfed method's blade, the skin it leaves and the least radius it bends to; the laminated method's layer and the
 *   least radius it presses to. Each applies only with its method (`gateByMethods`).
 */

const CM = .1;
const KERF_WIDTH_MM = 3.2, KERF_SKIN_MM = 2, KERF_LEAST_RADIUS_MM = 90, LAMINATE_LAYER_MM = 6, LAMINATE_LEAST_RADIUS_MM = 150;

export const CONTOUR_LEAST_RADIUS = defineParameter({
  key: 'contourLeastRadius', unit: 'mm', platform: CORNER_CONSTRUCTION_MM.contourLeastRadiusMm, levels: ['business', 'piece'],
  // Each entry: a profile written before rounded corners reads with the platform's choice (withLaterParameters).
  addedLater: { defaults: { wardrobe: CONTOUR_LEAST_RADIUS_MM, kitchen: CONTOUR_LEAST_RADIUS_MM } },
  group: 'corners', label: 'Least taped radius (1 mm tape)', field: false,
  help: 'How tight a rounded corner of a door, shelf or panel your edgebander can tape with 1 mm tape; thicker tape needs a wider corner.',
  saved: savedField('contourLeastRadiusMm', hasSheetParts),
  // Used Biesse Rover A Edge listings: 10 mm for tape up to 1 mm, 20 mm for 2 mm, 30 mm for 3 mm.
  fallback: () => CONTOUR_LEAST_RADIUS_MM,
  assign: saveField('contourLeastRadiusMm', hasSheetParts),
  appliesTo: (_studioCtx, ...args) => hasSheetParts(...args),
});

/** The least radius the piece's corner method bends a board's inner face to, cm; 0 where its method names none. */
export function cornerLeastBendCm(studioCtx: StudioContext, design: ParameterDesign): number {
  const key = pieceMethods(design)['corner'], parts = key && METHODS.isMethod('corner', key) ? METHODS.method('corner', key).parts : undefined;
  const making = CORNER_MAKING[parts ?? ''], own = making && CORNER_OWN.find(p => p.key === making.leastBend);
  return own ? (own.saved(studioCtx, design) ?? own.fallback(studioCtx, design)) / 10 : 0;
}
/** The least leg a piece's corners can take: its inner face bent no tighter than its method allows, nor than its board. */
export function leastCornerLegCm(studioCtx: StudioContext, design: ParameterDesign): number {
  const t = wardrobePanelThickness(studioCtx, design), bend = Math.max(cornerLeastBendCm(studioCtx, design), t);
  return Math.ceil(cornerCurve(cornerCurveOf(design)).legFor(bend + t) * 10 - 1e-9) / 10;
}

export const CORNER_RADIUS = defineParameter({
  key: 'cornerRadius', unit: 'cm', platform: { min: 2, max: 60, step: CM }, levels: ['business', 'piece'],
  addedLater: { defaults: { wardrobe: DEFAULT_CORNER_CM } },
  group: 'corners', label: 'Corner size', belowMin: 'reject', field: false,
  help: 'How far along the side and the top a rounded corner of the carcass starts.',
  saved: (_studioCtx, d) => d.corners?.r,
  fallback: (_studioCtx, d) => cornerRadiusOf({ ...d, corners: { ...d.corners, r: undefined } }),
  // A piece keeps its leg beside its corners; one that rounds none keeps nothing (D5: no default stamped).
  assign: (_studioCtx, design, r) => hasSheetParts(design) ? { ...structuredClone(design), corners: { ...design.corners, r } } : null,
  range: (studioCtx: StudioContext, d, platform) => ({ min: Math.min(platform.max, Math.max(platform.min, leastCornerLegCm(studioCtx, d))),
    max: Math.max(platform.min, Math.min(platform.max, Math.floor((Math.min(d.w, d.h) / 2 - 5) * 10) / 10)) }),
  appliesTo: (_studioCtx, ...args) => hasSheetParts(...args),
});

const KERF_WIDTH = defineParameter({
  key: 'kerfWidth', unit: 'mm', platform: CORNER_CONSTRUCTION_MM.kerfWidthMm, levels: ['business', 'piece'],
  addedLater: { defaults: { wardrobe: KERF_WIDTH_MM } },
  group: 'corners', label: 'Kerf slot width', field: false,
  help: 'The width of each slot cut across a kerfed corner before it is bent: your saw blade.',
  saved: savedField('kerfWidthMm', hasSheetParts),
  // A common panel-saw blade.
  fallback: () => KERF_WIDTH_MM,
  assign: saveField('kerfWidthMm', hasSheetParts),
  appliesTo: (_studioCtx, ...args) => hasSheetParts(...args),
});
const KERF_SKIN = defineParameter({
  key: 'kerfSkin', unit: 'mm', platform: CORNER_CONSTRUCTION_MM.kerfSkinMm, levels: ['business', 'piece'],
  addedLater: { defaults: { wardrobe: KERF_SKIN_MM } },
  group: 'corners', label: 'Kerf skin', field: false,
  help: 'How much board a kerfed corner\'s slots leave on its outer face.',
  saved: savedField('kerfSkinMm', hasSheetParts),
  // Woodsmith's rule: slots 80–95% of the board deep; 2 mm of an 18 mm board is 89%.
  fallback: () => KERF_SKIN_MM,
  assign: saveField('kerfSkinMm', hasSheetParts),
  appliesTo: (_studioCtx, ...args) => hasSheetParts(...args),
});
const KERF_LEAST_RADIUS = defineParameter({
  key: 'kerfLeastRadius', unit: 'mm', platform: CORNER_CONSTRUCTION_MM.kerfLeastRadiusMm, levels: ['business', 'piece'],
  addedLater: { defaults: { wardrobe: KERF_LEAST_RADIUS_MM } },
  group: 'corners', label: 'Kerfed corner least radius', field: false,
  help: 'How tight your kerfed boards bend on their inner face without breaking along a slot.',
  saved: savedField('kerfLeastRadiusMm', hasSheetParts),
  // The Kerfkore specification sheet: a factory-kerfed 19 mm board, about 90 mm.
  fallback: () => KERF_LEAST_RADIUS_MM,
  assign: saveField('kerfLeastRadiusMm', hasSheetParts),
  appliesTo: (_studioCtx, ...args) => hasSheetParts(...args),
});
const LAMINATE_LAYER = defineParameter({
  key: 'laminateLayer', unit: 'mm', platform: CORNER_CONSTRUCTION_MM.laminateLayerMm, levels: ['business', 'piece'],
  addedLater: { defaults: { wardrobe: LAMINATE_LAYER_MM } },
  group: 'corners', label: 'Laminated corner layer', field: false,
  help: 'How thick each flexible layer of a laminated corner is; enough layers are glued up to make the board.',
  saved: savedField('laminateLayerMm', hasSheetParts),
  // Neatform flexible MDF.
  fallback: () => LAMINATE_LAYER_MM,
  assign: saveField('laminateLayerMm', hasSheetParts),
  appliesTo: (_studioCtx, ...args) => hasSheetParts(...args),
});
const LAMINATE_LEAST_RADIUS = defineParameter({
  key: 'laminateLeastRadius', unit: 'mm', platform: CORNER_CONSTRUCTION_MM.laminateLeastRadiusMm, levels: ['business', 'piece'],
  addedLater: { defaults: { wardrobe: LAMINATE_LEAST_RADIUS_MM } },
  group: 'corners', label: 'Laminated corner least radius', field: false,
  help: 'How tight your flexible layers can be pressed over a former on their inner face.',
  saved: savedField('laminateLeastRadiusMm', hasSheetParts),
  // Neatform's 6 mm flexible MDF: about 150 mm.
  fallback: () => LAMINATE_LEAST_RADIUS_MM,
  assign: saveField('laminateLeastRadiusMm', hasSheetParts),
  appliesTo: (_studioCtx, ...args) => hasSheetParts(...args),
});

const CORNER_OWN = [KERF_WIDTH, KERF_SKIN, KERF_LEAST_RADIUS, LAMINATE_LAYER, LAMINATE_LEAST_RADIUS] as const;
export const CORNER_PARAMETERS = [CONTOUR_LEAST_RADIUS, CORNER_RADIUS, ...CORNER_OWN] as const;
