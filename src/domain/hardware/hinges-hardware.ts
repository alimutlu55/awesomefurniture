import type { HardwareEntry } from './hardware-types';

const CUP = { d: 35, depth: 13, fromEdge: 22.5 } as const;

/**
 * Concealed cabinet hinges (standard 110°, wide 155°, widest 170°, zero-protrusion 155°,
 * thick-door 95°, glass/mirror clamp 95°, blind-corner 95°). All dimensions in millimetres (mm).
 */
export const HINGE_ENTRY: HardwareEntry = {
  key: 'hinge',
  category: 'hinge',
  name: 'Concealed hinge, 110°',
  unit: 'pc',
  mountsOn: ['door', 'front', 'side', 'partition'],
  sizesMm: [35],
  defaultVariant: 'standard',
  variants: [
    {
      key: 'standard',
      name: 'Concealed hinge, 110°',
      sizeLabel: '110°',
      angleDeg: 110,
      cup: CUP,
      use: 'Most doors',
      loadKg: 4,
    },
    {
      key: 'wide',
      name: 'Concealed hinge, 155°',
      sizeLabel: '155°',
      angleDeg: 155,
      cup: CUP,
      use: 'Door against a wall or a neighbour',
      loadKg: 4,
    },
    {
      key: 'widest',
      name: 'Concealed hinge, 170°',
      sizeLabel: '170°',
      angleDeg: 170,
      cup: CUP,
      use: 'Door that must fold right back',
      loadKg: 4,
    },
    {
      key: 'zero',
      name: 'Zero-protrusion hinge, 155°',
      sizeLabel: '155° zero protrusion',
      angleDeg: 155,
      cup: CUP,
      use: 'Pull-outs behind the door',
      loadKg: 4,
    },
    {
      key: 'thick',
      name: 'Thick-door hinge, 95°',
      sizeLabel: '95° thick door',
      angleDeg: 95,
      cup: { d: 35, depth: 15, fromEdge: 22.5 },
      use: 'Doors thicker than 25 mm',
      loadKg: 5,
    },
    {
      key: 'glass',
      name: 'Glass/mirror door hinge',
      sizeLabel: 'glass',
      angleDeg: 95,
      cup: null,
      use: 'Glass and mirror doors, clamped',
      loadKg: 3,
    },
    {
      key: 'corner',
      name: 'Blind-corner hinge, 95°',
      sizeLabel: '95° blind corner',
      angleDeg: 95,
      cup: CUP,
      use: 'A door beside a blind corner',
      loadKg: 4,
    },
  ],
  rules: {
    clearanceMm: {
      frontSetback: 37,
      standoff: 12,
      reveal: 3,
      side: 100,
      // Half the mounting plate (about 50 mm long) and its arm, plus room to pass: a drawer behind the door slides past
      // the hinge on its side only clear of it (a flat-pack wardrobe's drawers go a hole higher with hinged doors).
      pullout: 30,
    },
    boardThicknessMm: { min: 16, max: 28, standard: [16, 18, 19, 22] },
    maxLeafMm: { width: 600, height: 2400 },
    quantityByHeightMm: [
      [900, 2],
      [1600, 3],
      [2000, 4],
      [Infinity, 5],
    ],
    edgeInsetMm: 100,
    minEdgeInsetMm: 70,
    systemLineMm: 37,
    pitchMm: 32,
    exclusions: [
      {
        material: 'glass',
        forbidsHoles: true,
        fallbackVariant: 'glass',
        reason: 'Tempered glass cannot be bored for a 35 mm cup; use the glass-door clamp hinge.',
      },
    ],
    costEur: 4.5,
  },
  drilling: [
    {
      reference: 'front-edge',
      lineMm: 22.5,
      face: 'back',
      kind: 'cup',
      dMm: 35,
      depthMm: 13,
    },
  ],
  fixings: [
    // The cup is pressed into its 35 mm hole and held by a screw through each ear of its flange.
    {
      target: 'door',
      fromFace: 'back',
      fastenerKind: 'screw',
      size: '3.5 × 16',
      qtyPerUnit: 2,
    },
  ],
  motion: {
    kind: 'swing',
    axis: 'y',
    maxAngleDeg: 110,
    standoffMm: 12,
  },
  assembly: {
    stage: 'doors',
    tools: ['pozidriv'],
    cue: 'Press the cup in, screw it down',
    requires: ['inside', 'drawer-test'],
    phase: 'lying-before-place',
    adjustAxes: ['side', 'height', 'depth'],
    approachFrom: [0, 0, 1],
    instructions: {
      title: 'Press the hinge cups and hang the doors',
      summary: 'Press each 35 mm hinge cup square into the door back, clip the arms onto the mounting plates, and adjust 3-way.',
      drill: 'Bore Ø35 × 13 mm hinge cups centred 22.5 mm in from the hinge edge (none in glass).',
      place: 'Hold the door leaf in front of the cabinet and align each hinge arm with its mounting plate.',
      fix: 'Clip the hinges home and turn the side, height, and depth adjustment screws until all reveals are even.',
    },
  },
  display: {
    model3d: {
      family: 'hinge-cup',
      primitives: [
        { shape: 'cylinder', sizeMm: [35, 12, 35], offsetMm: [0, 6, 0], axis: 'y', lod: 'all' },
        { shape: 'box', sizeMm: [14, 40, 9], offsetMm: [0, -20, 0], axis: 'y', lod: 'all' },
      ],
      approachVector: [0, 0, 1],
    },
    drawingMark: {
      symbol: 'hinge-pivot',
      strokeDash: [6, 3],
      label: 'Hinge',
    },
    listLine: {
      label: 'Concealed hinge, 110°',
      unit: 'pc',
      defaultSpec: '35 mm cup',
    },
  },
  source: 'common practice; check the maker\'s template',
};

