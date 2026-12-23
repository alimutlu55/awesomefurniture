import type { Bore, RunnerMounting } from './runner-geometry';

/** A runner under the bottom holds the box by a hook in the rear face of its back, and at its front by a locking device
 * screwed to the drawer (`drawerCatch`), which says itself where it goes. */
export interface HookAndCatch {
  /** The hook's hole, forward into the back from behind: in from the side's inner face, and up from the bottom's underside. */
  readonly hook: Bore & { readonly insideMm: number; readonly upMm: number };
  /** Behind a front that stands inside the cabinet the runner starts at that front, not at the cabinet's edge, and its first
   * screw goes this far behind it: the frontmost of the rail's holes. */
  readonly innerScrewMm: number;
}

/** The rail's holes repeat this many times towards the front from the one its sheet dimensions. */
const NEXT_HOLES = 2;
/** What of the runner is only drawn, millimetres, read off the drawing of its section (no sheet dimensions it): the web on
 * the cabinet's side, the foot under the box's side (this far clear of it), and the member under the bottom, across from the
 * side's inner face. */
const WEB = 1.5, FOOT = { across: 57, up: 10, clear: 2 }, MEMBER = { from: 1, to: 41 };
/** The locking device stands about here, in from the side's inner face and up from its lower edge, centimetres: over the
 * front end of the runner. It is only drawn; it is screwed on where its maker's template says. */
const CATCH = { inside: 2.4, up: .5 };

/**
 * The runner stands under the drawer's bottom, between its sides, so nothing of it is seen beside an open drawer: a hook at
 * its rear end goes into the box's back, two locking devices under the front click onto it. The sheet measures the drawer
 * inside, between its sides, so a box with thinner walls stands further from the cabinet.
 */
export const UNDER_BOTTOM: RunnerMounting<'under-bottom'> = {
  name: 'Hidden under the bottom, hooked into the back, locked at the front',
  listed: 'pairs hidden under the drawer bottom, hooked into its back, with two locking devices at its front',
  lockedBy: 'drawerCatch',
  bottomSeat: 'rebated',
  sideGapMm: (runner, wallMm) => runner.widthLessMm / 2 - wallMm,
  rails(runner) {
    const inside = runner.widthLessMm / 2, top = runner.underMm + runner.bottomUpMm, foot = Math.min(FOOT.up, runner.underMm - FOOT.clear);
    return [
      { role: 'cabinet', acrossMm: [0, WEB], upMm: [0, runner.railMm], lengthRatio: 1 },
      { role: 'cabinet', acrossMm: [WEB, FOOT.across], upMm: [0, foot], lengthRatio: 1 },
      { role: 'drawer', acrossMm: [inside + MEMBER.from, inside + MEMBER.to], upMm: [foot, top - .5], lengthRatio: 1 },
    ];
  },
  startsAt: ({ edge, front }) => Math.min(edge, front),
  cabinetHoles({ cabinet: { slotMm, screwHole }, hold: { innerScrewMm } }, { screwsMm }, { edge, front, inner }, onStrip) {
    // The holes stand a fixed way apart, so all of them move with the first: on the cabinet's edge it is the rearmost of
    // its group with the next ones before it, behind an inner front the frontmost with the next ones behind it.
    const from = inner ? front : Math.min(edge, front), first = inner ? innerScrewMm : screwsMm[0]!, step = (inner ? -slotMm : slotMm) / 10;
    const groups = screwsMm.map(mm => Array.from({ length: NEXT_HOLES + 1 }, (_, k) => from - (mm - screwsMm[0]! + first) / 10 + k * step));
    // A strip ends behind the hinges, short of the rail's first holes: that screw goes in one of the next group's.
    return groups.map((places, k) => ({ bore: screwHole, places: onStrip ? [...places, ...groups[k + 1] ?? []] : places }));
  },
  holds({ hold: { hook } }, { side, back, bottom, front, left }) {
    const inward = (cm: number) => left ? side.x1 + cm : side.x0 - cm;
    return {
      holes: [{ on: 'back', kind: 'runner', at: [inward(hook.insideMm / 10), bottom.y0 + hook.upMm / 10, back.z0], axis: 2, sign: 1, d: hook.dMm, depth: hook.depthMm }],
      fittings: [{ on: 'front', kind: 'drawerCatch', at: [inward(CATCH.inside), side.y0 + CATCH.up, side.z1 > front.z0 ? front.z0 : side.z1], axis: 2, size: left ? 'left' : 'right', purpose: 'drawer-catch' }],
    };
  },
  instructions(runner) {
    const { cabinet: { screwMm, belowBoxMm }, hold: { innerScrewMm } } = runner, screw = `${screwMm.d} × ${screwMm.length}`, up = runner.underMm - belowBoxMm;
    return {
      fix: `Drive the ${screw} mm chipboard screws through the rail into the pilot holes in each cabinet side.`,
      steps: {
        'drawer-runners': {
          summary: `Screw each runner to the cabinet side through its holes ${up} mm over the board under the drawer.`,
          bench: `Hold each runner level against the cabinet side with its front end on the side's front edge, and drive its ${screw} mm chipboard screws into the pilot holes, ${up} mm over the board under the drawer. `
            + `Behind a drawer front that stands inside the cabinet, the runner starts at the back of that front: its first screw is ${innerScrewMm} mm behind it.`,
          caption: `Front end on the cabinet's edge, level · chipboard screws ${up} mm over the board below.`,
          avoid: ['Do not swap the runners: each has a left and a right; the hooks go at the back.'],
        },
        drawers: {
          summary: 'Screw the two locking devices under each drawer front, pull the runners right out, lay each drawer on them and push it home until it locks.',
          bench: 'Under each drawer, screw a locking device into each front corner, onto the back of the front, with its maker\'s template: there is a left and a right one. '
            + 'Pull both runners right out, lay the drawer on them and push it home: the hooks go into the holes in its back and both locking devices click on.',
          caption: 'Locking devices under the front, left and right · runners right out · drawer on, push it home until it clicks.',
          avoid: ['Do not set out the locking devices by eye: they are screwed on with their maker\'s template.', 'Do not let go of a drawer before both locking devices have clicked: locked on one side only, it can drop.'],
        },
        'drawer-test': {
          summary: 'Open each drawer to its stop and close it in turn: it runs smoothly, its gaps are even and neither side lifts off its runner.',
          bench: 'Open each drawer to its stop and close it. It runs smoothly, the gaps round its front are even and neither side lifts off its runner. '
            + 'To take a drawer out again, open it, squeeze both locking devices under its front and lift it off.',
          caption: 'Each drawer to its stop and home: smooth travel, even gaps, both sides locked.',
          avoid: [],
        },
      },
    };
  },
};
