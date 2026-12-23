/**
 * Grooved fronts (front-geometries.ts): a groove round a slab (mock in-frame), and a repeated groove across the face
 * (tongue-and-groove, V-groove, fluted or reeded). The run of grooves is shared by `divideRun`.
 */
import { DIRECTION_FIELD, GROOVE_DEPTH_FIELD, GROOVE_WIDTH_FIELD, REMAINDER_FIELD, RHYTHM_FIELD, choice, divideRun, frontChoice, frontNumber, mm,
  type FrontFaceOp, type FrontGeometryDef, type FrontManufacturingSpec, type REMAINDERS, type RHYTHMS } from './front-geometry-fields';

const SHAPE_WORDS: Readonly<Record<string, string>> = { v: 'V-groove', square: 'square groove', round: 'rounded flute' };

export const GROOVE_GEOMETRIES = [
  {
    key: 'mock-inframe', name: 'Mock in-frame', description: 'A flat front with a groove cut near its edge so it looks like a frame and panel.',
    numbers: [mm('insetMm', 'Groove inset', 20, 150, 'How far in from the front\'s edge the groove runs round it.'), GROOVE_WIDTH_FIELD, GROOVE_DEPTH_FIELD],
    // The groove runs round inside the edge with a panel left inside it.
    fits: (leaf, n) => {
      const ring = (frontNumber(n, 'insetMm') + frontNumber(n, 'grooveWidthMm')) / 10;
      return leaf.width > 2 * ring + 4 && leaf.height > 2 * ring + 4;
    },
    overlays: () => true,
    grips: false,
    label: n => `${frontNumber(n, 'insetMm')}/${frontNumber(n, 'grooveWidthMm')}`,
    describe: n => `a ${frontNumber(n, 'grooveWidthMm')}mm groove routed ${frontNumber(n, 'insetMm')}mm in from the edge round every door and drawer front, a mock in-frame look`,
    infill: false,
    manufacture: (leaf, n): FrontManufacturingSpec => {
      const W = Math.round(leaf.width * 10), H = Math.round(leaf.height * 10);
      const inset = frontNumber(n, 'insetMm'), gw = frontNumber(n, 'grooveWidthMm'), gd = frontNumber(n, 'grooveDepthMm');
      const at = inset + gw / 2;
      return {
        buildMode: 'cnc-face', subParts: [], hardware: [],
        faceOps: [
          { kind: 'groove', axis: 'vertical', atMm: at, fromMm: at, toMm: H - at, widthMm: gw, depthMm: gd, shape: 'square' },
          { kind: 'groove', axis: 'vertical', atMm: W - at, fromMm: at, toMm: H - at, widthMm: gw, depthMm: gd, shape: 'square' },
          { kind: 'groove', axis: 'horizontal', atMm: at, fromMm: at, toMm: W - at, widthMm: gw, depthMm: gd, shape: 'square' },
          { kind: 'groove', axis: 'horizontal', atMm: H - at, fromMm: at, toMm: W - at, widthMm: gw, depthMm: gd, shape: 'square' },
        ],
      };
    },
  },
  {
    key: 'grooved', name: 'Grooved', description: 'A flat front with evenly spaced grooves down it (fluted or reeded look).',
    numbers: [
      choice('grooveShape', 'Groove', [['v', 'V-groove'], ['square', 'Square (tongue and groove)'], ['round', 'Rounded (fluted, reeded)']],
        'The groove\'s section: a V, a square step between boards, or a rounded flute.'),
      GROOVE_WIDTH_FIELD, GROOVE_DEPTH_FIELD,
      mm('pitchMm', 'Pitch', 15, 300, 'From one groove to the next: the width of each board between them.'),
      DIRECTION_FIELD, REMAINDER_FIELD, RHYTHM_FIELD,
    ],
    // A rectangle with room for two boards between its grooves, across the way they repeat.
    fits: (leaf, n) => leaf.rectangular
      && (frontChoice(n, 'direction') === 'vertical' ? leaf.width : leaf.height) * 10 >= 2 * frontNumber(n, 'pitchMm'),
    overlays: () => true,
    grips: false,
    label: n => `${frontNumber(n, 'grooveWidthMm')}/${frontNumber(n, 'pitchMm')}`,
    describe: n => `${SHAPE_WORDS[frontChoice(n, 'grooveShape')] ?? 'groove'}s ${frontNumber(n, 'grooveWidthMm')}mm wide every ${frontNumber(n, 'pitchMm')}mm, `
      + `running ${frontChoice(n, 'direction') === 'vertical' ? 'up' : 'across'} every door and drawer front`,
    infill: false,
    manufacture: (leaf, n, _t, offsetMm = 0): FrontManufacturingSpec => {
      const W = Math.round(leaf.width * 10), H = Math.round(leaf.height * 10);
      const vertical = frontChoice(n, 'direction') === 'vertical';
      const gw = frontNumber(n, 'grooveWidthMm'), gd = frontNumber(n, 'grooveDepthMm'), pitch = frontNumber(n, 'pitchMm');
      const spans = divideRun(vertical ? W : H, {
        widthMm: Math.max(1, pitch - gw), gapMm: gw,
        remainder: frontChoice(n, 'remainder') as typeof REMAINDERS[number],
        rhythm: frontChoice(n, 'rhythm') as typeof RHYTHMS[number], offsetMm,
      });
      const shape = frontChoice(n, 'grooveShape'), toMm = vertical ? H : W;
      const faceOps: FrontFaceOp[] = spans.slice(0, -1).map(s => ({
        kind: 'groove', axis: vertical ? 'vertical' : 'horizontal',
        atMm: s[1] + gw / 2, fromMm: 0, toMm, widthMm: gw, depthMm: gd, shape,
      }));
      return { buildMode: 'cnc-face', subParts: [], faceOps, hardware: [] };
    },
  },
] as const satisfies readonly FrontGeometryDef[];
