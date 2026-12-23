/**
 * A studio with one fixture changed, or its list replaced, and the move along its wall. The edits that need no fixture
 * piece, apart from the rest (fixture-edit.ts), so the piece itself can slide a fixture. Centimetres.
 */
import { roundPiece as round } from '../../pieces/piece';
import type { Studio, StudioFixture } from '../../../../design/domain/studio/studio';

export const withFixtures = (studio: Studio, fixtures: readonly StudioFixture[]): Studio => {
  if (fixtures.length) return { ...studio, fixtures };
  const { fixtures: _none, ...rest } = studio;
  return rest;
};
export const swap = (studio: Studio, id: string, change: (f: StudioFixture) => StudioFixture | null) => {
  const f = studio.fixtures?.find(x => x.id === id), next = f && change(f);
  return next ? withFixtures(studio, studio.fixtures!.map(x => x.id === id ? next : x)) : null;
};

/** Slides a fixture along its wall, its middle `offset` from the wall's corner a. */
export const moveFixture = (studio: Studio, id: string, offset: number) => swap(studio, id, f => ({ ...f, offset: round(offset) }));
