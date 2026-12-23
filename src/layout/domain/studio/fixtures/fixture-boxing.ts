/**
 * A fixture and the boxing it stands against: whether a shape stands on the floor, which fixtures stand against it, and
 * sliding a fixture with its own boxing. Apart from the setups (fixture-setup.ts), so the fixture piece can read it.
 */
import { boxingBehind } from '../../../../room/domain/fixtures/fixture-place';
import { moveFixture } from './fixture-list';
import type { Studio, StudioCeiling } from '../../../../design/domain/studio/studio';

export const round = (n: number) => Math.round(n * 10) / 10;
export type Part = Pick<StudioCeiling, 'outline' | 'profile'>;
/** A shape that stands on the floor (a boxing, a pillar), not one hung from the ceiling. */
export const standsOnFloor = (c: Part) => !!c.outline && Math.min(...c.outline.map(p => p.y)) < 1;

/** Fixtures standing against a shape. */
export const standingAgainst = (studio: Studio, shapeId: string) => (studio.fixtures ?? []).filter(f => boxingBehind(studio, f)?.id === shapeId);

/** Slides a fixture along its wall, its middle to `offset`. A boxing that only it stands against goes with it, as the
 * frame inside it would; a boxing shared with another fixture stays, and the fixture slides along its face. */
export function slideFixture(studio: Studio, id: string, offset: number): Studio | null {
  const f = studio.fixtures?.find(x => x.id === id), moved = moveFixture(studio, id, offset);
  if (!f || !moved) return moved;
  const host = boxingBehind(studio, f), by = moved.fixtures!.find(x => x.id === id)!.offset - f.offset;
  if (!host || !standsOnFloor(host) || !by || standingAgainst(studio, host.id).some(x => x.id !== id)) return moved;
  const shift = <T extends { t: number }>(p: T): T => ({ ...p, t: round(p.t + by) });
  return { ...moved, template: 'custom', ceilings: moved.ceilings!.map(c => c.id === host.id ? { ...c, outline: c.outline!.map(shift), profile: c.profile.map(shift) } : c) };
}
