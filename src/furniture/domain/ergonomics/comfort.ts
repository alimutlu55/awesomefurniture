import { type HeightFor, PERSON_HEIGHT, workingHeight } from '../../../design/domain/ergonomics/working-heights';

/** What sitting at a piece takes, and the people a height has to suit (cm). The heights themselves are `WORKING_HEIGHTS`;
 * every figure here is to confirm with a workshop. */
export const COMFORT = {
  /** Something out of reach by no more than this is left alone: a hand's stretch, and what a plinth's height moves it by. */
  stretch: 2,
  /** The people a worktop, a desk or a seat has to suit: between the shortest and the tallest of these. */
  people: { shortest: 155, tallest: 190 },
  /** Sitting at a piece: this much between its uprights, and this much clear over the room's floor for the knees. */
  knees: { width: 60, clear: 62 },
} as const;

/** The highest that is reached without a step, where the project sets no max reach. */
export const USUAL_REACH = workingHeight('reach', PERSON_HEIGHT.usual);
/** The highest a drawer's top edge is seen into. */
export const DRAWER_LIMIT = workingHeight('drawer', PERSON_HEIGHT.usual);
/** How high the shoulder is: the highest something hot is lifted out from. */
export const SHOULDER = workingHeight('shoulder', PERSON_HEIGHT.usual);
/** Whether something at `height` is over a limit by more than a stretch. */
export const overLimit = (height: number, limit: number): boolean => height > limit + COMFORT.stretch + 1e-6;

/** The heights of a worktop, a desk or a seat that are left alone, and the one that suits best. */
export interface ComfortRange { readonly least: number; readonly most: number; readonly best: number }
export const comfortRange = (what: HeightFor): ComfortRange => ({
  least: workingHeight(what, COMFORT.people.shortest), most: workingHeight(what, COMFORT.people.tallest), best: workingHeight(what, PERSON_HEIGHT.usual),
});

/** Whether a worktop, a desk or a seat at `height` is too low (-1), too high (1) or neither. */
export function discomfort(what: HeightFor, height: number): -1 | 0 | 1 {
  const { least, most } = comfortRange(what);
  return height < least - .05 ? -1 : height > most + .05 ? 1 : 0;
}
