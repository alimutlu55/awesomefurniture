import { defineParameter, type ParameterDesign } from '../construction/parameter-registry';
import { isKitchen } from '../furniture/furniture-module';
import { HANDLE_HEIGHT_MM } from '../hardware/handles-hardware';
import { installationKind, isFixture } from '../kitchen/kitchen-units';
import {
  FRONT_REVEAL_MM, frontRevealFallbackMm, innerFrontFitMm, savedFrontRevealMm, type InnerFrontFit,
} from '../wardrobe/front-values';
import type { FrontRevealMm } from '../wardrobe/front-styles';
import { hasCarcass } from './board-values';
import { FRONT_CONSTRUCTION_MM, type Construction, constructionOf } from './make-construction';

/**
 * The fronts' fit as parameters (B49): the reveal round each front, saved on the fronts in mm (`fronts.reveal`, D10), and
 * a drawer's own front behind the doors and the door handle's height, saved under `design.construction` in whole mm
 * (front-values.ts reads them). None has an editor field: the door-style picker stays the reveal's control on wardrobes,
 * a business sets the rest (B42's admin) and new pieces are stamped with them.
 */

/** A piece with fronts: a kitchen cabinet (not a fixture or an end panel) and every wardrobe or storage piece, an old
 * whole-piece stock included. */
const hasFronts = (d: ParameterDesign) => isKitchen(d) ? !isFixture(d) && installationKind(d) !== 'end-panel' : hasCarcass(d);
/** A wardrobe or storage piece: its inner drawer fronts and its door handles. Kitchen units keep their own. */
const cabinetPiece = (d: ParameterDesign) => !isKitchen(d) && hasCarcass(d);

type SavedField = 'innerFrontGapMm' | 'innerFrontRevealMm' | 'innerFrontSideGapMm' | 'handleHeightMm';
const saveField = (field: SavedField) => (design: ParameterDesign, mm: number): ParameterDesign | null => {
  if (!cabinetPiece(design)) return null;
  const construction: Construction = constructionOf({ construction: { ...constructionOf(design), [field]: mm } });
  return { ...structuredClone(design), construction };
};
const savedField = (field: SavedField) => (design: ParameterDesign) =>
  cabinetPiece(design) ? constructionOf(design)[field] : undefined;
/** An inner front's fit when the piece saves none. */
const innerFallback = (key: keyof InnerFrontFit) => (design: ParameterDesign) =>
  innerFrontFitMm({ product: design.product, unit: design.unit })[key];

/** The gap round each front: between neighbouring leaves and drawer fronts, and a kitchen's between units. */
export const FRONT_REVEAL = defineParameter({
  key: 'frontReveal', unit: 'mm', platform: FRONT_REVEAL_MM, levels: ['business', 'piece'],
  group: 'boards', label: 'Front reveal', field: false,
  saved: design => hasFronts(design) ? savedFrontRevealMm(design) : undefined,
  fallback: frontRevealFallbackMm,
  assign: (design, reveal) => hasFronts(design) ? { ...structuredClone(design), fronts: { ...design.fronts, reveal: reveal as FrontRevealMm } } : null,
  appliesTo: hasFronts,
});

/** How far a drawer's own front inside the carcass stands behind the front edge. */
export const INNER_FRONT_GAP_PARAMETER = defineParameter({
  key: 'innerFrontGap', unit: 'mm', platform: FRONT_CONSTRUCTION_MM.innerFrontGapMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Inner front gap', field: false,
  saved: savedField('innerFrontGapMm'),
  fallback: innerFallback('gap'),
  assign: saveField('innerFrontGapMm'),
  appliesTo: cabinetPiece,
});

/** The reveal between stacked inner drawer fronts (half of it to the boards over and under the stack). */
export const INNER_FRONT_REVEAL_PARAMETER = defineParameter({
  key: 'innerFrontReveal', unit: 'mm', platform: FRONT_CONSTRUCTION_MM.innerFrontRevealMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Inner front reveal', field: false,
  saved: savedField('innerFrontRevealMm'),
  fallback: innerFallback('reveal'),
  assign: saveField('innerFrontRevealMm'),
  appliesTo: cabinetPiece,
});

/** The gap each side of an inner drawer front. */
export const INNER_FRONT_SIDE_GAP_PARAMETER = defineParameter({
  key: 'innerFrontSideGap', unit: 'mm', platform: FRONT_CONSTRUCTION_MM.innerFrontSideGapMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Inner front side gap', field: false,
  saved: savedField('innerFrontSideGapMm'),
  fallback: innerFallback('side'),
  assign: saveField('innerFrontSideGapMm'),
  appliesTo: cabinetPiece,
});

/** The door handle's height from the floor, where a door spans it. Kitchen units place their handles by unit. */
export const HANDLE_HEIGHT = defineParameter({
  key: 'handleHeight', unit: 'mm', platform: FRONT_CONSTRUCTION_MM.handleHeightMm, levels: ['business', 'piece'],
  group: 'boards', label: 'Handle height', field: false,
  saved: savedField('handleHeightMm'),
  fallback: () => HANDLE_HEIGHT_MM,
  assign: saveField('handleHeightMm'),
  appliesTo: cabinetPiece,
});

export const FRONT_PARAMETERS = [FRONT_REVEAL, INNER_FRONT_GAP_PARAMETER, INNER_FRONT_REVEAL_PARAMETER, INNER_FRONT_SIDE_GAP_PARAMETER, HANDLE_HEIGHT] as const;
