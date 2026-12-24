import type { FixingSpec, HardwareEntry } from './hardware-types';
import { OWN_RUNNER } from './own-runner';
import { railMembers, runnerScrew, type RunnerGeometry, type RunnerLength } from './runner-geometry';
import { UNDER_SIDES } from './runner-under-sides';

/** The hole for a System 32 runner's rear peg: the System 32 slot nearest `PEG_IN` from the runner's rear end, in from the
 * side's front edge. */
const LINE = 37, PITCH = 32, PEG_IN = 20;
const system32 = (lengthMm: number): RunnerLength => ({
  lengthMm, boxMm: lengthMm, screwsMm: [LINE, LINE + PITCH], pegMm: LINE + Math.round((lengthMm - PEG_IN - LINE) / PITCH) * PITCH,
});

/** The app's own runner: the usual bottom-mounted pair of a flat-pack drawer. Its box is as long as it is. */
const BOTTOM_MOUNT: RunnerGeometry<'under-sides'> = {
  mounting: 'under-sides',
  lengths: [250, 270, 300, 350, 400, 450, 500, 550, 600].map(system32),
  widthLessMm: 25,
  depthBeyondMm: 10,
  underMm: 15,
  overMm: 15,
  setbackMm: 2,
  wallMm: { min: 16, max: 25 },
  bottomUpMm: 12,
  railMm: 30,
  opens: 1,
  cabinet: { belowBoxMm: 7.5, slotMm: PITCH, screwMm: { d: 4, length: 12 }, screwHole: { dMm: 2.5, depthMm: 12 }, pegHole: { dMm: 5, depthMm: 12 } },
  // The hook midway through an 18 mm back.
  hold: { hook: { inMm: 9, dMm: 6, depthMm: 10 }, pin: { insideMm: 15, behindMm: 30, dMm: 10 } },
};
/** The screws a hidden runner of this length goes on with, in from the cabinet's front edge: two at the front and one or two at
 * the back. The sheet draws one more, lower and further back, in 550 and 600 and gives it no dimension, so it is left out. */
const hiddenScrews = (lengthMm: number): readonly number[] => [LINE, LINE + PITCH, ...lengthMm < 300 ? [197] : lengthMm < 380 ? [261] : [261, 293]];
/**
 * A hidden runner with a damper, by Blum's sheets for MOVENTO 760H: the technical data sheet TD-057/2EN, page 6, and the
 * installation sheet LIT.MOV5000.09.16. The drawer inside is its opening less 42 mm (+0/-1.5) and the box 10 mm shorter than
 * the runner, which needs 3 mm behind it; the bottom's underside is 13 mm up (12 to 15) and no less than 28.5 mm over the
 * board below, with 16 mm clear under the box and 7 mm over it. Walls to 16 mm; 12 is the least in the table of the same
 * maker's TANDEM (LIT.TDM4400), which takes the same 42 mm. The cabinet screws are 3.5 x 15, 38 mm over the board below; the
 * rail's holes repeat 9 mm towards the front. How tall the rail stands is read off the drawing, and its pilot holes are the
 * app's for a screw so thick: to confirm with a workshop.
 */
const HIDDEN_MOUNT: RunnerGeometry<'under-bottom'> = {
  mounting: 'under-bottom',
  lengths: [250, 270, 300, 320, 350, 380, 400, 420, 450, 480, 500, 520, 550, 600].map(lengthMm => ({ lengthMm, boxMm: lengthMm - 10, screwsMm: hiddenScrews(lengthMm) })),
  widthLessMm: 42,
  depthBeyondMm: 3,
  underMm: 16,
  overMm: 7,
  setbackMm: 0,
  wallMm: { min: 12, max: 16 },
  bottomUpMm: 13,
  railMm: 48,
  opens: 1,
  cabinet: { belowBoxMm: 16 - 38, slotMm: 9, screwMm: { d: 3.5, length: 15 }, screwHole: { dMm: 2.5, depthMm: 12 } },
  hold: { hook: { insideMm: 7, upMm: 11, dMm: 6, depthMm: 10 }, innerScrewMm: 18 },
};
/** The one that carries 60 kg, MOVENTO 766H on the same page: planned as the 760H to the digit, sold from 450 mm, and held at
 * the back by more screws the longer it is. */
