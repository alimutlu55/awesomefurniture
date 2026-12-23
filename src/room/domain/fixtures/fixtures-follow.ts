import { wall, wallFace, wallLine } from '../../../design/domain/studio/studio';
import type { Studio, StudioCorner, StudioFixture } from '../../../design/domain/studio/studio';

/** A wall split in two: its second part and where along it the split is. */
export type WallSplit = { readonly wall: string; readonly second: string; readonly at: number };

const round = (value: number) => Math.round(value * 10) / 10;

/** Where on its wall a fixture is once the walls changed: at the old point of the room, slid only as far as needed to stay on
 * a wall that got shorter, or on the second part of a wall split before it. Null where its wall is gone. */
function followWall(before: Studio, after: Studio, { wall: id, offset, width }: StudioFixture, split?: WallSplit): Pick<StudioFixture, 'wall' | 'offset'> | null {
  const w = wall(before, id), old = w && wallLine(before, w);
  if (!old) return null;
  const at = split?.wall === id && offset >= split.at ? { wall: split.second, offset: round(offset - split.at) } : { wall: id, offset };
  const next = wall(after, at.wall), now = next && wallLine(after, next), face = next && wallFace(after, next);
  if (!now || !face) return null;
  if (split || (old.a.x === now.a.x && old.a.z === now.a.z && old.b.x === now.b.x && old.b.z === now.b.z)) return at;
  const x = old.a.x + old.ux * offset, z = old.a.z + old.uz * offset, along = (x - now.a.x) * now.ux + (z - now.a.z) * now.uz;
  const min = face.start + width / 2, max = face.end - width / 2;
  return { wall: id, offset: round(max < min ? along : Math.max(min, Math.min(max, along))) };
}

/** After corners move, fixtures stay where they were in the room; one whose wall can no longer hold it keeps its place on it. */
export const keepFixtures = (before: Studio, corners: readonly StudioCorner[]): StudioFixture[] | undefined =>
  before.fixtures?.map(f => ({ ...f, offset: followWall(before, { ...before, corners }, f)?.offset ?? f.offset }));

/** The fixtures of a room whose walls were split, joined or removed: each on the wall it now stands at, none without one. */
export const followFixtures = (before: Studio, after: Studio, split?: WallSplit): StudioFixture[] | undefined =>
  before.fixtures?.flatMap(f => { const place = followWall(before, after, f, split); return place ? [{ ...f, ...place }] : []; });
