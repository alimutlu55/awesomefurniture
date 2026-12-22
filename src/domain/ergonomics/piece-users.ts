import type { EditorDesign } from '../wardrobe/editor-design';
import { COMFORT, comfortRange, drawerLimitOf, type HomePerson } from './comfort';
import { type HeightFor, PERSON_HEIGHT, workingHeight } from './working-heights';

/**
 * Who uses one piece, where that is not the person the home is for: a child, or someone seated (in a wheelchair). A user is
 * a person as the comfort rules know one (`HomePerson`): how high they reach, how high they see into a drawer, how high a
 * desk or a seat is best for them. Said on the piece (`usedBy`), and read from there by everything that asks how high:
 * the comfort check, a new desk's height, the offer over the toolbar, the reach line, and Auto design through the piece's
 * profile (`applyMaxReach`), which is only ever written from it.
 *
 * TO ADD A USER: one entry in PIECE_USERS (its key, the button's word, how tall they may be where that is asked, how a
 * sentence names them, their figures). The Size panel's row, a design spec and the project file read them from here.
 */
export interface PieceUserDef {
  readonly key: string;
  readonly label: string;
  /** How tall they are (cm), asked where their figures follow from it, and what it starts at. */
  readonly height?: { readonly least: number; readonly start: number; readonly most: number };
  /** Who they are, as the end of "for ..."; `length` writes a height (the editor's, in the unit chosen). */
  readonly who: (height: number, length: (cm: number) => string) => string;
  readonly person: (height: number) => HomePerson;
  /** They reach from a chair: Auto design plans by a seated reach, from its lowest to its highest. */
  readonly seated?: true;
}

/** Someone seated in a wheelchair (cm). The 2010 ADA Standards for Accessible Design: a high reach of 48 in (308.2), a
 * table 28 to 34 in high (902.3) with a knee space 30 in wide (306.3.5), a bench 17 to 19 in high (903.5). The knees' clear
 * height is EN 17210's 70 (ADA asks for 27 in), as recalled. How high they see into a drawer has no published figure
 * known here, nor how high a seated shoulder is: about 60 over a chair's seat. To confirm with a workshop: the drawer, the
 * shoulder and the knees. */
const SEATED = {
  reach: 122, drawer: 100, shoulder: 105, knees: { width: 76, clear: 70 },
  // Under 72 a desk's top leaves less than the 70 clear.
  heights: { desk: { least: 72, most: 86, best: 75 }, seat: { least: 43, most: 48, best: 45 } },
} as const;

export const PIECE_USERS = [
  { key: 'child', label: 'A child',
    // From a child of about two and a half to one as tall as a grown-up. Every figure is the usual grown-up's in proportion
    // to their height (WORKING_HEIGHTS), which comes out as EN 1729-1's school furniture, as recalled: a 53 cm table and a
    // 31 cm seat for a child of 108 to 121 cm. To confirm.
    height: { least: 90, start: 120, most: 170 },
    who: (height, length) => `a child ${length(height)} tall`,
    person: height => ({ height, reach: workingHeight('reach', height),
      knees: { ...COMFORT.knees, clear: Math.round(COMFORT.knees.clear * height / PERSON_HEIGHT.usual) } }) },
  { key: 'seated', label: 'Someone seated', seated: true, who: () => 'someone seated', person: () => SEATED },
] as const satisfies readonly PieceUserDef[];

/** What names nobody of its own where a user is chosen: the person the home is for. */
export const HOME_USER = 'home';
export type PieceUserKey = typeof PIECE_USERS[number]['key'];
/** Who uses a piece, as it is saved: a user by key, and how tall they are where that is asked. */
export interface PieceUser { readonly key: PieceUserKey; readonly height?: number | undefined }

export const pieceUserDef = (key: PieceUserKey): PieceUserDef => PIECE_USERS.find(user => user.key === key)!;
/** The user's own height, as given within what theirs may be, else what it starts at; none where it is not asked. */
export function userHeight({ key, height }: PieceUser): number | undefined {
  const asked = pieceUserDef(key).height;
  return asked && Math.round(Math.max(asked.least, Math.min(asked.most, height ?? asked.start)) * 10) / 10;
}
/** The same user as it is saved: their height said, and only where it is asked. */
export const settledUser = (user: PieceUser): PieceUser => { const height = userHeight(user); return { key: user.key, ...height === undefined ? {} : { height } }; };

const cm = (height: number) => `${height} cm`;
/** Who they are, as the end of "for ...": "a child 120 cm tall". */
export const userText = (user: PieceUser, length = cm): string => pieceUserDef(user.key).who(userHeight(user) ?? 0, length);

/** Who uses the piece, where it says; nobody: the person the home is for. An older design with Auto design's seated reach
 * was for someone seated. */
export const pieceUser = (design: Pick<EditorDesign, 'usedBy' | 'profile'>): PieceUser | undefined =>
  design.usedBy ?? (design.profile.accessible ? { key: 'seated' } : undefined);

/** A piece's own user as the person its heights are worked out for. */
export const userPerson = (user: PieceUser): HomePerson => ({ ...pieceUserDef(user.key).person(userHeight(user) ?? 0), who: userText(user) });
/** For whom a piece's heights are: its own user, else the home's person. */
export function personFor(design: Pick<EditorDesign, 'usedBy' | 'profile'>, home: HomePerson | undefined): HomePerson | undefined {
  const user = pieceUser(design);
  return user ? userPerson(user) : home;
}

/** The highest the top of a drawer may stand for the piece's own user, where it says who that is. */
export const drawerTopOf = ({ usedBy }: Pick<EditorDesign, 'usedBy'>): number | undefined => usedBy && drawerLimitOf(userPerson(usedBy));

/** The height of a worktop, a desk or a seat that suits a person best; nothing where nobody said who they are. */
export const suitedHeight = (what: HeightFor, person: HomePerson | undefined): number | undefined =>
  person && (person.height !== undefined || person.heights?.[what]) ? comfortRange(what, person).best : undefined;
