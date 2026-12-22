import type { Bore, RunnerMounting } from './runner-geometry';

/** A runner under each side holds the box by a hook at its rear end and a pin at its front. */
export interface HookAndPin {
  /** The hook's hole, up into the lower edge of the box's back in line with the side: in from the back's rear face. */
  readonly hook: Bore & { readonly inMm: number };
  /** The pin's hole, up through the bottom: in from the side's inner face, and behind the front's. */
  readonly pin: { readonly insideMm: number; readonly behindMm: number; readonly dMm: number };
}

/** The foot of the cabinet's rail, under the drawer's. */
const RAIL_FOOT_MM = 3;

/**
 * The box stands on a rail under each of its sides: a hook at the rail's rear end comes up into the box's back, a pin at
 * its front up through the bottom, where a plate and a lever lock it. The sheet measures the box over its sides, and its
 * holes from the front edge of the cabinet's side.
 */
export const UNDER_SIDES: RunnerMounting<'under-sides'> = {
  name: 'On a rail under each side, hooked at the back, locked at the front',
  listed: 'bottom-mounted pairs with a rear hook and a front lock',
  lockedBy: 'drawerLock',
  bottomSeat: 'grooved',
  sideGapMm: runner => runner.widthLessMm / 2,
  rails(runner) {
    const gap = runner.widthLessMm / 2;
    return [
      { role: 'cabinet', acrossMm: [0, .8 * gap], upMm: [0, runner.railMm], lengthRatio: 1 },
      { role: 'drawer', acrossMm: [6 + .5 * gap, 6 + 1.3 * gap], upMm: [RAIL_FOOT_MM + 1, runner.underMm + 1], lengthRatio: .97 },
    ];
  },
  startsAt: ({ front }) => front,
  cabinetHoles({ cabinet: { slotMm, screwHole, pegHole } }, { screwsMm, pegMm }, { edge }, onStrip) {
    // A hole this far behind the first screw, counted in the steps its rail's own holes repeat at where they do.
    const behind = (mm: number) => slotMm ? mm / slotMm * (slotMm / 10) : mm / 10;
    // One in the way of another goes a step back at a time, or else forward.
    const first = screwsMm[0]!, steps = slotMm ? [0, -1, -2, -3, ...onStrip ? [-4, -5] : [1, 2]] : [0];
    const hole = (inMm: number, bore: Bore) => { const z = edge - first / 10 - behind(inMm - first); return { bore, places: steps.map(k => z + k * (slotMm / 10)) }; };
    // The front bracket's screws go into pilot holes; the rear peg into a hole of its own.
    return [...screwsMm.map(mm => hole(mm, screwHole)), ...pegMm !== undefined && pegHole ? [hole(pegMm, pegHole)] : []];
  },
  holds({ hold: { hook, pin } }, { side, back, bottom, left }) {
    const x = left ? side.x1 + pin.insideMm / 10 : side.x0 - pin.insideMm / 10, z = side.z1 - pin.behindMm / 10;
    return {
      holes: [
        // Midway through the back, over the middle of the side: the hook comes up into it as the drawer is lowered on.
        { on: 'back', kind: 'runner', at: [(side.x0 + side.x1) / 2, back.y0, back.z0 + hook.inMm / 10], axis: 1, sign: 1, d: hook.dMm, depth: hook.depthMm },
        { on: 'bottom', kind: 'runner', at: [x, bottom.y0, z], axis: 1, sign: 1, d: pin.dMm, depth: 0 },
      ],
      fittings: [
        { on: 'bottom', kind: 'drawerLock', at: [x, bottom.y0 - .1, z], axis: 1, size: 'plate', purpose: 'drawer-plate' },
        { on: 'bottom', kind: 'drawerLock', at: [x, bottom.y0 - .7, z], axis: 1, size: 'lever', purpose: 'drawer-lock' },
      ],
    };
  },
  instructions(runner) {
    const peg = runner.cabinet.pegHole?.dMm, screw = `${runner.cabinet.screwMm.d} × ${runner.cabinet.screwMm.length}`;
    return {
      fix: `Drive the two ${screw} mm pan-head screws through the front bracket into each cabinet side.`,
      steps: {
        'drawer-runners': {
          summary: `Screw each runner to the cabinet side with two screws at the front; its rear peg goes into its ${peg} mm hole.`,
          bench: `Hook each runner's rear peg into its ${peg} mm hole, level the rail, and fix its front bracket with two ${screw} mm screws in the pilot holes. Nothing is screwed to the drawer.`,
          caption: 'Rear peg in its hole · two screws through the front bracket · nothing on the drawer.',
          avoid: ['Do not swap the runners: each has a left and a right; the hooks go at the back.', 'Do not screw anything into the drawer box.'],
        },
        drawers: {
          summary: 'Pull the runners out, hook each drawer back onto the rear hooks and lower the front onto the front pins through the locking plates.',
          bench: 'Pull both runners out. Lay a locking plate over each front pin, hook the drawer back onto the rear hooks, and lower the front so the pins come up through the bottom and plates.',
          caption: 'Runners out · plates over the front pins · hook the back on, lower the front onto the pins.',
          avoid: ['Do not push a drawer home before both front pins are through its bottom.'],
        },
        'drawer-lock': {
          summary: 'Screw a locking lever onto each front pin under the drawer and turn it to lock the drawer to its runners.',
          bench: 'Under each drawer, screw a locking lever up onto each front pin and turn it until it locks. The drawer can no longer lift off its runners.',
          caption: 'Under each drawer: lever onto each front pin, turn to lock.',
          avoid: ['Do not use a tool on the levers: turn them by hand.'],
        },
        'drawer-test': {
          summary: 'Open and close each drawer in turn to check smooth travel, parallel reveals and that both locks hold.',
          bench: 'Open and close each drawer. The cabinet rails stay fixed and the drawer rails travel with the box. Check smooth travel, equal gaps and that both locks hold.',
          caption: 'Open and close each drawer: smooth travel, even gaps, both locks holding.',
          avoid: [],
        },
      },
    };
  },
};
