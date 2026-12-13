import type { ContourCorner } from '../drawings/board-shape';
/**
 * What a front geometry is made of (front-geometries.ts): its type, the helpers its entries are written with, and the
 * choices its numbers share. Kept apart so each family of geometries can be its own file.
 */
import type { ChoiceFieldDescriptor, NumberFieldDescriptor } from '../construction/field-descriptors';

/** A style's numbers: its geometry's number fields and choices, by field key. */
export type FrontNumbers = Readonly<Record<string, number | string>>;

/** The leaf a front is made for: its size in cm, and whether it is a plain rectangle (no sloped top). */
export interface FrontLeaf {
  readonly width: number;
  readonly height: number;
  readonly rectangular: boolean;
}

/** How an overlay hangs a leaf (front-styles.ts FrontOverlayDef): its share of the board's edge, and whether it is inset. */
export interface OverlayHang { readonly cover: number; readonly inset: boolean }

/** A choice a geometry's numbers need (an edge shape, a direction): a fixed list of platform geometry. */
export type FrontChoiceField = ChoiceFieldDescriptor & { readonly from: { readonly options: readonly { readonly value: string; readonly label: string }[] } };
export type FrontNumberField = NumberFieldDescriptor | FrontChoiceField;

export interface FrontGeometryDef {
  readonly key: string;
  readonly name: string;
  /** Its number fields with their platform limits, and the choices its numbers need. A style holds a value for each. */
  readonly numbers: readonly FrontNumberField[];
  /** Whether a leaf of this size and outline can be made in it. */
  fits(leaf: FrontLeaf, numbers: FrontNumbers): boolean;
  /** Whether it can hang with an overlay, from the overlay's own cover and inset. */
  overlays(overlay: OverlayHang, numbers: FrontNumbers): boolean;
  /** The front is its own grip: no handle anywhere. */
  readonly grips: boolean;
  /** The short numbers Make prints after the style's name (`80/8`); empty when it has none worth printing. */
  label(numbers: FrontNumbers): string;
  /** How every front is made, in words for a picture prompt. */
  describe(numbers: FrontNumbers): string;
  /** It holds an infill material (glass, mirror, cane) in a frame. */
  readonly infill: boolean;
  /** Its corners cut to a curve (front-geometries-rounded.ts): the leaf's contour in its face, read by the board
   * (front-contours.ts), the 3D view and the card. Absent: a rectangle. */
  readonly contour?: (numbers: FrontNumbers) => readonly ContourCorner[];
}

/** A number of a style's numbers (the style is checked against its geometry's fields, so it is there). */
export const frontNumber = (numbers: FrontNumbers, key: string): number => Number(numbers[key]);
/** A choice of a style's numbers. */
export const frontChoice = (numbers: FrontNumbers, key: string): string => String(numbers[key]);

export const mm = (key: string, label: string, min: number, max: number, help: string): NumberFieldDescriptor =>
  ({ kind: 'number', key, label, unit: 'mm', min, max, step: 1, help });
export const choice = (key: string, label: string, options: readonly (readonly [string, string])[], help: string): FrontChoiceField =>
  ({ kind: 'choice', key, label, help, from: { options: options.map(([value, text]) => ({ value, label: text })) } });

/** Framed geometries hang full or inset: a frame cannot share a board's edge with the next leaf. */
export const framed = (overlay: OverlayHang) => !(overlay.cover > 0 && overlay.cover < 1);
/** An edge detail must stand proud of the carcass: it cannot hang inset. */
export const proud = (overlay: OverlayHang) => !overlay.inset;

/** A frame of `stile` and `rail` (cm) fits a leaf with room for a panel inside it. */
export const frameFits = (leaf: FrontLeaf, stileCm: number, railCm: number) => leaf.width > 2 * stileCm + 4 && leaf.height > 2 * railCm + 4;

/** Where the millimetres a run of repeated things leaves over go: split between its two ends (the run is centred), into
 * its centre element, or all at its start. */
export const REMAINDERS = ['ends', 'centre', 'start'] as const;
/** A run measured on its own leaf, or one rhythm measured from the piece's left edge across a row's leaves. */
export const RHYTHMS = ['leaf', 'row'] as const;

/** Choices the repeating geometries (grooves, slats, louvres) share: one field each, the same in every geometry. */
export const DIRECTION_FIELD = choice('direction', 'Running', [['vertical', 'Upright'], ['horizontal', 'Across']],
  'Whether the repeated grooves or slats run up the front or across it.');
export const REMAINDER_FIELD = choice('remainder', 'Left over', [['ends', 'Shared at both ends'], ['centre', 'In the middle one'], ['start', 'At the start']],
  'Where the millimetres a whole number of grooves or slats leaves over go.');
export const RHYTHM_FIELD = choice('rhythm', 'Rhythm', [['leaf', 'Each front on its own'], ['row', 'One rhythm along the row']],
  'Measured on each front, or from the piece\'s left edge so neighbouring fronts line up.');
export const GROOVE_WIDTH_FIELD = mm('grooveWidthMm', 'Groove width', 2, 20, 'How wide each groove is cut.');
export const GROOVE_DEPTH_FIELD = mm('grooveDepthMm', 'Groove depth', 1, 8, 'How deep each groove is cut into the face.');
export const FRAME_FIELD = mm('frameMm', 'Frame width', 20, 150, 'The frame\'s width round the front.');
export const SLAT_WIDTH_FIELD = mm('slatWidthMm', 'Slat width', 10, 120, 'How wide each slat is.');
export const GAP_FIELD = mm('gapMm', 'Gap', 2, 40, 'The gap between two slats.');
export const RECESS_FIELD = mm('recessMm', 'Recess', 2, 12, 'How far the centre panel sits back from the frame\'s face.');
