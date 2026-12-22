import type { Fitting, Hole } from '../make/make-joints';
import type { MotionMemberSpec } from './hardware-types';

/**
 * A drawer runner as its maker's sheet gives it: the box it takes, where it is fixed, how far it opens. Millimetres.
 *
 * It is data of the product (`HardwareVariantSpec.runner`), stated once for each runner; `pieceRunner` (piece-runner.ts)
 * gives the one a piece's drawers run on, and everything that draws, cuts or drills a drawer asks it. What the numbers mean
 * for a box, how its width follows from the opening and what holds it, is said by the runner's mounting: one entry in
 * RUNNER_MOUNTINGS for each way a runner carries a drawer, never a branch on a product.
 */
export interface RunnerGeometry extends PullOutSlides {
  readonly mounting: RunnerMountingKey;
  /** The lengths it is sold in, the shortest first. */
  readonly lengths: readonly RunnerLength[];
  /** The opening less this is the box's width: which of the box's widths, its mounting says. */
  readonly widthLessMm: number;
  /** Room under the box, down to the board below it, and over the box, up to the board or the front's edge above it. */
  readonly underMm: number;
  readonly overMm: number;
  /** How far behind the cabinet's front edge the box starts where its front lies on that edge. */
  readonly setbackMm: number;
  /** The drawer walls it takes. The cabinet sides it is screwed to are the product's `boardThicknessMm`. */
  readonly wallMm: { readonly min: number; readonly max: number };
  /** The bottom's underside, over the lower edge of the box's sides. */
  readonly bottomUpMm: number;
  /** How tall the cabinet's rail stands on the board under the drawer. */
  readonly railMm: number;
  /** In the cabinet's side: the holes' line, this far under the box; the step its rail's own holes repeat at, so one in
   * another part's way can go a step along (0: each has one place); the screws, their pilot holes and the rear peg's hole. */
  readonly cabinet: {
    readonly belowBoxMm: number;
    readonly slotMm: number;
    readonly screwMm: { readonly d: number; readonly length: number };
    readonly screwHole: Bore;
    readonly pegHole: Bore;
  };
  /** What its mounting holds the box by. */
  readonly hold: HookAndPin;
}

/** A runner under each side holds the box by a hook at its rear end and a pin at its front. */
export interface HookAndPin {
  /** The hook's hole, up into the lower edge of the box's back in line with the side: in from the back's rear face. */
  readonly hook: Bore & { readonly inMm: number };
  /** The pin's hole, up through the bottom: in from the side's inner face, and behind the front's. */
  readonly pin: { readonly insideMm: number; readonly behindMm: number; readonly dMm: number };
}

interface Bore { readonly dMm: number; readonly depthMm: number }

/** One length of a runner and what goes with it: the box built on it, front to back, and its holes in the cabinet's side,
 * in from the side's front edge. */
export interface RunnerLength {
  readonly lengthMm: number;
  readonly boxMm: number;
  readonly screwsMm: readonly number[];
  readonly pegMm: number;
}

/** What anything that pulls out runs on, front to back: a drawer's runners, or the slides a set bought whole comes on. */
export interface PullOutSlides {
  readonly lengths: readonly { readonly lengthMm: number }[];
  /** The depth it needs in the cabinet beyond its own length. */
  readonly depthBeyondMm: number;
  /** The share of its length it comes out by: 1 is full extension. */
  readonly opens: number;
}

/** The ways a runner carries a drawer. */
export type RunnerMountingKey = 'under-sides';

/** A board of a box, by its faces. Centimetres, as Make sets boards out. */
interface BoxBoard { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z0: number; readonly z1: number }
/** The box on one of its two runners: the side over it, and the back and the bottom that side meets. */
export interface BoxOnRunner { readonly side: BoxBoard; readonly back: BoxBoard; readonly bottom: BoxBoard; readonly left: boolean }
type HeldPart = { readonly on: 'back' | 'bottom' };
/** What holds the box to one runner: the holes bored in it, and the parts fitted to it. */
export interface RunnerHold {
  readonly holes: readonly (HeldPart & Omit<Hole, 'board' | 'of'>)[];
  readonly fittings: readonly (HeldPart & Omit<Fitting, 'boards'>)[];
}

export interface RunnerMounting {
  readonly name: string;
  /** From the face the runner is screwed to, to the box's side, for a box with walls `wallMm` thick. */
  sideGapMm(runner: RunnerGeometry, wallMm: number): number;
  /** Its rails, the one that stays on the cabinet first. */
  rails(runner: RunnerGeometry): readonly MotionMemberSpec[];
  holds(runner: RunnerGeometry, box: BoxOnRunner): RunnerHold;
  /** How it is put on, in words. */
  instructions(runner: RunnerGeometry): RunnerInstructions;
}

/** Putting a pair of runners on, said with the numbers of its sheet: in a sentence, what to drive, and all of it as someone
 * at the bench does it. */
export interface RunnerInstructions { readonly summary: string; readonly fix: string; readonly bench: string }

/** The foot of the cabinet's rail, under the drawer's. */
const RAIL_FOOT_MM = 3;

export const RUNNER_MOUNTINGS: Readonly<Record<RunnerMountingKey, RunnerMounting>> = {
  /** The box stands on a rail under each of its sides: a hook at the rail's rear end comes up into the box's back, a pin at
   * its front up through the bottom, where a plate and a lever lock it. The sheet measures the box over its sides. */
  'under-sides': {
    name: 'On a rail under each side, hooked at the back, locked at the front',
    sideGapMm: runner => runner.widthLessMm / 2,
    rails: runner => [
      { role: 'cabinet', ratio: 0, heightMm: runner.railMm, lengthRatio: 1, xOffsetMm: 0 },
      { role: 'drawer', ratio: 1, heightMm: runner.underMm - RAIL_FOOT_MM, lengthRatio: 0.97, xOffsetMm: 6 },
    ],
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
    instructions: runner => {
      const peg = runner.cabinet.pegHole.dMm, screw = runnerScrew(runner);
      return {
        summary: `Screw each runner to the cabinet side with two screws at the front; its rear peg goes into its ${peg} mm hole.`,
        fix: `Drive the two ${screw} mm pan-head screws through the front bracket into each cabinet side.`,
        bench: `Hook each runner's rear peg into its ${peg} mm hole, level the rail, and fix its front bracket with two ${screw} mm screws in the pilot holes. Nothing is screwed to the drawer.`,
      };
    },
  },
};

/** The mounting a runner is built on. */
export const mountingOf = (runner: RunnerGeometry): RunnerMounting => RUNNER_MOUNTINGS[runner.mounting];
/** The screw it is fixed to the cabinet with, as a list writes it ("4 × 12"). */
export const runnerScrew = ({ cabinet: { screwMm } }: RunnerGeometry): string => `${screwMm.d} × ${screwMm.length}`;
