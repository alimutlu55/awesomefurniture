import type { HardwareEntry } from './hardware-types';

/**
 * Concealed gear: every track is let into a groove, flush, so nothing of it shows with the doors shut.
 * Bottom-running: the running track pressed into a 14 mm wide, 6 mm deep groove in the base; the leaf's rollers are let into
 * its bottom edge and it stands 6 mm clear of the base; a 12 × 8 mm groove under the top takes its guide pins, 4 mm clear.
 */
const BOTTOM_RUNNING = { carriage: 'bottom', laneMm: 41, headMm: 0, floorMm: 0, leafTopMm: 4, leafBottomMm: 6,
  headGroove: { widthMm: 12, depthMm: 8 }, floorGroove: { widthMm: 14, depthMm: 6 }, minBoardUnderMm: 10 } as const;
/** Top-hung: the head track the hangers run in let into a 16 × 8 mm groove under the top (the hangers are let into the leaf's
 * top edge, 6 mm clear); a 8 × 6 mm groove in the base takes the guide that keeps the leaf plumb, 4 mm clear. */
const TOP_HUNG = { carriage: 'top', laneMm: 41, headMm: 0, floorMm: 0, leafTopMm: 6, leafBottomMm: 4,
  headGroove: { widthMm: 16, depthMm: 8 }, floorGroove: { widthMm: 8, depthMm: 6 }, minBoardUnderMm: 10 } as const;

/**
 * Sliding wardrobe door gear, one variant per system: bottom-running (rollers on a track on the base, a guide in the head
 * track) or top-hung (hangers running in the head track, a guide on the base), on two tracks (leaves alternate back and
 * front) or three (three leaves, one on each). `track` is how much room each takes (sliding-doors.ts reads it).
 */
export const SLIDING_TRACK_ENTRY = {
  key: 'slidingTrack',
  category: 'track',
  name: 'Sliding door track set',
  unit: 'set',
  mountsOn: ['top', 'base', 'door'],
  sizesMm: [1200, 1500, 1800, 2000, 2400, 3000],
  defaultVariant: 'double-track',
  variantChoice: 'alternatives',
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
    clearanceMm: { frontSetback: 82, topDrop: 4, bottomGap: 6, reveal: 3, standoff: 41 },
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
  // Nothing is drilled: each track is pressed and glued into its routed groove (an 18 mm board keeps 10 mm under it, too
  // little for a screw to bite without coming through). The grooves are routed in Make (make-sliding.ts).
  drilling: [],
  fixings: [],
  motion: {
    kind: 'slide',
    axis: 'x',
    travelRatio: 0.5,
  },
  assembly: {
    stage: 'sliding-tracks',
    tools: ['hammer', 'level'],
    cue: 'Press and glue into its groove along its length',
    requires: ['top', 'carcass', 'inside', 'drawer-test'],
    phase: 'before-place',
    adjustAxes: ['height', 'side'],
    approachFrom: [0, -1, 0],
    instructions: {
      title: 'Fit the sliding-door tracks and hang the leaves',
      summary: 'Glue the head track into its groove under the top and press the bottom track into its groove in the base, flush, then hang the leaves and level them.',
      drill: 'Nothing to drill: the grooves are routed in the top and base, one per track at 41 mm centres from the front.',
      place: 'Bottom-running: tilt each leaf into the head track and drop its rollers onto the bottom track. Top-hung: hook its hangers into the head track and lower it into the guide.',
      fix: 'Turn the roller (or hanger) height screws until each leaf runs plumb against the side, then set the soft-close dampers to catch it.',
    },
  },
  display: {
    model3d: {
      family: 'sliding-track',
      primitives: [
        { shape: 'channel', sizeMm: [1800, 8, 53], offsetMm: [0, 4, 0], axis: 'x', lod: 'all' },
        { shape: 'channel', sizeMm: [1800, 6, 55], offsetMm: [0, -3, 0], axis: 'x', lod: 'all' },
      ],
      approachVector: [0, -1, 0],
    },
    drawingMark: { symbol: 'track-line', strokeDash: [8, 3], label: 'Sliding track' },
    listLine: { label: 'Sliding door track set', unit: 'set', defaultSpec: '2-track concealed aluminium track, groove-mounted, + rollers' },
    make: { icon: 'M3 6h18M3 18h18M7 6v12M13 8v10M10 9l-3 3 3 3M17 9l3 3-3 3', name: 'Sliding door gear' },
  },
  source: 'Concealed (groove-mounted) wardrobe sliding door gear, as Häfele Slido Classic inset gear is fitted: the top track let into a groove'
    + ' under the carcass top, the bottom track pressed into a groove in the base (a 19 mm panel at least for a screwed track, an 18 mm one glued);'
    + ' leaves inset between the sides, 41 mm between leaf planes, 1200–3000 mm cut-to-length track, leaves 450–1200 × up to 2600 mm, 30 mm overlap,'
    + ' up to 50 kg a leaf bottom-running and 40 kg top-hung. Groove sizes are common practice — check the chosen maker\'s template before production.',
} satisfies HardwareEntry;

