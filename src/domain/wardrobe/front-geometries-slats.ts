/**
 * Slatted fronts (front-geometries.ts): repeated slats on a backing board or open on battens, and a louvre (angled slats
 * in a frame). The run of slats is shared by `divideRun`.
 */
import { DIRECTION_FIELD, FRAME_FIELD, GAP_FIELD, REMAINDER_FIELD, RHYTHM_FIELD, SLAT_WIDTH_FIELD, choice, frameFits, framed, frontChoice,
  frontNumber, mm, type FrontGeometryDef } from './front-geometry-fields';

export const SLAT_GEOMETRIES = [
  {
    key: 'slatted', name: 'Slatted',
    numbers: [
      SLAT_WIDTH_FIELD, GAP_FIELD, mm('slatDepthMm', 'Slat depth', 4, 20, 'How far the slats stand from the backing (or the battens).'),
      DIRECTION_FIELD, choice('backing', 'Behind the slats', [['board', 'A backing board'], ['none', 'Open, on battens']],
        'A board behind the slats, or open gaps with the slats fixed to two battens.'),
      REMAINDER_FIELD, RHYTHM_FIELD,
    ],
    // A rectangle with room for two slats and the gap between, across the way they repeat.
    fits: (leaf, n) => leaf.rectangular
      && (frontChoice(n, 'direction') === 'vertical' ? leaf.width : leaf.height) * 10 >= 2 * frontNumber(n, 'slatWidthMm') + frontNumber(n, 'gapMm'),
    overlays: () => true,
    grips: false,
    label: n => `${frontNumber(n, 'slatWidthMm')}/${frontNumber(n, 'gapMm')}`,
    describe: n => `${frontNumber(n, 'slatWidthMm')}mm slats with ${frontNumber(n, 'gapMm')}mm gaps running ${frontChoice(n, 'direction') === 'vertical' ? 'up' : 'across'} `
      + `every door and drawer front, ${frontChoice(n, 'backing') === 'board' ? 'on a backing board' : 'open between them'}`,
    infill: false,
  },
  {
    key: 'louvre', name: 'Louvre',
    numbers: [FRAME_FIELD, SLAT_WIDTH_FIELD, GAP_FIELD, { kind: 'number', key: 'angleDeg', label: 'Slat angle', unit: 'deg', min: 0, max: 60, step: 1,
      help: 'How far each slat is tilted from upright.' }, REMAINDER_FIELD],
    // A frame round a rectangle with room for two slats.
    fits: (leaf, n) => leaf.rectangular && frameFits(leaf, frontNumber(n, 'frameMm') / 10, frontNumber(n, 'frameMm') / 10)
      && (leaf.height * 10 - 2 * frontNumber(n, 'frameMm')) >= 2 * frontNumber(n, 'slatWidthMm') + frontNumber(n, 'gapMm'),
    overlays: framed,
    grips: false,
    label: n => `${frontNumber(n, 'slatWidthMm')}/${frontNumber(n, 'angleDeg')}°`,
    describe: n => `a ${frontNumber(n, 'frameMm')}mm frame round ${frontNumber(n, 'slatWidthMm')}mm louvre slats tilted ${frontNumber(n, 'angleDeg')}° on every door and drawer front`,
    infill: false,
  },
] as const satisfies readonly FrontGeometryDef[];
