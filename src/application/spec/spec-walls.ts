import type { SpecProblem } from '../../domain/spec/design-spec';
import type { Studio } from '../../domain/studio/studio';

/**
 * How a spec numbers the walls of a room, 1, 2, 3 and so on: which wall a number names, and what a part that stands on or
 * is cut into a wall the room has not is answered with: the walls it has.
 */

/** The id of the wall a spec numbers `n`. */
export const wallId = (n: number | string) => 'w' + n;

/** The number of the wall with `id`. */
const numberOf = (id: string) => id.slice(1);
/** The same for paint, fixtures and furnishings. Only a wall that a design written by hand names without the `w` reads
 * otherwise: they list it by its whole id. */
export const wallNumberOrId = (id: string) => id.replace(/^w/, '');

/** What a spec is told that names wall `n` of a room without it, at `path`, with the walls the room has (`listed`: how
 * each is read from its id). */
export const missingWall = (room: Studio, n: number | undefined, path: string, listed = numberOf): SpecProblem =>
  ({ path, message: `The room has no wall ${n}; its walls are ${room.walls.map(w => listed(w.id)).join(', ')}.` });

/** Why a spec's wall number names none, at `path`: the room has no such wall, or there is no room, which `noRoom` says;
 * null where it does, or none is given. */
export function noSuchWall(studio: Studio | undefined, n: number | undefined, path: string,
  { listed, noRoom = 'This needs a room: add one under "room".' }: { readonly listed?: (id: string) => string; readonly noRoom?: string } = {}): SpecProblem | null {
  if (n === undefined || studio?.walls.some(w => w.id === wallId(n))) return null;
  return studio ? missingWall(studio, n, path, listed) : { path, message: noRoom };
}
