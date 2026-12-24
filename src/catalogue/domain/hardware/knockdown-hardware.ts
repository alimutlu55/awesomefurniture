import type { HardwareEntry } from './hardware-types';

/**
 * Knock-down connectors from Lamello that are tightened from inside once the boards meet, with no glue: a Cabineo,
 * pressed into a pocket drilled in one board's face, its screw driven into a hole in the other's; and a Clamex P-14, a
 * pair of halves in P-System grooves in both boards, closed with a lever through a small hole. All dimensions in
 * millimetres, from the documents named in each entry's `source`.
 */

/** A Cabineo's pocket, as Lamello draws it for a housing resting on the face: three Ø15 mm bores 11.2 mm apart, the first
 * 3.6 mm in from the joint (so it opens through the board's end for the screw), 11 mm deep. */
export const CABINEO_POCKET = { boreMm: 15, pitchMm: 11.2, firstMm: 3.6, depthMm: 11 } as const;
/** The Cabineo's screw runs this far under the face its pocket is in. */
export const CABINEO_SCREW_LINE_MM = 5;
/** The screw's hole in the other board: Ø5 mm, as deep as the screw is long (Cabineo 12 at a corner, 8 in a centre panel). */
export const CABINEO_SCREW_HOLE_MM = 5;
/** The least board each Cabineo is made for: the face board at a corner (Cabineo 12) and a centre panel joined from both
 * faces (Cabineo 8), and the board its pocket is in. */
export const CABINEO_LEAST_MM = { corner: 13, centre: 16, pocket: 12 } as const;

/**
 * Lamello Cabineo 12 and Cabineo 8: one-piece cabinet connectors, 33.8 × 16.5 × 10.8 mm, pressed into a pocket in the
 * face of the board whose end meets the other, near that end, and screwed into a Ø5 mm hole in the other board's face.
 * Nothing is drilled in an edge. Cabineo 12 joins corners (its 12 mm screw), Cabineo 8 a centre panel joined from both
 * faces (two 8 mm holes in one board).
 */
