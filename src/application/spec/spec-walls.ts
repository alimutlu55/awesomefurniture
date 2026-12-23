import type { SpecProblem } from '../../domain/spec/design-spec';
import type { Studio } from '../../domain/studio/studio';

/**
 * How a spec numbers the walls of a room, 1, 2, 3 and so on: which wall a number names, and what a spec is told that names
 * a wall the room has not, with the walls it has.
 */

/** The id of the wall a spec numbers `n`. */
export const wallId = (n: number | string) => 'w' + n;

/** Why a spec's wall number names none, at `path` with the walls there are; null where it does, or none is given. */
export function noSuchWall(studio: Studio | undefined, n: number | undefined, path: string): SpecProblem | null {
  if (n === undefined || studio?.walls.some(w => w.id === wallId(n))) return null;
  const numbers = (studio?.walls ?? []).map(w => w.id.replace(/^w/, '')).join(', ');
  return { path, message: studio ? `The room has no wall ${n}; its walls are ${numbers}.` : 'This needs a room: add one under "room".' };
}
