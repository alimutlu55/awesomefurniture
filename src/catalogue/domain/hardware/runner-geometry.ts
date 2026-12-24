import type { Hole, PlacedPart } from './placed-hardware';
import type { BoxStepWords } from '../construction/drawer-box-methods';
import type { BottomSeatKey } from '../make/drawer-bottom';
import type { MotionMemberSpec } from './hardware-types';
import { UNDER_BOTTOM, type HookAndCatch } from './runner-under-bottom';
import { UNDER_SIDES, type HookAndPin } from './runner-under-sides';

/**
 * A drawer runner as its maker's sheet gives it: the box it takes, where it is fixed, how far it opens. Millimetres.
 *
 * It is data of the product (`HardwareVariantSpec.runner`), stated once for each runner; `pieceRunner` (piece-runner.ts)
 * gives the one a piece's drawers run on, and everything that draws, cuts or drills a drawer asks it. What the numbers mean
 * for a box, how its width follows from the opening, what holds it and how it is put on, is said by the runner's mounting:
 * one entry in RUNNER_MOUNTINGS for each way a runner carries a drawer, never a branch on a product.
 */
export interface RunnerGeometry<K extends RunnerMountingKey = RunnerMountingKey> extends PullOutSlides {
  readonly mounting: K;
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
  /** In the cabinet's side: the holes' line, this far under the box's lower edge (over it where less than 0); the step its
   * rail's own holes repeat at, so one in another part's way can go a step along (0: each has one place); the screws, their
   * pilot holes and the hole for a rear peg, where it has one. */
  readonly cabinet: {
    readonly belowBoxMm: number;
    readonly slotMm: number;
    readonly screwMm: { readonly d: number; readonly length: number };
    readonly screwHole: Bore;
    readonly pegHole?: Bore;
  };
  /** What its mounting holds the box by. */
  readonly hold: RunnerHoldings[K];
}

/** What each way of carrying a drawer holds its box by. */
export interface RunnerHoldings { readonly 'under-sides': HookAndPin; readonly 'under-bottom': HookAndCatch }
/** The ways a runner carries a drawer. */
export type RunnerMountingKey = keyof RunnerHoldings;

export interface Bore { readonly dMm: number; readonly depthMm: number }

/** One length of a runner and what goes with it: the box built on it, front to back, and its holes in the cabinet's side,
 * in from the side's front edge. */
export interface RunnerLength {
  readonly lengthMm: number;
  readonly boxMm: number;
  readonly screwsMm: readonly number[];
  readonly pegMm?: number;
}

/** What anything that pulls out runs on, front to back: a drawer's runners, or the slides a set bought whole comes on. */
export interface PullOutSlides {
  readonly lengths: readonly { readonly lengthMm: number }[];
  /** The depth it needs in the cabinet beyond its own length. */
  readonly depthBeyondMm: number;
  /** The share of its length it comes out by: 1 is full extension. */
  readonly opens: number;
}

/** A board of a box, by its faces. Centimetres, as Make sets boards out. */
interface BoxBoard { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z0: number; readonly z1: number }
/** The box on one of its two runners: the side over it, and the back, the bottom and the front that side meets. */
export interface BoxOnRunner { readonly side: BoxBoard; readonly back: BoxBoard; readonly bottom: BoxBoard; readonly front: BoxBoard; readonly left: boolean }
type HeldPart = { readonly on: 'back' | 'bottom' | 'front' };
/** What holds the box to one runner: the holes bored in it, and the parts fitted to it, by their `HARDWARE` key (not by
 * `PlacedKind`: the registry's own runner is described with these types). */
export interface RunnerHold {
  readonly holes: readonly (HeldPart & Omit<Hole, 'board' | 'of'>)[];
  readonly fittings: readonly (HeldPart & PlacedPart<'drawerLock' | 'drawerCatch'>)[];
}

/** One of a runner's rails, in millimetres: from the face the runner is screwed to towards the middle of the drawer, and up
 * from the board under the drawer. The `cabinet` ones stay; the `drawer` one goes out with the box. */
