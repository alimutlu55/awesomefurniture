/**
 * Front geometries: the ways a door or drawer front can be shaped (a flat slab, a Shaker frame, a routed grip...). A
 * front style (front-styles.ts) is one of these with its numbers: a business's own style is data, its geometry is code.
 *
 * THIS IS THE ONLY PLACE A GEOMETRY IS DEFINED. Its number fields (with their platform limits), whether it fits a leaf,
 * which overlays it hangs with, whether it is its own grip, the short numbers Make prints and whether it holds an infill
 * are all here. The 3D view draws each geometry from its numbers (viewport/front-style-geometry.ts, one builder per key).
 *
 * TO ADD A GEOMETRY: append one entry to FRONT_GEOMETRIES, add its 3D builder, and run `npm test`.
 * tests/architecture/front-geometries.test.ts walks every entry.
 *
 * Numbers are whole millimetres (`…Mm`) or degrees (`…Deg`); a leaf's size is in centimetres, as door geometry is.
 */
import type { ChoiceFieldDescriptor, NumberFieldDescriptor } from '../construction/field-descriptors';
import { shareMillimetres } from '../geometry/millimetres';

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
}

/** A number of a style's numbers (the style is checked against its geometry's fields, so it is there). */
export const frontNumber = (numbers: FrontNumbers, key: string): number => Number(numbers[key]);
/** A choice of a style's numbers. */
export const frontChoice = (numbers: FrontNumbers, key: string): string => String(numbers[key]);

const mm = (key: string, label: string, min: number, max: number, help: string): NumberFieldDescriptor =>
  ({ kind: 'number', key, label, unit: 'mm', min, max, step: 1, help });
const choice = (key: string, label: string, options: readonly (readonly [string, string])[], help: string): FrontChoiceField =>
  ({ kind: 'choice', key, label, help, from: { options: options.map(([value, text]) => ({ value, label: text })) } });

/** Framed geometries hang full or inset: a frame cannot share a board's edge with the next leaf. */
const framed = (overlay: OverlayHang) => !(overlay.cover > 0 && overlay.cover < 1);
/** An edge detail must stand proud of the carcass: it cannot hang inset. */
const proud = (overlay: OverlayHang) => !overlay.inset;

/** A frame of `stile` and `rail` (cm) fits a leaf with room for a panel inside it. */
const frameFits = (leaf: FrontLeaf, stileCm: number, railCm: number) => leaf.width > 2 * stileCm + 4 && leaf.height > 2 * railCm + 4;

export const FRONT_GEOMETRIES = [
  {
    key: 'slab', name: 'Slab',
    numbers: [
      choice('edge', 'Edge', [['square', 'Square'], ['r2', 'R2 radius'], ['chamfer', 'Chamfer'], ['moulded', 'Moulded']],
        'The face edge: square, a 2 mm radius, a chamfer, or a moulding run round the face.'),
      mm('profileMm', 'Moulding width', 2, 40, 'How far a moulded edge runs in from the leaf\'s edge. Only a moulded edge reads it.'),
    ],
    fits: (leaf, n) => frontChoice(n, 'edge') !== 'moulded'
      || (leaf.width > 2 * frontNumber(n, 'profileMm') / 10 + 2 && leaf.height > 2 * frontNumber(n, 'profileMm') / 10 + 2),
    overlays: (overlay, n) => frontChoice(n, 'edge') !== 'moulded' || proud(overlay),
    grips: false,
    label: n => frontChoice(n, 'edge') === 'moulded' ? `${frontNumber(n, 'profileMm')}`
      : ({ r2: 'R2', chamfer: 'chamfered' } as Record<string, string>)[frontChoice(n, 'edge')] ?? '',
    describe: n => frontChoice(n, 'edge') === 'moulded'
      ? `a ${frontNumber(n, 'profileMm')}mm moulded profile run round the face of every door and drawer front`
      : 'flat, unframed door and drawer fronts',
    infill: false,
  },
  {
    key: 'shaker', name: 'Shaker',
    numbers: [
      choice('build', 'Made', [['routed', 'Routed from one board'], ['five-piece', 'Five-piece frame and panel']],
        'Routed from one board, or a frame of stiles and rails round an inset panel.'),
      mm('stileMm', 'Stile width', 20, 150, 'The frame\'s width at the leaf\'s sides.'),
      mm('railMm', 'Rail width', 20, 150, 'The frame\'s width at the leaf\'s top and bottom.'),
      mm('recessMm', 'Recess', 2, 12, 'How far the centre panel sits back from the frame\'s face.'),
      choice('innerProfile', 'Inner profile', [['square', 'Square'], ['ovolo', 'Ovolo'], ['bevel', 'Bevel']],
        'The frame\'s inner edge round the panel.'),
    ],
    fits: (leaf, n) => frameFits(leaf, frontNumber(n, 'stileMm') / 10, frontNumber(n, 'railMm') / 10),
    overlays: framed,
    grips: false,
    label: n => frontNumber(n, 'stileMm') === frontNumber(n, 'railMm') ? `${frontNumber(n, 'stileMm')}/${frontNumber(n, 'recessMm')}`
      : `${frontNumber(n, 'stileMm')}/${frontNumber(n, 'railMm')}/${frontNumber(n, 'recessMm')}`,
    describe: n => `${frontNumber(n, 'stileMm')}mm stiles and ${frontNumber(n, 'railMm')}mm rails framing a ${frontNumber(n, 'recessMm')}mm recessed centre panel on every door and drawer front`,
    infill: false,
  },
  {
    key: 'grip', name: 'Handle-less grip',
    numbers: [
      choice('kind', 'Grip', [['routed', 'Routed grip'], ['j-pull', 'J-pull profile']], 'A grip routed into the board, or a J-shaped profile fitted to it.'),
      choice('side', 'Along', [['top', 'Top edge'], ['bottom', 'Bottom edge']], 'The edge the grip runs along: the top on a base unit, the bottom on a wall unit.'),
      mm('heightMm', 'Grip height', 10, 60, 'How far the grip runs down the face from its edge.'),
      mm('depthMm', 'Grip depth', 5, 40, 'How deep the grip is cut behind the face.'),
    ],
    // A grip runs along a straight edge, with the leaf's face below it.
    fits: (leaf, n) => leaf.rectangular && leaf.height > frontNumber(n, 'heightMm') / 10 + 4,
    overlays: (overlay: OverlayHang) => proud(overlay),
    grips: true,
    label: n => `${frontNumber(n, 'heightMm')}/${frontNumber(n, 'depthMm')}`,
    describe: n => `a ${frontNumber(n, 'heightMm')}mm-high, ${frontNumber(n, 'depthMm')}mm-deep finger grip routed along the ${frontChoice(n, 'side')} edge of every front`,
    infill: false,
  },
] as const satisfies readonly FrontGeometryDef[];
export type FrontGeometryKey = typeof FRONT_GEOMETRIES[number]['key'];

