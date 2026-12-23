/**
 * Slatted fronts (front-geometries.ts): repeated slats on a backing board or open on battens, and a louvre (angled slats
 * in a frame). The run of slats is shared by `divideRun`.
 */
import { DIRECTION_FIELD, FRAME_FIELD, GAP_FIELD, REMAINDER_FIELD, RHYTHM_FIELD, SLAT_WIDTH_FIELD, choice, divideRun, frameFits, framed, frontChoice,
  frontNumber, mm, type FrontGeometryDef, type FrontManufacturingSpec, type FrontSubPart, type REMAINDERS, type RHYTHMS } from './front-geometry-fields';

export const SLAT_GEOMETRIES = [
  {
    key: 'slatted', name: 'Slatted', description: 'Upright slats with gaps between them, on a frame.',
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
    manufacture: (leaf, n, thicknessMm, offsetMm = 0): FrontManufacturingSpec => {
      const W = Math.round(leaf.width * 10), H = Math.round(leaf.height * 10);
      const vertical = frontChoice(n, 'direction') === 'vertical';
      const sw = frontNumber(n, 'slatWidthMm'), gap = frontNumber(n, 'gapMm'), sd = frontNumber(n, 'slatDepthMm');
      const spans = divideRun(vertical ? W : H, {
        widthMm: sw, gapMm: gap,
        remainder: frontChoice(n, 'remainder') as typeof REMAINDERS[number],
        rhythm: frontChoice(n, 'rhythm') as typeof RHYTHMS[number], offsetMm,
      });
      const slatLen = vertical ? H : W, backT = Math.max(6, thicknessMm - sd);
      const subParts: FrontSubPart[] = [
        { role: 'slat', name: 'Front slat', qty: Math.max(1, spans.length), lengthMm: slatLen, widthMm: sw, thicknessMm: sd, edges: 'L2 W2', note: `${gap} mm spacing` },
        frontChoice(n, 'backing') === 'board'
          ? { role: 'backing', name: 'Slat backing board', qty: 1, lengthMm: H, widthMm: W, thicknessMm: backT, edges: 'L2 W2' }
          : { role: 'batten', name: 'Slat rear batten', qty: 2, lengthMm: Math.max(40, (vertical ? W : H) - 40), widthMm: 45, thicknessMm: Math.max(12, backT), edges: 'L1' },
      ];
      return { buildMode: 'assembled', subParts, faceOps: [], hardware: [] };
    },
  },
  {
    key: 'louvre', name: 'Louvre', description: 'Angled slats in a frame that let air through (louvred).',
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
    manufacture: (leaf, n, thicknessMm): FrontManufacturingSpec => {
      const W = Math.round(leaf.width * 10), H = Math.round(leaf.height * 10);
      const f = frontNumber(n, 'frameMm'), sw = frontNumber(n, 'slatWidthMm'), gap = frontNumber(n, 'gapMm'), angle = frontNumber(n, 'angleDeg');
      const spans = divideRun(Math.max(20, H - 2 * f), {
        widthMm: sw, gapMm: gap, remainder: frontChoice(n, 'remainder') as typeof REMAINDERS[number], rhythm: 'leaf',
      });
      return {
        buildMode: 'assembled', faceOps: [], hardware: [],
        subParts: [
          { role: 'stile', name: 'Louvre stile', qty: 2, lengthMm: H, widthMm: f, thicknessMm, edges: 'L1 W2', note: `mortised at ${angle}°` },
          { role: 'rail', name: 'Louvre rail', qty: 2, lengthMm: Math.max(20, W - 2 * f + 20), widthMm: f, thicknessMm, edges: 'L1' },
          { role: 'slat', name: 'Louvre slat', qty: Math.max(1, spans.length), lengthMm: Math.max(20, W - 2 * f + 12), widthMm: sw, thicknessMm: 8, edges: 'L2', note: `tilted ${angle}°` },
        ],
      };
    },
  },
] as const satisfies readonly FrontGeometryDef[];