/**
 * System 32 cruciform mounting plate for concealed hinges.
 */
export const PLATE_ENTRY: HardwareEntry = {
  key: 'plate',
  category: 'hinge',
  name: 'Mounting plate',
  unit: 'pc',
  mountsOn: ['side', 'partition'],
  sizesMm: [32],
  rules: {
    clearanceMm: { frontSetback: 37 },
    boardThicknessMm: { min: 16, max: 25, standard: [18, 25] },
    systemLineMm: 37,
    pitchMm: 32,
    costEur: 0.8,
  },
  drilling: [
    {
      reference: 'system32',
      lineMm: 37,
      pitchMm: 32,
      face: 'inside',
      kind: 'plate',
      dMm: 5,
      depthMm: 12,
      stationsMm: [-16, 16],
    },
  ],
  fixings: [
    {
      target: 'side',
      fromFace: 'inside',
      fastenerKind: 'screw',
      // A Euro screw: its 6.3 mm thread cuts into the 5 mm System 32 hole, and it stops short of the hole's 12 mm.
      size: 'Euro 6.3 × 11.5',
      qtyPerUnit: 2,
      pilotHole: { kind: 'plate', dMm: 5, depthMm: 12 },
    },
  ],
  assembly: {
    stage: 'doors',
    tools: ['pozidriv'],
    cue: 'Screw onto the side panel',
    requires: ['carcass', 'partitions'],
    phase: 'before-place',
    // Two Euro screws into holes already drilled: its hinge takes the adjusting time.
    minutes: 1.5,
    approachFrom: [1, 0, 0],
    instructions: {
      title: 'Fix the hinge mounting plates',
      summary: 'Screw the mounting plates to the side panels and partitions on the 37 mm System 32 line before hanging the doors.',
      drill: 'Drill paired Ø5 × 12 mm System 32 holes 32 mm apart, 37 mm back from the front edge.',
      place: 'Set each mounting plate over its two System 32 holes.',
      fix: 'Drive the two Ø5 × 12 mm Euro screws into each plate.',
    },
  },
  display: {
    model3d: {
      family: 'mounting-plate',
      primitives: [{ shape: 'box', sizeMm: [42, 6, 42], offsetMm: [0, -3, 0], axis: 'y', lod: 'all' }],
      approachVector: [1, 0, 0],
    },
    drawingMark: {
      symbol: 'hinge-pivot',
      label: 'Mounting plate',
    },
    listLine: {
      label: 'Mounting plate',
      unit: 'pc',
      defaultSpec: 'System 32 (37 mm line)',
    },
  },
  source: HINGE_ENTRY.source,
};