const heavyScrews = (lengthMm: number): readonly number[] => [LINE, LINE + PITCH, 261, 293, ...lengthMm < 500 ? [] : lengthMm < 650 ? [357] : [357, 453]];
const HEAVY_MOUNT: RunnerGeometry<'under-bottom'> = {
  ...HIDDEN_MOUNT,
  lengths: [450, 500, 520, 550, 580, 600, 650, 700, 750].map(lengthMm => ({ lengthMm, boxMm: lengthMm - 10, screwsMm: heavyScrews(lengthMm) })),
};
/** A pair 450 to 500 mm long with its two locking devices, before VAT: 42.64 euro with 19% VAT for 450 mm and 48.35 with 22%
 * for 500 (galaxus.de, galaxus.it, December 2026), and 3.51 pounds for the locking devices (blum.org.uk, December 2026). To
 * confirm with a workshop. */
const HIDDEN_PAIR_EUR = 40;
/** The same of the 766H: 59.66 euro with 19% VAT for 500 mm with the locking devices (galaxus.de), and 36.23 pounds without
 * for 450 (blum.org.uk), December 2026. To confirm with a workshop. */
const HEAVY_PAIR_EUR = 48;
const { cabinet: CABINET, lengths: LENGTHS, hold: { hook: HOOK, pin: PIN } } = BOTTOM_MOUNT, SHOWN_LENGTH = 450;
const RAILS = railMembers(UNDER_SIDES.rails(BOTTOM_MOUNT, BOTTOM_MOUNT.wallMm.min)), WORDS = UNDER_SIDES.instructions(BOTTOM_MOUNT);

/** The share of its length a drawer or a pull-out is shown open by: enough to see into it. */
export const SHOWN_OPEN = .7;

/** The screws an applied front goes on with, the usual first: a 4 × 30 through a 12 mm wall would come out of an 18 mm front. */
const FRONT_SCREWS = [30, 25] as const;
/** The one that stays 1 mm inside a front `frontMm` thick, through a wall `wallMm` thick. */
export const drawerFrontScrew = (wallMm: number, frontMm: number): string =>
  `4 × ${FRONT_SCREWS.find(length => length - wallMm <= frontMm - 1 + 1e-6) ?? FRONT_SCREWS.at(-1)!}`;

/** An applied front is screwed on from inside its drawer's box, whatever the box runs on. */
export const DRAWER_FRONT_FIXING: FixingSpec = {
  target: 'front',
  fromFace: 'inside',
  fastenerKind: 'screw',
  size: `4 × ${FRONT_SCREWS[0]}`,
  qtyPerUnit: 2,
  purpose: 'drawer-front',
  pilotHole: { kind: 'pilot', dMm: 2.5, depthMm: 12 },
};

/**
 * Bottom-mounted drawer runners (System 32), as knock-down drawers are hung: a pair of rails screwed to the cabinet
 * sides only, two screws at the front, a peg at the rear in a System 32 hole. The drawer box rests on the rails: a hook
 * at the rail's rear end engages the box's back, and a pin at its front comes up through the box's bottom, where a
 * locking plate and lever (DRAWER_LOCK_ENTRY) hold it. Nothing is screwed into the drawer box.
 * Every dimension is in millimetres (mm). What a drawer is built round is its product's (`runner`, runner-geometry.ts): the
 * entry's own rules, holes and motion below are the app's runner's, read from it.
 */
