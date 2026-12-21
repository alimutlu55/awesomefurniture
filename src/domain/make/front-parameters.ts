import { defineParameter, type ParameterDesign } from '../construction/parameter-registry';
import { HANDLE_HEIGHT_MM } from '../hardware/handles-hardware';
import {
  FRONT_REVEAL_MM, frontRevealFallbackMm, innerFrontFitMm, savedFrontRevealMm, type InnerFrontFit,
} from '../wardrobe/front-values';
import { hasFronts, isCabinetPiece } from './board-values';
import { saveField, savedField } from './construction-fields';
import { FRONT_CONSTRUCTION_MM } from './make-construction';

import type { StudioContext } from '../catalog/studio-context';
/**
 * The fronts' fit as parameters (B49): the reveal round each front, saved on the fronts in mm (`fronts.reveal`, D10), and
 * a drawer's own front behind the doors and the door handle's height, saved under `design.construction` in whole mm
 * (front-values.ts reads them). None has an editor field: the door-style picker stays the reveal's control on wardrobes,
 * a business sets the rest (B42's admin) and new pieces are stamped with them.
 */

/** Every piece with fronts (board-values.ts hasFronts), an old whole-piece stock included: its reveal is its own. */
const hasRevealFronts = (studioCtx: StudioContext, d: ParameterDesign) => hasFronts(studioCtx, d, { legacy: true });
/** A wardrobe or storage piece: its inner drawer fronts and its door handles. Kitchen units keep their own. */
const cabinetPiece = isCabinetPiece;

/** An inner front's fit when the piece saves none. */
const innerFallback = (key: keyof InnerFrontFit) => (_studioCtx: StudioContext, design: ParameterDesign) =>
  innerFrontFitMm({ product: design.product, unit: design.unit })[key];

/** The gap round each front: between neighbouring leaves and drawer fronts, and a kitchen's between units. */
export const FRONT_REVEAL_PARAMETER = defineParameter({
  key: 'frontReveal', unit: 'mm', platform: FRONT_REVEAL_MM, levels: ['business', 'piece'],
  help: 'The gap round each front: between neighbouring doors and drawer fronts, and between kitchen units.',
  group: 'fronts', label: 'Front reveal', field: false,
  saved: (studioCtx: StudioContext, design) => hasRevealFronts(studioCtx, design) ? savedFrontRevealMm(design) : undefined,
  fallback: (_studioCtx, ...args) => frontRevealFallbackMm(...args),
  assign: (studioCtx: StudioContext, design, reveal) => hasRevealFronts(studioCtx, design) ? { ...structuredClone(design), fronts: { ...design.fronts, reveal } } : null,
  appliesTo: hasRevealFronts,
});

/** How far a drawer's own front inside the carcass stands behind the front edge. */
export const INNER_FRONT_GAP_PARAMETER = defineParameter({
  key: 'innerFrontGap', unit: 'mm', platform: FRONT_CONSTRUCTION_MM.innerFrontGapMm, levels: ['business', 'piece'],
  help: 'How far an inner drawer\'s own front, behind the doors, stands back from the front edge.',
  group: 'fronts', label: 'Inner front gap', field: false,
  saved: savedField('innerFrontGapMm', cabinetPiece),
  fallback: innerFallback('gap'),
  assign: saveField('innerFrontGapMm', cabinetPiece),
  appliesTo: (_studioCtx, design) => cabinetPiece(design),
});

/** The reveal between stacked inner drawer fronts (half of it to the boards over and under the stack). */
export const INNER_FRONT_REVEAL_PARAMETER = defineParameter({
  key: 'innerFrontReveal', unit: 'mm', platform: FRONT_CONSTRUCTION_MM.innerFrontRevealMm, levels: ['business', 'piece'],
  help: 'The gap between stacked inner drawer fronts behind the doors.',
  group: 'fronts', label: 'Inner front reveal', field: false,
  saved: savedField('innerFrontRevealMm', cabinetPiece),
  fallback: innerFallback('reveal'),
  assign: saveField('innerFrontRevealMm', cabinetPiece),
  appliesTo: (_studioCtx, design) => cabinetPiece(design),
});

/** The gap each side of an inner drawer front. */
export const INNER_FRONT_SIDE_GAP_PARAMETER = defineParameter({
  key: 'innerFrontSideGap', unit: 'mm', platform: FRONT_CONSTRUCTION_MM.innerFrontSideGapMm, levels: ['business', 'piece'],
  help: 'The gap at each side of an inner drawer front behind the doors.',
  group: 'fronts', label: 'Inner front side gap', field: false,
  saved: savedField('innerFrontSideGapMm', cabinetPiece),
  fallback: innerFallback('side'),
  assign: saveField('innerFrontSideGapMm', cabinetPiece),
  appliesTo: (_studioCtx, design) => cabinetPiece(design),
});

/** The door handle's height from the floor, where a door spans it. Kitchen units place their handles by unit. */
export const HANDLE_HEIGHT_PARAMETER = defineParameter({
  key: 'handleHeight', unit: 'mm', platform: FRONT_CONSTRUCTION_MM.handleHeightMm, levels: ['business', 'piece'],
  help: 'How high a door\'s handle sits above the floor, where the door reaches that high.',
  group: 'fronts', label: 'Handle height', field: false,
  saved: savedField('handleHeightMm', cabinetPiece),
  fallback: () => HANDLE_HEIGHT_MM,
  assign: saveField('handleHeightMm', cabinetPiece),
  appliesTo: (_studioCtx, design) => cabinetPiece(design),
});

export const FRONT_PARAMETERS = [FRONT_REVEAL_PARAMETER, INNER_FRONT_GAP_PARAMETER, INNER_FRONT_REVEAL_PARAMETER, INNER_FRONT_SIDE_GAP_PARAMETER, HANDLE_HEIGHT_PARAMETER] as const;