/** A soft-close damper for a sliding leaf: one at each end of its run, clipped into the head track. */
export const SLIDING_DAMPER_ENTRY = {
  key: 'slidingDamper',
  category: 'track',
  name: 'Sliding door soft-close damper',
  unit: 'pc',
  mountsOn: ['top', 'door'],
  sizesMm: [150],
  variants: [{ key: 'soft-close-damper', name: 'Sliding door soft-close damper', sizeLabel: 'Clip-in damper with activator, 2 per leaf' }],
  defaultVariant: 'soft-close-damper',
  variantChoice: 'parts',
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
    stage: 'sliding-adjust',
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
    make: { icon: 'M4 10h11v4H4zM15 12h5M18 9v6', name: 'Soft-close damper' },
  },
  source: 'Generic sliding door soft-close: one damper with its activator at each end of a leaf\'s run, rated to the leaf weight of its gear — generic millwork practice.',
} satisfies HardwareEntry;

/** The aluminium frame of a sliding leaf: upright handle profiles, top and bottom rails and transoms round its infill. */
export const SLIDING_PROFILE_ENTRY = {
  key: 'slidingProfile',
  category: 'track',
  name: 'Aluminium sliding door profile',
  unit: 'm',
  mountsOn: ['door'],
  sizesMm: [2700, 5400],
  variants: [{ key: 'leaf-profile', name: 'Aluminium sliding door profile', sizeLabel: 'Handle profile, rails and transoms, cut to length' }],
  defaultVariant: 'leaf-profile',
  variantChoice: 'parts',
  rules: {
    clearanceMm: {},
    boardThicknessMm: { min: 4, max: 10, standard: [4, 10] },
    // A slim frame, as current systems are (Raumplus S1200, IKEA PAX frames): a 19 mm face on the handle profiles and
    // rails (19 mm straight frame profile, Technik für Möbel aluminium profile catalogue), a 12 mm transom.
    frameProfileMm: { stileMm: 19, railMm: 19, transomMm: 12, depthMm: 32, infillMm: { board: 10, glass: 4 }, engageMm: 8, transomWebMm: 2 },
    costEur: 11,
  },
  drilling: [],
  // The rails are screwed through the handle profiles into their own screw channels, with screws that come with the
  // profile: nothing goes into the infill.
  fixings: [],
  assembly: {
    stage: 'sliding-leaves',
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
    make: { icon: 'M7 3h4v18H7zM11 6h6M11 18h6', name: 'Aluminium profile' },
  },
  source: 'Generic aluminium wardrobe door frame (44 mm handle profile, 36 mm rails, 24 mm transoms, 32 mm deep, 10 mm board or 4 mm mirror'
    + ' and glass infill) — generic millwork practice. Check the maker\'s profile sections before production.',
} satisfies HardwareEntry;