/** The bottom-running gears' track sizes: a 2-track head guide 44 mm high, a 12 mm bottom running track. */
const BOTTOM_RUNNING = { carriage: 'bottom', laneMm: 41, headMm: 44, floorMm: 12, leafTopMm: 22, leafBottomMm: 18 } as const;
/** The top-hung gears' track sizes: a 2-track head track the hangers run in, a low guide on the base. */
const TOP_HUNG = { carriage: 'top', laneMm: 41, headMm: 50, floorMm: 8, leafTopMm: 56, leafBottomMm: 10 } as const;

/**
 * Sliding wardrobe door gear, one variant per system: bottom-running (rollers on a track on the base, a guide in the head
 * track) or top-hung (hangers running in the head track, a guide on the base), on two tracks (leaves alternate back and
 * front) or three (three leaves, one on each). `track` is how much room each takes (sliding-doors.ts reads it).
 */
export const SLIDING_TRACK_ENTRY: HardwareEntry = {
  key: 'slidingTrack',
  category: 'track',
  name: 'Sliding door track set',
  unit: 'set',
  mountsOn: ['top', 'base', 'door'],
  sizesMm: [1200, 1500, 1800, 2000, 2400, 3000],
  defaultVariant: 'double-track',
  variants: [
    { key: 'double-track', name: 'Bottom-running 2-track gear', sizeLabel: '2-track, bottom-running (up to 50 kg/leaf)', loadKg: 50,
      sizesMm: [1200, 1500, 1800, 2000, 2400, 3000], use: 'Rollers carry each leaf on a track on the base; the head track only guides', track: { ...BOTTOM_RUNNING, tracks: 2 } },
    { key: 'triple-track', name: 'Bottom-running 3-track gear', sizeLabel: '3-track, bottom-running (3-leaf wardrobe)', loadKg: 50,
      sizesMm: [1800, 2400, 3000], use: 'Three leaves, one on each track, so any leaf passes the other two', track: { ...BOTTOM_RUNNING, tracks: 3 } },
    { key: 'top-hung-double', name: 'Top-hung 2-track gear', sizeLabel: '2-track, top-hung (up to 40 kg/leaf)', loadKg: 40,
      sizesMm: [1200, 1500, 1800, 2000, 2400, 3000], use: 'Hangers carry each leaf from the head track; a low guide on the base keeps it plumb', track: { ...TOP_HUNG, tracks: 2 } },
    { key: 'top-hung-triple', name: 'Top-hung 3-track gear', sizeLabel: '3-track, top-hung (3-leaf wardrobe)', loadKg: 40,
      sizesMm: [1800, 2400, 3000], use: 'Three hung leaves, one on each track', track: { ...TOP_HUNG, tracks: 3 } },
  ],
  rules: {
    clearanceMm: { frontSetback: 82, topDrop: 44, bottomGap: 18, reveal: 3, standoff: 41 },
    boardThicknessMm: { min: 16, max: 25, standard: [18, 19] },
    minCarcassDepthMm: 550,
    maxLeafMm: { width: 1200, height: 2600 },
    minLeafWidthMm: 450,
    overlapMm: 30,
    maxSpanMm: 3000,
    edgeInsetMm: 50,
    maxSpacingMm: 400,
    costEur: 95,
  },
  drilling: [
    { reference: 'front-edge', lineMm: 41, pitchMm: 350, face: 'inside', kind: 'pilot', dMm: 2.5, depthMm: 12 },
  ],
  fixings: [
    { target: 'top', fromFace: 'inside', fastenerKind: 'screw', size: '4 × 16', qtyPerUnit: 6, pilotHole: { kind: 'pilot', dMm: 2.5, depthMm: 12 } },
    { target: 'base', fromFace: 'inside', fastenerKind: 'screw', size: '4 × 16', qtyPerUnit: 6, pilotHole: { kind: 'pilot', dMm: 2.5, depthMm: 12 } },
  ],
  motion: {
    kind: 'slide',
    axis: 'x',
    travelRatio: 0.5,
  },
  assembly: {
    stage: 'doors',
    tools: ['drill', 'pozidriv', 'level'],
    cue: 'Screw up level along its length',
    requires: ['top', 'carcass', 'inside', 'drawer-test'],
    phase: 'before-place',
    adjustAxes: ['height', 'side'],
    approachFrom: [0, -1, 0],
    instructions: {
      title: 'Fix the sliding-door tracks and hang the leaves',
      summary: 'Screw the head track under the top and the bottom track onto the base, hook the leaves in, and level them.',
      drill: 'Pre-drill Ø2.5 × 12 mm pilot holes along the 41 mm track centreline under the top and on the base.',
      place: 'Bottom-running: tilt each leaf into the head track and drop its rollers onto the bottom track. Top-hung: hook its hangers into the head track and lower it into the guide.',
      fix: 'Turn the roller (or hanger) height screws until each leaf runs plumb against the side, then set the soft-close dampers to catch it.',
    },
  },
  display: {
    model3d: {
      family: 'sliding-track',
      primitives: [
        { shape: 'channel', sizeMm: [1800, 44, 82], offsetMm: [0, -22, 0], axis: 'x', lod: 'all' },
        { shape: 'channel', sizeMm: [1800, 12, 62], offsetMm: [0, 6, 0], axis: 'x', lod: 'all' },
      ],
      approachVector: [0, -1, 0],
    },
    drawingMark: { symbol: 'track-line', strokeDash: [8, 3], label: 'Sliding track' },
    listLine: { label: 'Sliding door track set', unit: 'set', defaultSpec: '2-track aluminium profile + rollers' },
  },
  source: 'Generic wardrobe sliding door gear planning values (82 mm 2-track depth at 41 mm between leaf planes, 44 mm head guide and 12 mm bottom track for bottom-running gear, 50 mm head track and 8 mm guide for top-hung gear, 1200–3000 mm cut-to-length aluminium track, leaves 450–1200 × up to 2600 mm, 30 mm overlap, up to 50 kg a leaf bottom-running and 40 kg top-hung) — EN 1527 / generic millwork practice. Check the maker\'s planning dimensions before production.',
};

