import type { EditorDesign } from './editor-design';
import { personFor, pieceUser, pieceUserDef } from '../ergonomics/piece-users';

/** Max reach: the highest a person comfortably reaches. It is a setting of the whole project: every wardrobe and cabinet in
 * it plans, advises and draws against the same height, except a piece with a user of its own (ergonomics/piece-users.ts),
 * which goes by theirs. Not set, the editor plans for the usual height and shows no reach. */
export const DEFAULT_REACH = 185;
export const MIN_REACH = 100;
export const MAX_REACH = 250;

/** Clamped to what a person can reach, to the millimetre. */
export const clampReach = (cm: number) => Math.round(Math.max(MIN_REACH, Math.min(MAX_REACH, cm)) * 10) / 10;

/** The reach of the piece's own user, whatever the project's; nothing where the piece is for the person the home is for. */
export function ownReach(design: Pick<EditorDesign, 'profile' | 'usedBy'>): number | undefined {
  const reach = pieceUser(design) && personFor(design, undefined)?.reach;
  return reach === undefined ? undefined : clampReach(reach);
}

/** Gives a design the reach it is planned by: its own user's, else the project's (or the usual one when none is set). The
 * design's own reach line is not kept: the line follows who the piece is for. */
export function applyMaxReach(design: Pick<EditorDesign, 'profile' | 'reachLine' | 'usedBy'>, reach: number | undefined): void {
  const value = reach ?? DEFAULT_REACH, user = pieceUser(design);
  design.profile.reach = ownReach(design) ?? value;
  design.profile.accessible = !!user && !!pieceUserDef(user.key).seated;
  design.profile.reachStd = value;
  delete design.reachLine;
}