export const CABINEO_ENTRY = {
  key: 'cabineo',
  category: 'connector',
  name: 'Cabineo connector',
  unit: 'pc',
  mountsOn: ['side', 'partition', 'top', 'base', 'shelf'],
  sizesMm: [12, 8],
  defaultVariant: '12',
  variantChoice: 'sizes',
  variants: [
    { key: '12', name: 'Lamello Cabineo 12, for corner joints', sizeLabel: '12', label: 'Cabineo 12', sizeText: 'screw 12 mm', sizesMm: [12] },
    { key: '8', name: 'Lamello Cabineo 8, for centre panels', sizeLabel: '8', label: 'Cabineo 8', sizeText: 'screw 8 mm', sizesMm: [8] },
  ],
  rules: {
    clearanceMm: {},
    boardThicknessMm: { min: CABINEO_LEAST_MM.pocket, max: 25, standard: [16, 18, 19] },
    edgeInsetMm: 20,
    maxSpacingMm: 300,
  },
  drilling: [
    { reference: 'joint-line', lineMm: CABINEO_POCKET.firstMm + CABINEO_POCKET.pitchMm, face: 'inside', kind: 'pocket', dMm: CABINEO_POCKET.boreMm,
      depthMm: CABINEO_POCKET.depthMm, lengthMm: 2 * CABINEO_POCKET.pitchMm + CABINEO_POCKET.boreMm },
    { reference: 'joint-line', lineMm: 0, face: 'inside', kind: 'pilot', dMm: CABINEO_SCREW_HOLE_MM, depthMm: 12 },
  ],
  fixings: [],
  assembly: {
    stage: 'carcass',
    tools: ['drill'],
    tightenWith: 'The Cabineo hexagon bit in a cordless drill at its lowest speed, about 2.5 Nm',
    cue: 'Speed 1, about 2.5 Nm',
    requires: ['plinth'],
    phase: 'after-place',
    approachFrom: [0, -1, 0],
    instructions: {
      title: 'Press in and tighten the Cabineo connectors',
      summary: 'Press each Cabineo into its pocket, then drive its screw into the Ø5 mm hole in the other board.',
      drill: 'Drill each pocket as three Ø15 mm bores 11.2 mm apart, 11 mm deep, the first 3.6 mm from the board\'s end, and a Ø5 mm hole in the other board\'s face on the screw\'s line, 5 mm under the pocket\'s face.',
      fix: 'Press the Cabineo home in its pocket, bring the boards together and drive its screw with the hexagon bit at speed 1, to about 2.5 Nm.',
    },
  },
  display: {
    model3d: {
      family: 'fastener',
      // Along its pocket, into the board (sitting in it) and across.
      primitives: [{ shape: 'box', sizeMm: [33.8, 10.8, 16.5], offsetMm: [0, 5.4, 0], axis: 'y', lod: 'make' }],
      approachVector: [0, 1, 0],
    },
    drawingMark: { symbol: 'connector-cross', label: 'Cabineo' },
    listLine: { label: 'Cabineo connector', unit: 'pc', defaultSpec: '12' },
    make: { icon: 'M5 8h14v8H5zM8 12h11M17 10v4' },
  },
  source: 'Lamello Cabineo 12 and Cabineo 8: housing 33.8 × 16.5 × 10.8 mm, pocket three Ø15 mm bores 11.2 mm apart, the first'
    + ' 3.6 mm from the joint, 11 mm deep for a housing resting on the face; screw 5 mm under that face into a Ø5 mm hole 12 mm'
    + ' (Cabineo 12, corner joints from 13 mm) or 8 mm deep (Cabineo 8, centre panels from 16 mm); the pocket\'s board from 12 mm;'
    + ' at least 20 mm from the end and at most 300 mm apart; about 2.5 Nm at speed 1 (Lamello catalogue 26/27; Cabineo operating'
    + ' instructions 02/24). The thickest board, 25 mm, is the app\'s carcass range, not Lamello\'s.',
} satisfies HardwareEntry;

/** The P-System groove a Clamex P-14 half sits in: cut with the Zeta P2's Ø100.4 × 7 mm cutter, 14 mm deep. */
export const CLAMEX_GROOVE = { cutterMm: 100.4, widthMm: 7, depthMm: 14 } as const;
/** The groove's mouth: the chord the cutter leaves on the face at that depth (Lamello gives about 69.6 mm). */
export const CLAMEX_MOUTH_MM = Math.round(2 * Math.sqrt((CLAMEX_GROOVE.cutterMm / 2) ** 2 - (CLAMEX_GROOVE.cutterMm / 2 - CLAMEX_GROOVE.depthMm) ** 2) * 10) / 10;
/** A Clamex P-14 pair as it stands in both grooves: 64 mm long, 27 mm across the joint. */
export const CLAMEX_SIZE = { length: 64, across: 27 } as const;
/** The lever is closed through a Ø6 mm hole 7.5 mm from the joint. */
export const CLAMEX_ACCESS = { dMm: 6, fromJointMm: 7.5 } as const;
/** Clamex P-14 in a butt joint needs both boards at least this thick; a mitre, 18 mm. */
export const CLAMEX_LEAST_BUTT_MM = 15;

/**
 * Lamello Clamex P-14: a detachable connector in two halves, each pushed into a P-System groove 14 mm deep, one in each
 * board; the half with the lever goes in the board whose end meets the other, and its lever is closed with a 4 mm hex key
 * through a Ø6 mm hole drilled 7.5 mm from the joint into that board's face, as far as the groove.
 */