export interface RunnerRail {
  readonly role: 'cabinet' | 'drawer';
  readonly acrossMm: readonly [number, number];
  readonly upMm: readonly [number, number];
  /** The share of the runner's length it is long. */
  readonly lengthRatio: number;
}

/** Where a drawer stands in its cabinet, centimetres from the piece's back: the front edge of the upright beside it and the
 * rear face of its own front. `inner` is one whose front stands inside the cabinet, not on its edge. */
export interface DrawerStand { readonly edge: number; readonly front: number; readonly inner: boolean }
/** One hole in the cabinet's side: where it may go, centimetres from the piece's back, its usual place first. */
export interface CabinetHole { readonly bore: Bore; readonly places: readonly number[] }

/** The steps of putting a drawer on its runners. */
export const RUNNER_STAGES = ['drawer-runners', 'drawers', 'drawer-lock', 'drawer-test'] as const;
export type RunnerStage = typeof RUNNER_STAGES[number];
export const isRunnerStage = (stage: string): stage is RunnerStage => (RUNNER_STAGES as readonly string[]).includes(stage);

/** Putting a pair of runners on and its drawer onto them, said with the numbers of its sheet: what to drive, and each step it
 * takes as someone at the bench does it. */
export interface RunnerInstructions { readonly fix: string; readonly steps: Readonly<Partial<Record<RunnerStage, BoxStepWords>>> }

/** A way a runner carries a drawer: everything that follows from it, for every reader. */
export interface RunnerMounting<K extends RunnerMountingKey = RunnerMountingKey> {
  readonly name: string;
  /** What a list of materials says of a pair. */
  readonly listed: string;
  /** The hardware bought beside a pair to hold the box on it, by its `HARDWARE` key; none where the pair has its own. */
  readonly lockedBy?: string;
  /** How the box's back holds the rear edge of its bottom (make/drawer-bottom.ts). */
  readonly bottomSeat: BottomSeatKey;
  /** From the face the runner is screwed to, to the box's side, for a box with walls `wallMm` thick. */
  sideGapMm(runner: RunnerGeometry<K>, wallMm: number): number;
  rails(runner: RunnerGeometry<K>, wallMm: number): readonly RunnerRail[];
  /** Where the runner's front end may stand: the length that fits is measured back from here. */
  startsAt(stand: Pick<DrawerStand, 'edge' | 'front'>): number;
  /** The holes for a runner of this length in the cabinet's side. `onStrip`: it is screwed to a strip beside a door's
   * hinges, which is as deep as they need, not to the upright. */
  cabinetHoles(runner: RunnerGeometry<K>, length: RunnerLength, stand: DrawerStand, onStrip: boolean): readonly CabinetHole[];
  holds(runner: RunnerGeometry<K>, box: BoxOnRunner): RunnerHold;
  /** How it is put on, in words. */
  instructions(runner: RunnerGeometry<K>): RunnerInstructions;
}

export const RUNNER_MOUNTINGS: { readonly [K in RunnerMountingKey]: RunnerMounting<K> } = { 'under-sides': UNDER_SIDES, 'under-bottom': UNDER_BOTTOM };

/** The mounting a runner is built on: the one of its own key, so it takes that runner's numbers. */
export const mountingOf = (runner: RunnerGeometry): RunnerMounting => RUNNER_MOUNTINGS[runner.mounting] as RunnerMounting;
/** The screw it is fixed to the cabinet with, as a list writes it ("4 × 12"). */
export const runnerScrew = ({ cabinet: { screwMm } }: RunnerGeometry): string => `${screwMm.d} × ${screwMm.length}`;
/** Its rails as the members of a telescope, the one that stays on the cabinet first. */
export const railMembers = (rails: readonly RunnerRail[]): readonly MotionMemberSpec[] => rails.map(({ role, acrossMm, upMm, lengthRatio }) =>
  ({ role, ratio: role === 'drawer' ? 1 : 0, heightMm: upMm[1] - upMm[0], lengthRatio, xOffsetMm: acrossMm[0] }));
