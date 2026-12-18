import type { HardwareEntry } from './hardware-types';

/**
 * Joints cut with a joiner at the bench and glued: a loose tenon in a mortise routed in both boards, and a biscuit in a
 * groove sawn in both. Each slot is set out on the joint as a dowel is, its mouth along the joint. All dimensions in
 * millimetres (mm), from the makers' own documents named in each entry's `source`.
 */

/** The depths the DF 500 joiner's lever stops at (Festool's DOMINO manual). */
export const DOMINO_DEPTH_STOPS_MM = [12, 15, 20, 25, 28] as const;
/** The DF 500's 5 mm tenon, thickness × width × length (its mortise is cut at the tenon's width, the tightest setting). */
export const DOMINO_TENON = { thickness: 5, width: 19, length: 30 } as const;
/** The board a mortise leaves behind it in a face: the joining depth is at least this much less than the board is thick. */
export const DOMINO_LEAST_BACKING_MM = 3;

/**
 * Festool DOMINO beech tenon 5 × 19 × 30 mm, cut with the DF 500 and its Ø5 mm cutter, its mortise at the tenon's width
 * (the joiner's tightest setting). Half its length goes into each board where the face board leaves 3 mm behind it; in a
 * thinner face board the face mortise is the deepest stop that does, and the end mortise the next stop that takes the rest.
 */
export const DOMINO_ENTRY: HardwareEntry = {
  key: 'domino',
  category: 'connector',
  name: 'Loose tenon',
  unit: 'pc',
  mountsOn: ['side', 'partition', 'top', 'base', 'shelf'],
  sizesMm: [30],
  defaultVariant: '5x30',
  variantChoice: 'sizes',
  variants: [{ key: '5x30', name: 'Festool DOMINO beech tenon 5 × 19 × 30 mm', sizeLabel: '5 × 30', label: 'Loose tenon', sizeText: '5 × 19 × 30 mm', sizesMm: [30] }],
  rules: {
    clearanceMm: {},
    // The face mortise is at least 12 mm deep (the shallowest stop) and leaves 3 mm behind it.
    boardThicknessMm: { min: 15, max: 25, standard: [16, 18, 19] },
    edgeInsetMm: 50,
    maxSpacingMm: 300,
  },
  drilling: [
    { reference: 'joint-line', lineMm: 0, face: 'inside', kind: 'slot', dMm: 5, depthMm: 15, lengthMm: 19 },
    { reference: 'joint-line', lineMm: 0, face: 'edge', kind: 'slot', dMm: 5, depthMm: 15, lengthMm: 19 },
  ],
  fixings: [],
  assembly: {
    stage: 'carcass',
    tools: ['hand'],
    cue: 'Glue it and push it in by hand',
    cutWith: 'Festool DOMINO joiner (DF 500) with its Ø5 mm cutter',
    requires: ['plinth'],
    phase: 'lying-before-place',
    approachFrom: [1, 0, 0],
    instructions: {
      title: 'Glue in the loose tenons',
      summary: 'Glue the 5 × 30 mm beech tenons into the mortises in the board ends before pressing the face panel onto them.',
      drill: 'Rout the Ø5 mm mortises with the joiner at its tightest width, 19 mm, in the face panel and the board end.',
      fix: 'Glue each tenon into its end mortise, glue the face mortises, and close the joint.',
    },
  },
  display: {
    model3d: {
      family: 'fastener',
      primitives: [{ shape: 'box', sizeMm: [19, 30, 5], offsetMm: [0, 0, 0], axis: 'y', lod: 'make' }],
      approachVector: [0, 1, 0],
    },
    drawingMark: { symbol: 'connector-cross', label: 'Domino' },
    listLine: { label: 'Loose tenon', unit: 'pc', defaultSpec: '5 × 30' },
  },
  source: 'Festool DOMINO system: tenon 5 × 19 × 30 mm, DF 500 depth stops 12, 15, 20, 25 and 28 mm, mortise depth half the tenon'
    + ' length or two that add up to it, joining depth at least 3 mm less than the board (Festool DOMINO DF 500 manual; Festool'
    + ' catalogue, DOMINO tenons). Spacing, 50 mm in from each end and at most 300 mm apart, is the app\'s joint layout (common'
    + ' practice), not Festool\'s.',
};

