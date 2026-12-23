import type { SpecProblem, SpecRoomPiece } from '../../domain/spec/design-spec';
import { FINISHES, FIXTURES, type FixtureKind, fixtureKind } from '../../domain/studio/fixtures/fixture-kinds';
import { FURNISHINGS, FURNISHING_FINISHES, type FurnishingKind, furnishingKind } from '../../domain/studio/furnishings/furnishing-kinds';
import type { Studio, StudioFixture, StudioFurnishing } from '../../domain/studio/studio';

/**
 * Which fixture or furnishing a spec's entry is about, and whether it may go where it says: the rules read from the entry
 * and the room alone, before anything in the room changes.
 */

/** The id of the wall a spec numbers `n`. */
export const wallId = (n: number | string) => 'w' + n;

export type Family = 'fixture' | 'furnishing';
export const KINDS = {
  fixture: { list: FIXTURES, of: fixtureKind, at: 'room.fixtures', finishes: FINISHES },
  furnishing: { list: FURNISHINGS, of: furnishingKind, at: 'room.furnishings', finishes: FURNISHING_FINISHES },
} as const;

/** A fixture or furnishing as the spec asks for it, once it is known what it is. */
export interface AskedRoomPiece {
  readonly family: Family;
  /** Its entry, and where that is in the spec. */
  readonly p: SpecRoomPiece; readonly path: string;
  /** The room as it was when the entry was read, and the one already in it that the entry changes: none where it adds one. */
  readonly room: Studio; readonly existing: StudioFixture | StudioFurnishing | undefined;
  readonly name: string; readonly kind: FixtureKind | FurnishingKind;
}

/** What a refusal calls it. */
export const nounOf = ({ kind }: Pick<AskedRoomPiece, 'kind'>): string => kind.name.toLowerCase();

/** The one an entry is about: the one of `there` it names by its number, or a new one of its kind. Refused where there is
 * no such one, no such kind, or no room. */
export function whichRoomPiece(family: Family, p: SpecRoomPiece, path: string, there: readonly (StudioFixture | StudioFurnishing)[], room: Studio | undefined): AskedRoomPiece | { readonly refused: SpecProblem } {
  const registry = KINDS[family], existing = p.change === undefined ? undefined : there[p.change - 1];
  if (p.change !== undefined && !existing) {
    return { refused: { path: path + '.change', message: there.length ? `The room has no ${family} ${p.change}; it has 1 to ${there.length}, as the report lists them.` : `The room has no ${family} to change.` } };
  }
  const name = existing?.kind ?? p.kind, kind = name === undefined ? undefined : registry.of(name);
  if (!kind || !name) return { refused: { path: path + '.kind', message: `There is no ${family} "${p.kind}": use ${registry.list.map(x => `"${x.key}" (${x.name})`).join(', ')}.` } };
  if (!room) return { refused: { path, message: `A ${nounOf({ kind })} needs a room: add one under "room".` } };
  return { family, p, path, room, existing, name, kind };
}

/** What stops one from going where it says, the first there is: what one already there keeps, how a place is given, then
 * its wall and its type, which are not asked of one that is taken out. */
export function roomPieceProblem(asked: AskedRoomPiece): SpecProblem | null {
  return keptProblem(asked) ?? placeProblem(asked) ?? (asked.existing && asked.p.remove ? null : wallProblem(asked) ?? typeProblem(asked));
}

/** One already there keeps its kind and moves as a person moves it: a fixture along its own wall, a furnishing anywhere on
 * the floor. */
function keptProblem({ family, p, path, existing }: AskedRoomPiece): SpecProblem | null {
  if (!existing) return null;
  if (p.kind !== undefined && p.kind !== existing.kind) return { path: path + '.kind', message: 'One already in the room keeps its kind: take it out and add the other.' };
  if (family === 'fixture') {
    return p.wall !== undefined && wallId(p.wall) !== (existing as { wall?: string }).wall
      ? { path: path + '.wall', message: 'A fixture moves along its own wall ("at"): to put it on another wall, take it out and add one there.' } : null;
  }
  return p.wall !== undefined || p.at !== undefined
    ? { path: path + (p.wall !== undefined ? '.wall' : '.at'), message: 'A furnishing already in the room is moved with "place": its middle on the floor (x, z) and its turn.' } : null;
}

/** Only a furnishing is given a place on the floor, and then no wall. */
function placeProblem({ family, p, path }: AskedRoomPiece): SpecProblem | null {
  if (!p.place) return null;
  if (family === 'fixture') return { path: path + '.place', message: 'A fixture is fitted to a wall: give "wall" and "at".' };
  return p.wall !== undefined || p.at !== undefined ? { path: path + '.place', message: 'A furnishing goes by a wall or at a place: give one.' } : null;
}

/** A new fixture is given a wall, and the wall is one the room has. */
function wallProblem(asked: AskedRoomPiece): SpecProblem | null {
  const { family, p, path, room, existing } = asked;
  if (!existing && family === 'fixture' && p.wall === undefined) return { path: path + '.wall', message: `A ${nounOf(asked)} is fitted to a wall: give "wall".` };
  return existing && family === 'fixture' ? null : noSuchWall(room, p.wall, path + '.wall');
}

/** Its type is one its kind comes as. */
function typeProblem(asked: AskedRoomPiece): SpecProblem | null {
  const { p, path, kind } = asked, types = kind.types.map(t => t.id);
  return p.type === undefined || types.includes(p.type) ? null : { path: path + '.type', message: `A ${nounOf(asked)} comes as ${types.map(t => `"${t}"`).join(', ')}.` };
}

/** Why a spec's wall number names none, at `path` with the walls there are; null where it does, or none is given. */
export function noSuchWall(studio: Studio | undefined, n: number | undefined, path: string): SpecProblem | null {
  if (n === undefined || studio?.walls.some(w => w.id === wallId(n))) return null;
  const numbers = (studio?.walls ?? []).map(w => w.id.replace(/^w/, '')).join(', ');
  return { path, message: studio ? `The room has no wall ${n}; its walls are ${numbers}.` : 'This needs a room: add one under "room".' };
}
