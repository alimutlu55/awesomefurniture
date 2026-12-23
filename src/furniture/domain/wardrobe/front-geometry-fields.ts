import type { ContourCorner } from '../drawings/board-shape';
import { shareMillimetres } from '../../../basics/domain/geometry/millimetres';
/**
 * What a front geometry is made of (front-geometries.ts): its type, the helpers its entries are written with, and the
 * choices its numbers share. Kept apart so each family of geometries can be its own file.
 */
import type { ChoiceFieldDescriptor, NumberFieldDescriptor } from '../../../catalogue/domain/construction/field-descriptors';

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

/** A machined feature on a single-piece front's outer face (mm, leaf-local x across width, y up height). */
export type FrontFaceOp =
  | {
      readonly kind: 'pocket';
      readonly x0Mm: number;
      readonly y0Mm: number;
      readonly x1Mm: number;
      readonly y1Mm: number;
      readonly depthMm: number;
      readonly purpose: 'shaker-recess' | 'grip' | 'panel-recess' | 'moulded-border';
      readonly profile?: string | undefined;
      readonly archMm?: number | undefined;
    }
  | {
      readonly kind: 'groove';
      readonly axis: 'vertical' | 'horizontal';
      readonly atMm: number;
      readonly fromMm: number;
      readonly toMm: number;
      readonly widthMm: number;
      readonly depthMm: number;
      readonly shape: string;
    };

/** One cut component of a multi-part front sub-assembly (5-piece Shaker, framed infill, slatted, louvre). */
export interface FrontSubPart {
  readonly role: 'stile' | 'rail' | 'panel' | 'infill' | 'slat' | 'batten' | 'backing';
  readonly name: string;
  readonly qty: number;
  /** Finished dimensions in millimetres: length along grain first, width across, thickness. */
  readonly lengthMm: number;
  readonly widthMm: number;
  readonly thicknessMm: number;
  readonly edges: string;
  /** True when cut from the style's infill material (glass, mirror, cane) instead of the frame board. */
  readonly usesInfillDecor?: boolean | undefined;
  readonly note?: string | undefined;
}

/** Profile or assembly hardware required by a front style itself (aluminium frame profiles, corner brackets, grip rails). */
export interface FrontStyleHardware {
  readonly kind: 'profile' | 'bracket' | 'grip-profile';
  readonly name: string;
  readonly sizeMm?: number | undefined;
  readonly qty: number;
  readonly unit: 'pc' | 'm';
}

/** Complete factory manufacturing breakdown of one front leaf in its chosen style. */
export interface FrontManufacturingSpec {
  readonly buildMode: 'slab' | 'cnc-face' | 'assembled';
  readonly subParts: readonly FrontSubPart[];
  readonly faceOps: readonly FrontFaceOp[];
  readonly hardware: readonly FrontStyleHardware[];
}

export interface FrontGeometryDef {
  readonly key: string;
  readonly name: string;
  /** What it looks like, in one line, for an agent choosing a style (the catalog's door styles). */
  readonly description: string;
  /** Its number fields with their platform limits, and the choices its numbers need. A style holds a value for each. */
  readonly numbers: readonly FrontNumberField[];
  /** Whether a leaf of this size and outline can be made in it. */
  fits(leaf: FrontLeaf, numbers: FrontNumbers): boolean;
  /** Whether it can hang with an overlay, from the overlay's own cover and inset. */
  overlays(overlay: OverlayHang, numbers: FrontNumbers): boolean;
  /** The front is its own grip: no handle anywhere. */
  readonly grips: boolean;
  /** How high the grip is cut along its upper edge, mm: the room it brings for fingers under a top standing out over it
   * (top-over-fronts.ts). Null, or absent: it is not taken hold of there. */
  topGripMm?(numbers: FrontNumbers): number | null;
  /** The short numbers Make prints after the style's name (`80/8`); empty when it has none worth printing. */
  label(numbers: FrontNumbers): string;
  /** How every front is made, in words for a picture prompt. */
  describe(numbers: FrontNumbers): string;
  /** It holds an infill material (glass, mirror, cane) in a frame. */
  readonly infill: boolean;
  /** Its corners cut to a curve (front-geometries-rounded.ts): the leaf's contour in its face, read by the board
   * (front-contours.ts), the 3D view and the card. Absent: a rectangle. */
  readonly contour?: (numbers: FrontNumbers) => readonly ContourCorner[];
  /** How a woodworking factory manufactures one leaf of this geometry: sub-assembly parts, CNC face milling, and profiles. */
  readonly manufacture?: (leaf: FrontLeaf, numbers: FrontNumbers, thicknessMm: number, offsetMm?: number) => FrontManufacturingSpec;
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

export interface RunDivision {
  /** Each element's width (a slat, a groove). */
  readonly widthMm: number;
  /** The gap between two elements. */
  readonly gapMm: number;
  readonly remainder: typeof REMAINDERS[number];
  readonly rhythm: typeof RHYTHMS[number];
  /** With the row rhythm: where the leaf starts, from the piece's left edge. */
  readonly offsetMm?: number | undefined;
}

/** Shared run divider for grooves, slats, and louvres in whole millimetres. */
export function divideRun(runMm: number, division: RunDivision): [number, number][] {
  const { widthMm: w, gapMm: g } = division, pitch = w + g, lengthMm = Math.round(runMm);
  if (!(w > 0) || g < 0 || lengthMm < w) return [];
  if (division.rhythm === 'row') {
    const offset = Math.round(division.offsetMm ?? 0), first = Math.ceil(offset / pitch), out: [number, number][] = [];
    for (let k = first; k * pitch + w <= offset + lengthMm; k++) out.push([k * pitch - offset, k * pitch + w - offset]);
    return out;
  }
  const count = Math.floor((lengthMm + g) / pitch), left = lengthMm - (count * w + (count - 1) * g);
  const widths = Array.from({ length: count }, () => w);
  let start = 0;
  if (division.remainder === 'ends') start = shareMillimetres(left, [1, 1])[0]!;
  else if (division.remainder === 'start') start = left;
  else widths[Math.floor((count - 1) / 2)]! += left;
  const out: [number, number][] = [];
  for (const width of widths) { out.push([start, start + width]); start += width + g; }
  return out;
}
