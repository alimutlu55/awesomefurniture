import type { Studio } from './studio';

/**
 * The room's skirting board (baseboard): the board along the foot of every wall, on the wall's room side. Centimetres.
 * What it means for a piece standing against the wall is skirting-stretches.ts.
 */
export interface Skirting {
  readonly height: number;
  /** How far it stands out from the wall's face. */
  readonly thickness: number;
}

/** What a room has when it says nothing: every room saved before the skirting could be set. */
export const DEFAULT_SKIRTING: Skirting = Object.freeze({ height: 8, thickness: 1.5 });
/** The sizes a person can set: from a thin strip to a tall period skirting. To confirm with a workshop. */
export const SKIRTING_LIMITS = Object.freeze({ minHeight: 2, maxHeight: 30, minThickness: .5, maxThickness: 4 });

/** The room's skirting; none where it was taken out of the room, or there is no room. */
export const skirtingOf = (studio: Studio | undefined): Skirting | undefined =>
  !studio || studio.skirting === 'none' ? undefined : studio.skirting ?? DEFAULT_SKIRTING;

/** Why this skirting cannot be, worded as what to do about it. */
export function skirtingProblem(skirting: Studio['skirting']): string | null {
  if (skirting === undefined || skirting === 'none') return null;
  const { minHeight, maxHeight, minThickness, maxThickness } = SKIRTING_LIMITS, { height, thickness } = skirting;
  if (!(height >= minHeight - .01 && height <= maxHeight + .01)) return `A skirting board must be ${minHeight}–${maxHeight} cm high.`;
  if (!(thickness >= minThickness - .01 && thickness <= maxThickness + .01)) return `A skirting board must be ${minThickness}–${maxThickness} cm thick.`;
  return null;
}

/** The room with this skirting: none, or a board whose sizes left out stay as they are (the usual board's where there
 * was none). */
export function setSkirting(studio: Studio, to: 'none' | Partial<Skirting>): Studio {
  return { ...studio, skirting: to === 'none' ? to : { ...skirtingOf(studio) ?? DEFAULT_SKIRTING, ...to } };
}