/** A soft-close damper for a sliding leaf: one at each end of its run, clipped into the head track. */
export const SLIDING_DAMPER_ENTRY: HardwareEntry = {
  key: 'slidingDamper',
  category: 'track',
  name: 'Sliding door soft-close damper',
  unit: 'pc',
  mountsOn: ['top', 'door'],
  sizesMm: [150],
  rules: {
    clearanceMm: {},
    boardThicknessMm: { min: 16, max: 25, standard: [18, 19] },
    ratedLoadKg: 50,
    costEur: 14,
  },
  drilling: [],
  // It clips into the head track; its activator's screws come with it and go into the leaf's top rail or edge.
  fixings: [],
  assembly: {
    stage: 'doors',
    tools: ['pozidriv'],
    cue: 'Clip into the head track, activator on the leaf',
    requires: ['top', 'carcass', 'inside', 'drawer-test'],
    phase: 'adjust',
    approachFrom: [0, -1, 0],
    instructions: {
      title: 'Fit the soft-close dampers',
      summary: 'Clip a damper into the head track at each end of every leaf\'s run and screw its activator to the leaf\'s top edge.',
      place: 'Slide the leaf to the end of its run, mark where the activator meets the damper, and clip the damper in there.',
      fix: 'Run each leaf to both ends: it should slow and close the last few centimetres on its own.',
    },
  },
  display: {
    model3d: {
      family: 'sliding-damper',
      primitives: [
        { shape: 'box', sizeMm: [150, 14, 18], lod: 'all' },
        { shape: 'cylinder', sizeMm: [8, 90, 8], offsetMm: [0, 0, 0], axis: 'x', lod: 'make' },
        { shape: 'box', sizeMm: [30, 10, 12], offsetMm: [60, 10, 0], lod: 'studio' },
      ],
      approachVector: [0, -1, 0],
    },
    drawingMark: { symbol: 'track-line', label: 'Soft-close damper' },
    listLine: { label: 'Sliding door soft-close damper', unit: 'pc', defaultSpec: 'Clip-in damper with activator, 2 per leaf' },
  },
  source: 'Generic sliding door soft-close: one damper with its activator at each end of a leaf\'s run, rated to the leaf weight of its gear — generic millwork practice.',
};

