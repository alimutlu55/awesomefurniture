/** Working heights: how high a worktop, a desk, a seat, a shelf or a drawer is best for the person who uses it most, read
 * from how tall they are. Body height in, heights over the floor out (cm), each with its reason and its source, so a check
 * can say why as well as how high. Knows nothing of furniture: a piece says which of these it follows (`heightFor`). */

/** How tall a person may be here, and the height the setting starts at (cm). */
export const PERSON_HEIGHT = { least: 120, usual: 170, most: 215 } as const;

/** Held within `PERSON_HEIGHT`, to the millimetre, so a height typed in inches reads back as typed. */
export const clampPersonHeight = (cm: number) => Math.round(Math.max(PERSON_HEIGHT.least, Math.min(PERSON_HEIGHT.most, cm)) * 10) / 10;

export type WorkingHeightKey = 'elbow' | 'worktop' | 'reach' | 'desk' | 'seat' | 'drawer' | 'shoulder';

/** The heights a whole piece can be made to: what it says its own follows (`heightFor`, on its preset or its kitchen unit). */
export type HeightFor = Extract<WorkingHeightKey, 'worktop' | 'desk' | 'seat'>;

export interface WorkingHeight {
  readonly key: WorkingHeightKey;
  /** What stands at this height, as a sentence would name it. */
  readonly name: string;
  /** Over the floor (cm), before rounding, for a person this tall (cm). */
  readonly from: (person: number) => number;
  readonly reason: string;
  /** Where the figure comes from: a page, or how it was worked out. */
  readonly source: string;
  /** A figure still to confirm with a workshop. */
  readonly confirm: boolean;
}

/** The elbow of someone standing is at about 63% of their height: an average, not a measurement of this person. */
const elbow = (person: number) => .63 * person;
/** A height that suits someone of the usual height, kept in proportion for anyone else. */
const scaled = (usual: number) => (person: number) => usual * person / PERSON_HEIGHT.usual;

export const WORKING_HEIGHTS: readonly WorkingHeight[] = [
  { key: 'elbow', name: 'Elbow, standing', from: elbow, confirm: false,
    reason: 'Work done standing is measured from the elbow.', source: 'An average, 0.63 of the body height; approximate' },
  { key: 'worktop', name: 'Kitchen worktop', from: person => elbow(person) - 10, confirm: false,
    reason: 'The top of the worktop is best about 10 cm under the elbow: the back stays straight and the shoulders low.',
    source: 'https://www.egger.com/en/blog/kitchen-worktop-height-guide?country=GB' },
  { key: 'reach', name: 'Highest everyday shelf or rail', from: scaled(185), confirm: false,
    reason: 'What is used every day should be within reach without a step.', source: 'The usual reach of 185 cm, in proportion' },
  { key: 'desk', name: 'Desk top', from: scaled(75), confirm: true,
    reason: 'Seated, the forearms rest level on the desk with the feet flat on the floor.',
    source: 'The usual 75 cm desk (EN 527-1 names 74 cm, give or take 2, for a fixed one), in proportion' },
  { key: 'seat', name: 'Seat of a bench', from: scaled(45), confirm: true,
    reason: 'Seated, the feet stand flat on the floor and the thighs lie level.', source: 'The usual chair height of 45 cm, in proportion' },
  { key: 'drawer', name: 'Top edge of the highest drawer', from: scaled(130), confirm: true,
    reason: 'A drawer is of use as long as one sees into it from above.', source: 'A rule of thumb of the trade: 130 cm, in proportion' },
  { key: 'shoulder', name: 'Shoulder, standing', from: person => .82 * person, confirm: true,
    reason: 'Something hot is lifted out safely only from under the shoulder.',
    source: 'An average, 0.82 of the body height; NKBA hangs a microwave 7.6 cm under the shoulder, no higher than 137 cm' },
];

const RULES = new Map(WORKING_HEIGHTS.map(rule => [rule.key, rule]));

/** One working height for a person this tall (cm), in whole centimetres. */
export const workingHeight = (key: WorkingHeightKey, person: number): number => Math.round(RULES.get(key)!.from(person));

/** Every working height for a person this tall (cm), by key. */
export const heightsFor = (person: number) => Object.fromEntries(WORKING_HEIGHTS.map(rule => [rule.key, workingHeight(rule.key, person)])) as Record<WorkingHeightKey, number>;
