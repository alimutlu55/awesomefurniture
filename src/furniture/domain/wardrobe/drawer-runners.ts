import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { SHOWN_OPEN } from '../../../catalogue/domain/hardware/drawer-hardware';
import { pieceRunner } from '../../../catalogue/domain/hardware/piece-runner';
import type { HardwareChoiceDesign } from '../../../catalogue/domain/hardware/piece-variants';
import { SET_SLIDES } from '../../../catalogue/domain/hardware/pullout-hardware';
import { mountingOf, type PullOutSlides, type RunnerGeometry, type RunnerLength } from '../../../catalogue/domain/hardware/runner-geometry';

/** How a runner's numbers (runner-geometry.ts, millimetres) set a drawer out. Centimetres. */

/** What a pull-out runs on: the piece's drawer runners where it is a box of boards (`onBox`), else the slides a set bought
 * whole (a basket, a trouser rack) comes on, whatever runners the piece's drawers have. */
export const pullOutSlides = (studioCtx: StudioContext, design: HardwareChoiceDesign, onBox: boolean): PullOutSlides =>
  onBox ? pieceRunner(studioCtx, design) : SET_SLIDES;

/** The longest one that fits `available`, front to back; undefined where none does. */
export const runnerForSpace = <Slides extends PullOutSlides>(slides: Slides, available: number): Slides['lengths'][number] | undefined =>
  [...slides.lengths].reverse().find(({ lengthMm }) => lengthMm / 10 <= available + 1e-9);

/** The one for a drawer whose front's back is at `depth` and the back board's front at `rearFace` (backFaceOf): the longest
 * with the room it needs behind it, else the shortest there is. */
export const runnerFor = <Slides extends PullOutSlides>(slides: Slides, depth: number, rearFace: number): Slides['lengths'][number] =>
  runnerForSpace(slides, depth - rearFace - slides.depthBeyondMm / 10) ?? slides.lengths[0]!;

/** That one's length. */
export const drawerExtension = (slides: PullOutSlides, depth: number, rearFace: number): number => runnerFor(slides, depth, rearFace).lengthMm / 10;

/** Which length of a runner is under a box `deep` front to back: the one whose box is that long. */
export const runnerUnder = (runner: RunnerGeometry, deep: number): RunnerLength =>
  runner.lengths.reduce((near, l) => Math.abs(l.boxMm - deep * 10) < Math.abs(near.boxMm - deep * 10) ? l : near);

/** How far a drawer on a runner `length` long comes out to be seen open. */
export const drawerTravel = (slides: PullOutSlides, length: number): number => Math.round(length * Math.min(SHOWN_OPEN, slides.opens));

/** From the face a runner is screwed to, to the side of a box with walls `wall` thick. */
export const runnerSideGap = (runner: RunnerGeometry, wall: number): number => mountingOf(runner).sideGapMm(runner, wall * 10) / 10;

/** The height of a drawer's box, whatever it runs on: as low as still takes its bottom's groove and one cam a corner, as high
 * as a flat-pack drawer is made, and its sides this far under its front's top edge. */
export const BOX_HEIGHT = { least: 5, most: 25, underFront: 4 } as const;
