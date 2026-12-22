import { type HeightFor, PERSON_HEIGHT, workingHeight } from './working-heights';

/** Who a home, or one piece of it (piece-users.ts), is for, as far as it was said: how tall they are and how high they
 * reach (cm). Nothing: the usual person. The rest is said only of someone whose figures do not follow from their height. */
export interface HomePerson {
  readonly height?: number | undefined; readonly reach?: number | undefined;
  /** Who they are where a piece has its own user, as the end of "for ...": "a child 120 cm tall". */
  readonly who?: string | undefined;
  /** The highest they see into a drawer, how high their shoulder is, the heights they work and sit at, and the room their knees take. */
  readonly drawer?: number | undefined;
  readonly shoulder?: number | undefined;
  readonly heights?: Partial<Readonly<Record<HeightFor, ComfortRange>>> | undefined;
  readonly knees?: { readonly width: number; readonly clear: number } | undefined;
}

/** How far from the best height something may be before it is called uncomfortable, and what sitting at a piece takes (cm).
 * The heights themselves are `WORKING_HEIGHTS`; every figure here is to confirm with a workshop. */
export const COMFORT = {
  /** A worktop, a desk or a seat this near the height that suits the person is left alone. */
  near: 5,
  /** Something out of reach by no more than this is left alone: a hand's stretch, and what a plinth's height moves it by. */
  stretch: 2,
  /** The people a height has to suit where nobody said for whom it is: between the shortest and the tallest of these. */
  people: { shortest: 155, tallest: 190 },
  /** Sitting at a piece: this much between its uprights, and this much clear over the room's floor for the knees. */
  knees: { width: 60, clear: 62 },
} as const;

export const statureOf = (person: HomePerson | undefined): number => person?.height ?? PERSON_HEIGHT.usual;
/** The highest they reach without a step: as said, else as follows from how tall they are. */
export const reachOf = (person: HomePerson | undefined): number => person?.reach ?? workingHeight('reach', statureOf(person));
/** The highest a drawer's top edge is seen into. */
export const drawerLimitOf = (person: HomePerson | undefined): number => person?.drawer ?? workingHeight('drawer', statureOf(person));
/** How high their shoulder is: the highest something hot is lifted out from. */
export const shoulderOf = (person: HomePerson | undefined): number => person?.shoulder ?? workingHeight('shoulder', statureOf(person));
/** The room under a desk their knees take. */
export const kneesOf = (person: HomePerson | undefined): { readonly width: number; readonly clear: number } => person?.knees ?? COMFORT.knees;
/** Whether something at `height` is over a limit by more than a stretch. */
export const overLimit = (height: number, limit: number): boolean => height > limit + COMFORT.stretch + 1e-6;

/** The heights of a worktop, a desk or a seat that are left alone, and the one that suits best. */
export interface ComfortRange { readonly least: number; readonly most: number; readonly best: number }
/** For the people of a home nobody named: everyone between the shortest and the tallest. */
const forAnyone = (what: HeightFor): ComfortRange => ({
  least: workingHeight(what, COMFORT.people.shortest), most: workingHeight(what, COMFORT.people.tallest), best: workingHeight(what, PERSON_HEIGHT.usual),
});
export function comfortRange(what: HeightFor, person: HomePerson | undefined): ComfortRange {
  const own = person?.heights?.[what];
  if (own) return own;
  if (person?.height === undefined) return forAnyone(what);
  const best = workingHeight(what, person.height);
  return { least: best - COMFORT.near, most: best + COMFORT.near, best };
}

/** Whether something at `height` is too low (-1), too high (1) or neither for the person. Off for them and not to be
 * brought nearer (`stuck`), it is only said where it suits nobody: nagging about a dishwasher that goes no lower helps no one. */
export function discomfort(what: HeightFor, height: number, person: HomePerson | undefined, stuck: boolean): -1 | 0 | 1 {
  const side = ({ least, most }: ComfortRange) => height < least - .05 ? -1 : height > most + .05 ? 1 : 0;
  const own = side(comfortRange(what, person));
  return own && (!stuck || side(forAnyone(what)) === own) ? own : 0;
}