export const RUNNER_ENTRY = {
  key: 'runner',
  category: 'runner',
  name: 'Drawer runners, bottom-mounted',
  unit: 'pair',
  mountsOn: ['side', 'partition', 'drawer-box', 'front'],
  sizesMm: LENGTHS.map(l => l.lengthMm),
  // Bottom-mounted roller and ball runners for knock-down drawers are commonly rated about 25 kg a pair.
  variants: [{ key: 'bottom-mount', name: 'Drawer runners, bottom-mounted', sizeLabel: '450 mm bottom-mounted, rear hook and front lock', loadKg: 25, runner: BOTTOM_MOUNT },
    { key: 'hidden-mount', name: 'Drawer runners, hidden, soft close', sizeLabel: '450 mm hidden, soft close, with two locking devices', loadKg: 40, softClose: true, priceEur: HIDDEN_PAIR_EUR,
      boardThicknessMm: { min: 16, max: 25 }, sheet: 'Blum MOVENTO 760H, technical data sheet TD-057/2EN', runner: HIDDEN_MOUNT },
    { key: 'hidden-mount-60', name: 'Drawer runners, hidden, soft close, 60 kg', sizeLabel: '450 mm hidden, soft close, 60 kg, with two locking devices', loadKg: 60, softClose: true,
      priceEur: HEAVY_PAIR_EUR, boardThicknessMm: { min: 16, max: 25 }, sheet: 'Blum MOVENTO 766H, technical data sheet TD-057/2EN', runner: HEAVY_MOUNT }],
  defaultVariant: 'bottom-mount',
  variantChoice: 'alternatives',
  ownVariant: OWN_RUNNER,
  collection: { key: 'drawer-runners', label: 'Drawer runners' },
  rules: {
    clearanceMm: {
      // Between the box side and the cabinet side, where the rail stands.
      side: UNDER_SIDES.sideGapMm(BOTTOM_MOUNT, BOTTOM_MOUNT.wallMm.min),
      frontSetback: LINE,
      rearGap: BOTTOM_MOUNT.depthBeyondMm,
      // Under the box side: the rail's foot the box rests on.
      bottomGap: BOTTOM_MOUNT.underMm,
      standoff: BOTTOM_MOUNT.setbackMm,
    },
    boardThicknessMm: { min: 16, max: 25, standard: [18, 25] },
    // The shortest runner, the gap behind it and a 6 mm back.
    minCarcassDepthMm: LENGTHS[0]!.lengthMm + BOTTOM_MOUNT.depthBeyondMm + 6,
    systemLineMm: LINE,
    pitchMm: PITCH,
    costEur: 12,
  },
  drilling: [
    // The rail's front bracket: two screws on the System 32 line, one step apart, in pilot holes.
    { reference: 'system32', lineMm: LINE, pitchMm: PITCH, face: 'inside', kind: 'runner', ...CABINET.screwHole, stationsMm: LENGTHS[0]!.screwsMm.map(mm => mm - LINE) },
    // The rail's rear peg: a System 32 hole this far in from the rail's rear end (to the nearest slot).
    { reference: 'rear-edge', lineMm: LINE, pitchMm: PITCH, face: 'inside', kind: 'runner', ...CABINET.pegHole!, stationsMm: [PEG_IN] },
    // The box back's hook hole, drilled up into its lower edge over the middle of each box side, this far in from its rear
    // face: the rail's rear hook comes up into it from below as the drawer is lowered on.
    { reference: 'rear-edge', lineMm: HOOK.inMm, face: 'bottom', kind: 'runner', dMm: HOOK.dMm, depthMm: HOOK.depthMm },
    // The front pin's hole through the box bottom, this far behind the box front's inner face.
    { reference: 'front-edge', lineMm: PIN.behindMm, face: 'bottom', kind: 'runner', dMm: PIN.dMm, depthMm: 0 },
  ],
  fixings: [
    {
      target: 'side',
      fromFace: 'inside',
      fastenerKind: 'screw',
      size: runnerScrew(BOTTOM_MOUNT),
      qtyPerUnit: 4,
      purpose: 'runner-mount',
      pilotHole: { kind: 'runner', ...CABINET.screwHole },
    },
    DRAWER_FRONT_FIXING,
  ],
  motion: { kind: 'telescope', axis: 'z', extensionRatio: BOTTOM_MOUNT.opens, openPullRatio: SHOWN_OPEN, members: RAILS },
  assembly: {
    stage: 'drawer-runners',
    tools: ['pozidriv', 'level'],
    cue: 'Rear peg in its hole, level, two screws at the front',
    requires: ['carcass', 'partitions', 'drawer-back'],
    phase: 'after-place',
    testsTravel: true,
    approachFrom: [0, 0, 1],
    instructions: {
      title: 'Mount the drawer runners',
      summary: WORDS.steps['drawer-runners']!.summary,
      drill: 'On the 37 mm line at the runner\'s height: two Ø2.5 mm pilot holes at the front (37 and 69 mm in) for the screws, one Ø5 mm hole near the rear for the peg.',
      place: 'Hook the rear peg into its hole, rest the rail level and line its front bracket up with the two holes.',
      fix: WORDS.fix,
    },
  },
  display: {
    model3d: {
      family: 'runner-telescope',
      primitives: RAILS.map((rail, i) => ({ shape: 'channel', axis: 'z', lod: i ? 'make' : 'all', offsetMm: [rail.xOffsetMm ?? 0, 0, 0],
        sizeMm: [BOTTOM_MOUNT.widthLessMm / 2, rail.heightMm!, Math.floor(SHOWN_LENGTH * rail.lengthRatio!)] })),
      approachVector: [0, 0, 1],
    },
    drawingMark: {
      symbol: 'runner-dashed',
      strokeDash: [4, 3],
      label: 'Runner',
    },
    listLine: {
      label: 'Drawer runners',
      unit: 'pair',
      defaultSpec: '450 mm bottom-mounted, rear hook and front lock',
      specInName: true,
    },
    make: { icon: 'M3 9h18v6H3zM3 12h18', name: 'Runners, pair' },
  },
  source: 'Bottom-mounted knock-down drawer runners: screwed to the cabinet only on the System 32 37 mm line (two front screws, '
    + 'rear peg), the box hooked on at the back and locked at the front; 12.5 mm side clearance, 250–600 mm lengths. '
    + 'Common practice for flat-pack drawers; check the maker\'s template before drilling.',
} satisfies HardwareEntry;

