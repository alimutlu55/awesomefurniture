import type { HardwareEntry } from './hardware-types';
import { OWN_PRODUCT_BORE_FIELDS, withOwnProducts } from './own-product-fields';

/**
 * Cable grommet: a round bored hole in a desk's top or a cabinet's back that cables pass through, finished with a plastic
 * ring and a lid with a slot. Its hole is the variant's (`boreMm`); `edgeInsetMm` is the least board left round the hole.
 * Where it stands on a piece is the rule in wardrobe/cable-hole-rules.ts.
 */
export const CABLE_GROMMET_ENTRY: HardwareEntry = withOwnProducts({
  key: 'cableGrommet',
  category: 'cable',
  name: 'Cable grommet',
  unit: 'pc',
  mountsOn: ['top', 'back'],
  sizesMm: [60, 80],
  variants: [
    { key: 'cable-grommet-60', name: 'Cable grommet, 60 mm hole', sizeLabel: '60', boreMm: 60 },
    { key: 'cable-grommet-80', name: 'Cable grommet, 80 mm hole', sizeLabel: '80', boreMm: 80 },
  ],
  defaultVariant: 'cable-grommet-60',
  variantChoice: 'alternatives',
  collection: { key: 'cable-grommets', label: 'Cable grommets' },
  rules: {
    clearanceMm: {},
    boardThicknessMm: { min: 3, max: 40, standard: [16, 18, 25] },
    edgeInsetMm: 40,
    costEur: 2,
  },
  drilling: [{ reference: 'rear-edge', lineMm: 70, face: 'outside', kind: 'cable', dMm: 60, depthMm: 0, through: true }],
  fixings: [],
  assembly: {
    stage: 'cable-grommets',
    tools: ['hand'],
    cue: 'Press into its hole',
    cutWith: 'Hole saw or router for the cable grommet\'s hole',
    requires: [],
    phase: 'after-place',
    approachFrom: [0, 1, 0],
    instructions: {
      title: 'Press in the cable grommet',
      summary: 'Press the grommet\'s ring into its hole by hand until its rim lies on the board, then set the lid in with its slot to the back.',
      place: 'Press the ring into its hole until its rim lies flat on the board, then set the lid in.',
    },
  },
  display: {
    model3d: {
      family: 'cable-grommet',
      // The ring on the board's face (y = 0), the dark of the opening inside it, the sleeve down the hole. Drawn as wide as
      // its hole.
      primitives: [
        { shape: 'disc', sizeMm: [70, 2, 70], offsetMm: [0, 1, 0], axis: 'y', lod: 'all' },
        { shape: 'disc', sizeMm: [52, 1, 52], offsetMm: [0, 2, 0], axis: 'y', lod: 'all' },
        { shape: 'ring', sizeMm: [59, 15, 59], offsetMm: [0, -7.5, 0], axis: 'y', lod: 'make' },
      ],
      approachVector: [0, 1, 0],
    },
    drawingMark: { symbol: 'cable-ring', label: 'Cable hole' },
    listLine: { label: 'Cable grommet', unit: 'pc', defaultSpec: '60' },
  },
  source: 'Round desk grommet with a lid, for a 60 mm hole and a larger 80 mm one: the usual sizes sold for furniture boards. The 40 mm of board left round the hole and a grommet pressed into a thin back are to confirm with a workshop.',
}, OWN_PRODUCT_BORE_FIELDS);
