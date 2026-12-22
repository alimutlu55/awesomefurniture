/**
 * A section's cable hole: a round hole with a grommet, in the top over the section or in the back behind it, that a lamp's
 * or a television's cables pass through.
 *
 * The design says which sections have one and in which board (`cableHoles`); absent: none, as in every design saved before.
 * Where the hole stands and whether it can be made is cable-hole-rules.ts. This reads no geometry.
 */

/** The boards of a section a cable hole can be in. */
export const CABLE_BOARDS = ['top', 'back'] as const;
export type CableBoard = typeof CABLE_BOARDS[number];
/** One section's hole: the section by its place from the left, and the board it is in. */
export interface CableHole { readonly bay: number; readonly in: CableBoard }
export interface CableHoleDesign { readonly n: number; readonly cableHoles?: readonly CableHole[] | undefined }

const same = (a: CableHole, b: CableHole) => a.bay === b.bay && a.in === b.in;

/** The piece's cable holes, left to right, a section's top before its back. */
export const cableHolesOf = (design: CableHoleDesign): readonly CableHole[] => (design.cableHoles ?? []).filter(hole => hole.bay >= 0 && hole.bay < design.n);
/** The boards of section `bay` that have one. */
export const cableBoardsIn = (design: CableHoleDesign, bay: number): readonly CableBoard[] => cableHolesOf(design).filter(hole => hole.bay === bay).map(hole => hole.in);

/** A section's cable holes as one choice, as Fittings and an agent's step give it. */
export const CABLE_CHOICES = ['none', 'top', 'back', 'both'] as const;
export type CableChoice = typeof CABLE_CHOICES[number];
/** The boards a choice puts a hole in, and the choice that puts one in just these. */
export const cableChoiceBoards = (choice: CableChoice): readonly CableBoard[] => CABLE_BOARDS.filter(board => choice === board || choice === 'both');
export const cableChoiceOf = (boards: readonly CableBoard[]): CableChoice => CABLE_CHOICES.find(choice => cableChoiceBoards(choice).join() === boards.join()) ?? 'none';

/** The saved setting for these holes of `n` sections: in order, once each; nothing when there is none, as an old design has it. */
export function cableSetting(n: number, holes: readonly CableHole[]): CableHole[] | undefined {
  const kept = Array.from({ length: n }, (_, bay) => CABLE_BOARDS.flatMap(board => holes.some(hole => same(hole, { bay, in: board })) ? [{ bay, in: board }] : [])).flat();
  return kept.length ? kept : undefined;
}
/** Sets it on a live design: one with no hole keeps no setting, as an old design has it. */
export function setCableHoles(design: { n: number; cableHoles?: CableHole[] | undefined }, holes: readonly CableHole[] | undefined): void {
  const setting = cableSetting(design.n, holes ?? []);
  if (setting) design.cableHoles = setting; else delete design.cableHoles;
}
/** The setting with section `bay`'s holes in these boards, and only these. */
export const withCableBoards = (design: CableHoleDesign, bay: number, boards: readonly CableBoard[]): CableHole[] | undefined =>
  cableSetting(design.n, [...cableHolesOf(design).filter(hole => hole.bay !== bay), ...boards.map(board => ({ bay, in: board }))]);

/** A section's inside, from where to where across the piece. */
interface Inside { readonly x0: number; readonly x1: number }
/** The section `x` is in, by its place from the left, or the nearest one: the left one where `x` is on a partition. */
export function sectionAt(sections: readonly Inside[], x: number): number {
  const off = (bay: Inside) => Math.max(0, bay.x0 - x, x - bay.x1);
  return sections.reduce((near, bay, i) => off(bay) < off(sections[near]!) - .11 ? i : near, 0);
}
/** Each section's inside, from the piece's left face: `widths` between uprights `stock` thick. Centimetres. */
export const sectionInsides = (widths: readonly number[], stock: number): Inside[] => {
  let x = stock;
  return widths.map(width => { const x0 = x; x += width + stock; return { x0, x1: x0 + width }; });
};
/** The setting once the piece's sections are set out anew (one split, two joined, a whole new layout): each hole goes with the
 * section that is now where it stood, the left one where a partition has taken its place. `was` and `now`: the sections'
 * widths before and after. */
export function carriedCableHoles(design: CableHoleDesign, was: readonly number[], now: readonly number[], stock: number): CableHole[] | undefined {
  const before = sectionInsides(was, stock), after = sectionInsides(now, stock);
  return cableSetting(now.length, cableHolesOf(design).map(hole => ({ ...hole, bay: sectionAt(after, (before[hole.bay]!.x0 + before[hole.bay]!.x1) / 2) })));
}
