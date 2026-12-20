/**
 * Framed fronts holding an infill (front-geometries.ts): a frame round glass, mirror or cane, and a hinged aluminium
 * frame round its infill. The infill is a material allowed on fronts (the style's `infill`), so glass stays a filter over
 * materials.
 */
import { FRAME_FIELD, frameFits, framed, frontNumber, mm, type FrontGeometryDef, type FrontManufacturingSpec } from './front-geometry-fields';

export const FRAME_GEOMETRIES = [
  {
    key: 'framed-infill', name: 'Framed infill', description: 'A frame round an infill of glass, mirror, cane or a board.',
    numbers: [FRAME_FIELD],
    fits: (leaf, n) => frameFits(leaf, frontNumber(n, 'frameMm') / 10, frontNumber(n, 'frameMm') / 10),
    overlays: framed,
    grips: false,
    label: n => `${frontNumber(n, 'frameMm')}`,
    describe: n => `a ${frontNumber(n, 'frameMm')}mm frame holding a glass, mirror or cane panel on every door`,
    infill: true,
    manufacture: (leaf, n, thicknessMm): FrontManufacturingSpec => {
      const W = Math.round(leaf.width * 10), H = Math.round(leaf.height * 10), f = frontNumber(n, 'frameMm');
      return {
        buildMode: 'assembled', faceOps: [], hardware: [],
        subParts: [
          { role: 'stile', name: 'Frame stile', qty: 2, lengthMm: H, widthMm: f, thicknessMm, edges: 'L1 W2', note: 'glazing rebate 8 mm' },
          { role: 'rail', name: 'Frame rail', qty: 2, lengthMm: Math.max(20, W - 2 * f + 20), widthMm: f, thicknessMm, edges: 'L1', note: '10 mm tenon each end; glazing rebate 8 mm' },
          { role: 'infill', name: 'Frame infill', qty: 1, lengthMm: Math.max(20, H - 2 * f + 16), widthMm: Math.max(20, W - 2 * f + 16), thicknessMm: 4, edges: '—', usesInfillDecor: true, note: 'set in 8 mm glazing rebate with bead' },
        ],
      };
    },
  },
  {
    key: 'aluminium-frame', name: 'Aluminium frame', description: 'A slim aluminium frame round a glass, mirror or board infill.',
    numbers: [mm('profileWidthMm', 'Profile width', 15, 40, 'The aluminium profile\'s width round the front.')],
    fits: (leaf, n) => frameFits(leaf, frontNumber(n, 'profileWidthMm') / 10, frontNumber(n, 'profileWidthMm') / 10),
    overlays: framed,
    grips: false,
    label: n => `${frontNumber(n, 'profileWidthMm')}`,
    describe: n => `a ${frontNumber(n, 'profileWidthMm')}mm aluminium frame round a glass, mirror or board infill on every door`,
    infill: true,
    manufacture: (leaf, n): FrontManufacturingSpec => {
      const W = Math.round(leaf.width * 10), H = Math.round(leaf.height * 10), p = frontNumber(n, 'profileWidthMm');
      return {
        buildMode: 'assembled', faceOps: [],
        subParts: [
          { role: 'infill', name: 'Aluminium frame infill', qty: 1, lengthMm: Math.max(20, H - 2 * p + 12), widthMm: Math.max(20, W - 2 * p + 12), thicknessMm: 4, edges: '—', usesInfillDecor: true, note: '4 mm pane seated in gasket' },
        ],
        hardware: [
          { kind: 'profile', name: 'Aluminium door stile profile', sizeMm: H, qty: 2, unit: 'pc' },
          { kind: 'profile', name: 'Aluminium door rail profile', sizeMm: W, qty: 2, unit: 'pc' },
          { kind: 'bracket', name: 'Aluminium frame corner bracket', qty: 4, unit: 'pc' },
        ],
      };
    },
  },
] as const satisfies readonly FrontGeometryDef[];