export const CLAMEX_ENTRY = {
  key: 'clamex',
  category: 'connector',
  name: 'Clamex P-14 connector',
  unit: 'pair',
  mountsOn: ['side', 'partition', 'top', 'base', 'shelf'],
  sizesMm: [CLAMEX_SIZE.length],
  defaultVariant: 'P-14',
  variantChoice: 'sizes',
  variants: [{ key: 'P-14', name: 'Lamello Clamex P-14, a pair', sizeLabel: 'P-14', label: 'Clamex P-14', sizeText: '64 × 27 × 9.7 mm', sizesMm: [CLAMEX_SIZE.length] }],
  rules: {
    clearanceMm: {},
    boardThicknessMm: { min: CLAMEX_LEAST_BUTT_MM, max: 25, standard: [16, 18, 19] },
    edgeInsetMm: 37,
    maxSpacingMm: 300,
    slotted: { acrossMm: CLAMEX_SIZE.across, alongMm: CLAMEX_SIZE.length },
  },
  drilling: [
    { reference: 'joint-line', lineMm: 0, face: 'inside', kind: 'slot', dMm: CLAMEX_GROOVE.widthMm, depthMm: CLAMEX_GROOVE.depthMm, lengthMm: CLAMEX_MOUTH_MM },
    { reference: 'joint-line', lineMm: 0, face: 'edge', kind: 'slot', dMm: CLAMEX_GROOVE.widthMm, depthMm: CLAMEX_GROOVE.depthMm, lengthMm: CLAMEX_MOUTH_MM },
    // As deep as the groove in the middle of the board: half an 18 mm board.
    { reference: 'joint-line', lineMm: CLAMEX_ACCESS.fromJointMm, face: 'inside', kind: 'access', dMm: CLAMEX_ACCESS.dMm, depthMm: 9 },
  ],
  fixings: [],
  assembly: {
    stage: 'carcass',
    tools: ['hand', 'hex'],
    cutWith: 'Lamello Zeta P2 with its P-System cutter (Ø100.4 × 7 mm), set 14 mm deep',
    tightenWith: '4 mm hex key for the Clamex levers',
    cue: 'Push in, lever half in the end, then close the lever',
    requires: ['plinth'],
    phase: 'lying-before-place',
    approachFrom: [1, 0, 0],
    instructions: {
      title: 'Fit and close the Clamex P-14 connectors',
      summary: 'Push the Clamex halves into their grooves, the half with the lever into the board end; bring the boards together and close each lever.',
      drill: 'Cut the P-System grooves 14 mm deep with the Zeta P2 in the face panel and the board end, and drill the Ø6 mm access hole 7.5 mm from the joint into the board end\'s face as far as its groove.',
      fix: 'Close each lever with the 4 mm hex key through its access hole until the joint pulls shut.',
    },
  },
  display: {
    model3d: {
      family: 'fastener',
      primitives: [{ shape: 'box', sizeMm: [64, 27, 9.7], offsetMm: [0, 0, 0], axis: 'y', lod: 'make' }],
      approachVector: [0, 1, 0],
    },
    drawingMark: { symbol: 'connector-cross', label: 'Clamex' },
    listLine: { label: 'Clamex P-14', unit: 'pair', defaultSpec: 'P-14' },
    make: { icon: 'M3 9h8v6H3zM13 9h8v6h-8zM11 12h2M7 12a1 1 0 1 0 0.1 0' },
  },
  source: 'Lamello Clamex P-14: 64 × 27 × 9.7 mm, P-System groove 14 mm deep cut with the Zeta P2\'s Ø100.4 × 7 mm cutter (mouth'
    + ' about 69.6 mm), Ø6 mm access hole 7.5 mm from the joint, closed with a 4 mm hex key; butt joints from 15 mm, mitres from'
    + ' 18 mm; at least 37 mm from the end and at most 300 mm apart (Lamello catalogue 26/27; Clamex P-14 operating instructions;'
    + ' P-System brochure). The access hole\'s depth, to the groove in the middle of the board, is how the jig\'s depth stop is'
    + ' set; Lamello gives no figure. The thickest board, 25 mm, is the app\'s carcass range.',
} satisfies HardwareEntry;
