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
import type { FrontNumbers } from '../../../catalogue/domain/wardrobe/front-style-items';
import { GROOVE_GEOMETRIES } from './front-geometries-grooves';
import { SLAT_GEOMETRIES } from './front-geometries-slats';
import { FRAME_GEOMETRIES } from './front-geometries-frames';
import { PANEL_GEOMETRIES } from './front-geometries-panels';
import { ROUNDED_GEOMETRIES } from './front-geometries-rounded';
import { RECESS_FIELD, choice, frameFits, framed, frontChoice, frontNumber, mm, proud, type FrontGeometryDef, type FrontLeaf, type FrontManufacturingSpec, type OverlayHang } from './front-geometry-fields';

export { REMAINDERS, RHYTHMS, divideRun, frontChoice, frontNumber } from './front-geometry-fields';
export type { FrontChoiceField, FrontFaceOp, FrontGeometryDef, FrontLeaf, FrontManufacturingSpec, FrontNumberField,
  FrontStyleHardware, FrontSubPart, OverlayHang, RunDivision } from './front-geometry-fields';

export const FRONT_GEOMETRIES = [
  {
    key: 'slab', name: 'Slab', description: 'A flat board with plain edges: the simplest, most modern front.',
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
    describe: n => ({
      moulded: `a ${frontNumber(n, 'profileMm')}mm moulded profile run round the face of every door and drawer front`,
      r2: 'flat, unframed door and drawer fronts with a 2mm rounded face edge',
      chamfer: 'flat, unframed door and drawer fronts with a chamfered face edge',
    } as Record<string, string>)[frontChoice(n, 'edge')] ?? 'flat, unframed door and drawer fronts',
    infill: false,
    manufacture: (leaf, n): FrontManufacturingSpec => {
      const edge = frontChoice(n, 'edge');
      if (edge !== 'moulded') return { buildMode: 'slab', subParts: [], faceOps: [], hardware: [] };
      const p = frontNumber(n, 'profileMm'), W = Math.round(leaf.width * 10), H = Math.round(leaf.height * 10);
      return {
        buildMode: 'cnc-face', subParts: [], hardware: [],
        faceOps: [{ kind: 'pocket', x0Mm: p, y0Mm: p, x1Mm: W - p, y1Mm: H - p, depthMm: 4, purpose: 'moulded-border', profile: 'moulded' }],
      };
    },
  },
  {
    key: 'shaker', name: 'Shaker', description: 'A flat centre panel framed by four wide edges (stiles and rails): the classic cottage front.',
    numbers: [
      choice('build', 'Made', [['routed', 'Routed from one board'], ['five-piece', 'Five-piece frame and panel']],
        'Routed from one board, or a frame of stiles and rails round an inset panel.'),
      mm('stileMm', 'Stile width', 20, 150, 'The frame\'s width at the leaf\'s sides.'),
      mm('railMm', 'Rail width', 20, 150, 'The frame\'s width at the leaf\'s top and bottom.'),
      RECESS_FIELD,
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
    manufacture: (leaf, n, thicknessMm): FrontManufacturingSpec => {
      const W = Math.round(leaf.width * 10), H = Math.round(leaf.height * 10);
      const stile = frontNumber(n, 'stileMm'), rail = frontNumber(n, 'railMm'), recess = frontNumber(n, 'recessMm');
      if (frontChoice(n, 'build') === 'five-piece') {
        const railLen = Math.max(20, W - 2 * stile + 20);
        const panelW = Math.max(20, W - 2 * stile + 18), panelH = Math.max(20, H - 2 * rail + 18);
        return {
          buildMode: 'assembled', faceOps: [], hardware: [],
          subParts: [
            { role: 'stile', name: 'Door stile', qty: 2, lengthMm: H, widthMm: stile, thicknessMm, edges: 'L1 W2', note: 'inner 10 mm panel groove' },
            { role: 'rail', name: 'Door rail', qty: 2, lengthMm: railLen, widthMm: rail, thicknessMm, edges: 'L1', note: '10 mm cope-and-stick tenon each end' },
            { role: 'panel', name: 'Centre panel', qty: 1, lengthMm: panelH, widthMm: panelW, thicknessMm: Math.max(6, thicknessMm - recess), edges: '—', note: 'floating panel in 10 mm frame groove' },
          ],
        };
      }
      return {
        buildMode: 'cnc-face', subParts: [], hardware: [],
        faceOps: [{
          kind: 'pocket', x0Mm: stile, y0Mm: rail, x1Mm: W - stile, y1Mm: H - rail,
          depthMm: Math.min(recess, Math.max(2, thicknessMm - 4)), purpose: 'shaker-recess', profile: frontChoice(n, 'innerProfile'),
        }],
      };
    },
  },
  {
    key: 'grip', name: 'Handle-less grip', description: 'A flat front with a pull routed into its edge, so it needs no handle.',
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
    topGripMm: n => frontChoice(n, 'side') === 'top' ? frontNumber(n, 'heightMm') : null,
    label: n => `${frontNumber(n, 'heightMm')}/${frontNumber(n, 'depthMm')}`,
    describe: n => frontChoice(n, 'kind') === 'j-pull'
      ? `a ${frontNumber(n, 'heightMm')}mm-high aluminium J-pull profile fitted along the ${frontChoice(n, 'side')} edge of every front`
      : `a ${frontNumber(n, 'heightMm')}mm-high, ${frontNumber(n, 'depthMm')}mm-deep finger grip routed along the ${frontChoice(n, 'side')} edge of every front`,
    infill: false,
    manufacture: (leaf, n, thicknessMm): FrontManufacturingSpec => {
      const W = Math.round(leaf.width * 10), H = Math.round(leaf.height * 10);
      const gh = frontNumber(n, 'heightMm'), gd = Math.min(frontNumber(n, 'depthMm'), Math.max(4, thicknessMm - 4));
      const top = frontChoice(n, 'side') === 'top', y0Mm = top ? H - gh : 0, y1Mm = top ? H : gh;
      const isJ = frontChoice(n, 'kind') === 'j-pull';
      return {
        buildMode: 'cnc-face', subParts: [],
        faceOps: [{ kind: 'pocket', x0Mm: 0, y0Mm, x1Mm: W, y1Mm, depthMm: gd, purpose: 'grip', profile: frontChoice(n, 'kind') }],
        hardware: isJ ? [{ kind: 'grip-profile', name: 'Handle rail profile', sizeMm: W, qty: 1, unit: 'pc' }] : [],
      };
    },
  },
  ...GROOVE_GEOMETRIES,
  ...SLAT_GEOMETRIES,
  ...FRAME_GEOMETRIES,
  ...PANEL_GEOMETRIES,
  ...ROUNDED_GEOMETRIES,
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
