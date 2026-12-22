import { USUAL_TAPE_MM } from '../make/make-construction';

/**
 * Quality levels: how well a piece is made, as one choice in place of five. A level says what the drawers run on, how their
 * boxes are built, whether the doors close softly, how thick the tape is on the edges hands reach, and how the back is
 * held, each by its own registry's key. It says nothing of size, layout, finish or front style.
 *
 * A piece never saves its level: it is read from what the piece is made of (application/quality/piece-levels.ts), so the two
 * cannot disagree. A business may leave these out and state its own (quality-collection.ts).
 */
export interface QualityLevel {
  readonly key: string;
  readonly label: string;
  /** What the drawers run on: the level's own runner, then lighter ones for a piece that cannot take it. */
  readonly runners: readonly [string, ...string[]];
  readonly boxes: { readonly method: string; readonly board: BoxBoard };
  readonly hinges: HingeNeed;
  /** The tape on the edges hands reach, mm; `USUAL_TAPE_MM`: every edge keeps its material's own. */
  readonly edgeTapeMm: number;
  readonly back: string;
}

/** What drawer boxes are cut from, by need and not by board: the business's usual board for them, or one sold for boxes alone
 * (plywood). */
export const BOX_BOARDS = [{ value: 'usual', label: 'The usual board' }, { value: 'boxes', label: 'A board made for boxes' }] as const;
export type BoxBoard = typeof BOX_BOARDS[number]['value'];
/** Which hinges the doors hang on: the business's usual ones, or ones that close softly wherever it offers them. */
export const HINGE_NEEDS = [{ value: 'usual', label: 'The usual hinges' }, { value: 'soft', label: 'Soft closing' }] as const;
export type HingeNeed = typeof HINGE_NEEDS[number]['value'];

/** Basic is what a new piece is. Best's heavy runner starts at 450 mm, so a shallower piece runs on Good's. */
export const QUALITY_LEVELS: readonly QualityLevel[] = [
  { key: 'basic', label: 'Basic', runners: ['bottom-mount'], boxes: { method: 'knock-down', board: 'usual' }, hinges: 'usual', edgeTapeMm: USUAL_TAPE_MM, back: 'nailed' },
  { key: 'good', label: 'Good', runners: ['hidden-mount'], boxes: { method: 'dowelled', board: 'boxes' }, hinges: 'soft', edgeTapeMm: USUAL_TAPE_MM, back: 'grooved' },
  { key: 'best', label: 'Best', runners: ['hidden-mount-60', 'hidden-mount'], boxes: { method: 'dowelled', board: 'boxes' }, hinges: 'soft', edgeTapeMm: 2, back: 'grooved' },
];
