/**
 * Grooved fronts (front-geometries.ts): a groove round a slab (mock in-frame), and a repeated groove across the face
 * (tongue-and-groove, V-groove, fluted or reeded). The run of grooves is shared by `divideRun`.
 */
import { DIRECTION_FIELD, GROOVE_DEPTH_FIELD, GROOVE_WIDTH_FIELD, REMAINDER_FIELD, RHYTHM_FIELD, choice, frontChoice, frontNumber, mm,
  type FrontGeometryDef } from './front-geometry-fields';

const SHAPE_WORDS: Readonly<Record<string, string>> = { v: 'V-groove', square: 'square groove', round: 'rounded flute' };

export const GROOVE_GEOMETRIES = [
  {
    key: 'mock-inframe', name: 'Mock in-frame',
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
  },
  {
    key: 'grooved', name: 'Grooved',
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
  },
] as const satisfies readonly FrontGeometryDef[];