/**
 * The front lock of a bottom-mounted runner: a locking plate under the drawer bottom over the runner's front pin, and a
 * lever screwed onto the pin and turned, so the drawer cannot lift off its runners. One plate and one lever a side.
 */
export const DRAWER_LOCK_ENTRY = {
  key: 'drawerLock',
  category: 'runner',
  name: 'Drawer front lock',
  unit: 'pc',
  mountsOn: ['drawer-box'],
  sizesMm: [35],
  variantChoice: 'parts',
  variants: [
    { key: 'plate', name: 'Locking plate, laid under the drawer bottom over the runner pin', sizeLabel: 'plate', label: 'Locking plate', sizeText: '', sizesMm: [60] },
    { key: 'lever', name: 'Locking lever, screwed onto the runner pin and turned', sizeLabel: 'lever', label: 'Locking lever', sizeText: '', sizesMm: [35] },
  ],
  defaultVariant: 'lever',
  rules: {
    clearanceMm: {},
    boardThicknessMm: { min: 3, max: 8, standard: [6] },
    costEur: 0.4,
  },
  drilling: [],
  fixings: [],
  assembly: {
    stage: 'drawer-lock',
    tools: ['hand'],
    cue: 'By hand: screw up onto the pin, turn to lock',
    requires: ['drawers'],
    phase: 'after-place',
    // A plate laid over a pin or a lever turned onto it: half a minute, not a pair of runners' ten.
    minutes: .5,
    approachFrom: [0, -1, 0],
    instructions: {
      title: 'Lock the drawers to the runners',
      summary: 'Screw a locking lever onto each front pin under the drawer and turn it to lock the drawer to its runners.',
      place: 'Lay a locking plate under the bottom over each front pin as the drawer goes on.',
      fix: 'Screw the lever up onto the pin by hand and turn it until it locks.',
    },
  },
  display: {
    model3d: {
      family: 'fastener',
      primitives: [
        { shape: 'box', sizeMm: [60, 2, 18], offsetMm: [0, 0, 0], axis: 'y', lod: 'all' },
        { shape: 'cylinder', sizeMm: [8, 12, 8], offsetMm: [0, -7, 0], axis: 'y', lod: 'make' },
      ],
      approachVector: [0, -1, 0],
    },
    drawingMark: { symbol: 'connector-cross', label: 'Lock' },
    listLine: { label: 'Drawer front lock', unit: 'pc', defaultSpec: 'locking plate and lever', specInName: true },
    make: { icon: 'M4 10h16v3H4zM12 13v4M9 17h7', name: 'Drawer lock' },
  },
  source: 'Front locking device of bottom-mounted knock-down drawer runners: a plate over the runner\'s front pin under the drawer bottom '
    + 'and a lever screwed onto the pin — common flat-pack practice.',
} satisfies HardwareEntry;

