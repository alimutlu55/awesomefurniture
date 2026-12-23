/**
 * A front with rounded corners: a slab whose corners are cut to a curve of the corner
 * registry (wardrobe/shape/corners.ts), routed on a CNC and edged along its outline. Its corners are its `contour`, which
 * Make, the cut list and the production files read from the board (front-contours.ts), never from this key.
 */
import type { FrontNumbers } from '../../../catalogue/domain/wardrobe/front-style-items';
import type { ContourCorner, FaceCorner } from '../drawings/board-shape';
import { CORNER_CURVES, cornerCurve } from '../../../basics/domain/geometry/corners';
import { choice, frontChoice, frontNumber, mm, type FrontGeometryDef } from './front-geometry-fields';

/** Which of the leaf's corners are rounded, in its face (x across, y up): `00` its bottom left. */
const WHICH: Readonly<Record<string, readonly FaceCorner[]>> = { all: ['00', '10', '11', '01'], top: ['01', '11'], bottom: ['00', '10'] };

/** The corners a style's numbers round, each with its leg (cm) and curve. */
export function roundedFrontCorners(n: FrontNumbers): readonly ContourCorner[] {
  const r = frontNumber(n, 'cornerMm') / 10, curve = frontChoice(n, 'curve');
  return (WHICH[frontChoice(n, 'which')] ?? WHICH.all!).map(at => ({ at, r, curve }));
}

export const ROUNDED_GEOMETRIES = [
  {
    key: 'rounded', name: 'Rounded corners', description: 'A flat front with its corners rounded.',
    numbers: [
      choice('curve', 'Curve', CORNER_CURVES.map(c => [c.key, c.label] as const), 'The curve each corner is cut to: a parabola eases out of the edges, a round is a quarter circle.'),
      mm('cornerMm', 'Corner size', 10, 300, 'How far along each edge the corner curves.'),
      choice('which', 'Corners', [['all', 'All four'], ['top', 'Top two'], ['bottom', 'Bottom two']], 'Which of the front\'s corners are rounded.'),
    ],
    // A plain rectangle wide and tall enough for two corners along each edge and a straight run between them.
    fits: (leaf, n) => leaf.rectangular && Math.min(leaf.width, leaf.height) > 2 * frontNumber(n, 'cornerMm') / 10 + 2,
    overlays: () => true,
    grips: false,
    label: n => `${cornerCurve(frontChoice(n, 'curve')).label.charAt(0)}${frontNumber(n, 'cornerMm')}`,
    describe: n => `flat door and drawer fronts with their ${frontChoice(n, 'which') === 'all' ? '' : frontChoice(n, 'which') + ' '}corners rounded ${frontNumber(n, 'cornerMm')}mm`,
    infill: false,
    contour: roundedFrontCorners,
    manufacture: () => ({ buildMode: 'cnc-face', subParts: [], faceOps: [], hardware: [] }),
  },
] as const satisfies readonly FrontGeometryDef[];
