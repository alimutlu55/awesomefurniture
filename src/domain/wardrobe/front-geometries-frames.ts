/**
 * Framed fronts holding an infill (front-geometries.ts): a frame round glass, mirror or cane, and a hinged aluminium
 * frame round its infill. The infill is a material allowed on fronts (the style's `infill`), so glass stays a filter over
 * materials.
 */
import { FRAME_FIELD, frameFits, framed, frontNumber, mm, type FrontGeometryDef } from './front-geometry-fields';

export const FRAME_GEOMETRIES = [
  {
    key: 'framed-infill', name: 'Framed infill',
    numbers: [FRAME_FIELD],
    fits: (leaf, n) => frameFits(leaf, frontNumber(n, 'frameMm') / 10, frontNumber(n, 'frameMm') / 10),
    overlays: framed,
    grips: false,
    label: n => `${frontNumber(n, 'frameMm')}`,
    describe: n => `a ${frontNumber(n, 'frameMm')}mm frame holding a glass, mirror or cane panel on every door`,
    infill: true,
  },
  {
    key: 'aluminium-frame', name: 'Aluminium frame',
    numbers: [mm('profileWidthMm', 'Profile width', 15, 40, 'The aluminium profile\'s width round the front.')],
    fits: (leaf, n) => frameFits(leaf, frontNumber(n, 'profileWidthMm') / 10, frontNumber(n, 'profileWidthMm') / 10),
    overlays: framed,
    grips: false,
    label: n => `${frontNumber(n, 'profileWidthMm')}`,
    describe: n => `a ${frontNumber(n, 'profileWidthMm')}mm aluminium frame round a glass, mirror or board infill on every door`,
    infill: true,
  },
] as const satisfies readonly FrontGeometryDef[];