/** The aluminium frame of a sliding leaf: upright handle profiles, top and bottom rails and transoms round its infill. */
export const SLIDING_PROFILE_ENTRY: HardwareEntry = {
  key: 'slidingProfile',
  category: 'track',
  name: 'Aluminium sliding door profile',
  unit: 'm',
  mountsOn: ['door'],
  sizesMm: [2700, 5400],
  rules: {
    clearanceMm: {},
    boardThicknessMm: { min: 4, max: 10, standard: [4, 10] },
    frameProfileMm: { stileMm: 44, railMm: 36, transomMm: 24, depthMm: 32, infillMm: { board: 10, glass: 4 }, engageMm: 8 },
    costEur: 11,
  },
  drilling: [],
  // The rails are screwed through the handle profiles into their own screw channels, with screws that come with the
  // profile: nothing goes into the infill.
  fixings: [],
  assembly: {
    stage: 'doors',
    tools: ['pozidriv'],
    cue: 'Square the frame round its infill',
    requires: ['top', 'carcass', 'inside', 'drawer-test'],
    phase: 'before-place',
    approachFrom: [0, 0, 1],
    instructions: {
      title: 'Frame the sliding leaves',
      summary: 'Press the infill panels into the handle profiles, add the transoms between panels, and screw the top and bottom rails through the profiles\' screw channels.',
      place: 'Lay the leaf flat, slide each panel into the profiles with its gasket, and set the transoms at their marks.',
      fix: 'Screw the rails through the profiles and check the diagonals match before hanging the leaf.',
    },
  },
  display: {
    model3d: {
      family: 'frame-profile',
      primitives: [
        { shape: 'box', sizeMm: [44, 400, 32], lod: 'all' },
        { shape: 'box', sizeMm: [30, 400, 4], offsetMm: [7, 0, 14], lod: 'make' },
        { shape: 'box', sizeMm: [10, 400, 10], offsetMm: [-10, 0, -8], lod: 'studio' },
      ],
      approachVector: [0, 0, 1],
    },
    drawingMark: { symbol: 'rail-bar', label: 'Aluminium profile' },
    listLine: { label: 'Aluminium sliding door profile', unit: 'm', defaultSpec: 'Handle profile, rails and transoms, cut to length' },
  },
  source: 'Generic aluminium wardrobe door frame (44 mm handle profile, 36 mm rails, 24 mm transoms, 32 mm deep, 10 mm board or 4 mm mirror and glass infill) — generic millwork practice. Check the maker\'s profile sections before production.',
};