/**
 * The locking devices of a hidden runner: a left and a right one, screwed under the drawer to the back of its front, over the
 * front ends of the runners, which they click onto as the drawer is pushed home. Set out by their maker's template, so no
 * holes are given for them. They come with the pair as it is priced (drawer runners), so they cost nothing here.
 */
export const DRAWER_CATCH_ENTRY = {
  key: 'drawerCatch',
  category: 'runner',
  name: 'Drawer locking device',
  unit: 'pc',
  mountsOn: ['drawer-box'],
  sizesMm: [75],
  variantChoice: 'parts',
  variants: [
    { key: 'left', name: 'Locking device, left', sizeLabel: 'left', label: 'Locking device, left', sizeText: '', sizesMm: [75] },
    { key: 'right', name: 'Locking device, right', sizeLabel: 'right', label: 'Locking device, right', sizeText: '', sizesMm: [75] },
  ],
  defaultVariant: 'left',
  rules: {
    clearanceMm: {},
    boardThicknessMm: { min: 12, max: 25, standard: [15, 16, 18] },
    costEur: 0,
  },
  drilling: [],
  // Two wood screws 3.5 mm thick each (LIT.MOV5000.09.16: "#6 wood screw"). Their lengths, which the sheet leaves open, stay
  // inside the front they go into: to confirm with a workshop.
  fixings: [{ target: 'drawer-box', fromFace: 'back', fastenerKind: 'screw', size: '3.5 × 15', thin: { belowMm: 15, size: '3.5 × 12' }, qtyPerUnit: 2 }],
  assembly: {
    stage: 'drawers',
    tools: ['drill', 'pozidriv'],
    cue: 'With the maker\'s template, in the front corners under the drawer: a left and a right one',
    requires: ['drawer-runners'],
    phase: 'before-place',
    minutes: 1.5,
    approachFrom: [0, 0, -1],
    instructions: {
      title: 'Screw on the locking devices',
      summary: 'Screw a left and a right locking device under each drawer to the back of its front, with the maker\'s template.',
      drill: 'Pilot holes Ø2.5 mm through the maker\'s template, which holds the bit at its angle.',
      place: 'Lay the maker\'s template into the front corner under the drawer and set the locking device where it shows.',
      fix: 'Screw each to the back of the drawer front with two 3.5 mm wood screws, through the pilot holes of the maker\'s template.',
    },
  },
  display: {
    model3d: {
      family: 'fastener',
      primitives: [{ shape: 'box', sizeMm: [46, 11, 62], offsetMm: [0, 0, -31], axis: 'z', lod: 'all' }],
      approachVector: [0, 0, -1],
    },
    drawingMark: { symbol: 'connector-cross', label: 'Locking device' },
    listLine: { label: 'Drawer locking device', unit: 'pc', defaultSpec: 'left and right, set out with the maker\'s template', specInName: true },
    make: { icon: 'M4 6h16v3H4zM7 9h10v9H9l-2-3zM12 12v3', name: 'Locking device' },
  },
  source: 'Locking devices T51.7601 L and R of Blum MOVENTO 760H (TD-057/2EN, LIT.MOV5000.09.16), ordered beside the runners and screwed on with the '
    + 'drilling template T65.1000.02.',
} satisfies HardwareEntry;