/** The groove a size 20 biscuit is sawn in, as Lamello gives it: a Ø100 × 4 mm cutter at the 12.3 mm depth setting. */
const BISCUIT_CUTTER_MM = 100;
export const BISCUIT_DEPTH_MM = 12.3;
export const BISCUIT_WIDTH_MM = 4;
/** The groove's mouth: the chord the cutter leaves on the face at that depth. */
export const BISCUIT_MOUTH_MM = Math.round(2 * Math.sqrt((BISCUIT_CUTTER_MM / 2) ** 2 - (BISCUIT_CUTTER_MM / 2 - BISCUIT_DEPTH_MM) ** 2) * 10) / 10;
/** The narrowest workpiece a size 20 biscuit goes in (Lamello's data): the least joint it is set in. */
export const BISCUIT_LEAST_WIDTH_MM = 71;

/** A size 20 biscuit, length × width × thickness. */
export const BISCUIT_SIZE = { length: 56, width: 23, thickness: 4 } as const;

/** What a connector set in slots needs of them, millimetres, by fitting kind: how far it reaches across the joint into both
 * boards together, and how long it is along the joint. */
export const SLOTTED_CONNECTORS: Readonly<Record<string, { readonly across: number; readonly along: number }>> = Object.freeze({
  domino: { across: DOMINO_TENON.length, along: DOMINO_TENON.width },
  biscuit: { across: BISCUIT_SIZE.width, along: BISCUIT_SIZE.length },
});

/**
 * Lamello Original wood biscuit, size 20: 56 × 23 × 4 mm beech, glued into a 4 mm groove sawn 12.3 mm deep in both boards.
 * A groove in a board's face needs that board at least 13 mm thick.
 */
export const BISCUIT_ENTRY: HardwareEntry = {
  key: 'biscuit',
  category: 'connector',
  name: 'Biscuit',
  unit: 'pc',
  mountsOn: ['side', 'partition', 'top', 'base', 'shelf'],
  sizesMm: [56],
  defaultVariant: '20',
  variantChoice: 'sizes',
  variants: [{ key: '20', name: 'Lamello Original wood biscuit size 20, 56 × 23 × 4 mm', sizeLabel: 'No. 20', label: 'Biscuit', sizeText: 'size 20', sizesMm: [56] }],
  rules: {
    clearanceMm: {},
    boardThicknessMm: { min: 13, max: 25, standard: [16, 18, 19] },
    edgeInsetMm: 50,
    maxSpacingMm: 300,
  },
  drilling: [
    { reference: 'joint-line', lineMm: 0, face: 'inside', kind: 'slot', dMm: 4, depthMm: BISCUIT_DEPTH_MM, lengthMm: BISCUIT_MOUTH_MM },
    { reference: 'joint-line', lineMm: 0, face: 'edge', kind: 'slot', dMm: 4, depthMm: BISCUIT_DEPTH_MM, lengthMm: BISCUIT_MOUTH_MM },
  ],
  fixings: [],
  assembly: {
    stage: 'carcass',
    tools: ['hand'],
    cue: 'Glue it and push it in by hand',
    cutWith: 'Biscuit joiner with a Ø100 × 4 mm cutter, set to size 20',
    requires: ['plinth'],
    phase: 'lying-before-place',
    approachFrom: [1, 0, 0],
    instructions: {
      title: 'Glue in the biscuits',
      summary: 'Glue the size 20 biscuits into the grooves in the board ends before pressing the face panel onto them.',
      drill: 'Saw the 4 mm grooves with the biscuit joiner at its size 20 depth, 12.3 mm, in the face panel and the board end.',
      fix: 'Glue the grooves, push a biscuit into each end groove, and close the joint before the biscuits swell.',
    },
  },
  display: {
    model3d: {
      family: 'fastener',
      primitives: [{ shape: 'box', sizeMm: [56, 23, 4], offsetMm: [0, 0, 0], axis: 'y', lod: 'make' }],
      approachVector: [0, 1, 0],
    },
    drawingMark: { symbol: 'connector-cross', label: 'Biscuit' },
    listLine: { label: 'Biscuit', unit: 'pc', defaultSpec: 'No. 20' },
  },
  source: 'Lamello Original wood biscuit size 20: 56 × 23 × 4 mm beech, 4 mm groove at the 12.3 mm depth setting of a Ø100 × 4 mm'
    + ' cutter, workpiece at least 71 mm wide, at least 13 mm thick for a groove in its face (Lamello System brochure and catalogue'
    + ' 26/27, technical data; Zeta P2 operating instructions, cutting depths). Spacing, 50 mm in from each end and at most 300 mm'
    + ' apart, is the app\'s joint layout (common practice), not Lamello\'s.',
};