export const frontGeometry = (key: string | undefined): FrontGeometryDef | undefined =>
  (FRONT_GEOMETRIES as readonly FrontGeometryDef[]).find(g => g.key === key);

/** What fits needs of a style: its geometry and numbers, and what it falls back to on a leaf it does not fit. */
export interface GeometricStyle { readonly geometry: string; readonly numbers: FrontNumbers; readonly fallback?: string | undefined }

/** The platform style a style falls back to when it names none. */
export const DEFAULT_FALLBACK = 'slab';

/** Whether a style can be made on this leaf. */
export const styleFits = (style: GeometricStyle, leaf: FrontLeaf): boolean => frontGeometry(style.geometry)?.fits(leaf, style.numbers) ?? false;

/**
 * The style a leaf is made in: the style when its geometry fits the leaf, else its fallback (a platform style whose
 * geometry fits every leaf). The only place that decides; 3D, Make, the hardware list and door facts all ask it through
 * `madeStyle`. With no leaf, the style as it is.
 */
export function fittedStyle<S extends GeometricStyle>(style: S, leaf: FrontLeaf | undefined, lookup: (id: string) => S | undefined): S {
  if (!leaf || styleFits(style, leaf)) return style;
  return lookup(style.fallback ?? DEFAULT_FALLBACK) ?? lookup(DEFAULT_FALLBACK)!;
}

/** The leaf an outline (cm, a sloped top included) is: its width and height, and whether it is a plain rectangle. */
export function frontLeafOf(outline: readonly { readonly x: number; readonly y: number }[]): FrontLeaf {
  const xs = outline.map(p => p.x), ys = outline.map(p => p.y), top = Math.max(...ys);
  return { width: Math.max(...xs) - Math.min(...xs), height: top - Math.min(...ys),
    rectangular: outline.length === 4 && outline.filter(p => Math.abs(p.y - top) < .01).length >= 2 };
}

/** Where the millimetres a run of repeated things leaves over go: split between its two ends (the run is centred), into
 * its centre element, or all at its start. */
export const REMAINDERS = ['ends', 'centre', 'start'] as const;
/** A run measured on its own leaf, or one rhythm measured from the piece's left edge across a row's leaves. */
export const RHYTHMS = ['leaf', 'row'] as const;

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

/**
 * One rule for repeated things on a front (grooves, slats, louvres): as many elements of `widthMm` with `gapMm` between
 * as fit `lengthMm`, each as `[from, to]` whole millimetres from the run's start. The millimetres left over are shared
 * in whole millimetres (`shareMillimetres`) where `remainder` says. With the row rhythm, elements sit on one grid from
 * the piece's left edge, so neighbouring leaves line up; only whole elements inside the leaf are kept.
 */
export function divideRun(lengthMm: number, division: RunDivision): [number, number][] {
  const { widthMm: w, gapMm: g } = division, pitch = w + g;
  if (!(w > 0) || g < 0 || lengthMm < w) return [];
  if (division.rhythm === 'row') {
    const offset = division.offsetMm ?? 0, first = Math.ceil(offset / pitch), out: [number, number][] = [];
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
